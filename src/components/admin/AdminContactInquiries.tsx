import React, { useEffect, useMemo, useState } from 'react';
import { Mail, RefreshCw, Search } from 'lucide-react';
import { api, ContactInquiry } from '../../lib/api';
import { ModuleDistribution, ModuleMetrics } from './AdminModuleCharts';

const statuses: ContactInquiry['status'][] = ['new', 'in_progress', 'resolved'];
const labelStatus = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export const AdminContactInquiries: React.FC = () => {
  const [items, setItems] = useState<ContactInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [savingId, setSavingId] = useState('');
  const [notice, setNotice] = useState('');
  const load = async () => { setLoading(true); try { const response = await api.adminContactInquiries(); setItems(response.inquiries); setError(''); } catch (cause) { setError((cause as Error).message || 'Could not load contact inquiries.'); } finally { setLoading(false); } };
  useEffect(() => { void load(); }, []);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => (statusFilter === 'all' || item.status === statusFilter) && (!needle || [item.name, item.email, item.subject, item.message].some((value) => value.toLowerCase().includes(needle))));
  }, [items, query, statusFilter]);
  const updateStatus = async (item: ContactInquiry, status: ContactInquiry['status']) => {
    setSavingId(item.id); setError(''); setNotice('');
    try { const result = await api.updateContactInquiry(item.id, status); setItems((current) => current.map((entry) => entry.id === item.id ? result.inquiry : entry)); setNotice(`Inquiry marked ${labelStatus(status).toLowerCase()}.`); }
    catch (cause) { setError((cause as Error).message || 'Could not update this inquiry.'); }
    finally { setSavingId(''); }
  };
  return <section className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a88243]">Concierge desk</p><h2 className="mt-1 font-serif text-3xl text-[#3b191e]">Contact inquiries</h2><p className="mt-2 text-sm text-[#83736b]">Messages submitted through the live storefront contact form.</p></div><button type="button" disabled={loading} onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-[#e7dbd0] bg-white px-3 py-2.5 text-xs font-semibold text-[#705d55] hover:bg-[#faf5f0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60 disabled:opacity-50 cursor-pointer"><RefreshCw size={14} className={loading ? 'animate-spin' : ''}/> Refresh</button></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">{error}</p>}{notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
    <ModuleMetrics items={[{ label: 'Total inquiries', value: items.length }, { label: 'New', value: items.filter((item) => item.status === 'new').length }, { label: 'In progress', value: items.filter((item) => item.status === 'in_progress').length }, { label: 'Resolved', value: items.filter((item) => item.status === 'resolved').length }]} />
    <ModuleDistribution title="Inquiry status distribution" items={statuses.map((status) => ({ label: labelStatus(status), value: items.filter((item) => item.status === status).length, color: status === 'resolved' ? 'bg-emerald-600' : status === 'in_progress' ? 'bg-amber-500' : 'bg-[#742D49]' }))} />
    <div className="flex flex-col gap-2 rounded-2xl border border-[#eadfd5] bg-white p-3 sm:flex-row"><label className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9c8980]"/><input aria-label="Search contact inquiries" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email, subject or message" className="w-full rounded-full border border-[#e9ded5] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#9a5d69] focus-visible:ring-2 focus-visible:ring-[#742D49]/35"/></label><select aria-label="Filter inquiries by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-full border border-[#e9ded5] bg-white px-3 py-2 text-xs text-[#5b4b44] outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/35"><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{labelStatus(status)}</option>)}</select></div>
    <div className="overflow-hidden rounded-2xl border border-[#eadfd5] bg-white">{loading ? <div className="space-y-3 p-5">{[1, 2, 3].map((n) => <div key={n} className="h-20 animate-pulse rounded-xl bg-[#f1e9e1]"/>)}</div> : filtered.length ? <div className="space-y-1">{filtered.map((item) => <article key={item.id} className="grid min-w-0 gap-3 px-4 py-4 sm:px-5 md:grid-cols-[1fr_2fr_auto] md:items-start"><div className="min-w-0"><h3 className="break-words text-sm font-semibold text-[#49352f]">{item.subject || 'Customer inquiry'}</h3><p className="mt-1 break-all text-xs text-[#88786e]">{item.name} · <a className="text-[#7a2440] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60 rounded" href={`mailto:${encodeURIComponent(item.email)}`}>{item.email}</a></p><time className="mt-2 block text-[10px] text-[#9a897f]">{new Date(item.createdAt).toLocaleString('en-IN')}</time></div><p className="whitespace-pre-wrap break-words text-xs leading-5 text-[#624e46]">{item.message}</p><label className="text-[10px] font-semibold uppercase tracking-wide text-[#8b7a71]">Status<select aria-label={`Status for ${item.subject || 'inquiry'}`} disabled={savingId === item.id} value={item.status} onChange={(event) => void updateStatus(item, event.target.value as ContactInquiry['status'])} className="mt-1 block w-full rounded-lg border border-[#e7dbd0] bg-white px-2.5 py-2 text-xs normal-case tracking-normal text-[#49352f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60 disabled:opacity-60">{statuses.map((status) => <option key={status} value={status}>{labelStatus(status)}</option>)}</select></label></article>)}</div> : <div className="p-10 text-center"><Mail className="mx-auto h-8 w-8 text-[#bfa779]"/><p className="mt-3 font-serif text-xl text-[#3b191e]">{items.length ? 'No inquiries match these filters' : 'No inquiries yet'}</p><p className="mt-1 text-xs text-[#88786e]">{items.length ? 'Adjust the search or status filter.' : 'New storefront messages will appear here.'}</p></div>}</div>
  </section>;
};
