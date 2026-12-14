#!/usr/bin/env node
/**
 * VYORA Phase 0A Logical API Snapshot Utility (`vyora-api-snapshot.mjs`)
 *
 * Creates an encrypted, local logical snapshot of currently accessible VYORA API
 * endpoints before a database migration.
 *
 * IMPORTANT SCOPE & SAFETY LIMITATIONS:
 * 1. NOT A COMPLETE SQLITE BACKUP:
 *    - This script extracts logical JSON payloads and media assets over HTTP APIs.
 *    - It CANNOT access tables or columns that are never exposed via API
 *      (e.g., `users.password_hash`, `sessions`, `password_reset_tokens`,
 *      `payment_intents`, `payment_rollback_refunds`, other users' `cart_items`,
 *      other users' `wishlists`, other admins' `admin_notification_preferences`).
 *    - `GET /api/admin/notifications` is intentionally EXCLUDED because `server.ts`
 *      mutates `admin_notifications` via `collectAdminNotifications()` during GET.
 *    - Several admin GET endpoints in `server.ts` enforce hardcoded SQL `LIMIT` caps
 *      without pagination (`inventory_logs` <= 500, `product_reviews` <= 300,
 *      `contact_inquiries` <= 200, `coupon_usages` <= 200, `loyalty` customers <= 500,
 *      `loyalty_ledger` <= 200, `insight_snapshots` <= 30, `cms_publication_history` <= 100,
 *      `notification_deliveries` <= 200 with masked customer recipient).
 *    - Sequential HTTP GET requests are NOT snapshot-isolated across tables.
 * 2. AUTHENTICATION SIDE EFFECTS:
 *    - `POST /api/auth/login` updates `users.last_login_at`, inserts a `sessions` row,
 *      and inserts an `audit_logs` record (`login.success` or `login.failed`).
 *    - Best-effort `POST /api/auth/logout` deletes the temporary `sessions` row,
 *      but `last_login_at` and `audit_logs` entries remain.
 * 3. NEVER MODIFIES BUSINESS DATA:
 *    - Aside from login/logout session lifecycle, all extraction calls use GET.
 *    - Never resets, seeds, deletes, or mutates catalog, order, customer, or CMS data.
 * 4. NODE & OS COMPATIBILITY:
 *    - Requires Node.js >= 22.5.0 (matching `package.json` `"engines.node"`).
 *    - Compatible with Windows, macOS, and Linux using Node built-in modules only.
 */

import assert from 'node:assert/strict';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync
} from 'node:crypto';
import {
  closeSync,
  constants as fsConstants,
  createReadStream,
  createWriteStream,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readSync,
  realpathSync,
  rmSync,
  unlinkSync,
  writeSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, parse as parsePath, resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StringDecoder } from 'node:string_decoder';
import { createGunzip, createGzip } from 'node:zlib';

const SCRIPT_VERSION = '1.0.0';
const APPROVED_PRODUCTION_ORIGIN = 'https://vyora-api-b2xc.onrender.com';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

const MIN_NODE_MAJOR = 22;
const MIN_NODE_MINOR = 5;

const DEFAULT_OUT_DIR = resolve(process.cwd(), 'vyora-backups');
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_RETRIES = 2;
const DEFAULT_MAX_JSON_BYTES = 32 * 1024 * 1024; // 32 MiB per JSON response
const DEFAULT_MAX_MEDIA_BYTES = 12 * 1024 * 1024; // 12 MiB per media asset (`server.ts` upload limit is 10 MiB)
const DEFAULT_MAX_SNAPSHOT_BYTES = 256 * 1024 * 1024; // 256 MiB uncompressed UTF-8 JSON limit
const MAX_ALLOWED_SNAPSHOT_LIMIT = 1024 * 1024 * 1024; // 1 GiB hard ceiling

const MIN_PASSPHRASE_LENGTH = 16;
const STREAM_CHUNK_CHARS = 16_384;

// Binary Archive Format: VYORABK2
const ARCHIVE_MAGIC = Buffer.from('VYORABK2', 'ascii'); // 8 bytes
const ARCHIVE_CIPHER_AES_256_GCM = 1;
const ARCHIVE_KDF_SCRYPT = 1;
const ARCHIVE_COMP_GZIP = 1;
const ARCHIVE_RESERVED = 0;
const SCRYPT_N = 32_768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LEN = 32;
const SCRYPT_MAXMEM = 64 * 1024 * 1024; // 64 MiB (> ~32 MiB needed for N=32768, r=8)
const SALT_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const HEADER_BYTES = 8 + 4 + 16 + SALT_BYTES + IV_BYTES; // 72 bytes
const MIN_ARCHIVE_BYTES = HEADER_BYTES + AUTH_TAG_BYTES; // 88 bytes

const FORBIDDEN_SECRET_FLAGS = new Set([
  '--password',
  '--pass',
  '--passphrase',
  '--secret',
  '--token',
  '--session-token',
  '--identity',
  '--email',
  '--user',
  '--proxy-secret'
]);

const KNOWN_LIMITATIONS = Object.freeze([
  'Logical HTTP API snapshot only; NOT a binary or consistent SQLite file backup.',
  'Omitted tables without API dump endpoints: sessions, password_reset_tokens, payment_intents, payment_rollback_refunds, cart_items (global), wishlists (global), users.password_hash, admin_notification_preferences (other users).',
  'Excluded endpoint: GET /api/admin/notifications is skipped because server.ts runs INSERT OR IGNORE mutations (collectAdminNotifications) inside the GET handler.',
  'Hardcoded server SQL LIMIT caps without pagination: /api/admin/inventory/logs (max 500), /api/admin/reviews (max 300), /api/reviews (max 100), /api/admin/contact-inquiries (max 200), /api/admin/coupons usages (max 200), /api/admin/loyalty customers (max 500) & ledger (max 200), /api/admin/insights snapshots (max 30), /api/admin/content/publications (max 100), /api/admin/notification-deliveries (max 200, customer recipient masked).',
  'Sequential HTTP GETs are not transactionally isolated; concurrent writes during capture may produce cross-endpoint skew.',
  'POST /api/auth/login mutates users.last_login_at, sessions, and audit_logs (login.success / login.failed); best-effort POST /api/auth/logout clears the session row afterward.'
]);

class SnapshotError extends Error {
  constructor(code, message, options = {}) {
    super(message, options);
    this.name = 'SnapshotError';
    this.code = code;
  }
}

function assertNodeCompatibility() {
  const raw = process.versions?.node || '0.0.0';
  const parts = raw.split('.').map((n) => Number.parseInt(n, 10));
  const [major = 0, minor = 0] = parts;
  if (
    !Number.isInteger(major) ||
    !Number.isInteger(minor) ||
    major < MIN_NODE_MAJOR ||
    (major === MIN_NODE_MAJOR && minor < MIN_NODE_MINOR)
  ) {
    throw new SnapshotError(
      'UNSUPPORTED_NODE_VERSION',
      `Node.js >= ${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}.0 is required (detected ${raw}).`
    );
  }
}

function printHelp() {
  process.stdout.write(
    [
      `VYORA Phase 0A Logical API Snapshot v${SCRIPT_VERSION}`,
      '',
      'Usage:',
      '  node vyora-api-snapshot.mjs [options]',
      '  node vyora-api-snapshot.mjs --self-test',
      '',
      'Options:',
      `  --api-url <origin>             Approved API origin (default: ${APPROVED_PRODUCTION_ORIGIN})`,
      '  --allow-http-localhost         Allow http://localhost|127.0.0.1|[::1]:<port> for local testing only',
      `  --out-dir <path>               Output directory (default: ${DEFAULT_OUT_DIR})`,
      '  --report                       Also publish a separate JSON metadata/limitation sidecar report',
      '  --skip-media                   Skip binary downloads from /api/media/:id (metadata still captured)',
      `  --timeout-ms <ms>              Per-request HTTP header+body timeout (default: ${DEFAULT_TIMEOUT_MS})`,
      `  --retries <count>              Retries for network/429/5xx GET failures (default: ${DEFAULT_RETRIES})`,
      `  --max-json-bytes <bytes>       Max bytes per JSON HTTP response (default: ${DEFAULT_MAX_JSON_BYTES})`,
      `  --max-media-bytes <bytes>      Max bytes per binary media asset (default: ${DEFAULT_MAX_MEDIA_BYTES})`,
      `  --max-snapshot-bytes <bytes>   Max uncompressed UTF-8 JSON snapshot size (default: ${DEFAULT_MAX_SNAPSHOT_BYTES})`,
      '  --self-test                    Run local synthetic-only verification without network or secrets',
      '  --help                         Show this help text',
      '',
      'Security notes:',
      '  - Credentials and passphrases are NEVER accepted via flags or environment variables.',
      '  - Existing backup or report files are NEVER overwritten (enforced atomically via hard-link publication).',
      '  - Note: JavaScript strings (such as typed email/password) cannot be deterministically erased from V8 memory.',
      ''
    ].join('\n')
  );
}

function parsePositiveInt(raw, flagName, min, max) {
  if (!/^\d+$/.test(String(raw))) {
    throw new SnapshotError('INVALID_ARG', `${flagName} must be a positive integer.`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new SnapshotError('INVALID_ARG', `${flagName} must be between ${min} and ${max}.`);
  }
  return value;
}

function parseArgs(argv) {
  const config = {
    apiUrl: APPROVED_PRODUCTION_ORIGIN,
    allowHttpLocalhost: false,
    outDir: DEFAULT_OUT_DIR,
    writeReport: false,
    skipMedia: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    retries: DEFAULT_RETRIES,
    maxJsonBytes: DEFAULT_MAX_JSON_BYTES,
    maxMediaBytes: DEFAULT_MAX_MEDIA_BYTES,
    maxSnapshotBytes: DEFAULT_MAX_SNAPSHOT_BYTES,
    selfTest: false,
    help: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eqIndex = arg.indexOf('=');
    const flag = eqIndex >= 0 ? arg.slice(0, eqIndex) : arg;

    if (FORBIDDEN_SECRET_FLAGS.has(flag)) {
      throw new SnapshotError(
        'FORBIDDEN_CLI_SECRET',
        `Flag ${flag} is forbidden. Credentials and passphrases must only be entered interactively.`
      );
    }

    const readValue = () => {
      if (eqIndex >= 0) return arg.slice(eqIndex + 1);
      if (i + 1 >= argv.length) {
        throw new SnapshotError('INVALID_ARG', `Missing value for ${flag}.`);
      }
      i += 1;
      return argv[i];
    };

    switch (flag) {
      case '--help':
      case '-h':
        config.help = true;
        break;
      case '--self-test':
        config.selfTest = true;
        break;
      case '--allow-http-localhost':
        config.allowHttpLocalhost = true;
        break;
      case '--report':
        config.writeReport = true;
        break;
      case '--skip-media':
        config.skipMedia = true;
        break;
      case '--api-url':
        config.apiUrl = readValue();
        break;
      case '--out-dir':
        config.outDir = resolve(readValue());
        break;
      case '--timeout-ms':
        config.timeoutMs = parsePositiveInt(readValue(), flag, 1_000, 300_000);
        break;
      case '--retries':
        config.retries = parsePositiveInt(readValue(), flag, 0, 5);
        break;
      case '--max-json-bytes':
        config.maxJsonBytes = parsePositiveInt(readValue(), flag, 1_024, MAX_ALLOWED_SNAPSHOT_LIMIT);
        break;
      case '--max-media-bytes':
        config.maxMediaBytes = parsePositiveInt(readValue(), flag, 1_024, 128 * 1024 * 1024);
        break;
      case '--max-snapshot-bytes':
        config.maxSnapshotBytes = parsePositiveInt(readValue(), flag, 4_096, MAX_ALLOWED_SNAPSHOT_LIMIT);
        break;
      default:
        throw new SnapshotError('INVALID_ARG', `Unknown option: ${flag}. Run with --help for usage.`);
    }
  }

  return config;
}

/**
 * Validates that the target base URL is strictly the approved Render origin,
 * or explicitly permitted loopback HTTP when `--allow-http-localhost` is enabled.
 */
function validateApprovedBaseUrl(rawUrl, allowHttpLocalhost) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new SnapshotError('UNAPPROVED_ORIGIN', 'API URL must be a valid HTTP(S) origin.');
  }

  if (parsed.username || parsed.password) {
    throw new SnapshotError('UNAPPROVED_ORIGIN', 'Embedded URL credentials are not permitted.');
  }
  if (parsed.search || parsed.hash || (parsed.pathname !== '/' && parsed.pathname !== '')) {
    throw new SnapshotError(
      'UNAPPROVED_ORIGIN',
      'API URL must be a bare origin without path, query string, or fragment.'
    );
  }

  const normalizedOrigin = parsed.origin.toLowerCase();
  if (normalizedOrigin === APPROVED_PRODUCTION_ORIGIN) {
    return APPROVED_PRODUCTION_ORIGIN;
  }

  if (
    allowHttpLocalhost &&
    parsed.protocol === 'http:' &&
    LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    return parsed.origin;
  }

  throw new SnapshotError(
    'UNAPPROVED_ORIGIN',
    `Origin "${parsed.origin}" is rejected. Approved production origin is ${APPROVED_PRODUCTION_ORIGIN}. Use --allow-http-localhost only for local loopback HTTP testing.`
  );
}

/**
 * Verifies every outgoing request URL immediately before `fetch()`.
 */
function assertApprovedRequestTarget(approvedBaseOrigin, pathAndQuery) {
  if (typeof pathAndQuery !== 'string' || !pathAndQuery.startsWith('/api/')) {
    throw new SnapshotError('INVALID_REQUEST_PATH', `Unexpected API path: ${String(pathAndQuery)}`);
  }
  const target = new URL(pathAndQuery, approvedBaseOrigin);
  if (target.origin.toLowerCase() !== approvedBaseOrigin.toLowerCase()) {
    throw new SnapshotError(
      'UNAPPROVED_ORIGIN',
      `Refusing request to mismatched origin ${target.origin} (expected ${approvedBaseOrigin}).`
    );
  }
  if (target.username || target.password) {
    throw new SnapshotError('UNAPPROVED_ORIGIN', 'Request URL cannot contain credentials.');
  }
  return target.toString();
}

/**
 * Cross-platform directory safety preflight:
 * - Walks every existing path component from `outDir` up to the filesystem root
 *   (handling POSIX `/` and Windows drive/UNC roots via `path.parse(target).root`).
 * - Rejects symbolic links / junctions (`lstatSync().isSymbolicLink()`).
 * - Rejects non-directory existing paths.
 * - On POSIX, rejects directories writable/readable by group or others (`mode & 0o077 !== 0`).
 *   (NTFS permissions on Windows are ACL-managed rather than POSIX mode bits.)
 * - Note: Pre-checks reduce risk but cannot eliminate all OS filesystem TOCTOU races;
 *   exclusive publication (`linkSync`) prevents destination overwrites even under races.
 */
function inspectExistingPathTree(targetDir) {
  const resolved = resolve(targetDir);
  const { root } = parsePath(resolved);
  const ancestors = [];
  let current = resolved;

  while (true) {
    ancestors.push(current);
    const parent = dirname(current);
    if (parent === current || current === root) break;
    current = parent;
  }

  ancestors.reverse();
  for (const component of ancestors) {
    let st;
    try {
      st = lstatSync(component);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        continue;
      }
      throw new SnapshotError(
        'OUTDIR_INSPECT_FAILED',
        `Cannot inspect path component "${component}": ${err?.message || err}`
      );
    }

    if (st.isSymbolicLink()) {
      throw new SnapshotError(
        'OUTDIR_SYMLINK_REJECTED',
        `Refusing symbolic link or junction in output path: ${component}`
      );
    }
    if (!st.isDirectory()) {
      throw new SnapshotError(
        'OUTDIR_NOT_DIRECTORY',
        `Output path ancestor is not a directory: ${component}`
      );
    }
  }
}

function verifyOutDirPermissions(outDir) {
  const st = lstatSync(outDir);
  if (st.isSymbolicLink() || !st.isDirectory()) {
    throw new SnapshotError('OUTDIR_INVALID', `Output path is invalid or a symlink: ${outDir}`);
  }
  if (process.platform !== 'win32' && (st.mode & 0o077) !== 0) {
    throw new SnapshotError(
      'OUTDIR_INSECURE_PERMISSIONS',
      `Existing output directory "${outDir}" has overly permissive POSIX mode (${(st.mode & 0o777).toString(8)}); require 0700 or stricter.`
    );
  }
}

function ensurePrivateOutDirReady(outDir) {
  inspectExistingPathTree(outDir);
  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  inspectExistingPathTree(outDir);
  verifyOutDirPermissions(outDir);
}

/**
 * Prompts visible single-line input from TTY (compatible with Linux/macOS/Windows).
 */
function promptVisible(label) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new SnapshotError('TTY_REQUIRED', 'Interactive TTY is required for prompts.');
  }
  return new Promise((resolvePrompt, rejectPrompt) => {
    const stdin = process.stdin;
    const decoder = new StringDecoder('utf8');
    let line = '';
    let done = false;
    const wasRaw = Boolean(stdin.isRaw);

    const cleanup = () => {
      try {
        decoder.end();
      } catch {
        // ignore decoder end errors
      }
      stdin.removeListener('data', onData);
      stdin.removeListener('end', onEnd);
      stdin.removeListener('close', onClose);
      stdin.removeListener('error', onError);
      try {
        if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
          stdin.setRawMode(wasRaw);
        }
      } catch {
        // ignore raw mode restore failure
      }
      stdin.pause();
    };

    const finish = (err, value) => {
      if (done) return;
      done = true;
      const out = value;
      line = '';
      cleanup();
      process.stdout.write('\n');
      if (err) rejectPrompt(err);
      else resolvePrompt(out);
    };

    const onError = (err) => finish(err);
    const onEnd = () => finish(new SnapshotError('PROMPT_ABORTED', 'Input stream ended unexpectedly.'));
    const onClose = () => finish(new SnapshotError('PROMPT_ABORTED', 'Input stream closed unexpectedly.'));

    const onData = (chunk) => {
      const str = decoder.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      for (const ch of str) {
        const code = ch.codePointAt(0);
        if (code === 0x03) {
          finish(new SnapshotError('USER_CANCELLED', 'Cancelled by user (Ctrl+C).'));
          return;
        }
        if (code === 0x04) {
          finish(new SnapshotError('PROMPT_ABORTED', 'Input closed (Ctrl+D).'));
          return;
        }
        if (ch === '\r' || ch === '\n') {
          finish(null, line);
          return;
        }
        if (code === 0x7f || code === 0x08) {
          if (line.length > 0) {
            const cps = Array.from(line);
            cps.pop();
            line = cps.join('');
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (code !== undefined && code >= 0x20) {
          line += ch;
          process.stdout.write(ch);
        }
      }
    };

    process.stdout.write(label);
    try {
      if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
        stdin.setRawMode(true);
      }
    } catch {
      // fall back if setRawMode unavailable
    }
    stdin.resume();
    stdin.on('data', onData);
    stdin.on('end', onEnd);
    stdin.on('close', onClose);
    stdin.on('error', onError);
  });
}

/**
 * Hidden UTF-8 TTY prompt supporting split multi-byte chunks, Windows/Unix Enter,
 * backspace, Ctrl+C abort, and CSI/SS3 escape sequence filtering without echoing.
 */
function promptHidden(label, { asBuffer = false } = {}) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new SnapshotError('TTY_REQUIRED', 'Interactive TTY is required for hidden credential input.');
  }
  return new Promise((resolvePrompt, rejectPrompt) => {
    const stdin = process.stdin;
    const decoder = new StringDecoder('utf8');
    const codePoints = [];
    let escState = 'none'; // 'none' | 'esc' | 'csi' | 'ss3'
    let done = false;
    const wasRaw = Boolean(stdin.isRaw);

    const cleanup = () => {
      try {
        decoder.end();
      } catch {
        // ignore
      }
      codePoints.fill('');
      codePoints.length = 0;
      stdin.removeListener('data', onData);
      stdin.removeListener('end', onEnd);
      stdin.removeListener('close', onClose);
      stdin.removeListener('error', onError);
      try {
        if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
          stdin.setRawMode(wasRaw);
        }
      } catch {
        // ignore
      }
      stdin.pause();
    };

    const finish = (err) => {
      if (done) return;
      done = true;
      let result = null;
      if (!err) {
        let joined = codePoints.join('');
        result = asBuffer ? Buffer.from(joined, 'utf8') : joined;
        joined = '';
      }
      cleanup();
      process.stdout.write('\n');
      if (err) rejectPrompt(err);
      else resolvePrompt(result);
    };

    const onError = (err) => finish(err);
    const onEnd = () => finish(new SnapshotError('PROMPT_ABORTED', 'Hidden prompt ended unexpectedly.'));
    const onClose = () => finish(new SnapshotError('PROMPT_ABORTED', 'Hidden prompt closed unexpectedly.'));

    const onData = (chunk) => {
      const str = decoder.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      for (const ch of str) {
        const cp = ch.codePointAt(0);
        if (cp === undefined) continue;

        if (escState === 'esc') {
          if (ch === '[') {
            escState = 'csi';
          } else if (ch === 'O') {
            escState = 'ss3';
          } else {
            escState = 'none';
          }
          continue;
        }
        if (escState === 'csi') {
          // Final byte of CSI sequence is 0x40..0x7E
          if (cp >= 0x40 && cp <= 0x7e) escState = 'none';
          continue;
        }
        if (escState === 'ss3') {
          escState = 'none';
          continue;
        }

        if (cp === 0x1b) {
          escState = 'esc';
          continue;
        }
        if (cp === 0x03) {
          finish(new SnapshotError('USER_CANCELLED', 'Cancelled by user (Ctrl+C).'));
          return;
        }
        if (cp === 0x04) {
          finish(new SnapshotError('PROMPT_ABORTED', 'Hidden prompt closed (Ctrl+D).'));
          return;
        }
        if (ch === '\r' || ch === '\n') {
          finish(null);
          return;
        }
        if (cp === 0x7f || cp === 0x08) {
          if (codePoints.length > 0) codePoints.pop();
          continue;
        }
        if (cp >= 0x20) {
          codePoints.push(ch);
        }
      }
    };

    process.stdout.write(label);
    try {
      if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
        stdin.setRawMode(true);
      }
    } catch {
      // ignore
    }
    stdin.resume();
    stdin.on('data', onData);
    stdin.on('end', onEnd);
    stdin.on('close', onClose);
    stdin.on('error', onError);
  });
}

function validateStrongPassphrase(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    throw new SnapshotError('WEAK_PASSPHRASE', 'Passphrase cannot be empty.');
  }
  const str = buf.toString('utf8');
  try {
    const cps = Array.from(str);
    if (cps.length < MIN_PASSPHRASE_LENGTH) {
      throw new SnapshotError(
        'WEAK_PASSPHRASE',
        `Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`
      );
    }
    if (!str.trim()) {
      throw new SnapshotError('WEAK_PASSPHRASE', 'Passphrase cannot be whitespace only.');
    }
    const classes =
      (/[a-z]/.test(str) ? 1 : 0) +
      (/[A-Z]/.test(str) ? 1 : 0) +
      (/\d/.test(str) ? 1 : 0) +
      (/[^A-Za-z0-9\s]/.test(str) ? 1 : 0);
    if (classes < 3 && cps.length < 24) {
      throw new SnapshotError(
        'WEAK_PASSPHRASE',
        'Passphrase must include at least 3 character classes (upper, lower, digit, symbol) or be at least 24 characters.'
      );
    }
  } finally {
    // Immutable string ref drops on return.
  }
}

async function promptConfirmedPassphraseBuffer() {
  let first = null;
  let second = null;
  try {
    first = await promptHidden(
      `Encryption passphrase (min ${MIN_PASSPHRASE_LENGTH} chars, hidden): `,
      { asBuffer: true }
    );
    validateStrongPassphrase(first);
    second = await promptHidden('Confirm encryption passphrase (hidden): ', { asBuffer: true });
    if (first.length !== second.length || !first.equals(second)) {
      throw new SnapshotError('PASSPHRASE_MISMATCH', 'Passphrases did not match.');
    }
    const confirmed = Buffer.from(first);
    return confirmed;
  } finally {
    if (Buffer.isBuffer(first)) first.fill(0);
    if (Buffer.isBuffer(second)) second.fill(0);
  }
}

/**
 * Streaming HTTP body reader enforcing strict byte cap DURING chunk receipt.
 * Timeout/AbortSignal remains active until the entire body has finished streaming.
 */
async function readResponseBytesBounded(response, maxBytes, signal, label) {
  const rawLen = response.headers.get('content-length');
  if (rawLen !== null && /^\d+$/.test(rawLen.trim())) {
    const declared = Number(rawLen.trim());
    if (Number.isFinite(declared) && declared > maxBytes) {
      try {
        await response.body?.cancel();
      } catch {
        // ignore cancel failure
      }
      throw new SnapshotError(
        'RESPONSE_TOO_LARGE',
        `${label} Content-Length (${declared} bytes) exceeds limit (${maxBytes} bytes).`
      );
    }
  }

  if (!response.body) {
    return Buffer.alloc(0);
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  const abortHandler = () => {
    reader.cancel(signal.reason || new Error('Aborted')).catch(() => {});
  };
  if (signal) {
    if (signal.aborted) {
      abortHandler();
    } else {
      signal.addEventListener('abort', abortHandler, { once: true });
    }
  }

  try {
    while (true) {
      if (signal?.aborted) {
        throw signal.reason || new SnapshotError('REQUEST_ABORTED', `${label} aborted.`);
      }
      const { done, value } = await reader.read();
      if (signal?.aborted) {
        throw signal.reason || new SnapshotError('REQUEST_ABORTED', `${label} aborted.`);
      }
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        chunks.forEach((c) => c.fill(0));
        chunks.length = 0;
        throw new SnapshotError(
          'RESPONSE_TOO_LARGE',
          `${label} streamed response exceeded limit (${maxBytes} bytes).`
        );
      }
      chunks.push(Buffer.from(value));
    }

    const combined = Buffer.concat(chunks, totalBytes);
    chunks.forEach((c) => c.fill(0));
    chunks.length = 0;
    return combined;
  } finally {
    if (signal) {
      signal.removeEventListener('abort', abortHandler);
    }
  }
}

function isRetryableHttpStatus(status) {
  return status === 429 || (status >= 500 && status <= 599);
}

function isNonRetryableError(err) {
  return (
    err instanceof SnapshotError &&
    [
      'HTTP_NON_RETRYABLE',
      'UNAPPROVED_ORIGIN',
      'INVALID_REQUEST_PATH',
      'REDIRECT_BLOCKED',
      'RESPONSE_TOO_LARGE',
      'INVALID_JSON'
    ].includes(err.code)
  );
}

async function sleepMs(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

async function fetchBounded({
  approvedBaseOrigin,
  path,
  method = 'GET',
  headers = {},
  body = undefined,
  maxBytes,
  timeoutMs,
  retries = 0,
  allowRetry = true
}) {
  const url = assertApprovedRequestTarget(approvedBaseOrigin, path);
  const attempts = allowRetry ? retries + 1 : 1;
  let lastError = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort(
        new SnapshotError('HTTP_TIMEOUT', `${method} ${path} exceeded ${timeoutMs} ms timeout.`)
      );
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers,
        ...(body !== undefined ? { body } : {}),
        redirect: 'manual',
        signal: controller.signal
      });

      if (
        response.type === 'opaqueredirect' ||
        (response.status >= 300 && response.status < 400)
      ) {
        await response.body?.cancel().catch(() => {});
        throw new SnapshotError(
          'REDIRECT_BLOCKED',
          `Blocked redirect (${response.status}) on ${method} ${path}.`
        );
      }

      const rawBytes = await readResponseBytesBounded(
        response,
        maxBytes,
        controller.signal,
        `${method} ${path}`
      );

      if (!response.ok) {
        let detail = '';
        try {
          const parsedErr = JSON.parse(rawBytes.toString('utf8'));
          if (parsedErr && typeof parsedErr.error === 'string') {
            detail = `: ${parsedErr.error}`;
          }
        } catch {
          // ignore non-JSON error body
        } finally {
          rawBytes.fill(0);
        }

        const err = new SnapshotError(
          isRetryableHttpStatus(response.status) ? 'HTTP_RETRYABLE' : 'HTTP_NON_RETRYABLE',
          `${method} ${path} failed with HTTP ${response.status}${detail}`
        );
        if (!isRetryableHttpStatus(response.status) || !allowRetry || attempt === attempts) {
          throw err;
        }
        lastError = err;
      } else {
        return {
          status: response.status,
          contentType: response.headers.get('content-type') || '',
          bytes: rawBytes
        };
      }
    } catch (err) {
      if (isNonRetryableError(err) || !allowRetry || attempt === attempts) {
        throw err;
      }
      lastError = err;
    } finally {
      clearTimeout(timer);
    }

    const backoffMs = Math.min(4_000, 350 * 2 ** (attempt - 1));
    await sleepMs(backoffMs);
  }

  throw lastError || new SnapshotError('FETCH_FAILED', `${method} ${path} failed.`);
}

async function fetchJsonStrict({
  approvedBaseOrigin,
  path,
  method = 'GET',
  bearerToken = '',
  body = undefined,
  maxBytes,
  timeoutMs,
  retries = 0,
  allowRetry = true
}) {
  const headers = {
    Accept: 'application/json',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {})
  };

  const res = await fetchBounded({
    approvedBaseOrigin,
    path,
    method,
    headers,
    body,
    maxBytes,
    timeoutMs,
    retries,
    allowRetry
  });

  try {
    const text = res.bytes.toString('utf8');
    const parsed = JSON.parse(text);
    return {
      status: res.status,
      byteLength: res.bytes.length,
      data: parsed
    };
  } catch (err) {
    throw new SnapshotError(
      'INVALID_JSON',
      `${method} ${path} returned invalid JSON: ${err?.message || err}`
    );
  } finally {
    res.bytes.fill(0);
  }
}

async function fetchBinaryStrict({
  approvedBaseOrigin,
  path,
  bearerToken = '',
  maxBytes,
  timeoutMs,
  retries = 0
}) {
  const res = await fetchBounded({
    approvedBaseOrigin,
    path,
    method: 'GET',
    headers: {
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {})
    },
    maxBytes,
    timeoutMs,
    retries,
    allowRetry: true
  });
  return res;
}

/**
 * Narrow login helper keeping serialized password payload inside minimal scope.
 * Remember: JS strings cannot be deterministically erased from V8 heap.
 */
async function loginSuperAdmin({ approvedBaseOrigin, identity, password, maxJsonBytes, timeoutMs }) {
  let payloadStr = JSON.stringify({ identity, password });
  try {
    const res = await fetchJsonStrict({
      approvedBaseOrigin,
      path: '/api/auth/login',
      method: 'POST',
      body: payloadStr,
      maxBytes: maxJsonBytes,
      timeoutMs,
      retries: 0,
      allowRetry: false
    });
    const sessionToken = res.data?.sessionToken;
    const user = res.data?.user;
    if (typeof sessionToken !== 'string' || !sessionToken) {
      throw new SnapshotError('AUTH_FAILED', 'Login response did not include a sessionToken.');
    }
    if (!user || user.role !== 'admin') {
      throw new SnapshotError('AUTH_ROLE_REJECTED', 'Authenticated account does not have admin role.');
    }
    return { user, sessionToken };
  } finally {
    payloadStr = '';
  }
}

/**
 * Streaming JSON UTF-8 serializer matching `JSON.stringify` semantics without
 * building one monolithic UTF-8 string/buffer for the entire dataset.
 * Guards against splitting UTF-16 surrogate pairs across chunk flushes.
 */
function escapeJsonString(str) {
  let out = '"';
  let last = 0;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    let esc = null;
    if (code === 0x22) esc = '\\"';
    else if (code === 0x5c) esc = '\\\\';
    else if (code === 0x08) esc = '\\b';
    else if (code === 0x0c) esc = '\\f';
    else if (code === 0x0a) esc = '\\n';
    else if (code === 0x0d) esc = '\\r';
    else if (code === 0x09) esc = '\\t';
    else if (code < 0x20) {
      esc = `\\u${code.toString(16).padStart(4, '0')}`;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        i += 1; // valid surrogate pair
        continue;
      }
      esc = `\\u${code.toString(16).padStart(4, '0')}`;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      esc = `\\u${code.toString(16).padStart(4, '0')}`;
    }
    if (esc !== null) {
      if (i > last) out += str.slice(last, i);
      out += esc;
      last = i + 1;
    }
  }
  if (last === 0) return `"${str}"`;
  if (last < str.length) out += str.slice(last);
  return `${out}"`;
}

function unboxPrimitive(value) {
  if (value instanceof Number) return Number(value);
  if (value instanceof String) return String(value);
  if (value instanceof Boolean) return value.valueOf();
  return value;
}

function serializeScalarJson(value) {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'number') return Number.isFinite(value) ? String(Object.is(value, -0) ? 0 : value) : 'null';
  if (t === 'string') return escapeJsonString(value);
  if (t === 'bigint') throw new TypeError('Do not know how to serialize a BigInt');
  return undefined;
}

function* generateJsonUtf8Chunks(rootValue) {
  let pending = '';

  const flush = function* (force = false) {
    while (pending.length >= STREAM_CHUNK_CHARS || (force && pending.length > 0)) {
      if (force && pending.length < STREAM_CHUNK_CHARS) {
        const buf = Buffer.from(pending, 'utf8');
        pending = '';
        yield buf;
        break;
      }
      let cut = Math.min(pending.length, STREAM_CHUNK_CHARS);
      if (cut < pending.length) {
        const lastCode = pending.charCodeAt(cut - 1);
        if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
          cut -= 1;
          if (cut === 0) {
            cut = Math.min(pending.length, 2);
          }
        }
      }
      const slice = pending.slice(0, cut);
      pending = pending.slice(cut);
      if (slice.length > 0) {
        yield Buffer.from(slice, 'utf8');
      }
    }
  };

  const emitText = function* (txt) {
    pending += txt;
    if (pending.length >= STREAM_CHUNK_CHARS) {
      yield* flush(false);
    }
  };

  const active = new Set();

  const walk = function* (rawVal, key, skipToJson = false) {
    let val = rawVal;
    if (!skipToJson && val !== null && (typeof val === 'object' || typeof val === 'function')) {
      const toJson = val.toJSON;
      if (typeof toJson === 'function') {
        val = toJson.call(val, String(key));
      }
    }
    val = unboxPrimitive(val);

    if (val === null || typeof val !== 'object') {
      const scalar = serializeScalarJson(val);
      yield* emitText(scalar === undefined ? 'null' : scalar);
      return;
    }

    if (active.has(val)) {
      throw new TypeError('Converting circular structure to JSON');
    }
    active.add(val);
    try {
      if (Array.isArray(val)) {
        yield* emitText('[');
        for (let i = 0; i < val.length; i += 1) {
          if (i > 0) yield* emitText(',');
          yield* walk(val[i], String(i), false);
        }
        yield* emitText(']');
      } else {
        yield* emitText('{');
        let first = true;
        for (const propKey of Object.keys(val)) {
          let propVal = val[propKey];
          if (propVal !== null && (typeof propVal === 'object' || typeof propVal === 'function')) {
            const toJson = propVal.toJSON;
            if (typeof toJson === 'function') {
              propVal = toJson.call(propVal, propKey);
            }
          }
          propVal = unboxPrimitive(propVal);
          if (
            propVal === undefined ||
            typeof propVal === 'function' ||
            typeof propVal === 'symbol'
          ) {
            continue;
          }
          if (!first) yield* emitText(',');
          first = false;
          yield* emitText(escapeJsonString(propKey));
          yield* emitText(':');
          if (propVal === null || typeof propVal !== 'object') {
            const scalar = serializeScalarJson(propVal);
            yield* emitText(scalar === undefined ? 'null' : scalar);
          } else {
            yield* walk(propVal, propKey, true);
          }
        }
        yield* emitText('}');
      }
    } finally {
      active.delete(val);
    }
  };

  let preparedRoot = rootValue;
  if (preparedRoot !== null && (typeof preparedRoot === 'object' || typeof preparedRoot === 'function')) {
    const toJson = preparedRoot.toJSON;
    if (typeof toJson === 'function') {
      preparedRoot = toJson.call(preparedRoot, '');
    }
  }
  preparedRoot = unboxPrimitive(preparedRoot);
  if (
    preparedRoot === undefined ||
    typeof preparedRoot === 'function' ||
    typeof preparedRoot === 'symbol'
  ) {
    throw new TypeError('Root value is not JSON-serializable.');
  }

  yield* walk(preparedRoot, '', true);
  yield* flush(true);
}

function jsonUtf8ByteLength(value) {
  let total = 0;
  for (const chunk of generateJsonUtf8Chunks(value)) {
    total += chunk.length;
  }
  return total;
}

/**
 * Incremental snapshot byte-budget tracker (measures serialized UTF-8 JSON bytes,
 * NOT actual Node.js V8 heap / RSS memory consumption which can be several times higher).
 */
class SnapshotSizeTracker {
  constructor(limitBytes) {
    this.limitBytes = limitBytes;
    this.estimatedBytes = 0;
  }

  reserveBytes(bytes, label) {
    if (!Number.isFinite(bytes) || bytes < 0) return;
    if (this.estimatedBytes + bytes > this.limitBytes) {
      throw new SnapshotError(
        'SNAPSHOT_SIZE_EXCEEDED',
        `Incremental snapshot JSON budget exceeded at "${label}": ${this.estimatedBytes + bytes} > ${this.limitBytes} bytes (serialized JSON limit, distinct from V8 heap usage).`
      );
    }
    this.estimatedBytes += bytes;
  }

  reserveSerialized(value, label) {
    const len = jsonUtf8ByteLength(value);
    this.reserveBytes(len + 64, label);
    return len;
  }
}

/**
 * Deterministic streaming RFC 8259 JSON syntax validator.
 * Checks full JSON grammar across arbitrary UTF-8 chunk boundaries without
 * building an AST in memory. Requires root to be an object (`{...}`).
 */
function createStreamingJsonObjectValidator() {
  const stack = []; // 'obj_expect_key_or_end' | 'obj_expect_colon' | 'obj_expect_val' | 'obj_expect_comma_or_end' | 'arr_expect_val_or_end' | 'arr_expect_comma_or_end'
  let rootDone = false;
  let rootStarted = false;
  let mode = 'value'; // 'value' | 'string' | 'number' | 'literal'
  let strEsc = false;
  let strUnicodeLeft = 0;
  let numState = ''; // 'sign' | 'zero' | 'int' | 'dot' | 'frac' | 'exp_sign' | 'exp_digits'
  let literalTarget = '';
  let literalIdx = 0;
  let isKeyString = false;

  const isWs = (b) => b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d;
  const isHex = (b) =>
    (b >= 0x30 && b <= 0x39) || (b >= 0x41 && b <= 0x46) || (b >= 0x61 && b <= 0x66);
  const isDigit = (b) => b >= 0x30 && b <= 0x39;

  const completeValue = () => {
    if (stack.length === 0) {
      rootDone = true;
      return;
    }
    const top = stack[stack.length - 1];
    if (top === 'obj_expect_val') {
      stack[stack.length - 1] = 'obj_expect_comma_or_end';
    } else if (top === 'arr_expect_val_or_end') {
      stack[stack.length - 1] = 'arr_expect_comma_or_end';
    } else {
      throw new SnapshotError('ARCHIVE_JSON_INVALID', `Unexpected JSON value in state ${top}.`);
    }
  };

  const feedByte = (b) => {
    if (mode === 'string') {
      if (strUnicodeLeft > 0) {
        if (!isHex(b)) throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Invalid \\uXXXX escape.');
        strUnicodeLeft -= 1;
        return;
      }
      if (strEsc) {
        strEsc = false;
        if (
          b === 0x22 ||
          b === 0x5c ||
          b === 0x2f ||
          b === 0x62 ||
          b === 0x66 ||
          b === 0x6e ||
          b === 0x72 ||
          b === 0x74
        ) {
          return;
        }
        if (b === 0x75) {
          strUnicodeLeft = 4;
          return;
        }
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Invalid JSON string escape.');
      }
      if (b === 0x5c) {
        strEsc = true;
        return;
      }
      if (b === 0x22) {
        mode = 'value';
        if (isKeyString) {
          isKeyString = false;
          stack[stack.length - 1] = 'obj_expect_colon';
        } else {
          completeValue();
        }
        return;
      }
      if (b < 0x20) {
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Unescaped control character in JSON string.');
      }
      return;
    }

    if (mode === 'literal') {
      if (b !== literalTarget.charCodeAt(literalIdx)) {
        throw new SnapshotError('ARCHIVE_JSON_INVALID', `Invalid JSON literal (${literalTarget}).`);
      }
      literalIdx += 1;
      if (literalIdx === literalTarget.length) {
        mode = 'value';
        completeValue();
      }
      return;
    }

    if (mode === 'number') {
      if (numState === 'sign') {
        if (b === 0x30) {
          numState = 'zero';
          return;
        }
        if (b >= 0x31 && b <= 0x39) {
          numState = 'int';
          return;
        }
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Invalid JSON number after "-".');
      }
      if (numState === 'zero') {
        if (b === 0x2e) {
          numState = 'dot';
          return;
        }
        if (b === 0x65 || b === 0x45) {
          numState = 'exp_sign';
          return;
        }
        if (isDigit(b)) throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Leading zero in JSON number.');
      } else if (numState === 'int') {
        if (isDigit(b)) return;
        if (b === 0x2e) {
          numState = 'dot';
          return;
        }
        if (b === 0x65 || b === 0x45) {
          numState = 'exp_sign';
          return;
        }
      } else if (numState === 'dot') {
        if (isDigit(b)) {
          numState = 'frac';
          return;
        }
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Invalid JSON decimal point.');
      } else if (numState === 'frac') {
        if (isDigit(b)) return;
        if (b === 0x65 || b === 0x45) {
          numState = 'exp_sign';
          return;
        }
      } else if (numState === 'exp_sign') {
        if (b === 0x2b || b === 0x2d || isDigit(b)) {
          numState = b === 0x2b || b === 0x2d ? 'exp_need' : 'exp_digits';
          return;
        }
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Invalid JSON exponent.');
      } else if (numState === 'exp_need') {
        if (isDigit(b)) {
          numState = 'exp_digits';
          return;
        }
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Missing JSON exponent digits.');
      } else if (numState === 'exp_digits') {
        if (isDigit(b)) return;
      }

      mode = 'value';
      completeValue();
      // fall through to process byte `b` in value mode
    }

    if (isWs(b)) return;

    if (rootDone) {
      throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Trailing data after JSON root object.');
    }

    if (!rootStarted) {
      if (b !== 0x7b) {
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Snapshot root must be a JSON object.');
      }
      rootStarted = true;
      stack.push('obj_expect_key_or_end');
      return;
    }

    const top = stack[stack.length - 1];
    if (top === 'obj_expect_key_or_end') {
      if (b === 0x7d) {
        stack.pop();
        completeValue();
        return;
      }
      if (b === 0x22) {
        mode = 'string';
        isKeyString = true;
        return;
      }
      throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Expected JSON object key or "}".');
    }

    if (top === 'obj_expect_colon') {
      if (b === 0x3a) {
        stack[stack.length - 1] = 'obj_expect_val';
        return;
      }
      throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Expected ":" after JSON object key.');
    }

    if (top === 'obj_expect_comma_or_end') {
      if (b === 0x2c) {
        stack[stack.length - 1] = 'obj_expect_key_only';
        return;
      }
      if (b === 0x7d) {
        stack.pop();
        completeValue();
        return;
      }
      throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Expected "," or "}" in JSON object.');
    }

    if (top === 'obj_expect_key_only') {
      if (b === 0x22) {
        mode = 'string';
        isKeyString = true;
        return;
      }
      throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Expected JSON object key after ",".');
    }

    if (top === 'arr_expect_comma_or_end') {
      if (b === 0x2c) {
        stack[stack.length - 1] = 'arr_expect_val_only';
        return;
      }
      if (b === 0x5d) {
        stack.pop();
        completeValue();
        return;
      }
      throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Expected "," or "]" in JSON array.');
    }

    if (top === 'arr_expect_val_or_end' && b === 0x5d) {
      stack.pop();
      completeValue();
      return;
    }

    if (top === 'arr_expect_val_only') {
      stack[stack.length - 1] = 'arr_expect_val_or_end';
    }

    // Parse value token
    if (b === 0x7b) {
      if (stack.length >= 512) {
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'JSON nesting depth exceeds validator limit.');
      }
      stack.push('obj_expect_key_or_end');
      return;
    }
    if (b === 0x5b) {
      if (stack.length >= 512) {
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'JSON nesting depth exceeds validator limit.');
      }
      stack.push('arr_expect_val_or_end');
      return;
    }
    if (b === 0x22) {
      mode = 'string';
      isKeyString = false;
      return;
    }
    if (b === 0x74) {
      mode = 'literal';
      literalTarget = 'true';
      literalIdx = 1;
      return;
    }
    if (b === 0x66) {
      mode = 'literal';
      literalTarget = 'false';
      literalIdx = 1;
      return;
    }
    if (b === 0x6e) {
      mode = 'literal';
      literalTarget = 'null';
      literalIdx = 1;
      return;
    }
    if (b === 0x2d) {
      mode = 'number';
      numState = 'sign';
      return;
    }
    if (b === 0x30) {
      mode = 'number';
      numState = 'zero';
      return;
    }
    if (b >= 0x31 && b <= 0x39) {
      mode = 'number';
      numState = 'int';
      return;
    }
    throw new SnapshotError('ARCHIVE_JSON_INVALID', `Unexpected JSON byte 0x${b.toString(16)}.`);
  };

  return {
    update(buf) {
      for (let i = 0; i < buf.length; i += 1) {
        feedByte(buf[i]);
      }
    },
    finalize() {
      if (!rootStarted || !rootDone || stack.length !== 0 || mode !== 'value') {
        throw new SnapshotError('ARCHIVE_JSON_INVALID', 'Truncated or incomplete JSON archive.');
      }
    }
  };
}

function buildArchiveHeader(salt, iv) {
  const header = Buffer.alloc(HEADER_BYTES);
  ARCHIVE_MAGIC.copy(header, 0);
  header.writeUInt8(ARCHIVE_CIPHER_AES_256_GCM, 8);
  header.writeUInt8(ARCHIVE_KDF_SCRYPT, 9);
  header.writeUInt8(ARCHIVE_COMP_GZIP, 10);
  header.writeUInt8(ARCHIVE_RESERVED, 11);
  header.writeUInt32BE(SCRYPT_N, 12);
  header.writeUInt32BE(SCRYPT_R, 16);
  header.writeUInt32BE(SCRYPT_P, 20);
  header.writeUInt32BE(SCRYPT_KEY_LEN, 24);
  salt.copy(header, 28);
  iv.copy(header, 28 + SALT_BYTES);
  return header;
}

function parseAndValidateArchiveHeader(header) {
  if (!Buffer.isBuffer(header) || header.length !== HEADER_BYTES) {
    throw new SnapshotError('ARCHIVE_HEADER_INVALID', 'Archive header length is invalid.');
  }
  if (!header.subarray(0, 8).equals(ARCHIVE_MAGIC)) {
    throw new SnapshotError('ARCHIVE_HEADER_INVALID', 'Invalid archive magic (expected VYORABK2).');
  }
  const cipherId = header.readUInt8(8);
  const kdfId = header.readUInt8(9);
  const compId = header.readUInt8(10);
  const reserved = header.readUInt8(11);
  const n = header.readUInt32BE(12);
  const r = header.readUInt32BE(16);
  const p = header.readUInt32BE(20);
  const keyLen = header.readUInt32BE(24);

  if (
    cipherId !== ARCHIVE_CIPHER_AES_256_GCM ||
    kdfId !== ARCHIVE_KDF_SCRYPT ||
    compId !== ARCHIVE_COMP_GZIP ||
    reserved !== ARCHIVE_RESERVED ||
    n !== SCRYPT_N ||
    r !== SCRYPT_R ||
    p !== SCRYPT_P ||
    keyLen !== SCRYPT_KEY_LEN
  ) {
    throw new SnapshotError(
      'ARCHIVE_HEADER_INVALID',
      'Unexpected cipher, KDF, compression, or scrypt parameters in archive header.'
    );
  }

  return {
    salt: header.subarray(28, 28 + SALT_BYTES),
    iv: header.subarray(28 + SALT_BYTES, HEADER_BYTES)
  };
}

/**
 * Encrypts `snapshot` as streaming UTF-8 JSON -> gzip -> AES-256-GCM into a private temporary file.
 * Cleans up all cryptographic buffers (`salt`, `iv`, `key`, `header`, `authTag`) in `finally`.
 */
async function encryptToTempFile(snapshot, passphraseBuf, tempPath) {
  let salt = null;
  let iv = null;
  let key = null;
  let header = null;
  let authTag = null;
  let outStream = null;
  let gzip = null;
  let cipher = null;

  try {
    salt = randomBytes(SALT_BYTES);
    iv = randomBytes(IV_BYTES);
    header = buildArchiveHeader(salt, iv);
    key = scryptSync(passphraseBuf, salt, SCRYPT_KEY_LEN, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
      maxmem: SCRYPT_MAXMEM
    });

    cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(header);
    gzip = createGzip({ level: 6 });

    outStream = createWriteStream(tempPath, {
      flags: 'wx',
      mode: 0o600
    });

    await new Promise((resolveOpen, rejectOpen) => {
      outStream.once('open', resolveOpen);
      outStream.once('error', rejectOpen);
    });

    await new Promise((resolveHdr, rejectHdr) => {
      outStream.write(header, (err) => (err ? rejectHdr(err) : resolveHdr()));
    });

    const pipePromise = pipeline(gzip, cipher, outStream, { end: false });
    pipePromise.catch(() => {});

    const sha256 = createHash('sha256');
    let uncompressedBytes = 0;

    for (const chunk of generateJsonUtf8Chunks(snapshot)) {
      uncompressedBytes += chunk.length;
      sha256.update(chunk);
      if (!gzip.write(chunk)) {
        await new Promise((resolveDrain, rejectDrain) => {
          const onError = (err) => {
            gzip.removeListener('drain', onDrain);
            rejectDrain(err);
          };
          const onDrain = () => {
            gzip.removeListener('error', onError);
            resolveDrain();
          };
          gzip.once('error', onError);
          gzip.once('drain', onDrain);
        });
      }
    }

    gzip.end();
    await pipePromise;

    authTag = cipher.getAuthTag();
    if (authTag.length !== AUTH_TAG_BYTES) {
      throw new SnapshotError('ENCRYPT_FAILED', 'Unexpected AES-GCM auth tag length.');
    }

    await new Promise((resolveEnd, rejectEnd) => {
      outStream.end(authTag, (err) => (err ? rejectEnd(err) : resolveEnd()));
    });

    const archiveStat = lstatSync(tempPath);
    return {
      snapshotSha256: sha256.digest('hex'),
      uncompressedBytes,
      archiveBytes: archiveStat.size
    };
  } catch (err) {
    try {
      gzip?.destroy();
    } catch {
      // ignore
    }
    try {
      cipher?.destroy();
    } catch {
      // ignore
    }
    if (outStream && !outStream.closed) {
      await new Promise((resolveClose) => {
        const timer = setTimeout(resolveClose, 250);
        outStream.once('close', () => {
          clearTimeout(timer);
          resolveClose();
        });
        try {
          outStream.destroy();
        } catch {
          clearTimeout(timer);
          resolveClose();
        }
      });
    }
    throw err;
  } finally {
    if (Buffer.isBuffer(salt)) salt.fill(0);
    if (Buffer.isBuffer(iv)) iv.fill(0);
    if (Buffer.isBuffer(key)) key.fill(0);
    if (Buffer.isBuffer(header)) header.fill(0);
    if (Buffer.isBuffer(authTag)) authTag.fill(0);
  }
}

/**
 * Independently verifies an encrypted `VYORABK2` archive on disk:
 * - Rejects symlinks and verifies archive size bounds.
 * - Strictly validates header magic/cipher/KDF/scrypt params BEFORE calling `scryptSync()`.
 * - Streams decryption with AAD + GCM auth tag verification.
 * - Enforces uncompressed byte cap against gzip bombs via `Transform`.
 * - Verifies strict UTF-8, full RFC 8259 JSON object syntax, and exact SHA-256 match.
 */
async function verifyEncryptedArchiveOnDisk({
  archivePath,
  passphraseBuf,
  expectedSha256,
  maxSnapshotBytes
}) {
  const st = lstatSync(archivePath);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new SnapshotError('VERIFY_INVALID_FILE', 'Encrypted archive is missing or is a symlink.');
  }
  const maxArchiveBytes = maxSnapshotBytes + HEADER_BYTES + AUTH_TAG_BYTES + 1024 * 1024;
  if (st.size < MIN_ARCHIVE_BYTES || st.size > maxArchiveBytes) {
    throw new SnapshotError(
      'VERIFY_SIZE_INVALID',
      `Encrypted archive size (${st.size} bytes) is outside valid bounds (${MIN_ARCHIVE_BYTES}..${maxArchiveBytes}).`
    );
  }

  let fd = null;
  let header = null;
  let authTag = null;
  let key = null;

  try {
    fd = openSync(archivePath, fsConstants.O_RDONLY);
    header = Buffer.alloc(HEADER_BYTES);
    const hdrRead = readSync(fd, header, 0, HEADER_BYTES, 0);
    if (hdrRead !== HEADER_BYTES) {
      throw new SnapshotError('VERIFY_HEADER_FAILED', 'Unable to read full archive header.');
    }

    const { salt, iv } = parseAndValidateArchiveHeader(header);

    authTag = Buffer.alloc(AUTH_TAG_BYTES);
    const tagRead = readSync(fd, authTag, 0, AUTH_TAG_BYTES, st.size - AUTH_TAG_BYTES);
    if (tagRead !== AUTH_TAG_BYTES) {
      throw new SnapshotError('VERIFY_TAG_FAILED', 'Unable to read archive auth tag.');
    }

    key = scryptSync(passphraseBuf, salt, SCRYPT_KEY_LEN, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
      maxmem: SCRYPT_MAXMEM
    });

    closeSync(fd);
    fd = null;

    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(header);
    decipher.setAuthTag(authTag);

    const gunzip = createGunzip();
    const sha256 = createHash('sha256');
    const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
    const jsonValidator = createStreamingJsonObjectValidator();
    let decompressedBytes = 0;

    const verifyStream = new Transform({
      transform(chunk, _encoding, callback) {
        try {
          decompressedBytes += chunk.length;
          if (decompressedBytes > maxSnapshotBytes) {
            callback(
              new SnapshotError(
                'VERIFY_DECOMPRESSED_EXCEEDED',
                `Decompressed snapshot exceeded limit (${maxSnapshotBytes} bytes).`
              )
            );
            return;
          }
          utf8Decoder.decode(chunk, { stream: true });
          sha256.update(chunk);
          jsonValidator.update(chunk);
          callback(null, chunk);
        } catch (err) {
          callback(err);
        }
      },
      flush(callback) {
        try {
          utf8Decoder.decode(Buffer.alloc(0), { stream: false });
          jsonValidator.finalize();
          callback();
        } catch (err) {
          callback(err);
        }
      }
    });

    const ciphertextStart = HEADER_BYTES;
    const ciphertextEnd = st.size - AUTH_TAG_BYTES - 1;
    if (ciphertextEnd < ciphertextStart) {
      throw new SnapshotError('VERIFY_SIZE_INVALID', 'Encrypted archive has empty ciphertext payload.');
    }
    const readCiphertext = createReadStream(archivePath, {
      start: ciphertextStart,
      end: ciphertextEnd
    });

    // Drain verifyStream through a sink Writable / event loop
    verifyStream.resume();
    await pipeline(readCiphertext, decipher, gunzip, verifyStream);

    const actualSha256 = sha256.digest('hex');
    if (expectedSha256 && actualSha256 !== expectedSha256) {
      throw new SnapshotError(
        'VERIFY_HASH_MISMATCH',
        `Verified snapshot SHA-256 (${actualSha256}) does not match expected (${expectedSha256}).`
      );
    }

    return {
      decompressedBytes,
      verifiedSha256: actualSha256
    };
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore
      }
    }
    if (Buffer.isBuffer(header)) header.fill(0);
    if (Buffer.isBuffer(authTag)) authTag.fill(0);
    if (Buffer.isBuffer(key)) key.fill(0);
  }
}

/**
 * Atomic non-overwriting file publication using `linkSync` + `unlinkSync`.
 * Fails atomically with `EEXIST` if `finalPath` already exists (even if created concurrently).
 * Works across POSIX and Windows NTFS on the same filesystem.
 */
function publishFileExclusive(tempPath, finalPath) {
  try {
    linkSync(tempPath, finalPath);
  } catch (err) {
    if (err && err.code === 'EEXIST') {
      throw new SnapshotError(
        'DESTINATION_EXISTS',
        `Refusing to overwrite existing destination file: ${finalPath}`
      );
    }
    throw new SnapshotError(
      'PUBLISH_FAILED',
      `Failed to publish ${finalPath}: ${err?.message || err}`
    );
  }

  try {
    unlinkSync(tempPath);
  } catch (cleanupErr) {
    return { cleanupWarning: cleanupErr?.message || String(cleanupErr) };
  }
  return { cleanupWarning: null };
}

/**
 * Writes optional JSON sidecar report using `wx` temp file + exclusive hard-link publication.
 * Never touches or deletes an already-published encrypted archive if report writing fails.
 */
function publishReportExclusive(reportObj, outDir, baseFilename) {
  const reportName = `${baseFilename}.report.json`;
  const tempReportPath = join(
    outDir,
    `.tmp-${baseFilename}-${process.pid}-${randomBytes(6).toString('hex')}.report.json`
  );
  const finalReportPath = join(outDir, reportName);
  const jsonStr = `${JSON.stringify(reportObj, null, 2)}\n`;

  let fd = null;
  let published = false;
  try {
    fd = openSync(tempReportPath, fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_WRONLY, 0o600);
    const buf = Buffer.from(jsonStr, 'utf8');
    let offset = 0;
    while (offset < buf.length) {
      offset += writeSync(fd, buf, offset, buf.length - offset);
    }
    closeSync(fd);
    fd = null;

    const { cleanupWarning } = publishFileExclusive(tempReportPath, finalReportPath);
    published = true;
    return { reportPath: finalReportPath, cleanupWarning };
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore
      }
    }
    if (!published) {
      try {
        unlinkSync(tempReportPath);
      } catch {
        // ignore temp unlink error on failed publish
      }
    }
  }
}

/**
 * Validates and fetches all pages from `GET /api/admin/audit-logs`.
 * In `server.ts`, `audit_logs.id` is `TEXT PRIMARY KEY` (UUID string) and `pageSize <= 100`.
 * Aborts strictly on invalid IDs, duplicate IDs, premature empty page, total mismatch, or metadata drift.
 */
async function fetchPaginatedAuditLogs({
  approvedBaseOrigin,
  bearerToken,
  maxJsonBytes,
  timeoutMs,
  retries,
  tracker
}) {
  const pageSize = 100;
  let page = 1;
  let expectedTotal = null;
  const seenIds = new Set();
  const allLogs = [];
  let actors = [];
  let actions = [];
  let entities = [];

  while (true) {
    const path = `/api/admin/audit-logs?page=${page}&pageSize=${pageSize}`;
    const res = await fetchJsonStrict({
      approvedBaseOrigin,
      path,
      bearerToken,
      maxBytes: maxJsonBytes,
      timeoutMs,
      retries
    });

    const payload = res.data;
    if (!payload || !Array.isArray(payload.logs) || !Number.isInteger(payload.total) || payload.total < 0) {
      throw new SnapshotError(
        'AUDIT_PAGINATION_INVALID',
        `Malformed /api/admin/audit-logs response on page ${page}.`
      );
    }
    if (payload.page !== page || payload.pageSize !== pageSize) {
      throw new SnapshotError(
        'AUDIT_PAGINATION_INVALID',
        `Unexpected pagination metadata on page ${page}: page=${payload.page}, pageSize=${payload.pageSize}.`
      );
    }

    if (expectedTotal === null) {
      expectedTotal = payload.total;
      actors = Array.isArray(payload.actors) ? payload.actors : [];
      actions = Array.isArray(payload.actions) ? payload.actions : [];
      entities = Array.isArray(payload.entities) ? payload.entities : [];
      tracker.reserveSerialized({ actors, actions, entities, total: expectedTotal }, 'auditLogs.meta');
    } else if (payload.total !== expectedTotal) {
      throw new SnapshotError(
        'AUDIT_TOTAL_DRIFT',
        `Audit log total changed mid-export from ${expectedTotal} to ${payload.total}.`
      );
    }

    if (expectedTotal === 0) {
      if (payload.logs.length !== 0) {
        throw new SnapshotError('AUDIT_PAGINATION_INVALID', 'Audit logs returned entries when total=0.');
      }
      break;
    }

    if (payload.logs.length === 0) {
      throw new SnapshotError(
        'AUDIT_PREMATURE_EMPTY_PAGE',
        `Premature empty audit-log page ${page} (${allLogs.length}/${expectedTotal} fetched).`
      );
    }

    for (const entry of payload.logs) {
      if (!entry || typeof entry.id !== 'string' || !entry.id.trim()) {
        throw new SnapshotError(
          'AUDIT_INVALID_ID',
          `Audit log entry on page ${page} has missing or non-string ID.`
        );
      }
      const normalizedId = entry.id.trim();
      if (seenIds.has(normalizedId)) {
        throw new SnapshotError(
          'AUDIT_DUPLICATE_ID',
          `Duplicate audit log ID "${normalizedId}" detected on page ${page} (possible live concurrent insert shift across ORDER BY created_at DESC).`
        );
      }
      seenIds.add(normalizedId);
      tracker.reserveSerialized(entry, `auditLogs[${normalizedId}]`);
      allLogs.push(entry);
    }

    if (allLogs.length >= expectedTotal) {
      break;
    }
    page += 1;
  }

  if (allLogs.length !== expectedTotal) {
    throw new SnapshotError(
      'AUDIT_COUNT_MISMATCH',
      `Fetched ${allLogs.length} audit logs but API reported total=${expectedTotal}.`
    );
  }

  return {
    total: expectedTotal,
    fetchedCount: allLogs.length,
    actors,
    actions,
    entities,
    logs: allLogs
  };
}

function buildApiTimestampFilename() {
  const iso = new Date().toISOString().replace(/[:.]/g, '-');
  return `vyora-snapshot-${iso}-${randomBytes(4).toString('hex')}`;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireNonNegInt(value, context) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new SnapshotError(
      'UNEXPECTED_SHAPE',
      `${context} must be a non-negative safe integer (got ${value === null ? 'null' : typeof value}).`
    );
  }
  return value;
}

function requireArrayProp(obj, prop, endpointLabel) {
  if (!isPlainObject(obj)) {
    throw new SnapshotError('UNEXPECTED_SHAPE', `${endpointLabel} must return a JSON object.`);
  }
  if (!Array.isArray(obj[prop])) {
    throw new SnapshotError(
      'UNEXPECTED_SHAPE',
      `${endpointLabel} is missing required array property "${prop}".`
    );
  }
  return obj[prop];
}

function requireObjectProp(obj, prop, endpointLabel) {
  if (!isPlainObject(obj)) {
    throw new SnapshotError('UNEXPECTED_SHAPE', `${endpointLabel} must return a JSON object.`);
  }
  if (!isPlainObject(obj[prop])) {
    throw new SnapshotError(
      'UNEXPECTED_SHAPE',
      `${endpointLabel} is missing required object property "${prop}".`
    );
  }
  return obj[prop];
}

function validateEndpointResponseShape(key, data) {
  switch (key) {
    case 'health': {
      if (!isPlainObject(data) || typeof data.status !== 'string') {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/health missing string "status".');
      }
      const db = requireObjectProp(data, 'database', 'GET /api/health');
      if (typeof db.status !== 'string' || typeof db.provider !== 'string') {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/health database metadata invalid.');
      }
      requireNonNegInt(db.tableCount, 'GET /api/health database.tableCount');
      return;
    }
    case 'paymentsConfig': {
      if (
        !isPlainObject(data) ||
        typeof data.configured !== 'boolean' ||
        typeof data.mode !== 'string' ||
        typeof data.simulated !== 'boolean'
      ) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/payments/config returned invalid shape.');
      }
      return;
    }
    case 'publicProducts':
      if (!Array.isArray(data)) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'Expected GET /api/products to return a top-level JSON array.');
      }
      return;
    case 'categories':
      requireArrayProp(data, 'categories', 'GET /api/categories');
      return;
    case 'publicCoupons':
      requireArrayProp(data, 'coupons', 'GET /api/coupons');
      return;
    case 'publicHomeBanners':
      requireArrayProp(data, 'banners', 'GET /api/content/home-banners');
      return;
    case 'publicContentSettings':
      requireObjectProp(data, 'content', 'GET /api/content/settings');
      return;
    case 'publicBrandStory':
      if (!isPlainObject(data) || !('story' in data) || (data.story !== null && !isPlainObject(data.story))) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/content/brand-story must contain object or null "story".');
      }
      return;
    case 'publicReviews':
      requireArrayProp(data, 'reviews', 'GET /api/reviews');
      return;
    case 'adminSummary': {
      if (!isPlainObject(data)) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/admin/summary must return a JSON object.');
      }
      requireNonNegInt(data.customers, 'GET /api/admin/summary.customers');
      requireNonNegInt(data.products, 'GET /api/admin/summary.products');
      requireNonNegInt(data.orders, 'GET /api/admin/summary.orders');
      if (typeof data.revenue !== 'number' || !Number.isFinite(data.revenue) || data.revenue < 0) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/admin/summary.revenue must be a non-negative finite number.');
      }
      requireArrayProp(data, 'recentOrders', 'GET /api/admin/summary');
      requireArrayProp(data, 'lowStock', 'GET /api/admin/summary');
      return;
    }
    case 'adminOverview': {
      const stats = requireObjectProp(data, 'stats', 'GET /api/admin/overview');
      if (typeof stats.revenue !== 'number' || !Number.isFinite(stats.revenue) || stats.revenue < 0) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/admin/overview stats.revenue invalid.');
      }
      requireNonNegInt(stats.orders, 'GET /api/admin/overview stats.orders');
      requireNonNegInt(stats.customers, 'GET /api/admin/overview stats.customers');
      requireNonNegInt(stats.products, 'GET /api/admin/overview stats.products');
      requireNonNegInt(stats.lowStock, 'GET /api/admin/overview stats.lowStock');
      requireNonNegInt(stats.pending, 'GET /api/admin/overview stats.pending');
      requireArrayProp(data, 'monthlySales', 'GET /api/admin/overview');
      requireArrayProp(data, 'categories', 'GET /api/admin/overview');
      requireArrayProp(data, 'customers', 'GET /api/admin/overview');
      return;
    }
    case 'adminAnalytics': {
      const kpis = requireObjectProp(data, 'kpis', 'GET /api/admin/analytics');
      requireNonNegInt(kpis.totalOrders, 'GET /api/admin/analytics kpis.totalOrders');
      requireNonNegInt(kpis.totalCustomers, 'GET /api/admin/analytics kpis.totalCustomers');
      requireNonNegInt(kpis.totalProducts, 'GET /api/admin/analytics kpis.totalProducts');
      requireObjectProp(data, 'comparison', 'GET /api/admin/analytics');
      requireArrayProp(data, 'revenueSeries', 'GET /api/admin/analytics');
      requireArrayProp(data, 'customerSeries', 'GET /api/admin/analytics');
      requireArrayProp(data, 'categorySales', 'GET /api/admin/analytics');
      requireArrayProp(data, 'bestSellers', 'GET /api/admin/analytics');
      return;
    }
    case 'adminProducts':
      requireArrayProp(data, 'products', 'GET /api/admin/products');
      return;
    case 'adminInventory':
      requireObjectProp(data, 'summary', 'GET /api/admin/inventory');
      requireArrayProp(data, 'products', 'GET /api/admin/inventory');
      requireArrayProp(data, 'logs', 'GET /api/admin/inventory');
      return;
    case 'adminInventoryLogs':
      requireArrayProp(data, 'logs', 'GET /api/admin/inventory/logs');
      return;
    case 'orders':
      requireArrayProp(data, 'orders', 'GET /api/orders');
      return;
    case 'adminCancellationRequests':
      requireArrayProp(data, 'requests', 'GET /api/admin/cancellation-requests');
      return;
    case 'adminShipments':
      requireArrayProp(data, 'shipments', 'GET /api/admin/shipments');
      requireObjectProp(data, 'stats', 'GET /api/admin/shipments');
      return;
    case 'adminReturns':
      requireArrayProp(data, 'returns', 'GET /api/admin/returns');
      requireObjectProp(data, 'stats', 'GET /api/admin/returns');
      return;
    case 'adminRefunds':
      requireArrayProp(data, 'refunds', 'GET /api/admin/refunds');
      requireArrayProp(data, 'refundableOrders', 'GET /api/admin/refunds');
      requireObjectProp(data, 'stats', 'GET /api/admin/refunds');
      if (typeof data.razorpayConfigured !== 'boolean') {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/admin/refunds missing boolean "razorpayConfigured".');
      }
      return;
    case 'adminCustomers': {
      requireArrayProp(data, 'customers', 'GET /api/admin/customers');
      const stats = requireObjectProp(data, 'stats', 'GET /api/admin/customers');
      requireNonNegInt(stats.totalCustomers, 'GET /api/admin/customers stats.totalCustomers');
      return;
    }
    case 'adminCoupons':
      requireArrayProp(data, 'coupons', 'GET /api/admin/coupons');
      requireObjectProp(data, 'stats', 'GET /api/admin/coupons');
      requireArrayProp(data, 'usages', 'GET /api/admin/coupons');
      return;
    case 'adminReviews':
      requireArrayProp(data, 'reviews', 'GET /api/admin/reviews');
      requireObjectProp(data, 'stats', 'GET /api/admin/reviews');
      requireArrayProp(data, 'productSummaries', 'GET /api/admin/reviews');
      return;
    case 'adminContactInquiries':
      requireArrayProp(data, 'inquiries', 'GET /api/admin/contact-inquiries');
      return;
    case 'adminStaff':
      requireArrayProp(data, 'staff', 'GET /api/admin/staff');
      requireArrayProp(data, 'roles', 'GET /api/admin/staff');
      requireArrayProp(data, 'permissions', 'GET /api/admin/staff');
      requireObjectProp(data, 'rolePermissions', 'GET /api/admin/staff');
      return;
    case 'adminContentSettings':
      requireObjectProp(data, 'draft', 'GET /api/admin/content/settings');
      if (!('published' in data) || (data.published !== null && !isPlainObject(data.published))) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/admin/content/settings "published" must be object or null.');
      }
      return;
    case 'adminContentHomeBanners':
      requireArrayProp(data, 'banners', 'GET /api/admin/content/home-banners');
      return;
    case 'adminContentBrandStory':
      requireObjectProp(data, 'draft', 'GET /api/admin/content/brand-story');
      if (!('published' in data) || (data.published !== null && !isPlainObject(data.published))) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/admin/content/brand-story "published" must be object or null.');
      }
      return;
    case 'adminContentPublications':
      requireArrayProp(data, 'history', 'GET /api/admin/content/publications');
      requireArrayProp(data, 'schedules', 'GET /api/admin/content/publications');
      return;
    case 'adminSettings':
      if (!isPlainObject(data) || !Number.isInteger(data.lowStockThreshold) || typeof data.storeName !== 'string') {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/admin/settings missing required settings fields.');
      }
      return;
    case 'adminLoyalty':
      requireArrayProp(data, 'customers', 'GET /api/admin/loyalty');
      requireArrayProp(data, 'ledger', 'GET /api/admin/loyalty');
      return;
    case 'adminInsights':
      requireObjectProp(data, 'insights', 'GET /api/admin/insights');
      requireArrayProp(data, 'snapshots', 'GET /api/admin/insights');
      return;
    case 'adminCampaignPerformance':
      requireArrayProp(data, 'campaigns', 'GET /api/admin/campaign-performance');
      requireObjectProp(data, 'summary', 'GET /api/admin/campaign-performance');
      return;
    case 'adminNotificationPreferences':
      requireObjectProp(data, 'preferences', 'GET /api/admin/notification-preferences');
      return;
    case 'adminNotificationSettings':
      requireObjectProp(data, 'settings', 'GET /api/admin/notification-settings');
      requireObjectProp(data, 'providers', 'GET /api/admin/notification-settings');
      return;
    case 'adminNotificationDeliveries':
      requireArrayProp(data, 'deliveries', 'GET /api/admin/notification-deliveries');
      return;
    case 'adminMedia':
      requireArrayProp(data, 'assets', 'GET /api/admin/media');
      return;
    default:
      throw new SnapshotError('UNEXPECTED_SHAPE', `No response validator registered for endpoint key "${key}".`);
  }
}

function validateCustomerDetailShape(customerId, detail) {
  const customer = requireObjectProp(detail, 'customer', `GET /api/admin/customers/${customerId}`);
  if (typeof customer.id !== 'string' || customer.id !== customerId) {
    throw new SnapshotError(
      'UNEXPECTED_SHAPE',
      `Customer detail for "${customerId}" returned mismatched customer.id (${String(customer.id)}).`
    );
  }
  requireArrayProp(detail, 'orders', `GET /api/admin/customers/${customerId}`);
  requireObjectProp(detail, 'insights', `GET /api/admin/customers/${customerId}`);
}

function buildObservedCounts({ endpoints, customerList, customerDetails, auditLogs, mediaAssets, mediaBlobs }) {
  return {
    productsAdmin: requireArrayProp(endpoints.adminProducts, 'products', 'GET /api/admin/products').length,
    productsPublicActive: Array.isArray(endpoints.publicProducts)
      ? endpoints.publicProducts.length
      : (() => {
          throw new SnapshotError('UNEXPECTED_SHAPE', 'GET /api/products is not an array.');
        })(),
    categories: requireArrayProp(endpoints.categories, 'categories', 'GET /api/categories').length,
    ordersApiObserved: requireArrayProp(endpoints.orders, 'orders', 'GET /api/orders').length,
    shipmentsApiObserved: requireArrayProp(endpoints.adminShipments, 'shipments', 'GET /api/admin/shipments').length,
    customersApiObserved: customerList.length,
    customerDetailsFetched: customerDetails.length,
    staff: requireArrayProp(endpoints.adminStaff, 'staff', 'GET /api/admin/staff').length,
    coupons: requireArrayProp(endpoints.adminCoupons, 'coupons', 'GET /api/admin/coupons').length,
    returns: requireArrayProp(endpoints.adminReturns, 'returns', 'GET /api/admin/returns').length,
    refunds: requireArrayProp(endpoints.adminRefunds, 'refunds', 'GET /api/admin/refunds').length,
    auditLogs: requireNonNegInt(auditLogs.fetchedCount, 'auditLogs.fetchedCount'),
    mediaAssets: mediaAssets.length,
    mediaBlobsDownloaded: mediaBlobs.length,
    summaryProducts: requireNonNegInt(endpoints.adminSummary.products, 'adminSummary.products'),
    summaryOrders: requireNonNegInt(endpoints.adminSummary.orders, 'adminSummary.orders'),
    summaryCustomers: requireNonNegInt(endpoints.adminSummary.customers, 'adminSummary.customers'),
    overviewProducts: requireNonNegInt(endpoints.adminOverview.stats.products, 'adminOverview.stats.products'),
    overviewOrders: requireNonNegInt(endpoints.adminOverview.stats.orders, 'adminOverview.stats.orders'),
    overviewCustomers: requireNonNegInt(endpoints.adminOverview.stats.customers, 'adminOverview.stats.customers'),
    analyticsProducts: requireNonNegInt(endpoints.adminAnalytics.kpis.totalProducts, 'adminAnalytics.kpis.totalProducts'),
    analyticsOrders: requireNonNegInt(endpoints.adminAnalytics.kpis.totalOrders, 'adminAnalytics.kpis.totalOrders'),
    analyticsCustomers: requireNonNegInt(endpoints.adminAnalytics.kpis.totalCustomers, 'adminAnalytics.kpis.totalCustomers')
  };
}

function evaluatePreflightAnomalies(observedCounts, { skipMedia }) {
  const zeroAnomalies = [];
  const inconsistencyAnomalies = [];

  if (observedCounts.productsAdmin === 0) {
    zeroAnomalies.push('Admin product catalog is empty (productsAdmin = 0).');
  }
  if (observedCounts.categories === 0) {
    zeroAnomalies.push('Categories table returned 0 records (categories = 0).');
  }
  if (observedCounts.ordersApiObserved === 0) {
    zeroAnomalies.push('Orders list is empty (ordersApiObserved = 0; fresh/ephemeral DB?).');
  }
  if (observedCounts.customersApiObserved === 0) {
    zeroAnomalies.push('Customers list is empty (customersApiObserved = 0; fresh/ephemeral DB?).');
  }
  if (observedCounts.staff === 0) {
    zeroAnomalies.push('Staff list returned 0 admin accounts (staff = 0).');
  }
  if (observedCounts.auditLogs === 0) {
    zeroAnomalies.push('Audit logs returned 0 entries (unexpected after Super Admin login).');
  }

  if (observedCounts.customerDetailsFetched !== observedCounts.customersApiObserved) {
    inconsistencyAnomalies.push(
      `Customer detail count (${observedCounts.customerDetailsFetched}) != customersApiObserved (${observedCounts.customersApiObserved}).`
    );
  }
  if (!skipMedia && observedCounts.mediaBlobsDownloaded !== observedCounts.mediaAssets) {
    inconsistencyAnomalies.push(
      `Downloaded media blobs (${observedCounts.mediaBlobsDownloaded}) != mediaAssets (${observedCounts.mediaAssets}).`
    );
  }
  if (observedCounts.productsPublicActive > observedCounts.productsAdmin) {
    inconsistencyAnomalies.push(
      `Public active products (${observedCounts.productsPublicActive}) exceeds admin products (${observedCounts.productsAdmin}).`
    );
  }
  if (observedCounts.shipmentsApiObserved !== observedCounts.ordersApiObserved) {
    inconsistencyAnomalies.push(
      `Shipments count (${observedCounts.shipmentsApiObserved}) != ordersApiObserved (${observedCounts.ordersApiObserved}).`
    );
  }
  if (
    observedCounts.summaryProducts !== observedCounts.productsAdmin ||
    observedCounts.overviewProducts !== observedCounts.productsAdmin ||
    observedCounts.analyticsProducts !== observedCounts.productsAdmin
  ) {
    inconsistencyAnomalies.push(
      `Product counts differ across endpoints: products=${observedCounts.productsAdmin}, summary=${observedCounts.summaryProducts}, overview=${observedCounts.overviewProducts}, analytics=${observedCounts.analyticsProducts}.`
    );
  }
  if (
    observedCounts.summaryOrders !== observedCounts.ordersApiObserved ||
    observedCounts.overviewOrders !== observedCounts.ordersApiObserved ||
    observedCounts.analyticsOrders !== observedCounts.ordersApiObserved
  ) {
    inconsistencyAnomalies.push(
      `Order counts differ across endpoints: orders=${observedCounts.ordersApiObserved}, summary=${observedCounts.summaryOrders}, overview=${observedCounts.overviewOrders}, analytics=${observedCounts.analyticsOrders}.`
    );
  }
  if (
    observedCounts.summaryCustomers !== observedCounts.customersApiObserved ||
    observedCounts.overviewCustomers !== observedCounts.customersApiObserved ||
    observedCounts.analyticsCustomers !== observedCounts.customersApiObserved
  ) {
    inconsistencyAnomalies.push(
      `Customer counts differ across endpoints: adminCustomers=${observedCounts.customersApiObserved}, summary=${observedCounts.summaryCustomers}, overview=${observedCounts.overviewCustomers}, analytics=${observedCounts.analyticsCustomers}.`
    );
  }

  return { zeroAnomalies, inconsistencyAnomalies };
}

async function runLiveCapture(config) {
  const approvedBaseOrigin = validateApprovedBaseUrl(config.apiUrl, config.allowHttpLocalhost);

  process.stdout.write('\n=== VYORA Phase 0A Logical API Snapshot ===\n');
  process.stdout.write(`Validated API Origin : ${approvedBaseOrigin}\n`);
  process.stdout.write(`Output Directory     : ${config.outDir}\n`);
  process.stdout.write(
    'Notice               : Login creates a temporary session row, updates last_login_at, and writes an audit_logs entry.\n'
  );
  process.stdout.write(
    'Scope                : Logical GET API snapshot ONLY (not a raw SQLite backup; see limitations).\n\n'
  );

  // Mandatory pre-credential API origin gate
  const originConfirm = await promptVisible(
    `Type exactly "CONFIRM API ORIGIN" to proceed with ${approvedBaseOrigin}: `
  );
  if (originConfirm !== 'CONFIRM API ORIGIN') {
    throw new SnapshotError('ORIGIN_CONFIRMATION_ABORTED', 'API origin confirmation failed.');
  }

  let identity = '';
  let password = '';
  let passphraseBuf = null;
  let sessionToken = '';
  let snapshot = null;
  let tempArchivePath = '';
  let publishedArchivePath = '';

  try {
    identity = (await promptVisible('Super Admin email or phone: ')).trim();
    if (!identity) {
      throw new SnapshotError('INVALID_IDENTITY', 'Super Admin identity cannot be empty.');
    }

    password = await promptHidden('Super Admin password (hidden): ');
    if (!password || password.length > 1024) {
      throw new SnapshotError(
        'INVALID_PASSWORD',
        'Super Admin password must be 1–1024 characters.'
      );
    }

    passphraseBuf = await promptConfirmedPassphraseBuffer();

    let loginResult;
    try {
      loginResult = await loginSuperAdmin({
        approvedBaseOrigin,
        identity,
        password,
        maxJsonBytes: config.maxJsonBytes,
        timeoutMs: config.timeoutMs
      });
    } finally {
      password = '';
    }

    sessionToken = loginResult.sessionToken;
    const tracker = new SnapshotSizeTracker(config.maxSnapshotBytes);

    // Verify caller identity and Super Admin role
    const meRes = await fetchJsonStrict({
      approvedBaseOrigin,
      path: '/api/auth/me',
      bearerToken: sessionToken,
      maxBytes: config.maxJsonBytes,
      timeoutMs: config.timeoutMs,
      retries: config.retries
    });
    const meUser = meRes.data?.user;
    if (!meUser || meUser.role !== 'admin' || meUser.staffRole !== 'super_admin') {
      throw new SnapshotError(
        'SUPER_ADMIN_REQUIRED',
        `Super Admin role required for full Phase 0A capture (got role=${meUser?.role}, staffRole=${meUser?.staffRole}).`
      );
    }
    tracker.reserveSerialized(meRes.data, 'auth.me');

    const getJsonEndpoints = [
      { key: 'health', path: '/api/health', auth: false },
      { key: 'paymentsConfig', path: '/api/payments/config', auth: false },
      { key: 'publicProducts', path: '/api/products', auth: false },
      { key: 'categories', path: '/api/categories', auth: false },
      { key: 'publicCoupons', path: '/api/coupons', auth: false },
      { key: 'publicHomeBanners', path: '/api/content/home-banners', auth: false },
      { key: 'publicContentSettings', path: '/api/content/settings', auth: false },
      { key: 'publicBrandStory', path: '/api/content/brand-story', auth: false },
      { key: 'publicReviews', path: '/api/reviews', auth: false },
      { key: 'adminSummary', path: '/api/admin/summary', auth: true },
      { key: 'adminOverview', path: '/api/admin/overview', auth: true },
      { key: 'adminAnalytics', path: '/api/admin/analytics?range=all&granularity=monthly', auth: true },
      { key: 'adminProducts', path: '/api/admin/products', auth: true },
      { key: 'adminInventory', path: '/api/admin/inventory', auth: true },
      { key: 'adminInventoryLogs', path: '/api/admin/inventory/logs?limit=500', auth: true },
      { key: 'orders', path: '/api/orders', auth: true },
      { key: 'adminCancellationRequests', path: '/api/admin/cancellation-requests', auth: true },
      { key: 'adminShipments', path: '/api/admin/shipments', auth: true },
      { key: 'adminReturns', path: '/api/admin/returns', auth: true },
      { key: 'adminRefunds', path: '/api/admin/refunds', auth: true },
      { key: 'adminCustomers', path: '/api/admin/customers', auth: true },
      { key: 'adminCoupons', path: '/api/admin/coupons', auth: true },
      { key: 'adminReviews', path: '/api/admin/reviews', auth: true },
      { key: 'adminContactInquiries', path: '/api/admin/contact-inquiries', auth: true },
      { key: 'adminStaff', path: '/api/admin/staff', auth: true },
      { key: 'adminContentSettings', path: '/api/admin/content/settings', auth: true },
      { key: 'adminContentHomeBanners', path: '/api/admin/content/home-banners', auth: true },
      { key: 'adminContentBrandStory', path: '/api/admin/content/brand-story', auth: true },
      { key: 'adminContentPublications', path: '/api/admin/content/publications', auth: true },
      { key: 'adminSettings', path: '/api/admin/settings', auth: true },
      { key: 'adminLoyalty', path: '/api/admin/loyalty', auth: true },
      { key: 'adminInsights', path: '/api/admin/insights', auth: true },
      { key: 'adminCampaignPerformance', path: '/api/admin/campaign-performance', auth: true },
      { key: 'adminNotificationPreferences', path: '/api/admin/notification-preferences', auth: true },
      { key: 'adminNotificationSettings', path: '/api/admin/notification-settings', auth: true },
      { key: 'adminNotificationDeliveries', path: '/api/admin/notification-deliveries?limit=200', auth: true },
      { key: 'adminMedia', path: '/api/admin/media', auth: true }
    ];

    const endpoints = { authMe: meRes.data };
    for (const ep of getJsonEndpoints) {
      const res = await fetchJsonStrict({
        approvedBaseOrigin,
        path: ep.path,
        bearerToken: ep.auth ? sessionToken : '',
        maxBytes: config.maxJsonBytes,
        timeoutMs: config.timeoutMs,
        retries: config.retries
      });
      validateEndpointResponseShape(ep.key, res.data);
      tracker.reserveSerialized(res.data, `endpoints.${ep.key}`);
      endpoints[ep.key] = res.data;
    }

    // Fetch per-customer detail payloads (`addresses`, `orders`, `insights`)
    const customerList = requireArrayProp(
      endpoints.adminCustomers,
      'customers',
      'GET /api/admin/customers'
    );
    const customerDetails = [];
    for (const c of customerList) {
      if (!c || typeof c.id !== 'string' || !c.id.trim()) {
        throw new SnapshotError('UNEXPECTED_SHAPE', 'Customer entry missing string id.');
      }
      const detailRes = await fetchJsonStrict({
        approvedBaseOrigin,
        path: `/api/admin/customers/${encodeURIComponent(c.id)}`,
        bearerToken: sessionToken,
        maxBytes: config.maxJsonBytes,
        timeoutMs: config.timeoutMs,
        retries: config.retries
      });
      validateCustomerDetailShape(c.id, detailRes.data);
      tracker.reserveSerialized(detailRes.data, `customerDetails[${c.id}]`);
      customerDetails.push(detailRes.data);
    }

    // Fetch complete paginated audit logs
    const auditLogs = await fetchPaginatedAuditLogs({
      approvedBaseOrigin,
      bearerToken: sessionToken,
      maxJsonBytes: config.maxJsonBytes,
      timeoutMs: config.timeoutMs,
      retries: config.retries,
      tracker
    });

    // Fetch media binary blobs (unless --skip-media)
    const mediaAssets = requireArrayProp(
      endpoints.adminMedia,
      'assets',
      'GET /api/admin/media'
    );
    const mediaBlobs = [];
    if (!config.skipMedia) {
      for (const asset of mediaAssets) {
        if (!asset || typeof asset.id !== 'string' || !asset.id.trim()) {
          throw new SnapshotError('UNEXPECTED_SHAPE', 'Media asset entry missing string id.');
        }
        const mediaPath = `/api/media/${encodeURIComponent(asset.id)}`;
        const mediaRes = await fetchBinaryStrict({
          approvedBaseOrigin,
          path: mediaPath,
          bearerToken: sessionToken,
          maxBytes: config.maxMediaBytes,
          timeoutMs: config.timeoutMs,
          retries: config.retries
        });
        let b64 = '';
        let sha256 = '';
        let entry = null;
        try {
          sha256 = createHash('sha256').update(mediaRes.bytes).digest('hex');
          b64 = mediaRes.bytes.toString('base64');
          entry = {
            id: asset.id,
            filename: asset.filename || '',
            mimeType: mediaRes.contentType || asset.mimeType || 'application/octet-stream',
            sizeBytes: mediaRes.bytes.length,
            sha256,
            base64: b64
          };
        } finally {
          mediaRes.bytes.fill(0);
        }
        tracker.reserveSerialized(entry, `mediaBlobs[${asset.id}]`);
        mediaBlobs.push(entry);
      }
    }

    const observedCounts = buildObservedCounts({
      endpoints,
      customerList,
      customerDetails,
      auditLogs,
      mediaAssets,
      mediaBlobs
    });

    const metadata = {
      schemaVersion: 'vyora-api-snapshot-v1',
      scriptVersion: SCRIPT_VERSION,
      capturedAt: new Date().toISOString(),
      apiOrigin: approvedBaseOrigin,
      operatorIdentity: meUser.email || meUser.id,
      nodeVersion: process.versions.node,
      skipMedia: config.skipMedia,
      maxSnapshotBytes: config.maxSnapshotBytes,
      observedCounts,
      limitations: KNOWN_LIMITATIONS
    };
    tracker.reserveSerialized(metadata, 'metadata');

    snapshot = {
      metadata,
      endpoints,
      customerDetails,
      auditLogs,
      mediaBlobs
    };

    // Authoritative complete UTF-8 JSON size check BEFORE preflight confirmation or filesystem writes
    const completeSnapshotBytes = jsonUtf8ByteLength(snapshot);
    if (completeSnapshotBytes > config.maxSnapshotBytes) {
      throw new SnapshotError(
        'SNAPSHOT_SIZE_EXCEEDED',
        `Complete snapshot UTF-8 JSON size (${completeSnapshotBytes} bytes) exceeds --max-snapshot-bytes (${config.maxSnapshotBytes} bytes).`
      );
    }

    // Pre-flight database sanity prompt (operator compares ALL counts against expected live data)
    process.stdout.write('\n--- Preflight Observed Dataset Summary (NOT guaranteed full SQLite table counts) ---\n');
    process.stdout.write(`  Products (admin / public) : ${observedCounts.productsAdmin} / ${observedCounts.productsPublicActive}\n`);
    process.stdout.write(`  Categories / Coupons      : ${observedCounts.categories} / ${observedCounts.coupons}\n`);
    process.stdout.write(`  Orders / Shipments        : ${observedCounts.ordersApiObserved} / ${observedCounts.shipmentsApiObserved}\n`);
    process.stdout.write(`  Customers / Details       : ${observedCounts.customersApiObserved} / ${observedCounts.customerDetailsFetched}\n`);
    process.stdout.write(`  Returns / Refunds         : ${observedCounts.returns} / ${observedCounts.refunds}\n`);
    process.stdout.write(`  Staff / Audit Logs        : ${observedCounts.staff} / ${observedCounts.auditLogs}\n`);
    process.stdout.write(`  Media (metadata / blobs)  : ${observedCounts.mediaAssets} / ${observedCounts.mediaBlobsDownloaded}${config.skipMedia ? ' (--skip-media)' : ''}\n`);
    process.stdout.write(`  Cross-endpoint Products   : summary=${observedCounts.summaryProducts}, overview=${observedCounts.overviewProducts}, analytics=${observedCounts.analyticsProducts}\n`);
    process.stdout.write(`  Cross-endpoint Orders     : summary=${observedCounts.summaryOrders}, overview=${observedCounts.overviewOrders}, analytics=${observedCounts.analyticsOrders}\n`);
    process.stdout.write(`  Cross-endpoint Customers  : summary=${observedCounts.summaryCustomers}, overview=${observedCounts.overviewCustomers}, analytics=${observedCounts.analyticsCustomers}\n`);
    process.stdout.write(`  Serialized JSON size      : ${completeSnapshotBytes} / ${config.maxSnapshotBytes} bytes\n`);
    process.stdout.write('-----------------------------------------------------------------------------------\n');

    const { zeroAnomalies, inconsistencyAnomalies } = evaluatePreflightAnomalies(observedCounts, {
      skipMedia: config.skipMedia
    });

    if (zeroAnomalies.length > 0 || inconsistencyAnomalies.length > 0) {
      process.stdout.write('\nPREFLIGHT WARNINGS DETECTED:\n');
      for (const msg of zeroAnomalies) {
        process.stdout.write(`  [ZERO COUNT] ${msg}\n`);
      }
      for (const msg of inconsistencyAnomalies) {
        process.stdout.write(`  [INCONSISTENT] ${msg}\n`);
      }
      process.stdout.write('\n');
    }

    const expectedPhrase =
      zeroAnomalies.length > 0
        ? 'CONFIRM EMPTY'
        : inconsistencyAnomalies.length > 0
          ? 'CONFIRM INCONSISTENT'
          : 'CONFIRM';
    const confirmPrompt =
      zeroAnomalies.length > 0
        ? 'STOP CHECK: One or more critical database counts are zero (fresh/ephemeral DB or missing data?). Type "CONFIRM EMPTY" to write snapshot anyway: '
        : inconsistencyAnomalies.length > 0
          ? 'STOP CHECK: Observed counts are inconsistent across endpoints. Type "CONFIRM INCONSISTENT" to write snapshot anyway: '
          : 'Type "CONFIRM" if all observed counts match expected production data: ';
    const sanityInput = await promptVisible(confirmPrompt);
    if (sanityInput !== expectedPhrase) {
      throw new SnapshotError(
        'PREFLIGHT_ABORTED',
        `Preflight confirmation rejected (expected "${expectedPhrase}"). No directory or backup file created.`
      );
    }

    // Create private outDir ONLY after all confirmations & checks succeed
    ensurePrivateOutDirReady(config.outDir);

    const baseName = buildApiTimestampFilename();
    tempArchivePath = join(
      config.outDir,
      `.tmp-${baseName}-${process.pid}-${randomBytes(4).toString('hex')}.vyora.enc`
    );
    const finalArchivePath = join(config.outDir, `${baseName}.vyora.enc`);

    const encResult = await encryptToTempFile(snapshot, passphraseBuf, tempArchivePath);
    snapshot = null; // drop reference ASAP after streaming encryption

    const verResult = await verifyEncryptedArchiveOnDisk({
      archivePath: tempArchivePath,
      passphraseBuf,
      expectedSha256: encResult.snapshotSha256,
      maxSnapshotBytes: config.maxSnapshotBytes
    });

    if (verResult.decompressedBytes !== encResult.uncompressedBytes) {
      throw new SnapshotError(
        'VERIFY_SIZE_MISMATCH',
        `Decompressed byte count (${verResult.decompressedBytes}) != encrypted byte count (${encResult.uncompressedBytes}).`
      );
    }

    const { cleanupWarning } = publishFileExclusive(tempArchivePath, finalArchivePath);
    tempArchivePath = '';
    publishedArchivePath = finalArchivePath;

    process.stdout.write('\nEncrypted Archive Published:\n');
    process.stdout.write(`  Path                 : ${publishedArchivePath}\n`);
    process.stdout.write(`  Archive bytes        : ${encResult.archiveBytes}\n`);
    process.stdout.write(`  Uncompressed JSON    : ${encResult.uncompressedBytes} bytes\n`);
    process.stdout.write(`  Verified SHA-256     : ${verResult.verifiedSha256}\n`);
    if (cleanupWarning) {
      process.stderr.write(`Warning: temp archive unlink reported: ${cleanupWarning}\n`);
    }

    if (config.writeReport) {
      try {
        const report = {
          schemaVersion: 'vyora-api-snapshot-report-v1',
          archiveFilename: `${baseName}.vyora.enc`,
          archiveBytes: encResult.archiveBytes,
          uncompressedJsonBytes: encResult.uncompressedBytes,
          verifiedSnapshotSha256: verResult.verifiedSha256,
          format: 'VYORABK2 (scrypt N=32768,r=8,p=1 + gzip + AES-256-GCM)',
          metadata
        };
        const rep = publishReportExclusive(report, config.outDir, baseName);
        process.stdout.write(`  Report sidecar       : ${rep.reportPath}\n`);
        if (rep.cleanupWarning) {
          process.stderr.write(`Warning: report temp cleanup issue: ${rep.cleanupWarning}\n`);
        }
      } catch (reportErr) {
        // Never delete the already-published, verified encrypted archive!
        process.stderr.write(
          `Warning: optional report publication failed (encrypted archive remains intact at ${publishedArchivePath}): ${reportErr?.message || reportErr}\n`
        );
      }
    }
  } finally {
    password = '';
    snapshot = null;
    if (Buffer.isBuffer(passphraseBuf)) {
      passphraseBuf.fill(0);
      passphraseBuf = null;
    }
    if (tempArchivePath) {
      try {
        unlinkSync(tempArchivePath);
      } catch {
        // ignore
      }
    }
    if (sessionToken) {
      const tokenCopy = sessionToken;
      sessionToken = '';
      try {
        await fetchBounded({
          approvedBaseOrigin,
          path: '/api/auth/logout',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenCopy}`
          },
          body: '{}',
          maxBytes: 64 * 1024,
          timeoutMs: 5_000,
          retries: 0,
          allowRetry: false
        });
      } catch {
        // best-effort logout cleanup
      }
    }
  }
}

/**
 * Local synthetic-only `--self-test` suite.
 * Never opens network connections, never reads production files, and cleans up its temp directory.
 */
async function runSelfTest() {
  process.stdout.write('Running vyora-api-snapshot.mjs --self-test (synthetic data only)...\n');

  // 1. Origin validation checks
  assert.equal(
    validateApprovedBaseUrl('https://vyora-api-b2xc.onrender.com', false),
    APPROVED_PRODUCTION_ORIGIN
  );
  assert.throws(
    () => validateApprovedBaseUrl('https://evil.example.com', false),
    (e) => e instanceof SnapshotError && e.code === 'UNAPPROVED_ORIGIN'
  );
  assert.throws(
    () => validateApprovedBaseUrl('http://localhost:3000', false),
    (e) => e instanceof SnapshotError && e.code === 'UNAPPROVED_ORIGIN'
  );
  assert.equal(validateApprovedBaseUrl('http://127.0.0.1:3000', true), 'http://127.0.0.1:3000');
  assert.throws(
    () => validateApprovedBaseUrl('https://vyora-api-b2xc.onrender.com/api', false),
    (e) => e instanceof SnapshotError && e.code === 'UNAPPROVED_ORIGIN'
  );

  // 2. Streaming JSON UTF-8 serializer parity against JSON.stringify (incl. surrogate pair boundary)
  const boundaryPad = 'a'.repeat(STREAM_CHUNK_CHARS - 1);
  const sampleObj = {
    boundarySurrogate: `${boundaryPad}💎tail`,
    loneHigh: '\ud83d',
    negZero: -0,
    nonFinite: [Number.NaN, Number.POSITIVE_INFINITY, undefined],
    boxed: [new Number(42), new String('ok'), new Boolean(false)],
    customToJson: { toJSON: () => ({ nested: true, toJSON: () => ({ shouldNotRunTwice: true }) }) },
    sparse: (() => {
      const a = [];
      a[2] = 'x';
      return a;
    })(),
    omittedProp: undefined,
    fnProp: () => 1
  };
  const streamedBuf = Buffer.concat(Array.from(generateJsonUtf8Chunks(sampleObj)));
  assert.equal(streamedBuf.toString('utf8'), JSON.stringify(sampleObj));

  const circ = {};
  circ.self = circ;
  assert.throws(() => Array.from(generateJsonUtf8Chunks(circ)), TypeError);
  assert.throws(() => Array.from(generateJsonUtf8Chunks({ bad: 1n })), TypeError);

  // 3. Streaming RFC 8259 JSON object validator across 1-byte chunks
  const validator = createStreamingJsonObjectValidator();
  for (let i = 0; i < streamedBuf.length; i += 1) {
    validator.update(streamedBuf.subarray(i, i + 1));
  }
  validator.finalize();

  assert.throws(() => {
    const bad = createStreamingJsonObjectValidator();
    bad.update(Buffer.from('{"a":1,}', 'utf8'));
    bad.finalize();
  });

  // 4. Streaming HTTP byte limit enforcement with synthetic ReadableStream
  const overspecBody = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(new Uint8Array(600));
      ctrl.enqueue(new Uint8Array(600));
      ctrl.close();
    }
  });
  const syntheticResp = new Response(overspecBody, { status: 200 });
  await assert.rejects(
    () => readResponseBytesBounded(syntheticResp, 1000, new AbortController().signal, 'synthetic'),
    (e) => e instanceof SnapshotError && e.code === 'RESPONSE_TOO_LARGE'
  );

  // 5. SnapshotSizeTracker incremental budget
  const tracker = new SnapshotSizeTracker(100);
  tracker.reserveBytes(80, 'ok');
  assert.throws(
    () => tracker.reserveBytes(30, 'over'),
    (e) => e instanceof SnapshotError && e.code === 'SNAPSHOT_SIZE_EXCEEDED'
  );

  // 6. Encryption + Header Validation + Tamper + Exclusive Publish round-trip
  const testDir = mkdtempSync(join(realpathSync(tmpdir()), 'vyora-selftest-'));
  const syntheticPass = Buffer.from('Synthetic-Test-Passphrase-2026!', 'utf8');
  const wrongPass = Buffer.from('Wrong-Synthetic-Passphrase-2026!', 'utf8');
  try {
    ensurePrivateOutDirReady(testDir);
    const syntheticPayload = {
      metadata: { synthetic: true, note: 'Self-test only' },
      endpoints: { publicProducts: [{ id: 'syn-1', name: 'Synthetic Item 💎' }] },
      customerDetails: [],
      auditLogs: { total: 0, fetchedCount: 0, logs: [] },
      mediaBlobs: []
    };
    const tmpEnc = join(testDir, '.tmp-test.vyora.enc');
    const finalEnc = join(testDir, 'test.vyora.enc');
    const enc = await encryptToTempFile(syntheticPayload, syntheticPass, tmpEnc);
    const ver = await verifyEncryptedArchiveOnDisk({
      archivePath: tmpEnc,
      passphraseBuf: syntheticPass,
      expectedSha256: enc.snapshotSha256,
      maxSnapshotBytes: 1024 * 1024
    });
    assert.equal(ver.verifiedSha256, enc.snapshotSha256);
    assert.equal(ver.decompressedBytes, enc.uncompressedBytes);

    // Wrong passphrase must fail GCM verification
    await assert.rejects(() =>
      verifyEncryptedArchiveOnDisk({
        archivePath: tmpEnc,
        passphraseBuf: wrongPass,
        expectedSha256: enc.snapshotSha256,
        maxSnapshotBytes: 1024 * 1024
      })
    );

    // Exclusive publish succeeds first time and refuses overwrite second time
    publishFileExclusive(tmpEnc, finalEnc);
    const secondTmp = join(testDir, '.tmp-test-2.vyora.enc');
    await encryptToTempFile(syntheticPayload, syntheticPass, secondTmp);
    assert.throws(
      () => publishFileExclusive(secondTmp, finalEnc),
      (e) => e instanceof SnapshotError && e.code === 'DESTINATION_EXISTS'
    );
  } finally {
    syntheticPass.fill(0);
    wrongPass.fill(0);
    rmSync(testDir, { recursive: true, force: true });
  }

  process.stdout.write('PASS: All local synthetic --self-test checks passed.\n');
}

async function main() {
  assertNodeCompatibility();
  const config = parseArgs(process.argv.slice(2));
  if (config.help) {
    printHelp();
    return;
  }
  if (config.selfTest) {
    await runSelfTest();
    return;
  }
  await runLiveCapture(config);
}

main().catch((err) => {
  const code = err instanceof SnapshotError ? err.code : 'UNEXPECTED_ERROR';
  process.stderr.write(`[${code}] ${err?.message || err}\n`);
  process.exitCode = 1;
});
