const CHUNK_LOAD_ERROR_PATTERNS: RegExp[] = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /chunkloaderror/i,
  /loading (?:css )?chunk [\w.-]+ failed/i,
  /unable to preload css/i,
  /vite:preloaderror/i,
  /preloaderror/i
];

function extractErrorCandidates(error: unknown): string[] {
  const values: string[] = [];
  const visited = new Set<unknown>();
  let current: unknown = error;
  let depth = 0;

  while (current != null && depth < 4 && !visited.has(current)) {
    visited.add(current);
    depth += 1;

    if (typeof current === 'string') {
      values.push(current);
      break;
    }

    if (typeof current === 'object') {
      const record = current as {
        name?: unknown;
        message?: unknown;
        type?: unknown;
        cause?: unknown;
      };
      if (typeof record.name === 'string') values.push(record.name);
      if (typeof record.message === 'string') values.push(record.message);
      if (typeof record.type === 'string') values.push(record.type);
      current = record.cause;
    } else {
      break;
    }
  }

  return values;
}

/**
 * Identifies Vite/browser dynamic-import, chunk-load, and stale-hash preload failures.
 * Does not match ordinary runtime/render errors or generic API fetch failures.
 */
export function isChunkLoadError(error: unknown): boolean {
  const candidates = extractErrorCandidates(error);
  return candidates.some((text) =>
    CHUNK_LOAD_ERROR_PATTERNS.some((pattern) => pattern.test(text))
  );
}

/**
 * Explicit user-initiated page reload used to fetch updated deployment asset hashes.
 * Must only be called from an explicit click handler (never automatically).
 */
export function reloadPageForUpdatedAssets(): void {
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}
