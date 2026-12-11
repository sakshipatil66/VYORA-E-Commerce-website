import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, ExternalLink, Inbox, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { AdminNotificationSummary } from '../../types';
import { AdminNotificationChannels } from './AdminNotificationChannels';

type Props = {
  onUnreadCountChange: (count: number) => void;
  onNavigate: (target: string) => void;
  canNavigate: (target: string) => boolean;
  mode: 'preview' | 'full' | 'hidden';
};

export const AdminNotifications: React.FC<Props> = ({ onUnreadCountChange, onNavigate, canNavigate, mode }) => {
  const [data, setData] = useState<AdminNotificationSummary | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await api.adminNotifications();
      setData(result);
      onUnreadCountChange(result.unreadCount);
      setError('');
    } catch (cause) {
      setError((cause as Error).message || 'Could not load notifications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 45000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const visible = useMemo(
    () => (data?.notifications ?? []).filter(item => filter === 'all' || !item.isRead),
    [data, filter]
  );

  const markRead = async (id: string) => {
    const item = data?.notifications.find(entry => entry.id === id);
    if (!item || item.isRead) return;
    setBusyId(id);
    try {
      await api.markAdminNotificationRead(id);
      await refresh(true);
    } catch (cause) {
      setError((cause as Error).message || 'Could not mark notification as read.');
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    if (!data?.unreadCount || markingAll) return;
    setMarkingAll(true);
    try {
      await api.markAllAdminNotificationsRead();
      await refresh(true);
    } catch (cause) {
      setError((cause as Error).message || 'Could not mark notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const severityClass = (severity: string) => {
    if (severity === 'critical') return 'admin-severity-critical';
    if (severity === 'warning') return 'admin-severity-warning';
    if (severity === 'success') return 'admin-severity-success';
    return 'admin-severity-info';
  };

  const dateLabel = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN', {
      dateStyle: 'medium', timeStyle: 'short'
    });
  };

  if (mode === 'hidden') return null;

  if (mode === 'preview') {
    const recent = (data?.notifications ?? []).slice(0, 3);
    return (
      <section className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DDD5] bg-[#F6F1EC] px-4 py-4 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#5B112B] text-[#C5A46D]"><Bell size={16} /></span>
            <div>
              <h2 className="font-serif text-lg text-[#32101E]">Smart alerts</h2>
              <p className="text-[10px] text-[#755f56]">{data?.unreadCount ?? 0} unread · updates automatically</p>
            </div>
          </div>
          <button type="button" onClick={() => onNavigate('notifications')} className="rounded-xl border border-[#E8DDD5] bg-white px-3 py-2 text-[10px] font-semibold text-[#5B112B] hover:bg-[#E8DDD5]">Open notifications</button>
        </div>
        {error && <p role="alert" className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-700">{error}</p>}
        {loading ? (
          <div className="p-5 text-xs text-[#88786e]">Loading alerts…</div>
        ) : recent.length ? (
          <div className="space-y-1">
            {recent.map(item => (
              <button key={item.id} type="button" onClick={() => item.isRead ? (canNavigate(item.targetTab) && onNavigate(item.targetTab)) : void markRead(item.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#F6F1EC] sm:px-5">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.isRead ? 'bg-[#E8DDD5]' : 'bg-[#742D49]'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-[#32101E]">{item.title}</span>
                  <span className="mt-1 block truncate text-[10px] text-[#755f56]">{item.message}</span>
                </span>
                <span className="shrink-0 text-[9px] text-[#9a897f]">{dateLabel(item.createdAt)}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="px-5 py-7 text-center text-xs text-[#88786e]">No alerts yet. New store and operational updates will appear here.</div>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <AdminNotificationChannels />
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E8DDD5] bg-white p-4 shadow-[0_5px_22px_rgba(50,16,30,0.045)] sm:flex-row sm:items-center sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F5EEE8] text-[#742D49]"><Bell size={19} /></span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C5A46D]">Atelier · admin workspace</p>
            <h2 className="mt-1 font-serif text-2xl text-[#32101E] sm:text-3xl">Smart Alerts &amp; Notifications</h2>
            <p className="mt-1 text-xs text-[#88786e]">Store activity, operational updates and important notifications.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void refresh(true)} disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-[#e8ddd5] bg-white px-3 py-2 text-xs font-semibold text-[#5B112B] disabled:opacity-50">
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
          <button type="button" onClick={() => void markAllRead()} disabled={!data?.unreadCount || markingAll}
            className="inline-flex items-center gap-2 rounded-xl bg-[#5B112B] px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
            <Check size={14} /> {markingAll ? 'Updating…' : 'Mark all read'}
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8DDD5] bg-[#fffdfa] p-3 sm:p-4">
        <div className="flex gap-2">
          {(['all', 'unread'] as const).map(value => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
              className={`rounded-full px-4 py-2 text-xs font-semibold capitalize ${filter === value ? 'bg-[#5B112B] text-white' : 'bg-[#f4ede6] text-[#755f56]'}`}>
              {value === 'all' ? `All (${data?.notifications.length ?? 0})` : `Unread (${data?.unreadCount ?? 0})`}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-[#9a897f]">Auto-refreshes every 45 seconds</span>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}

      {loading ? (
        <div className="rounded-2xl border border-[#E8DDD5] bg-white p-10 text-center text-sm text-[#88786e]">
          <RefreshCw className="mx-auto mb-3 animate-spin" size={20} /> Loading alerts…
        </div>
      ) : visible.length ? (
        <div className="space-y-3">
          {visible.map(item => (
            <article key={item.id} className={`admin-alert-card admin-alert-${item.severity} rounded-2xl border border-[#E8DDD5] border-l-4 bg-white p-4 shadow-sm sm:p-5`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 gap-3">
                  <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${severityClass(item.severity)}`}>
                    <Bell size={16} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#32101E]">{item.title}</h3>
                      {!item.isRead && <span className="rounded-full bg-[#f5e8ec] px-2 py-0.5 text-[9px] font-bold uppercase text-[#742D49]">New</span>}
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold capitalize ${severityClass(item.severity)}`}>{item.severity}</span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-[#755f56]">{item.message}</p>
                    <p className="mt-2 text-[10px] text-[#a08e83]">{dateLabel(item.createdAt)}</p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                  {canNavigate(item.targetTab) && (
                    <button type="button" onClick={() => onNavigate(item.targetTab)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e8ddd5] px-3 py-2 text-[10px] font-semibold text-[#5B112B]">
                      View <ExternalLink size={12} />
                    </button>
                  )}
                  {!item.isRead && (
                    <button type="button" onClick={() => void markRead(item.id)} disabled={busyId === item.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#f4ede6] px-3 py-2 text-[10px] font-semibold text-[#5B112B] disabled:opacity-50">
                      <Check size={12} /> {busyId === item.id ? 'Saving…' : 'Mark read'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#dfd0c4] bg-[#fffdfa] px-5 py-12 text-center">
          <Inbox className="mx-auto mb-3 text-[#C5A46D]" size={28} />
          <h3 className="font-serif text-lg text-[#32101E]">{filter === 'unread' ? "You're all caught up" : 'No alerts yet'}</h3>
          <p className="mt-1 text-xs text-[#88786e]">{filter === 'unread' ? 'There are no unread notifications.' : 'New store and operational alerts will appear here.'}</p>
        </div>
      )}
    </section>
  );
};
