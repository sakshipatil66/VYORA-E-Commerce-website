export type EmailProviderChoice = 'auto' | 'resend' | 'brevo' | 'smtp';
export type ActiveEmailProvider = 'test_capture' | 'resend' | 'brevo' | 'smtp' | 'none';

export interface ParsedEmailFrom {
  address: string;
  domain: string;
  headerValue: string;
  displayName?: string;
}

export interface EmailProviderResolutionInput {
  preference?: string;
  testDatabaseMode: boolean;
  emailCaptureUrl?: string;
  resendApiKey?: string;
  resendFrom?: string;
  brevoApiKey?: string;
  brevoFrom?: string;
  brevoCaptureUrl?: string;
  smtpConfigured: boolean;
  smtpIsLoopback?: boolean;
}

export interface ResendSendParams {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface ResendSendOutcome {
  ok: true;
  messageId: string;
}

export interface ResendErrorOutcome {
  ok: false;
  kind: 'transient' | 'permanent' | 'unconfirmed' | 'not_configured';
  message: string;
  retryAfterMs?: number;
  statusCode?: number;
}

export interface ResendVerifyResult {
  ok: boolean;
  configured: boolean;
  testingMode: boolean;
  verifiedDomainCount?: number;
  message: string;
}

const RESEND_EMAILS_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_RESEND_TIMEOUT_MS = 10_000;
const MAX_RETRY_AFTER_MS = 300_000;

export const RESEND_TESTING_SENDER_ADDRESS = 'onboarding@resend.dev';

/**
 * Strictly parses a sender header (bare email@domain or "Display Name <email@domain>")
 * while rejecting CRLF, null bytes, and malformed angle brackets.
 */
export function parseEmailFrom(rawValue: string): ParsedEmailFrom | null {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed || trimmed.length > 320 || /[\r\n\0]/.test(trimmed)) {
    return null;
  }
  const addressPattern = /^[^\s@<>",;:\\]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/;
  const bracketMatch = trimmed.match(/^(.*)<([^<>]+)>$/);
  if (!bracketMatch) {
    if (/[<>]/.test(trimmed)) return null;
    const addressMatch = trimmed.match(addressPattern);
    if (!addressMatch) return null;
    return {
      address: trimmed,
      domain: addressMatch[1].toLowerCase(),
      headerValue: `<${trimmed}>`,
    };
  }

  let displayPart = bracketMatch[1].trim();
  const address = bracketMatch[2].trim();
  const addressMatch = address.match(addressPattern);
  if (!addressMatch) return null;
  const domain = addressMatch[1].toLowerCase();
  if (/[<>\r\n\0]/.test(displayPart)) return null;
  if (displayPart.startsWith('"') && displayPart.endsWith('"') && displayPart.length >= 2) {
    displayPart = displayPart.slice(1, -1).replace(/\\(["\\])/g, '$1').trim();
  }
  if (/[\x00-\x1f\x7f]/.test(displayPart)) return null;
  if (!displayPart) {
    return { address, domain, headerValue: `<${address}>` };
  }
  const isAscii = /^[\x20-\x7E]+$/.test(displayPart);
  const formattedDisplay = isAscii
    ? `"${displayPart.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
    : `=?UTF-8?B?${Buffer.from(displayPart, 'utf8').toString('base64')}?=`;
  return {
    address,
    domain,
    headerValue: `${formattedDisplay} <${address}>`,
    displayName: displayPart,
  };
}

export function isResendTestingSender(rawFrom?: string | null): boolean {
  const parsed = parseEmailFrom(String(rawFrom || ''));
  if (!parsed) return false;
  return (
    parsed.address.toLowerCase() === RESEND_TESTING_SENDER_ADDRESS ||
    parsed.domain === 'resend.dev'
  );
}

export function isResendConfigValid(apiKey?: string | null, from?: string | null): boolean {
  const key = String(apiKey || '').trim();
  if (key.length < 8) return false;
  return parseEmailFrom(String(from || '')) !== null;
}

export function isBrevoConfigValid(apiKey?: string | null, from?: string | null): boolean {
  const key = String(apiKey || '').trim();
  if (key.length < 8) return false;
  return parseEmailFrom(String(from || '')) !== null;
}

export function normalizeEmailProviderPreference(raw?: string | null): EmailProviderChoice {
  const normalized = String(raw || '').trim().toLowerCase();
  if (normalized === 'resend' || normalized === 'brevo' || normalized === 'smtp') {
    return normalized;
  }
  return 'auto';
}

/**
 * Resolves which outbound email transport should handle delivery without
 * breaking existing Resend or SMTP setups or allowing live API calls in test mode.
 */
export function resolveActiveEmailProvider(input: EmailProviderResolutionInput): ActiveEmailProvider {
  const preference = normalizeEmailProviderPreference(input.preference);
  const hasCapture = Boolean(String(input.emailCaptureUrl || '').trim());
  const hasBrevoCapture = Boolean(String(input.brevoCaptureUrl || '').trim());
  const hasResend = isResendConfigValid(input.resendApiKey, input.resendFrom);
  const hasBrevo = isBrevoConfigValid(input.brevoApiKey, input.brevoFrom);
  const hasSmtp = Boolean(input.smtpConfigured);

  if (input.testDatabaseMode) {
    if (preference === 'brevo' && hasBrevoCapture && hasBrevo) return 'brevo';
    if (hasCapture) return 'test_capture';
    if (hasBrevoCapture && hasBrevo) return 'brevo';
    if (hasSmtp && input.smtpIsLoopback) return 'smtp';
    return 'none';
  }

  if (preference === 'smtp') {
    return hasSmtp ? 'smtp' : 'none';
  }
  if (preference === 'brevo') {
    return hasBrevo ? 'brevo' : 'none';
  }
  if (preference === 'resend') {
    return hasResend ? 'resend' : 'none';
  }
  // auto: prefer Resend HTTPS API when fully configured; then Brevo HTTPS API; otherwise preserve SMTP
  if (hasResend) return 'resend';
  if (hasBrevo) return 'brevo';
  if (hasSmtp) return 'smtp';
  return 'none';
}

const parseRetryAfterHeader = (rawHeader: string | null | undefined): number | undefined => {
  if (!rawHeader) return undefined;
  const trimmed = rawHeader.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(MAX_RETRY_AFTER_MS, seconds * 1000);
    }
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, parsedDate - Date.now()));
  }
  return undefined;
};

const isPreConnectNetworkError = (error: unknown): boolean => {
  if (!(error instanceof Error)) return false;
  const cause = (error as Error & { cause?: { code?: string }; code?: string }).cause;
  const code = String(cause?.code || (error as Error & { code?: string }).code || '');
  return ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH'].includes(code);
};

export function scrubResendSecret(message: string, apiKey?: string): string {
  let cleaned = message
    .replace(/\bre_[A-Za-z0-9_]{8,}\b/g, '[redacted]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]');
  const key = String(apiKey || '').trim();
  if (key.length >= 6) {
    cleaned = cleaned.replaceAll(key, '[redacted]');
  }
  return cleaned.slice(0, 400);
}

const extractResendErrorMessage = (rawBody: string): string => {
  if (!rawBody) return '';
  try {
    const parsed = JSON.parse(rawBody) as { message?: unknown; name?: unknown };
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim();
    }
  } catch {
    // Non-JSON response body
  }
  return rawBody.trim().slice(0, 240);
};

export function classifyResendHttpFailure(
  status: number,
  rawBody: string,
  testingMode: boolean,
  retryAfterMs?: number,
  apiKey?: string
): ResendErrorOutcome {
  const detail = scrubResendSecret(extractResendErrorMessage(rawBody), apiKey);
  if ([408, 425, 429, 503].includes(status)) {
    return {
      ok: false,
      kind: 'transient',
      statusCode: status,
      retryAfterMs,
      message: `Resend returned temporary HTTP ${status}${detail ? `: ${detail}` : '.'}`,
    };
  }
  if (status >= 500) {
    return {
      ok: false,
      kind: 'unconfirmed',
      statusCode: status,
      message: `Resend returned ambiguous HTTP ${status}; check Resend dashboard logs before retrying.`,
    };
  }
  if (
    status === 403 &&
    (testingMode || /only send testing emails|verify a domain|onboarding@resend\.dev/i.test(detail))
  ) {
    return {
      ok: false,
      kind: 'permanent',
      statusCode: status,
      message:
        'Resend testing sender (onboarding@resend.dev) can only deliver to the verified Resend account owner email. Verify a custom sending domain in Resend to email customers.',
    };
  }
  if (status === 401 || status === 403) {
    return {
      ok: false,
      kind: 'permanent',
      statusCode: status,
      message: `Resend rejected authorization (HTTP ${status})${detail ? `: ${detail}` : '.'}`,
    };
  }
  return {
    ok: false,
    kind: 'permanent',
    statusCode: status,
    message: `Resend rejected email request (HTTP ${status})${detail ? `: ${detail}` : '.'}`,
  };
}

/**
 * Sends a single multipart email (plain text + HTML) via the official Resend HTTPS API.
 * Enforces strict response validation and never fabricates synthetic message IDs.
 */
export async function sendViaResendApi(
  params: ResendSendParams
): Promise<ResendSendOutcome | ResendErrorOutcome> {
  const apiKey = String(params.apiKey || '').trim();
  const parsedFrom = parseEmailFrom(params.from);
  if (!apiKey || !parsedFrom) {
    return {
      ok: false,
      kind: 'not_configured',
      message: 'Resend is not fully configured. Set RESEND_API_KEY and a valid RESEND_FROM.',
    };
  }

  const cleanRecipient = String(params.to || '').trim();
  if (/[\r\n<>]/.test(cleanRecipient) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(cleanRecipient)) {
    return {
      ok: false,
      kind: 'not_configured',
      message: 'Email address contains invalid characters.',
    };
  }

  const safeSubject = String(params.subject || '').replace(/[\r\n]/g, ' ').trim();
  const safeIdempotencyKey = String(params.idempotencyKey || '')
    .replace(/[^A-Za-z0-9._:-]/g, '')
    .slice(0, 128);
  const testingMode = isResendTestingSender(parsedFrom.address);
  const timeoutMs =
    Number.isFinite(params.timeoutMs) && (params.timeoutMs as number) >= 500
      ? Math.min(20_000, params.timeoutMs as number)
      : DEFAULT_RESEND_TIMEOUT_MS;
  const fetchFn = params.fetchImpl ?? fetch;

  let response: Response;
  try {
    response = await fetchFn(RESEND_EMAILS_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(safeIdempotencyKey ? { 'Idempotency-Key': safeIdempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: parsedFrom.headerValue,
        to: [cleanRecipient],
        subject: safeSubject,
        text: params.text,
        html: params.html,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (isPreConnectNetworkError(error)) {
      return {
        ok: false,
        kind: 'transient',
        message: 'Resend API is temporarily unreachable.',
      };
    }
    return {
      ok: false,
      kind: 'unconfirmed',
      message: 'Resend acceptance is unconfirmed; check Resend dashboard logs before retrying.',
    };
  }

  const rawBody = await response.text().catch(() => '');
  if (!response.ok) {
    const retryAfterMs = parseRetryAfterHeader(response.headers.get('retry-after'));
    return classifyResendHttpFailure(response.status, rawBody, testingMode, retryAfterMs, apiKey);
  }

  try {
    const parsed = JSON.parse(rawBody) as { id?: unknown };
    const messageId = typeof parsed.id === 'string' ? parsed.id.trim() : '';
    if (!messageId) {
      return {
        ok: false,
        kind: 'unconfirmed',
        message: 'Resend returned HTTP 2xx without a message ID; check Resend dashboard logs before retrying.',
      };
    }
    return { ok: true, messageId };
  } catch {
    return {
      ok: false,
      kind: 'unconfirmed',
      message: 'Resend returned malformed JSON after HTTP 2xx; check Resend dashboard logs before retrying.',
    };
  }
}

/**
 * Verifies Resend API credentials without sending any email or requiring Full Access.
 * Uses a non-delivering POST /emails validation probe ({}) supported by Sending-only keys:
 * Resend validates authentication before payload schema, returning HTTP 422/400 for a valid key.
 */
export async function verifyResendApiKey(options: {
  apiKey?: string;
  from?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<ResendVerifyResult> {
  const apiKey = String(options.apiKey || '').trim();
  const parsedFrom = parseEmailFrom(String(options.from || ''));
  const testingMode = isResendTestingSender(options.from);

  if (!apiKey || !parsedFrom) {
    return {
      ok: false,
      configured: false,
      testingMode,
      message: 'Resend is not fully configured. Set RESEND_API_KEY and a valid RESEND_FROM.',
    };
  }

  const timeoutMs =
    Number.isFinite(options.timeoutMs) && (options.timeoutMs as number) >= 500
      ? Math.min(20_000, options.timeoutMs as number)
      : DEFAULT_RESEND_TIMEOUT_MS;
  const fetchFn = options.fetchImpl ?? fetch;

  try {
    const response = await fetchFn(RESEND_EMAILS_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const rawBody = await response.text().catch(() => '');
    let parsedErrorName = '';
    try {
      const parsed = JSON.parse(rawBody) as { name?: unknown };
      if (typeof parsed.name === 'string') parsedErrorName = parsed.name.trim().toLowerCase();
    } catch {
      // Non-JSON response body
    }

    const isRestrictedSendingKey =
      parsedErrorName === 'restricted_api_key' ||
      /restricted_api_key|restricted to only send emails|sending_access/i.test(rawBody);

    if (response.status === 422 || (response.status === 400 && /missing|required|validation_error/i.test(`${parsedErrorName} ${rawBody}`))) {
      return {
        ok: true,
        configured: true,
        testingMode,
        message: testingMode
          ? 'Resend API key verified (no email sent) in free testing mode (onboarding@resend.dev). Sends are limited to the verified Resend account owner email until a custom domain is verified.'
          : 'Resend API key verified (no email sent) with Sending access. Customer delivery requires a verified sending domain matching RESEND_FROM.',
      };
    }

    if ((response.status === 401 || response.status === 403) && isRestrictedSendingKey) {
      return {
        ok: true,
        configured: true,
        testingMode,
        message: testingMode
          ? 'Resend Sending-only API key verified (no email sent) in free testing mode (onboarding@resend.dev). Sends are limited to the verified Resend account owner email until a custom domain is verified.'
          : 'Resend Sending-only API key verified (no email sent). Domain listing is not required for sending; ensure RESEND_FROM matches a verified domain.',
      };
    }

    if (response.status === 401) {
      return {
        ok: false,
        configured: true,
        testingMode,
        message: 'Resend rejected the API key (HTTP 401). Check RESEND_API_KEY in server environment variables.',
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        configured: true,
        testingMode,
        message: 'Resend rate-limited the verification request (HTTP 429). Please retry shortly.',
      };
    }

    if (response.ok) {
      return {
        ok: false,
        configured: true,
        testingMode,
        message: 'Unexpected HTTP 2xx response during non-delivering Resend validation probe; check Resend dashboard logs.',
      };
    }

    const detail = scrubResendSecret(extractResendErrorMessage(rawBody), apiKey);
    return {
      ok: false,
      configured: true,
      testingMode,
      message: `Resend verification failed (HTTP ${response.status})${detail ? `: ${detail}` : '.'}`,
    };
  } catch (error) {
    const fallback = error instanceof Error ? scrubResendSecret(error.message, apiKey) : 'Network request failed';
    return {
      ok: false,
      configured: true,
      testingMode,
      message: `Could not reach Resend API: ${fallback}`,
    };
  }
}

export interface BrevoSendParams {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
  timeoutMs?: number;
  apiBaseUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface BrevoVerifyResult {
  ok: boolean;
  configured: boolean;
  message: string;
}

const DEFAULT_BREVO_API_BASE = 'https://api.brevo.com/v3';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const resolveBrevoEndpoint = (path: string, apiBaseUrl?: string): string => {
  const base = String(apiBaseUrl || DEFAULT_BREVO_API_BASE).trim().replace(/\/+$/, '');
  return `${base}${path}`;
};

export function scrubBrevoSecret(message: string, apiKey?: string): string {
  let cleaned = message
    .replace(/\bxkeysib-[A-Za-z0-9._-]{8,}\b/g, '[redacted]')
    .replace(/\bxsmtpsib-[A-Za-z0-9._-]{8,}\b/g, '[redacted]')
    .replace(/\b(api[-_]?key)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;'"&]+)/gi, '$1: [redacted]');
  const key = String(apiKey || '').trim();
  if (key.length >= 6) {
    cleaned = cleaned.replaceAll(key, '[redacted]');
  }
  return cleaned.slice(0, 400);
}

const extractBrevoErrorInfo = (rawBody: string): { code: string; message: string } => {
  if (!rawBody) return { code: '', message: '' };
  try {
    const parsed = JSON.parse(rawBody) as { code?: unknown; message?: unknown };
    return {
      code: typeof parsed.code === 'string' ? parsed.code.trim().toLowerCase() : '',
      message: typeof parsed.message === 'string' ? parsed.message.trim() : '',
    };
  } catch {
    return { code: '', message: rawBody.trim().slice(0, 240) };
  }
};

export function classifyBrevoHttpFailure(
  status: number,
  rawBody: string,
  retryAfterMs?: number,
  apiKey?: string
): ResendErrorOutcome {
  const info = extractBrevoErrorInfo(rawBody);
  const detail = scrubBrevoSecret(info.message, apiKey);
  if ([408, 425, 429, 503].includes(status)) {
    return {
      ok: false,
      kind: 'transient',
      statusCode: status,
      retryAfterMs,
      message: `Brevo returned temporary HTTP ${status}${detail ? `: ${detail}` : '.'}`,
    };
  }
  if (status >= 500) {
    return {
      ok: false,
      kind: 'unconfirmed',
      statusCode: status,
      message: `Brevo returned ambiguous HTTP ${status}; check Brevo transactional logs before retrying.`,
    };
  }
  if (status === 401 || status === 403) {
    const hint = /unrecognised ip|unauthorized ip|authorised ip|authorized ip/i.test(detail)
      ? ' Authorize the server outbound IP (or disable IP restriction) in Brevo Security -> Authorised IPs.'
      : /sender|domain|not verified|not valid/i.test(detail)
        ? ' Verify BREVO_FROM in Brevo -> Senders, Domains & Dedicated IPs.'
        : ' Check BREVO_API_KEY and sender verification in Brevo.';
    return {
      ok: false,
      kind: 'permanent',
      statusCode: status,
      message: `Brevo rejected authorization (HTTP ${status})${detail ? `: ${detail}` : '.'}${hint}`,
    };
  }
  if (status === 400 && info.code === 'duplicate_parameter') {
    return {
      ok: false,
      kind: 'permanent',
      statusCode: status,
      message: 'Brevo rejected duplicate request idempotencyKey; skipping retry to prevent duplicate email.',
    };
  }
  return {
    ok: false,
    kind: 'permanent',
    statusCode: status,
    message: `Brevo rejected email request (HTTP ${status})${detail ? `: ${detail}` : '.'}`,
  };
}

/**
 * Sends a single multipart email (plain text + HTML) via the official Brevo HTTPS API v3
 * (`POST https://api.brevo.com/v3/smtp/email` over port 443).
 * Uses Brevo's `api-key` header and passes `headers.idempotencyKey` in the JSON body for UUID keys.
 */
export async function sendViaBrevoApi(
  params: BrevoSendParams
): Promise<ResendSendOutcome | ResendErrorOutcome> {
  const apiKey = String(params.apiKey || '').trim();
  const parsedFrom = parseEmailFrom(params.from);
  if (!apiKey || !parsedFrom) {
    return {
      ok: false,
      kind: 'not_configured',
      message: 'Brevo is not fully configured. Set BREVO_API_KEY and a valid BREVO_FROM.',
    };
  }

  const cleanRecipient = String(params.to || '').trim();
  if (/[\r\n<>]/.test(cleanRecipient) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(cleanRecipient)) {
    return {
      ok: false,
      kind: 'not_configured',
      message: 'Email address contains invalid characters.',
    };
  }

  const safeSubject = String(params.subject || '').replace(/[\r\n]/g, ' ').trim();
  const rawIdempotencyKey = String(params.idempotencyKey || '').trim();
  const uuidIdempotencyKey = UUID_PATTERN.test(rawIdempotencyKey) ? rawIdempotencyKey.toLowerCase() : '';
  const timeoutMs =
    Number.isFinite(params.timeoutMs) && (params.timeoutMs as number) >= 500
      ? Math.min(20_000, params.timeoutMs as number)
      : DEFAULT_RESEND_TIMEOUT_MS;
  const fetchFn = params.fetchImpl ?? fetch;
  const endpoint = resolveBrevoEndpoint('/smtp/email', params.apiBaseUrl);

  const payload: Record<string, unknown> = {
    sender: parsedFrom.displayName
      ? { name: parsedFrom.displayName, email: parsedFrom.address }
      : { email: parsedFrom.address },
    to: [{ email: cleanRecipient }],
    subject: safeSubject,
    textContent: params.text,
    htmlContent: params.html,
    ...(uuidIdempotencyKey ? { headers: { idempotencyKey: uuidIdempotencyKey } } : {}),
  };

  let response: Response;
  try {
    response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (isPreConnectNetworkError(error)) {
      return {
        ok: false,
        kind: 'transient',
        message: 'Brevo API is temporarily unreachable.',
      };
    }
    return {
      ok: false,
      kind: 'unconfirmed',
      message: 'Brevo acceptance is unconfirmed; check Brevo transactional logs before retrying.',
    };
  }

  const rawBody = await response.text().catch(() => '');
  if (!response.ok) {
    const retryAfterMs = parseRetryAfterHeader(response.headers.get('retry-after'));
    return classifyBrevoHttpFailure(response.status, rawBody, retryAfterMs, apiKey);
  }

  try {
    const parsed = JSON.parse(rawBody) as { messageId?: unknown };
    const messageId = typeof parsed.messageId === 'string' ? parsed.messageId.trim() : '';
    if (!messageId) {
      return {
        ok: false,
        kind: 'unconfirmed',
        message: 'Brevo returned HTTP 2xx without a messageId; check Brevo transactional logs before retrying.',
      };
    }
    return { ok: true, messageId };
  } catch {
    return {
      ok: false,
      kind: 'unconfirmed',
      message: 'Brevo returned malformed JSON after HTTP 2xx; check Brevo transactional logs before retrying.',
    };
  }
}

/**
 * Verifies Brevo API credentials using the read-only, non-delivering GET /v3/account endpoint.
 */
export async function verifyBrevoApiKey(options: {
  apiKey?: string;
  from?: string;
  timeoutMs?: number;
  apiBaseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<BrevoVerifyResult> {
  const apiKey = String(options.apiKey || '').trim();
  const parsedFrom = parseEmailFrom(String(options.from || ''));

  if (!apiKey || !parsedFrom) {
    return {
      ok: false,
      configured: false,
      message: 'Brevo is not fully configured. Set BREVO_API_KEY and a valid BREVO_FROM.',
    };
  }

  const timeoutMs =
    Number.isFinite(options.timeoutMs) && (options.timeoutMs as number) >= 500
      ? Math.min(20_000, options.timeoutMs as number)
      : DEFAULT_RESEND_TIMEOUT_MS;
  const fetchFn = options.fetchImpl ?? fetch;
  const endpoint = resolveBrevoEndpoint('/account', options.apiBaseUrl);

  try {
    const response = await fetchFn(endpoint, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        'api-key': apiKey,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const rawBody = await response.text().catch(() => '');

    if (response.ok) {
      return {
        ok: true,
        configured: true,
        message:
          'Brevo API key verified (no email sent). Ensure BREVO_FROM matches a verified sender or domain in Brevo (free tier: 300 emails/day).',
      };
    }

    if (response.status === 401 || response.status === 403) {
      const info = extractBrevoErrorInfo(rawBody);
      const detail = scrubBrevoSecret(info.message, apiKey);
      const hint = /unrecognised ip|unauthorized ip|authorised ip|authorized ip/i.test(detail)
        ? ' Authorize the server outbound IP (or disable IP restriction) in Brevo Security -> Authorised IPs.'
        : ' Check BREVO_API_KEY in server environment variables.';
      return {
        ok: false,
        configured: true,
        message: `Brevo rejected the API key (HTTP ${response.status})${detail ? `: ${detail}` : '.'}${hint}`,
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        configured: true,
        message: 'Brevo rate-limited the verification request (HTTP 429). Please retry shortly.',
      };
    }

    const info = extractBrevoErrorInfo(rawBody);
    const detail = scrubBrevoSecret(info.message, apiKey);
    return {
      ok: false,
      configured: true,
      message: `Brevo verification failed (HTTP ${response.status})${detail ? `: ${detail}` : '.'}`,
    };
  } catch (error) {
    const fallback = error instanceof Error ? scrubBrevoSecret(error.message, apiKey) : 'Network request failed';
    return {
      ok: false,
      configured: true,
      message: `Could not reach Brevo API: ${fallback}`,
    };
  }
}
