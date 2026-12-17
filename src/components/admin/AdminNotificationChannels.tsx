import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BellRing, Mail, MessageCircle, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { api, AdminChannelNotificationSettings, DeliveryNotificationEvent, NotificationDelivery } from '../../lib/api';

const eventLabels: Record<DeliveryNotificationEvent, string> = {
  order_confirmed: 'Order confirmed',
  order_status_updated: 'Order status updated',
  shipment_updated: 'Shipment & tracking updated',
  inquiry_received: 'Concierge inquiry received',
  return_requested: 'Return request received', return_approved: 'Return approved', return_rejected: 'Return rejected',
  return_received: 'Returned item received', return_inspected: 'Inspection completed', refund_initiated: 'Refund initiated',
  refund_successful: 'Refund successful', refund_failed: 'Refund failed', refund_delayed: 'Refund delayed or under reconciliation',
  admin_new_order: 'Admin: new order placed',
  admin_new_inquiry: 'Admin: new concierge inquiry',
  admin_new_return: 'Admin: new return request', admin_inspection_completed: 'Admin: inspection completed',
  admin_refund_failed: 'Admin: refund failure', admin_refund_reconciliation: 'Admin: reconciliation required'
};
const emptySettings = (): AdminChannelNotificationSettings => ({ emailEnabled: true, whatsappEnabled: true, events: Object.fromEntries(Object.keys(eventLabels).map(key => [key, true])) as Record<DeliveryNotificationEvent, boolean> });
const card = 'rounded-2xl border border-[#E8DDD5] bg-white p-4 shadow-sm sm:p-5';

const normalizeSettings = (raw?: Partial<AdminChannelNotificationSettings> | null): AdminChannelNotificationSettings => ({
  emailEnabled: raw?.emailEnabled !== false,
  whatsappEnabled: raw?.whatsappEnabled !== false,
  events: { ...emptySettings().events, ...(raw?.events || {}) }
});

export const AdminNotificationChannels: React.FC = () => {
  const [settings, setSettings] = useState<AdminChannelNotificationSettings>(emptySettings);
  const [deliveries, setDeliveries] = useState<NotificationDelivery[]>([]);
  const [providers, setProviders] = useState<{ emailConfigured: boolean; whatsappConfigured: boolean; whatsappTemplates: Record<DeliveryNotificationEvent, boolean> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [retryingId, setRetryingId] = useState('');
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
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const save = async () => {
    setSaving(true); setError(''); setSuccess('');
    try {
      const result = await api.saveAdminChannelNotificationSettings(settings);
      setSettings(normalizeSettings(result.settings));
      setSuccess('Notification settings saved.');
      await refresh();
    } catch (cause) { setError((cause as Error).message || 'Could not save notification settings.'); }
    finally { setSaving(false); }
  };
  const retry = async (delivery: NotificationDelivery) => {
    setRetryingId(delivery.id); setError(''); setSuccess('');
    try {
      await api.retryAdminNotificationDelivery(delivery.id);
      setSuccess('Retry queued. Provider acceptance and delivery are tracked separately.');
      await refresh();
    } catch (cause) { setError((cause as Error).message || 'Could not retry this notification.'); }
    finally { setRetryingId(''); }
  };

  const customerEvents = useMemo(() => Object.keys(eventLabels).filter(key => !key.startsWith('admin_')) as DeliveryNotificationEvent[], []);
  const adminEvents = useMemo(() => Object.keys(eventLabels).filter(key => key.startsWith('admin_')) as DeliveryNotificationEvent[], []);
  const input = 'h-4 w-4 rounded border-[#cbb9ac] text-[#5B112B] focus:ring-[#5B112B]';
  const deliveryStatus = (status: NotificationDelivery['status']) => status === 'sent' ? 'Provider accepted · delivery unconfirmed' : status === 'read' ? 'Read' : status === 'delivered' ? 'Delivered' : status === 'not_configured' ? 'Not configured' : status === 'unconfirmed' ? 'Provider acceptance unconfirmed · verify before retry' : status === 'disabled' ? 'Disabled' : status === 'queued' ? 'Queued' : status === 'failed' ? 'Failed' : status;

  if (loading) return <section className={`${card} text-sm text-[#806f65]`}><RefreshCw className="mr-2 inline animate-spin" size={15} />Loading notification delivery settings…</section>;

  return <section className="space-y-5" aria-label="Customer notification delivery settings">
    <header className={`${card} flex flex-wrap items-center justify-between gap-3`}>
      <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f5eee8] text-[#742d49]"><BellRing size={17}/></span><div><h2 className="font-serif text-xl text-[#32101E]">Customer email &amp; WhatsApp</h2><p className="mt-1 text-xs text-[#806f65]">Provider credentials stay on the server. A “sent” state means provider acceptance, not confirmed delivery.</p></div></div>
      <button type="button" onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-xl border border-[#e8ddd5] px-3 py-2 text-xs font-semibold text-[#5b112b]"><RefreshCw size={13}/>Refresh</button>
    </header>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</p>}
    {success && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{success}</p>}
    <div className={`${card} grid gap-4 sm:grid-cols-2`}>
      <label className="flex items-start gap-3 rounded-xl bg-[#fffdfa] p-3"><input className={`${input} mt-0.5`} type="checkbox" checked={settings.emailEnabled} onChange={e => setSettings(s => ({ ...s, emailEnabled: e.target.checked }))}/><span><span className="flex items-center gap-2 text-sm font-semibold text-[#32101E]"><Mail size={14}/>Email notifications</span><span className="mt-1 block text-xs text-[#806f65]">Provider: {providers?.emailConfigured ? 'Configured' : 'Not configured'}</span></span></label>
      <label className="flex items-start gap-3 rounded-xl bg-[#fffdfa] p-3"><input className={`${input} mt-0.5`} type="checkbox" checked={settings.whatsappEnabled} onChange={e => setSettings(s => ({ ...s, whatsappEnabled: e.target.checked }))}/><span><span className="flex items-center gap-2 text-sm font-semibold text-[#32101E]"><MessageCircle size={14}/>WhatsApp notifications</span><span className="mt-1 block text-xs text-[#806f65]">Cloud API: {providers?.whatsappConfigured ? 'Configured' : 'Not configured'} · approved templates required for each event</span></span></label>
    </div>
    <div className={`${card} space-y-5`}>
      <div><h3 className="font-serif text-lg text-[#32101E]">Event preferences</h3><p className="mt-1 text-xs text-[#806f65]">Select which order, shipment, inquiry, return, and refund events create provider deliveries.</p></div>
      <div><h4 className="mb-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#a88243]">Customer events</h4><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{customerEvents.map(event => <label key={event} className="flex items-center gap-2 rounded-lg bg-[#fffdfa] p-2.5 text-xs text-[#49352f]"><input className={input} type="checkbox" checked={Boolean(settings.events[event])} onChange={e => setSettings(s => ({ ...s, events: { ...s.events, [event]: e.target.checked } }))}/>{eventLabels[event]}<span className="ml-auto text-[9px] text-[#a08e83]">WA template {providers?.whatsappTemplates[event] ? 'ready' : 'missing'}</span></label>)}</div></div>
      <div><h4 className="mb-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#a88243]">Admin email events</h4><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{adminEvents.map(event => <label key={event} className="flex items-center gap-2 rounded-lg bg-[#fffdfa] p-2.5 text-xs text-[#49352f]"><input className={input} type="checkbox" checked={Boolean(settings.events[event])} onChange={e => setSettings(s => ({ ...s, events: { ...s.events, [event]: e.target.checked } }))}/>{eventLabels[event]}</label>)}</div></div>
      <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><Save size={14}/>{saving ? 'Saving…' : 'Save notification settings'}</button>
    </div>
    <div className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-serif text-lg text-[#32101E]">Delivery history</h3><p className="mt-1 text-xs text-[#806f65]">Most recent 100 attempts. Failed notifications can be safely retried up to five times.</p></div><span className="text-xs text-[#806f65]">{deliveries.length} records</span></div>
      {!deliveries.length ? <p className="rounded-xl bg-[#fffdfa] p-5 text-center text-xs text-[#806f65]">No customer email or WhatsApp events have been generated.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="border-b border-[#eadfd5] text-[10px] uppercase tracking-wider text-[#806f65]"><tr><th className="py-2 pr-3">Event / recipient</th><th className="py-2 pr-3">Order / entity</th><th className="py-2 pr-3">Channel</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Updated</th><th className="py-2">Action</th></tr></thead><tbody>{deliveries.map(delivery => <tr key={delivery.id} className="border-b border-[#f1e9e2] align-top"><td className="py-3 pr-3"><p className="font-semibold text-[#32101E]">{eventLabels[delivery.eventType] || delivery.eventType}</p><p className="mt-1 text-[10px] text-[#806f65]">{delivery.audience} · {delivery.recipient}</p></td><td className="py-3 pr-3">{delivery.orderId || delivery.entityId || '—'}<span className="block mt-1 text-[10px] text-[#806f65]">{delivery.returnId || (delivery.entityType === 'inquiry' ? `Inquiry · ${delivery.entityId}` : delivery.entityId)}{delivery.refundAmount !== null ? ` · ₹${delivery.refundAmount.toFixed(2)}` : ''}</span></td><td className="py-3 pr-3 capitalize">{delivery.channel}</td><td className="py-3 pr-3"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${delivery.status === 'failed' ? 'bg-rose-50 text-rose-800' : delivery.status === 'not_configured' ? 'bg-amber-50 text-amber-800' : delivery.status === 'delivered' || delivery.status === 'read' ? 'bg-emerald-50 text-emerald-800' : 'bg-[#f5eee8] text-[#5b112b]'}`}>{deliveryStatus(delivery.status)}</span>{delivery.lastError && <p className="mt-1 max-w-[240px] text-[10px] text-rose-700">{delivery.lastError}</p>}</td><td className="py-3 pr-3 whitespace-nowrap">{new Date(delivery.updatedAt).toLocaleString()}</td><td className="py-3">{delivery.status === 'failed' && delivery.attemptCount < 5 ? <button type="button" disabled={retryingId === delivery.id} onClick={() => void retry(delivery)} className="inline-flex items-center gap-1 rounded-lg border border-[#e8ddd5] px-2.5 py-1.5 text-[10px] font-semibold text-[#5b112b] disabled:opacity-50">{retryingId === delivery.id ? <RefreshCw className="animate-spin" size={12}/> : <RotateCcw size={12}/>}Retry</button> : <span className="text-[10px] text-[#a08e83]">{delivery.attemptCount ? `${delivery.attemptCount} attempt${delivery.attemptCount === 1 ? '' : 's'}` : '—'}</span>}</td></tr>)}</tbody></table></div>}
    </div>
  </section>;
};
