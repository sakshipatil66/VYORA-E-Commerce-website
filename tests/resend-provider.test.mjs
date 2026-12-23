import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isResendTestingSender,
  parseEmailFrom,
  resolveActiveEmailProvider,
  scrubResendSecret,
  sendViaResendApi,
  verifyResendApiKey,
} from '../src/lib/email-provider.ts';

const TEST_KEY = 're_test_placeholder_000000000000';

test('verifyResendApiKey uses non-delivering POST /emails {} probe and never calls /domains', async () => {
  const calls = [];
  const res = await verifyResendApiKey({
    apiKey: TEST_KEY,
    from: 'onboarding@resend.dev',
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), method: init?.method, body: init?.body, auth: init?.headers?.Authorization });
      return new Response(
        JSON.stringify({
          statusCode: 422,
          name: 'missing_required_field',
          message: 'Missing `from` field.',
        }),
        { status: 422, headers: { 'content-type': 'application/json' } }
      );
    },
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].body, '{}');
  assert.equal(calls[0].auth, `Bearer ${TEST_KEY}`);
  assert.equal(res.ok, true);
  assert.equal(res.configured, true);
  assert.equal(res.testingMode, true);
  assert.match(res.message, /no email sent/i);
  assert.match(res.message, /onboarding@resend\.dev/);
});

test('verifyResendApiKey accepts HTTP 401 restricted_api_key (Sending-only) without failing', async () => {
  const res = await verifyResendApiKey({
    apiKey: TEST_KEY,
    from: 'onboarding@resend.dev',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          statusCode: 401,
          name: 'restricted_api_key',
          message: 'This API key is restricted to only send emails',
        }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      ),
  });

  assert.equal(res.ok, true);
  assert.equal(res.configured, true);
  assert.equal(res.testingMode, true);
  assert.match(res.message, /Sending-only/i);
  assert.match(res.message, /no email sent/i);
});

test('verifyResendApiKey accepts non-testing custom sender on 422 missing_required_field', async () => {
  const res = await verifyResendApiKey({
    apiKey: TEST_KEY,
    from: 'VYORA <concierge@vyora.example>',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ name: 'missing_required_field', message: 'Missing `from` field.' }),
        { status: 422, headers: { 'content-type': 'application/json' } }
      ),
  });

  assert.equal(res.ok, true);
  assert.equal(res.testingMode, false);
  assert.match(res.message, /verified sending domain/i);
});

test('verifyResendApiKey rejects invalid API key (HTTP 401)', async () => {
  const res = await verifyResendApiKey({
    apiKey: TEST_KEY,
    from: 'onboarding@resend.dev',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          statusCode: 401,
          name: 'validation_error',
          message: `API key ${TEST_KEY} is invalid`,
        }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      ),
  });

  assert.equal(res.ok, false);
  assert.equal(res.configured, true);
  assert.equal(res.message.includes(TEST_KEY), false);
  assert.match(res.message, /401/);
});

test('verifyResendApiKey rejects HTTP 403 non-restricted errors and HTTP 429 rate limits', async () => {
  const forbidden = await verifyResendApiKey({
    apiKey: TEST_KEY,
    from: 'onboarding@resend.dev',
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 }),
  });
  assert.equal(forbidden.ok, false);

  const limited = await verifyResendApiKey({
    apiKey: TEST_KEY,
    from: 'onboarding@resend.dev',
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Too many requests' }), { status: 429 }),
  });
  assert.equal(limited.ok, false);
  assert.match(limited.message, /429/);
});

test('verifyResendApiKey reports unexpected 2xx on empty probe as not verified', async () => {
  const res = await verifyResendApiKey({
    apiKey: TEST_KEY,
    from: 'onboarding@resend.dev',
    fetchImpl: async () => new Response(JSON.stringify({}), { status: 200 }),
  });
  assert.equal(res.ok, false);
  assert.match(res.message, /Unexpected HTTP 2xx/);
});

test('verifyResendApiKey reports unconfigured when key or sender is missing/invalid', async () => {
  const missing = await verifyResendApiKey({ apiKey: '', from: 'onboarding@resend.dev' });
  assert.equal(missing.ok, false);
  assert.equal(missing.configured, false);
  assert.equal(parseEmailFrom('bad\r\n@example.com'), null);
});

test('provider selection preserves SMTP fallback, idempotency send, and secret scrubbing', async () => {
  assert.equal(
    resolveActiveEmailProvider({
      preference: 'auto',
      testDatabaseMode: false,
      resendApiKey: '',
      resendFrom: '',
      smtpConfigured: true,
    }),
    'smtp'
  );
  assert.equal(isResendTestingSender('VYORA <onboarding@resend.dev>'), true);

  let sentIdempotencyKey = '';
  const sent = await sendViaResendApi({
    apiKey: TEST_KEY,
    from: 'onboarding@resend.dev',
    to: 'owner@example.com',
    subject: 'Test',
    text: 'Plain',
    html: '<p>HTML</p>',
    idempotencyKey: 'idem-001',
    fetchImpl: async (_url, init) => {
      sentIdempotencyKey = String(init?.headers?.['Idempotency-Key'] || '');
      return new Response(JSON.stringify({ id: 'msg_abc' }), { status: 200 });
    },
  });
  assert.deepEqual(sent, { ok: true, messageId: 'msg_abc' });
  assert.equal(sentIdempotencyKey, 'idem-001');
  assert.equal(scrubResendSecret(`Bearer ${TEST_KEY}`, TEST_KEY).includes(TEST_KEY), false);
});
