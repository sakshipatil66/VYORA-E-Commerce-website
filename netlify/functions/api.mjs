import { isIP } from 'node:net';

const jsonResponse = (status, error) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });

const DEFAULT_API_URL = 'https://vyora-api-b2xc.onrender.com';

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'authorization',
  'content-type',
  'cookie',
  'origin',
  'referer',
  'x-upload-filename'
];

const FORWARDED_RESPONSE_HEADERS = [
  'cache-control',
  'content-length',
  'content-security-policy',
  'content-type',
  'etag',
  'location',
  'retry-after',
  'vary',
  'x-content-type-options',
  'x-frame-options',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset'
];

const PROXY_TIMEOUT_MS = 25_000;
const RETRYABLE_UPSTREAM_STATUSES = new Set([502, 503, 504]);

const sanitizeSingleLine = (value) =>
  typeof value === 'string' && !/[\r\n\0]/.test(value) ? value.trim() : '';

const resolveTrustedClientIp = (request, context) => {
  const candidates = [
    context?.ip,
    request.headers.get('x-nf-client-connection-ip')
  ];
  for (const candidate of candidates) {
    const cleaned = sanitizeSingleLine(candidate);
    if (cleaned && isIP(cleaned) !== 0) {
      return cleaned;
    }
  }
  return '';
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default async (request, context = {}) => {
  const configuredApiUrl = (process.env.VYORA_API_URL || DEFAULT_API_URL).trim();

  let apiOrigin;
  try {
    apiOrigin = new URL(configuredApiUrl);
    if (!['http:', 'https:'].includes(apiOrigin.protocol) || apiOrigin.pathname !== '/') {
      return jsonResponse(500, 'VYORA_API_URL must be an HTTP(S) origin without a path.');
    }
  } catch {
    return jsonResponse(500, 'VYORA_API_URL must be a valid HTTP(S) origin.');
  }

  const incomingUrl = new URL(request.url);
  const functionPrefix = '/.netlify/functions/api';
  const apiPath = incomingUrl.pathname.startsWith(functionPrefix)
    ? incomingUrl.pathname.slice(functionPrefix.length)
    : incomingUrl.pathname.startsWith('/api/')
      ? incomingUrl.pathname.slice('/api'.length)
      : '';
  if (!apiPath.startsWith('/')) {
    return jsonResponse(404, 'API route not found.');
  }

  const targetUrl = new URL(`/api${apiPath}`, apiOrigin);
  targetUrl.search = incomingUrl.search;

  // Build headers from an empty allowlist so client-supplied proxy headers
  // (e.g. X-Forwarded-For, X-Real-IP, Forwarded, X-Forwarded-Host) are never copied.
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = sanitizeSingleLine(request.headers.get(name));
    if (value) headers.set(name, value);
  }

  if (incomingUrl.host) {
    headers.set('x-forwarded-host', incomingUrl.host);
    headers.set('x-vyora-forwarded-host', incomingUrl.host);
  }
  const incomingProto = incomingUrl.protocol.replace(/:$/, '');
  if (incomingProto === 'http' || incomingProto === 'https') {
    headers.set('x-forwarded-proto', incomingProto);
  }

  const trustedClientIp = resolveTrustedClientIp(request, context);
  if (trustedClientIp) {
    headers.set('x-nf-client-connection-ip', trustedClientIp);
    headers.set('x-real-ip', trustedClientIp);
    headers.set('x-forwarded-for', trustedClientIp);
  }

  const proxySecret = sanitizeSingleLine(process.env.VYORA_PROXY_SECRET || '');
  if (proxySecret) {
    headers.set('x-vyora-proxy-secret', proxySecret);
  }

  const isIdempotentRead = request.method === 'GET' || request.method === 'HEAD';
  const bodyBuffer = isIdempotentRead ? undefined : await request.arrayBuffer();
  const maxAttempts = isIdempotentRead ? 2 : 1;

  let upstream;
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      upstream = await fetch(targetUrl, {
        method: request.method,
        headers,
        ...(bodyBuffer !== undefined ? { body: bodyBuffer } : {}),
        redirect: 'manual',
        signal: AbortSignal.timeout(PROXY_TIMEOUT_MS)
      });
      if (isIdempotentRead && RETRYABLE_UPSTREAM_STATUSES.has(upstream.status) && attempt < maxAttempts) {
        await sleep(350);
        continue;
      }
      break;
    } catch (error) {
      lastError = error;
      if (isIdempotentRead && attempt < maxAttempts) {
        await sleep(350);
        continue;
      }
    }
  }

  if (!upstream) {
    console.error('VYORA API proxy request failed:', lastError);
    return jsonResponse(502, 'The VYORA API could not be reached. Check the configured API service or wait for cold start.');
  }

  if (upstream.status === 403) {
    console.warn('VYORA API upstream rejected proxied request (HTTP 403). Verify ALLOWED_ORIGINS and VYORA_PROXY_SECRET match between Netlify and Render.', {
      path: apiPath,
      hasProxySecretConfigured: Boolean(proxySecret),
      requestOrigin: headers.get('origin') || ''
    });
  }

  const responseHeaders = new Headers();
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  const setCookies = upstream.headers.getSetCookie?.() ?? [];
  if (setCookies.length > 0) {
    for (const cookie of setCookies) responseHeaders.append('set-cookie', cookie);
  } else {
    const setCookie = upstream.headers.get('set-cookie');
    if (setCookie) responseHeaders.set('set-cookie', setCookie);
  }

  const nullBodyStatus = upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
  return new Response(request.method === 'HEAD' || nullBodyStatus ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
};
