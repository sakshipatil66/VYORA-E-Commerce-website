import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BellRing, CheckCircle2, Mail, MessageCircle, RefreshCw, RotateCcw, Save, Send, ShieldCheck } from 'lucide-react';
import {
  api,
  AdminChannelNotificationResponse,
  AdminChannelNotificationSettings,
  DeliveryNotificationEvent,
  NotificationDelivery
} from '../../lib/api';
import { getWhatsAppConfig } from '../../lib/whatsapp';

const eventLabels: Record<DeliveryNotificationEvent, string> = {
  account_welcome: 'Welcome email (new customer registration)',
  order_confirmed: 'Order confirmed',
  order_status_updated: 'Order status & delivery updates',
  shipment_updated: 'Shipment & tracking updated',
  inquiry_received: 'Concierge inquiry received',
  return_requested: 'Return request received',
  return_approved: 'Return approved',
  return_rejected: 'Return rejected',
  return_received: 'Returned item received',
  return_inspected: 'Inspection completed',
  refund_initiated: 'Refund initiated',
  refund_successful: 'Refund successful',
  refund_failed: 'Refund failed',
  refund_delayed: 'Refund delayed or under reconciliation',
  admin_new_order: 'Admin: new order placed',
  admin_new_inquiry: 'Admin: new concierge inquiry',
  admin_new_return: 'Admin: new return request',
  admin_inspection_completed: 'Admin: inspection completed',
  admin_refund_failed: 'Admin: refund failure',
  admin_refund_reconciliation: 'Admin: reconciliation required'
};

const emptySettings = (): AdminChannelNotificationSettings => ({
  emailEnabled: true,
  whatsappEnabled: true,
  events: Object.fromEntries(Object.keys(eventLabels).map((key) => [key, true])) as Record<DeliveryNotificationEvent, boolean>
});

const card = 'rounded-2xl border border-[#E8DDD5] bg-white p-4 shadow-sm sm:p-5';

const normalizeSettings = (raw?: Partial<AdminChannelNotificationSettings> | null): AdminChannelNotificationSettings => ({
  emailEnabled: raw?.emailEnabled !== false,
  whatsappEnabled: raw?.whatsappEnabled !== false,
  events: { ...emptySettings().events, ...(raw?.events || {}) }
});

export const AdminNotificationChannels: React.FC = () => {
  const [settings, setSettings] = useState<AdminChannelNotificationSettings>(emptySettings);
  const [deliveries, setDeliveries] = useState<NotificationDelivery[]>([]);
  const [providers, setProviders] = useState<AdminChannelNotificationResponse['providers'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [retryingId, setRetryingId] = useState('');
  const [testingChannel, setTestingChannel] = useState<'' | 'email-verify' | 'email-send' | 'whatsapp-verify' | 'whatsapp-send'>('');
  const [testEmailRecipient, setTestEmailRecipient] = useState('');
  const [testWhatsappRecipient, setTestWhatsappRecipient] = useState('');
  const [testWhatsappEvent, setTestWhatsappEvent] = useState<DeliveryNotificationEvent>('order_confirmed');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [config, history] = await Promise.all([api.adminChannelNotificationSettings(), api.adminNotificationDeliveries()]);
      setSettings(normalizeSettings(config.settings));
      setProviders(config.providers || null);
      setDeliveries(history.deliveries);
    } catch (cause) {
      setError((cause as Error).message || 'Could not load notification settings and delivery history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const save = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const result = await api.saveAdminChannelNotificationSettings(settings);
      setSettings(normalizeSettings(result.settings));
      setSuccess('Notification settings saved.');
      await refresh();
    } catch (cause) {
      setError((cause as Error).message || 'Could not save notification settings.');
    } finally {
      setSaving(false);
    }
  };

  const retry = async (delivery: NotificationDelivery) => {
    setRetryingId(delivery.id);
    setError('');
    setSuccess('');
    try {
      await api.retryAdminNotificationDelivery(delivery.id);
      setSuccess('Retry queued. Provider acceptance and delivery are tracked separately.');
      await refresh();
    } catch (cause) {
      setError((cause as Error).message || 'Could not retry this notification.');
    } finally {
      setRetryingId('');
    }
  };

  const runProviderTest = async (channel: 'email' | 'whatsapp', mode: 'verify' | 'send') => {
    const key = `${channel}-${mode}` as const;
    setTestingChannel(key);
    setError('');
    setSuccess('');
    try {
      const recipient = channel === 'email' ? testEmailRecipient.trim() : testWhatsappRecipient.trim();
      const result = await api.testAdminNotificationChannel({
        channel,
        mode,
        ...(mode === 'send' ? { recipient } : {}),
        ...(channel === 'whatsapp' && mode === 'send' ? { eventType: testWhatsappEvent } : {})
      });
      setSuccess(
        result.message ||
          `${channel === 'email' ? 'Email' : 'WhatsApp'} ${mode === 'verify' ? 'connectivity verified' : 'verification message accepted'}${result.messageId ? ` (${result.messageId})` : ''}.`
      );
    } catch (cause) {
      setError((cause as Error).message || `Could not complete ${channel} ${mode} check.`);
    } finally {
      setTestingChannel('');
    }
  };

  const customerEvents = useMemo(
    () => (Object.keys(eventLabels) as DeliveryNotificationEvent[]).filter((key) => !key.startsWith('admin_')),
    []
  );
  const adminEvents = useMemo(
    () => (Object.keys(eventLabels) as DeliveryNotificationEvent[]).filter((key) => key.startsWith('admin_')),
    []
  );
  const whatsappTestableEvents = useMemo(
    () => (Object.keys(eventLabels) as DeliveryNotificationEvent[]).filter((key) => key !== 'account_welcome'),
    []
  );
  const clickToChatConfig = useMemo(() => getWhatsAppConfig(), []);
  const configuredWhatsappTemplateCount = useMemo(
    () => whatsappTestableEvents.filter((ev) => Boolean(providers?.whatsappTemplates[ev])).length,
    [providers?.whatsappTemplates, whatsappTestableEvents]
  );

  const input = 'h-4 w-4 rounded border-[#cbb9ac] text-[#5B112B] focus:ring-[#5B112B]';
  const deliveryStatus = (status: NotificationDelivery['status']) =>
    status === 'sent'
      ? 'Provider accepted · delivery unconfirmed'
      : status === 'read'
        ? 'Read'
        : status === 'delivered'
          ? 'Delivered'
          : status === 'not_configured'
            ? 'Not configured'
            : status === 'unconfirmed'
              ? 'Provider acceptance unconfirmed · verify before retry'
              : status === 'disabled'
                ? 'Disabled'
                : status === 'queued'
                  ? 'Queued'
                  : status === 'failed'
                    ? 'Failed'
                    : status;

  if (loading) {
    return (
      <section className={`${card} text-sm text-[#806f65]`}>
        <RefreshCw className="mr-2 inline animate-spin" size={15} />
        Loading notification delivery settings…
      </section>
    );
  }

  return (
    <section className="space-y-5" aria-label="Customer and admin notification delivery settings">
      <header className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f5eee8] text-[#742d49]">
            <BellRing size={17} />
          </span>
          <div>
            <h2 className="font-serif text-xl text-[#32101E]">Email &amp; WhatsApp communications</h2>
            <p className="mt-1 text-xs text-[#806f65]">
              Provider secrets stay on the server. A “sent” status means provider acceptance; WhatsApp delivery and read receipts update via webhook.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center gap-2 rounded-xl border border-[#e8ddd5] px-3 py-2 text-xs font-semibold text-[#5b112b]"
        >
          <RefreshCw size={13} />
          Refresh
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          {success}
        </p>
      )}

      <div className={`${card} grid gap-4 lg:grid-cols-2`}>
        <div className="space-y-3 rounded-xl border border-[#f1e7df] bg-[#fffdfa] p-3.5">
          <label className="flex items-start gap-3">
            <input
              className={`${input} mt-0.5`}
              type="checkbox"
              checked={settings.emailEnabled}
              onChange={(e) => setSettings((s) => ({ ...s, emailEnabled: e.target.checked }))}
            />
            <span className="flex-1">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#32101E]">
                <Mail size={14} />
                Email notifications (Branded HTML + Plain Text)
              </span>
              <span className="mt-1 block text-xs text-[#806f65]">
                {providers?.emailProvider === 'resend'
                  ? providers.resendTestingMode
                    ? 'Resend (Free Testing Mode): Configured · Owner email only until domain is verified'
                    : 'Resend (HTTPS API): Configured on server'
                  : `SMTP TLS: ${providers?.emailConfigured ? 'Configured on server' : 'Not configured'}${providers?.emailConfigured && providers?.smtpSecure ? ' · TLS / STARTTLS enabled' : ''}`}
              </span>
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-2 border-t border-[#efe5dc] pt-3">
            <button
              type="button"
              disabled={Boolean(testingChannel)}
              onClick={() => void runProviderTest('email', 'verify')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3d4c8] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5b112b] disabled:opacity-50"
            >
              <ShieldCheck size={13} />
              {testingChannel === 'email-verify'
                ? 'Verifying…'
                : providers?.emailProvider === 'resend'
                  ? 'Verify Resend'
                  : 'Verify Provider'}
            </button>
            <input
              type="email"
              value={testEmailRecipient}
              onChange={(e) => setTestEmailRecipient(e.target.value)}
              placeholder="recipient@example.com"
              className="min-w-[170px] flex-1 rounded-lg border border-[#e3d4c8] bg-white px-2.5 py-1.5 text-xs text-[#32101E]"
            />
            <button
              type="button"
              disabled={Boolean(testingChannel) || !testEmailRecipient.trim()}
              onClick={() => void runProviderTest('email', 'send')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B112B] px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              <Send size={12} />
              {testingChannel === 'email-send' ? 'Sending…' : 'Send Verification Email'}
            </button>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-[#f1e7df] bg-[#fffdfa] p-3.5">
          <label className="flex items-start gap-3">
            <input
              className={`${input} mt-0.5`}
              type="checkbox"
              checked={settings.whatsappEnabled}
              onChange={(e) => setSettings((s) => ({ ...s, whatsappEnabled: e.target.checked }))}
            />
            <span className="flex-1">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#32101E]">
                <MessageCircle size={14} />
                WhatsApp Business Cloud API
              </span>
              <span className="mt-1 block text-xs text-[#806f65]">
                Cloud API: {providers?.whatsappConfigured ? 'Configured on server' : 'Not configured'} · Webhook:{' '}
                {providers?.whatsappWebhookConfigured ? 'Signed + Verify token ready' : 'Unconfigured'} ({providers?.whatsappWebhookPath || '/api/webhooks/whatsapp'}) · Language:{' '}
                {providers?.whatsappTemplateLanguage || 'en'}
              </span>
              <span className="mt-1 block text-[11px] text-[#806f65]">
                Templates: {configuredWhatsappTemplateCount}/{whatsappTestableEvents.length} configured · API version:{' '}
                {providers?.whatsappApiVersionValid ? 'Valid' : 'Missing/invalid'} · Phone ID:{' '}
                {providers?.whatsappPhoneNumberIdValid ? 'Valid' : 'Missing/invalid'} · Default country code:{' '}
                {providers?.whatsappDefaultCountryCode ? `+${providers.whatsappDefaultCountryCode}` : 'Not set (full international number required)'}
              </span>
              <span className="mt-1 block text-[11px] text-[#806f65]">
                Storefront Click-to-Chat (wa.me):{' '}
                {clickToChatConfig.isConfigured
                  ? 'Configured (build-time number set)'
                  : 'Not configured (shows safe fallback dialog)'}
              </span>
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-2 border-t border-[#efe5dc] pt-3">
            <button
              type="button"
              disabled={Boolean(testingChannel)}
              onClick={() => void runProviderTest('whatsapp', 'verify')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3d4c8] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5b112b] disabled:opacity-50"
            >
              <CheckCircle2 size={13} />
              {testingChannel === 'whatsapp-verify' ? 'Checking Graph API…' : 'Verify WhatsApp'}
            </button>
            <input
              type="tel"
              value={testWhatsappRecipient}
              onChange={(e) => setTestWhatsappRecipient(e.target.value)}
              placeholder="919876543210"
              className="w-[140px] rounded-lg border border-[#e3d4c8] bg-white px-2.5 py-1.5 text-xs text-[#32101E]"
            />
            <select
              value={testWhatsappEvent}
              onChange={(e) => setTestWhatsappEvent(e.target.value as DeliveryNotificationEvent)}
              className="min-w-[140px] flex-1 rounded-lg border border-[#e3d4c8] bg-white px-2 py-1.5 text-xs text-[#32101E]"
            >
              {whatsappTestableEvents.map((ev) => (
                <option key={ev} value={ev}>
                  {eventLabels[ev]}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={Boolean(testingChannel) || !testWhatsappRecipient.trim()}
              onClick={() => void runProviderTest('whatsapp', 'send')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B112B] px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              <Send size={12} />
              {testingChannel === 'whatsapp-send' ? 'Sending…' : 'Send Verification Template'}
            </button>
          </div>
        </div>
      </div>

      <div className={`${card} grid gap-4 md:grid-cols-2`}>
        <div className="space-y-1.5 rounded-xl border border-[#f1e7df] bg-[#fffdfa] p-3.5 text-xs text-[#5b4b44]">
          <h3 className="font-serif text-base text-[#32101E]">Storefront Click-to-Chat vs Cloud API</h3>
          <p>
            <strong className="text-[#32101E]">Click-to-Chat (wa.me):</strong>{' '}
            {clickToChatConfig.isConfigured ? 'Active on storefront button, footer, and contact page.' : 'Not configured — set VITE_WHATSAPP_BUSINESS_NUMBER at build time.'}
          </p>
          <p>
            <strong className="text-[#32101E]">Cloud API:</strong>{' '}
            {providers?.whatsappConfigured ? 'Server credentials valid.' : 'Waiting for WHATSAPP_ACCESS_TOKEN, numeric WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_API_VERSION.'}
          </p>
          <p>
            <strong className="text-[#32101E]">Webhook:</strong>{' '}
            {providers?.whatsappWebhookConfigured ? 'HMAC signature & verify token ready.' : 'Set WHATSAPP_APP_SECRET and WHATSAPP_WEBHOOK_VERIFY_TOKEN.'} Callback: <span className="font-mono text-[11px]">{providers?.whatsappWebhookPath || '/api/webhooks/whatsapp'}</span>
          </p>
        </div>

        <div className="space-y-1.5 rounded-xl border border-[#f1e7df] bg-[#fffdfa] p-3.5 text-xs text-[#5b4b44]">
          <h3 className="font-serif text-base text-[#32101E]">Customer WhatsApp consent</h3>
          <p>
            Opted in: <strong className="text-emerald-800">{providers?.whatsappConsentSummary?.optedInCount ?? 0}</strong> · Opted out:{' '}
            <strong className="text-amber-800">{providers?.whatsappConsentSummary?.optedOutCount ?? 0}</strong> · Not opted in:{' '}
            <strong className="text-[#32101E]">{providers?.whatsappConsentSummary?.notOptedInCount ?? 0}</strong>
          </p>
          <p className="text-[11px] text-[#806f65]">
            All existing customers default to not opted in. WhatsApp updates are sent only after explicit customer opt-in at Checkout or Profile, and inbound STOP / UNSUBSCRIBE webhooks immediately disable queued sends.
          </p>
        </div>
      </div>

      <div className={`${card} space-y-5`}>
        <div>
          <h3 className="font-serif text-lg text-[#32101E]">Event preferences</h3>
          <p className="mt-1 text-xs text-[#806f65]">
            Select which patron welcome, order, shipment, inquiry, return, refund, and staff alert events generate deliveries.
          </p>
        </div>

        <div>
          <h4 className="mb-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#a88243]">Customer events</h4>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {customerEvents.map((event) => (
              <label key={event} className="flex items-center gap-2 rounded-lg bg-[#fffdfa] p-2.5 text-xs text-[#49352f]">
                <input
                  className={input}
                  type="checkbox"
                  checked={Boolean(settings.events[event])}
                  onChange={(e) => setSettings((s) => ({ ...s, events: { ...s.events, [event]: e.target.checked } }))}
                />
                <span>{eventLabels[event]}</span>
                <span className="ml-auto text-[9px] text-[#a08e83]">
                  {event === 'account_welcome'
                    ? 'Email only'
                    : `WA ${providers?.whatsappTemplateContracts?.[event]?.placeholderCount ? `{{${providers.whatsappTemplateContracts[event]?.placeholderCount}}} ` : ''}${providers?.whatsappTemplates[event] ? 'ready' : 'missing'}`}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <h4 className="mb-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#a88243]">
            Admin email &amp; WhatsApp events
          </h4>
          <p className="mb-3 text-[11px] text-[#806f65]">
            WhatsApp alerts are dispatched to active administrators with a valid phone number on their staff profile when approved templates are configured.
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {adminEvents.map((event) => (
              <label key={event} className="flex items-center gap-2 rounded-lg bg-[#fffdfa] p-2.5 text-xs text-[#49352f]">
                <input
                  className={input}
                  type="checkbox"
                  checked={Boolean(settings.events[event])}
                  onChange={(e) => setSettings((s) => ({ ...s, events: { ...s.events, [event]: e.target.checked } }))}
                />
                <span>{eventLabels[event]}</span>
                <span className="ml-auto text-[9px] text-[#a08e83]">
                  WA {providers?.whatsappTemplateContracts?.[event]?.placeholderCount ? `{{${providers.whatsappTemplateContracts[event]?.placeholderCount}}} ` : ''}{providers?.whatsappTemplates[event] ? 'ready' : 'missing'}
                </span>
              </label>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Save size={14} />
          {saving ? 'Saving…' : 'Save notification settings'}
        </button>
      </div>

      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg text-[#32101E]">Delivery history</h3>
            <p className="mt-1 text-xs text-[#806f65]">
              Most recent 100 attempts. Failed notifications can be safely retried up to five times.
            </p>
          </div>
          <span className="text-xs text-[#806f65]">{deliveries.length} records</span>
        </div>

        {!deliveries.length ? (
          <p className="rounded-xl bg-[#fffdfa] p-5 text-center text-xs text-[#806f65]">
            No email or WhatsApp delivery events have been generated yet.
          </p>
        ) : (
          <>
            <div className="divide-y divide-[#f1e9e2] md:hidden">
              {deliveries.map((delivery) => (
                <article key={delivery.id} className="space-y-2.5 py-3.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#32101E]">
                        {eventLabels[delivery.eventType] || delivery.eventType}
                      </p>
                      <p className="mt-0.5 break-all text-[11px] text-[#806f65]">
                        {delivery.audience} · {delivery.recipient}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                        delivery.status === 'failed'
                          ? 'bg-rose-50 text-rose-800'
                          : delivery.status === 'not_configured'
                            ? 'bg-amber-50 text-amber-800'
                            : delivery.status === 'delivered' || delivery.status === 'read'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-[#f5eee8] text-[#5b112b]'
                      }`}
                    >
                      {deliveryStatus(delivery.status)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5b4b44]">
                    <div>
                      <span className="font-mono font-semibold">{delivery.orderId || delivery.entityId || '—'}</span>
                      <span className="ml-2 text-[10px] text-[#806f65]">
                        {delivery.returnId ||
                          (delivery.entityType === 'inquiry'
                            ? `Inquiry · ${delivery.entityId}`
                            : delivery.entityType === 'user'
                              ? 'Patron account'
                              : delivery.entityId)}
                        {delivery.refundAmount !== null ? ` · ₹${delivery.refundAmount.toFixed(2)}` : ''}
                      </span>
                    </div>
                    <span className="rounded-full bg-[#faf6f2] px-2 py-0.5 text-[10px] font-semibold capitalize text-[#5b2631]">
                      {delivery.channel}
                    </span>
                  </div>

                  {delivery.lastError && (
                    <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10px] text-rose-700">
                      {delivery.lastError}
                    </p>
                  )}
                  {delivery.status === 'failed' && delivery.retryEligible && delivery.nextRetryAt && (
                    <p className="text-[10px] text-[#742d49]">
                      Auto-retry scheduled: {new Date(delivery.nextRetryAt).toLocaleString()} ({delivery.attemptCount}/5 attempts)
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#806f65]">
                    <span>{new Date(delivery.updatedAt).toLocaleString()}</span>
                    {delivery.status === 'failed' && delivery.attemptCount < 5 ? (
                      <button
                        type="button"
                        disabled={retryingId === delivery.id}
                        onClick={() => void retry(delivery)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#e8ddd5] px-2.5 py-1.5 text-[10px] font-semibold text-[#5b112b] disabled:opacity-50"
                      >
                        {retryingId === delivery.id ? <RefreshCw className="animate-spin" size={12} /> : <RotateCcw size={12} />}
                        Retry
                      </button>
                    ) : (
                      <span className="text-[#a08e83]">
                        {delivery.attemptCount ? `${delivery.attemptCount} attempt${delivery.attemptCount === 1 ? '' : 's'}` : '—'}
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[850px] text-left text-xs">
              <thead className="border-b border-[#eadfd5] text-[10px] uppercase tracking-wider text-[#806f65]">
                <tr>
                  <th className="py-2 pr-3">Event / recipient</th>
                  <th className="py-2 pr-3">Order / entity</th>
                  <th className="py-2 pr-3">Channel</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Updated</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((delivery) => (
                  <tr key={delivery.id} className="border-b border-[#f1e9e2] align-top">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[#32101E]">{eventLabels[delivery.eventType] || delivery.eventType}</p>
                      <p className="mt-1 text-[10px] text-[#806f65]">
                        {delivery.audience} · {delivery.recipient}
                      </p>
                    </td>
                    <td className="py-3 pr-3">
                      {delivery.orderId || delivery.entityId || '—'}
                      <span className="mt-1 block text-[10px] text-[#806f65]">
                        {delivery.returnId ||
                          (delivery.entityType === 'inquiry'
                            ? `Inquiry · ${delivery.entityId}`
                            : delivery.entityType === 'user'
                              ? 'Patron account'
                              : delivery.entityId)}
                        {delivery.refundAmount !== null ? ` · ₹${delivery.refundAmount.toFixed(2)}` : ''}
                      </span>
                    </td>
                    <td className="py-3 pr-3 capitalize">{delivery.channel}</td>
                    <td className="py-3 pr-3">
                      <span
                        className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                          delivery.status === 'failed'
                            ? 'bg-rose-50 text-rose-800'
                            : delivery.status === 'not_configured'
                              ? 'bg-amber-50 text-amber-800'
                              : delivery.status === 'delivered' || delivery.status === 'read'
                                ? 'bg-emerald-50 text-emerald-800'
                                : 'bg-[#f5eee8] text-[#5b112b]'
                        }`}
                      >
                        {deliveryStatus(delivery.status)}
                      </span>
                      {delivery.lastError && <p className="mt-1 max-w-[240px] text-[10px] text-rose-700">{delivery.lastError}</p>}
                      {delivery.status === 'failed' && delivery.retryEligible && delivery.nextRetryAt && (
                        <p className="mt-1 text-[10px] text-[#742d49]">
                          Next auto-retry: {new Date(delivery.nextRetryAt).toLocaleString()} ({delivery.attemptCount}/5)
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-3">{new Date(delivery.updatedAt).toLocaleString()}</td>
                    <td className="py-3">
                      {delivery.status === 'failed' && delivery.attemptCount < 5 ? (
                        <button
                          type="button"
                          disabled={retryingId === delivery.id}
                          onClick={() => void retry(delivery)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#e8ddd5] px-2.5 py-1.5 text-[10px] font-semibold text-[#5b112b] disabled:opacity-50"
                        >
                          {retryingId === delivery.id ? <RefreshCw className="animate-spin" size={12} /> : <RotateCcw size={12} />}
                          Retry
                        </button>
                      ) : (
                        <span className="text-[10px] text-[#a08e83]">
                          {delivery.attemptCount ? `${delivery.attemptCount} attempt${delivery.attemptCount === 1 ? '' : 's'}` : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </section>
  );
};
