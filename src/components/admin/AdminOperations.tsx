import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, RotateCcw, Search, ShieldCheck, X } from 'lucide-react';
import { api } from '../../lib/api';
import { AdminAuditLogResponse, CmsPermission, StaffMember, StaffRole, User } from '../../types';
import { ModuleDistribution, ModuleMetrics } from './AdminModuleCharts';
import { AdminConfirmModal } from './AdminConfirmModal';

const roles: { id: StaffRole; label: string }[] = [
  { id: 'super_admin', label: 'Super Admin' }, { id: 'admin', label: 'Admin' },
  { id: 'content_manager', label: 'Content Manager' }, { id: 'order_manager', label: 'Order Manager' },
  { id: 'inventory_manager', label: 'Inventory Manager' }, { id: 'customer_support', label: 'Customer Support' }, { id: 'analyst', label: 'Analyst' }
];
const permissionLabels: Partial<Record<CmsPermission,string>> = {
  view_overview:'Dashboard',manage_products:'Products',manage_inventory:'Inventory',manage_categories:'Categories',
  manage_orders:'Orders',manage_shipping:'Shipping',manage_returns:'Returns',manage_refunds:'Refunds',
  manage_customers:'Customers',manage_coupons:'Coupons',view_reports:'Reports',manage_notifications:'Notifications',
  manage_staff:'Admin management',view_audit_logs:'Activity logs',view_advanced_analytics:'Advanced analytics',
  manage_banners:'Banners',manage_seo:'SEO',manage_campaigns:'Campaigns',manage_cms:'CMS content',manage_media:'Media library',
  manage_contact:'Contact inquiries',manage_settings:'Settings',manage_reviews:'Reviews'
};
const roleCaps: Record<StaffRole,CmsPermission[]> = {
  super_admin:Object.keys(permissionLabels) as CmsPermission[],
  admin:Object.keys(permissionLabels) as CmsPermission[],
  order_manager:['view_overview','manage_orders','manage_shipping','manage_returns','manage_refunds','manage_customers','manage_contact','manage_notifications'],
  inventory_manager:['view_overview','manage_products','manage_inventory','manage_returns','view_reports','manage_notifications'],
  customer_support:['view_overview','manage_orders','manage_customers','manage_returns','manage_contact','manage_notifications'],
  content_manager:['view_overview','manage_cms','manage_banners','manage_media','manage_seo','view_reports'],
  analyst:['view_overview','view_reports','view_advanced_analytics']
};
const roleColors: Record<StaffRole, string> = {
  super_admin: '#5B112B',
  admin: '#742D49',
  content_manager: '#C5A46D',
  order_manager: '#9B5D68',
  inventory_manager: '#758C78',
  customer_support: '#9E7B56',
  analyst: '#C47D42'
};

const StaffRoleDistribution: React.FC<{ staff: StaffMember[] }> = ({ staff }) => {
  const entries = roles.map((role) => ({
    ...role,
    count: staff.filter((member) => member.staffRole === role.id).length,
    color: roleColors[role.id]
  }));
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  let cursor = 0;
  const stops = entries.flatMap((entry) => {
    if (!total || !entry.count) return [];
    const start = cursor;
    cursor += (entry.count / total) * 100;
    return [`${entry.color} ${start}% ${cursor}%`];
  });

  return (
    <section className="min-w-0 rounded-2xl border border-[#eadfd5] bg-white p-4 shadow-[0_5px_18px_rgba(50,16,30,.04)] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-serif text-lg text-[#32101E]">Staff role distribution</h3>
        <span className="text-[10px] font-semibold text-[#8b7a71]">{total} accounts</span>
      </div>
      {total ? (
        <div className="mt-5 grid items-center gap-5 sm:grid-cols-[150px_minmax(0,1fr)]">
          <div
            className="mx-auto grid h-36 w-36 place-items-center rounded-full"
            role="img"
            aria-label={`Staff role distribution across ${total} administrator accounts`}
            style={{ background: `conic-gradient(${stops.join(', ')})` }}
          >
            <div className="grid h-24 w-24 place-content-center rounded-full bg-white text-center shadow-inner">
              <strong className="font-serif text-2xl tabular-nums text-[#32101E]">{total}</strong>
              <span className="text-[9px] uppercase tracking-[.12em] text-[#8b7a71]">staff</span>
            </div>
          </div>
          <ul className="grid min-w-0 gap-x-5 gap-y-2 sm:grid-cols-2">
            {entries.map((entry) => (
              <li key={entry.id} className={`flex min-w-0 items-center justify-between gap-3 rounded-lg px-2 py-1.5 ${entry.count ? 'bg-[#fcf9f6]' : ''}`}>
                <span className="flex min-w-0 items-center gap-2 text-[11px] text-[#624e46]">
                  <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />
                  <span className="truncate">{entry.label}</span>
                </span>
                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#32101E]">
                  {entry.count} <span className="font-normal text-[#96847a]">{total ? `${Math.round(entry.count / total * 100)}%` : ''}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-4 rounded-xl bg-[#fbf8f5] p-4 text-center text-xs text-[#897970]">No staff accounts are available for this chart.</p>
      )}
    </section>
  );
};

const dateTime = (date: string) => { const value = new Date(date); return Number.isNaN(value.getTime()) ? date : value.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }); };
const human = (text: string) => text.replace(/[._]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
const downloadCsv = (filename: string, rows: unknown[][]) => {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const AdminOperations: React.FC<{ currentUser: User | null; initialView?: 'staff' | 'activity' }> = ({ currentUser, initialView = 'staff' }) => {
  const view = initialView;
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [logData, setLogData] = useState<AdminAuditLogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editingPermissionsFor,setEditingPermissionsFor]=useState('');
  const [permissionDraft,setPermissionDraft]=useState<CmsPermission[]>([]);
  const [editProfile,setEditProfile]=useState<StaffMember|null>(null);
  const [profileDraft,setProfileDraft]=useState({name:'',email:'',phone:''});
  const [profileError,setProfileError]=useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', staffRole: 'content_manager' as StaffRole });
  const [createError, setCreateError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showRoleMatrix, setShowRoleMatrix] = useState(false);
  const [logPage, setLogPage] = useState(1);
  const [logActorFilter, setLogActorFilter] = useState('');
  const [logActionFilter, setLogActionFilter] = useState('');
  const [logEntityFilter, setLogEntityFilter] = useState('');
  const [logResultFilter, setLogResultFilter] = useState<'all' | 'success' | 'failure'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [logFromDate, setLogFromDate] = useState('');
  const [logToDate, setLogToDate] = useState('');
  const [pendingAction, setPendingAction] = useState<
    | { type: 'role'; member: StaffMember; nextRole: StaffRole }
    | { type: 'toggle'; member: StaffMember }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const isSuper = currentUser?.role === 'admin' && (!currentUser.staffRole || currentUser.staffRole === 'super_admin' || currentUser.staffRole === 'admin' || !!currentUser.permissions?.includes('manage_staff'));


  const load = async () => {
    setLoading(true); setError('');
    try {
      if (view === 'staff') { const response = await api.adminStaff(); setStaff(response.staff); }
      else setLogData(await api.adminAuditLogs({
        page: logPage,
        pageSize: 25,
        actorId: logActorFilter || undefined,
        action: logActionFilter || undefined,
        entity: logEntityFilter || undefined,
        result: logResultFilter,
        search: logSearch || undefined,
        from: logFromDate || undefined,
        to: logToDate || undefined
      }));
    } catch (cause) { setError((cause as Error).message || 'Could not load this section.'); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, logSearch ? 200 : 0);
    return () => window.clearTimeout(timer);
  }, [view, logPage, logActorFilter, logActionFilter, logEntityFilter, logResultFilter, logSearch, logFromDate, logToDate]);

  useEffect(() => {
    if (!editProfile && !showCreate) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        if (editProfile) {
          setEditProfile(null);
          setProfileError('');
        } else if (showCreate) {
          setShowCreate(false);
          setCreateError('');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editProfile, showCreate, saving]);

  const displayedLogs = useMemo(() => {
    const raw = logData?.logs || [];
    const q = logSearch.trim().toLowerCase();
    const fromMs = logFromDate ? Date.parse(`${logFromDate}T00:00:00.000Z`) : Number.NEGATIVE_INFINITY;
    const toMs = logToDate ? Date.parse(`${logToDate}T23:59:59.999Z`) : Number.POSITIVE_INFINITY;
    return raw.filter((log) => {
      if (logResultFilter !== 'all' && log.result !== logResultFilter) return false;
      if (logFromDate || logToDate) {
        const ms = Date.parse(log.createdAt);
        if (!Number.isFinite(ms) || ms < fromMs || ms > toMs) return false;
      }
      if (!q) return true;
      const safeMeta = Object.keys(log.metadata || {})
        .filter((key) => !/(password|token|secret|payment|card)/i.test(key))
        .map((key) => `${key} ${String(log.metadata[key])}`)
        .join(' ');
      return [log.actorName, log.actorRole, log.action, log.targetEntity, log.targetId, log.ipAddress, safeMeta]
        .some((val) => (val || '').toLowerCase().includes(q));
    });
  }, [logData?.logs, logResultFilter, logSearch, logFromDate, logToDate]);

  const exportAuditLogsCsv = () => {
    const rows = [
      ['Timestamp', 'Actor', 'Role', 'Action', 'Entity', 'Target ID', 'Result', 'IP Address', 'Details'],
      ...displayedLogs.map((log) => {
        const safeMeta = Object.keys(log.metadata || {})
          .filter((key) => !/(password|token|secret|payment|card)/i.test(key))
          .map((key) => `${human(key)}: ${String(log.metadata[key])}`)
          .join(' | ');
        return [
          log.createdAt,
          log.actorName,
          log.actorRole,
          log.action,
          log.targetEntity,
          log.targetId || '',
          log.result,
          log.ipAddress || '',
          safeMeta
        ];
      })
    ];
    downloadCsv(`vyora-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  const validateStaffFields = (input: { name: string; email: string; phone: string; password?: string; requirePassword?: boolean }) => {
    const trimmedName = input.name.trim();
    const trimmedEmail = input.email.trim().toLowerCase();
    const trimmedPhone = input.phone.trim();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return { error: 'Enter a full name between 2 and 100 characters.', trimmedName, trimmedEmail, trimmedPhone };
    }
    if (!trimmedEmail || trimmedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return { error: 'Enter a valid email address.', trimmedName, trimmedEmail, trimmedPhone };
    }
    if (trimmedPhone) {
      const digits = trimmedPhone.replace(/\D/g, '');
      if (!/^[+\d\s()-]+$/.test(trimmedPhone) || digits.length < 10 || digits.length > 15) {
        return { error: 'Phone number must contain 10 to 15 digits (or leave it blank).', trimmedName, trimmedEmail, trimmedPhone };
      }
    }
    if (input.requirePassword) {
      const pwd = input.password ?? '';
      if (!pwd.trim() || pwd.length < 12 || pwd.length > 1024) {
        return { error: 'Temporary password must be at least 12 characters and cannot be blank spaces.', trimmedName, trimmedEmail, trimmedPhone };
      }
    }
    return { error: '', trimmedName, trimmedEmail, trimmedPhone };
  };

  const updateStaff = async (
    member: StaffMember,
    values: Partial<StaffMember>,
    onModalError?: (msg: string) => void
  ): Promise<boolean> => {
    setError(''); setNotice('');
    try {
      const response = await api.updateAdminStaff(member.id, values);
      setStaff((current) => current.map((item) => item.id === member.id ? response.staff : item));
      setNotice('Administrator settings saved.');
      return true;
    } catch (cause) {
      const msg = (cause as Error).message || 'Could not save administrator settings.';
      if (onModalError) onModalError(msg);
      else setError(msg);
      return false;
    }
  };
  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editProfile) return;
    setProfileError('');
    const check = validateStaffFields(profileDraft);
    if (check.error) {
      setProfileError(check.error);
      return;
    }
    setSaving(true);
    try {
      const ok = await updateStaff(
        editProfile,
        { name: check.trimmedName, email: check.trimmedEmail, phone: check.trimmedPhone },
        setProfileError
      );
      if (ok) {
        setEditProfile(null);
        setProfileError('');
      }
    } finally {
      setSaving(false);
    }
  };
  const createStaff = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateError('');
    setError('');
    const check = validateStaffFields({ ...form, requirePassword: true });
    if (check.error) {
      setCreateError(check.error);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        name: check.trimmedName,
        email: check.trimmedEmail,
        phone: check.trimmedPhone
      };
      const response = await api.createAdminStaff(payload);
      setStaff((current) => [response.staff, ...current]);
      setShowCreate(false);
      setCreateError('');
      setForm({ name:'',email:'',phone:'',password:'',staffRole:'content_manager' });
      setNotice('Administrator account created. Share the initial password securely.');
    }
    catch (cause) { setCreateError((cause as Error).message || 'Could not create administrator.'); }
    finally { setSaving(false); }
  };

  const base = 'rounded-xl border border-[#E8DDD5] bg-white px-3 py-2 text-xs text-[#49352f] outline-none focus:border-[#742D49] focus-visible:ring-2 focus-visible:ring-[#742D49]/35';
  return <section className="space-y-5">
    <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#C5A46D]">Governance</p><h2 className="mt-1 font-serif text-3xl text-[#32101E]">Admin operations</h2><p className="mt-2 text-sm text-[#83736b]">Manage administrator access and review the server-recorded activity trail.</p></div>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</div>}{notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}
    {view === 'staff' && <><ModuleMetrics items={[{label:'Staff count',value:staff.length},{label:'Active accounts',value:staff.filter(member=>member.isActive).length},{label:'Inactive accounts',value:staff.filter(member=>!member.isActive).length},{label:'Roles in use',value:new Set(staff.map(member=>member.staffRole)).size}]}/><StaffRoleDistribution staff={staff}/></>}
    {view === 'activity' && logData && <><ModuleMetrics items={[{label:'Total activities',value:logData.total},{label:'Login events',value:logData.logs.filter(log=>log.action.startsWith('login.')).length,detail:'On the current page'},{label:'Content changes',value:logData.logs.filter(log=>/content|banner|media|story/i.test(log.action+' '+log.targetEntity)).length,detail:'On the current page'},{label:'Order operations',value:logData.logs.filter(log=>/order|shipment|refund|return/i.test(log.action+' '+log.targetEntity)).length,detail:'On the current page'}]}/><ModuleDistribution title="Activity groups · current page" items={[{label:'Login events',value:logData.logs.filter(log=>log.action.startsWith('login.')).length},{label:'Content changes',value:logData.logs.filter(log=>/content|banner|media|story/i.test(log.action+' '+log.targetEntity)).length,color:'bg-[#C5A46D]'},{label:'Order operations',value:logData.logs.filter(log=>/order|shipment|refund|return/i.test(log.action+' '+log.targetEntity)).length,color:'bg-sky-600'},{label:'Other actions',value:logData.logs.filter(log=>!(/login\.|content|banner|media|story|order|shipment|refund|return/i.test(log.action+' '+log.targetEntity))).length,color:'bg-slate-500'}]}/></>}
    {view === 'staff' && <div className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white"><div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><h3 className="font-serif text-xl text-[#32101E]">Administrator accounts</h3><p className="mt-1 text-xs text-[#88786e]">Roles set a maximum permission scope. Custom permissions can only narrow that scope.</p></div><div className="flex flex-wrap items-center gap-2"><button type="button" aria-expanded={showRoleMatrix} onClick={() => setShowRoleMatrix((v) => !v)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8DDD5] bg-[#fdfbf9] px-3.5 py-2 text-xs font-semibold text-[#5B112B] hover:border-[#C5A46D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60">{showRoleMatrix ? 'Hide role matrix' : 'Review role matrix'}</button>{isSuper && <button type="button" onClick={() => { setCreateError(''); setShowCreate(true); }} className="inline-flex items-center gap-2 rounded-xl bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60"><Plus size={14}/> Add administrator</button>}</div></div>
      {showRoleMatrix && (
        <div className="mx-4 mb-4 rounded-2xl border border-[#E8DDD5] bg-[#faf6f2] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">RBAC Capability Ceilings</p>
              <h4 className="font-serif text-lg text-[#32101E]">Role &amp; permission matrix</h4>
            </div>
            <span className="text-[11px] text-[#79675e]">Enforced on both backend API routes &amp; dashboard views</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {roles.map((role) => (
              <div key={role.id} className="rounded-xl border border-[#eadfd5] bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-[#32101E]">
                    <i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: roleColors[role.id] }} />
                    {role.label}
                  </span>
                  <span className="rounded-full bg-[#f6efe9] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5B112B]">
                    {roleCaps[role.id].length} rights
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {roleCaps[role.id].map((perm) => (
                    <span key={perm} className="rounded border border-[#eee4dc] bg-[#fdfbf9] px-1.5 py-0.5 text-[10px] text-[#624e46]">
                      {permissionLabels[perm] || human(perm)}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {loading ? <div className="space-y-3 p-5">{[1,2,3].map((n)=><div key={n} className="h-14 animate-pulse rounded-xl bg-[#f1e9e1]"/>)}</div> : staff.length ? <div className="space-y-3 p-4">{staff.map((member) => <div key={member.id} className="rounded-2xl border border-[#E8DDD5] bg-[#FFFCF9] p-4 shadow-sm"><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(180px,1fr)_minmax(0,1fr)_auto] xl:items-center"><div className="min-w-0"><p className="text-sm font-semibold text-[#49352f]">{member.name}{member.id === currentUser?.id && <span className="ml-2 text-xs text-[#C5A46D]">You</span>}</p><p className="truncate text-xs text-[#88786e]">{member.email}</p><div className="mt-2 flex flex-wrap gap-2"><span className="inline-flex items-center rounded-lg border border-[#E8DDD5] bg-[#F6F1EC] px-2.5 py-1.5 text-[11px] text-[#79675e]">Last login · {member.lastLoginAt ? dateTime(member.lastLoginAt) : "No login recorded"}</span><span className="inline-flex items-center rounded-lg border border-[#E8DDD5] bg-white px-2.5 py-1.5 text-[11px] text-[#79675e]">{member.activityCount} recorded actions</span></div>{isSuper&&<button type="button" onClick={()=>{setProfileError('');setEditProfile(member);setProfileDraft({name:member.name,email:member.email,phone:member.phone});}} className="mt-1.5 rounded text-[11px] font-semibold text-[#742D49] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60">Edit profile</button>}</div><select disabled={!isSuper || (member.id === currentUser?.id && member.staffRole === 'super_admin' && staff.filter((person)=>person.staffRole==='super_admin'&&person.isActive).length===1)} aria-label={`Role for ${member.name}`} className={`${base} w-full min-w-0`} value={member.staffRole} onChange={(e)=>{const nextRole=e.target.value as StaffRole;if(nextRole!==member.staffRole)setPendingAction({type:'role',member,nextRole});}}>{roles.map((role)=><option key={role.id} value={role.id}>{role.label}</option>)}</select><div className="flex flex-wrap items-center gap-2 text-[11px] text-[#79675e]"><span className="inline-flex items-center rounded-lg border border-[#E8DDD5] bg-white px-2.5 py-1.5">{member.permissions.length} access rights</span><span className="inline-flex items-center rounded-lg border border-[#E8DDD5] bg-[#F6F1EC] px-2.5 py-1.5">Last activity · {member.lastActivityAt ? dateTime(member.lastActivityAt) : "No activity recorded"}</span>{isSuper&&<button type="button" aria-expanded={editingPermissionsFor===member.id} onClick={()=>{setEditingPermissionsFor(editingPermissionsFor===member.id?'':member.id);setPermissionDraft(member.permissions);}} className="ml-2 rounded font-semibold text-[#742D49] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60">Edit</button>}</div><div className="flex justify-start xl:justify-end"><button type="button" disabled={!isSuper || member.id === currentUser?.id || (member.staffRole==='super_admin' && member.isActive && staff.filter((person)=>person.staffRole==='super_admin'&&person.isActive).length===1)} onClick={()=>setPendingAction({type:'toggle',member})} className={`rounded-full px-3 py-1.5 text-[11px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60 ${member.isActive?'bg-emerald-50 text-emerald-700':'bg-stone-100 text-stone-500'} disabled:cursor-not-allowed disabled:opacity-50`}>{member.isActive?'Active':'Inactive'}</button></div></div>{editingPermissionsFor===member.id&&<div className="mt-4 rounded-xl border border-[#E8DDD5] bg-[#fcf8f4] p-4"><p className="mb-3 text-[10px] font-bold uppercase tracking-wider text-[#79675e]">Allowed permissions · role ceiling: {member.staffRole.replace('_',' ')}</p><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{roleCaps[member.staffRole].map((permission)=><label key={permission} className="flex items-center gap-2 text-xs text-[#624e46]"><input type="checkbox" checked={permissionDraft.includes(permission)} onChange={(e)=>setPermissionDraft((current)=>e.target.checked?[...new Set([...current,permission])]:current.filter((item)=>item!==permission))}/>{permissionLabels[permission]||human(permission)}</label>)}</div><div className="mt-3 flex justify-end gap-2"><button type="button" onClick={()=>setEditingPermissionsFor('')} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60">Cancel</button><button type="button" onClick={async()=>{const ok=await updateStaff(member,{permissions:permissionDraft});if(ok)setEditingPermissionsFor('');}} className="rounded-lg bg-[#5B112B] px-3 py-2 text-xs font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60">Save permissions</button></div></div>}</div>)}</div> : <p className="p-8 text-center text-sm text-[#88786e]">No administrator accounts were found.</p>}
      {!isSuper && <p className="px-5 py-3 text-[11px] text-[#8a786e]">Administrator access changes are restricted to authorized administrators.</p>}
    </div>}
    {view === 'activity' && (
      <div className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DDD5] px-5 py-4">
          <div>
            <h3 className="font-serif text-xl text-[#32101E]">Activity timeline</h3>
            <p className="mt-1 text-xs text-[#88786e]">Append-only audit records from backend workflows. Passwords, tokens, and payment secrets are excluded.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(logActorFilter || logActionFilter || logEntityFilter || logResultFilter !== 'all' || logSearch || logFromDate || logToDate) && (
              <button
                type="button"
                onClick={() => {
                  setLogPage(1);
                  setLogActorFilter('');
                  setLogActionFilter('');
                  setLogEntityFilter('');
                  setLogResultFilter('all');
                  setLogSearch('');
                  setLogFromDate('');
                  setLogToDate('');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#e7dbd0] px-3 py-1.5 text-[11px] font-semibold text-[#6b5a52] hover:bg-[#faf4ef]"
              >
                <RotateCcw size={12} /> Reset
              </button>
            )}
            <button
              type="button"
              onClick={exportAuditLogsCsv}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e7dbd0] bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#5B112B] hover:border-[#C5A46D] hover:bg-[#faf5ef]"
            >
              <Download size={12} /> Export CSV
            </button>
          </div>
        </div>

        {/* Audit Log Filters */}
        <div className="grid gap-2.5 border-b border-[#E8DDD5] bg-[#fdfbf9] p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[1.4fr_1fr_1fr_1fr_auto_auto_auto]">
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9c8980]" />
            <input
              aria-label="Search audit logs"
              value={logSearch}
              onChange={(e) => { setLogPage(1); setLogSearch(e.target.value); }}
              placeholder="Search target ID, actor, IP or notes…"
              className={`${base} w-full pl-8`}
            />
          </label>
          <select
            aria-label="Filter logs by actor"
            value={logActorFilter}
            onChange={(e) => { setLogPage(1); setLogActorFilter(e.target.value); }}
            className={base}
          >
            <option value="">All administrators</option>
            {(logData?.actors || []).map((actor) => (
              <option key={actor.id} value={actor.id}>{actor.name}</option>
            ))}
          </select>
          <select
            aria-label="Filter logs by action"
            value={logActionFilter}
            onChange={(e) => { setLogPage(1); setLogActionFilter(e.target.value); }}
            className={base}
          >
            <option value="">All actions</option>
            {(logData?.actions || []).map((act) => (
              <option key={act} value={act}>{human(act)}</option>
            ))}
          </select>
          <select
            aria-label="Filter logs by entity"
            value={logEntityFilter}
            onChange={(e) => { setLogPage(1); setLogEntityFilter(e.target.value); }}
            className={base}
          >
            <option value="">All entities</option>
            {(logData?.entities || []).map((ent) => (
              <option key={ent} value={ent}>{human(ent)}</option>
            ))}
          </select>
          <select
            aria-label="Filter logs by result"
            value={logResultFilter}
            onChange={(e) => { setLogPage(1); setLogResultFilter(e.target.value as 'all' | 'success' | 'failure'); }}
            className={base}
          >
            <option value="all">All results</option>
            <option value="success">Success only</option>
            <option value="failure">Failed only</option>
          </select>
          <input
            type="date"
            aria-label="Audit logs from date"
            value={logFromDate}
            onChange={(e) => { setLogPage(1); setLogFromDate(e.target.value); }}
            className={base}
          />
          <input
            type="date"
            aria-label="Audit logs to date"
            value={logToDate}
            onChange={(e) => { setLogPage(1); setLogToDate(e.target.value); }}
            className={base}
          />
        </div>

        {loading ? (
          <div className="space-y-3 p-5">{[1,2,3].map((n)=><div key={n} className="h-14 animate-pulse rounded-xl bg-[#f1e9e1]"/>)}</div>
        ) : displayedLogs.length ? (
          <div className="divide-y divide-[#f2ebe4]">
            {displayedLogs.map((log) => (
              <div key={log.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_1.2fr_1fr_auto] sm:items-center hover:bg-[#fcfaf8]">
                <div>
                  <p className="text-xs font-semibold text-[#49352f]">{log.actorName}</p>
                  <p className="text-[11px] text-[#a08e83]">{log.actorRole}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#5B112B]">{human(log.action)}</p>
                  <p className="text-[11px] text-[#88786e]">{human(log.targetEntity)} · {log.targetId || 'No target ID'}</p>
                </div>
                <p className="break-all text-[11px] text-[#88786e]">
                  {Object.keys(log.metadata || {}).filter((key)=>!/(password|token|secret|payment|card)/i.test(key)).map((key)=>`${human(key)}: ${String(log.metadata[key])}`).join(' · ') || 'No additional safe metadata'}
                </p>
                <div className="sm:text-right">
                  <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${log.result==='success'?'bg-emerald-50 text-emerald-700':'bg-rose-50 text-rose-700'}`}>
                    {log.result === 'success' ? 'Success' : 'Failed'}
                  </span>
                  <time className="mt-1 block text-[11px] text-[#88786e]">{dateTime(log.createdAt)}</time>
                  {log.ipAddress && <small className="block text-[11px] text-[#a08e83]">IP {log.ipAddress}</small>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="p-8 text-center text-sm text-[#88786e]">No activity records match the selected filters.</p>
        )}

        {logData && logData.total > logData.pageSize && (
          <div className="flex items-center justify-between border-t border-[#E8DDD5] bg-[#fcf9f6] px-5 py-3 text-xs text-[#6e5d55]">
            <span>
              Page {logData.page} of {Math.max(1, Math.ceil(logData.total / logData.pageSize))} · {logData.total} total records
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={logPage <= 1 || loading}
                onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E8DDD5] bg-white px-3 py-1.5 font-semibold text-[#5B112B] disabled:opacity-45"
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <button
                type="button"
                disabled={logPage >= Math.ceil(logData.total / logData.pageSize) || loading}
                onClick={() => setLogPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E8DDD5] bg-white px-3 py-1.5 font-semibold text-[#5B112B] disabled:opacity-45"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    )}
    {editProfile && <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) { setEditProfile(null); setProfileError(''); } }} className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-[#1b0e10]/55 p-3 sm:p-4"><form role="dialog" aria-modal="true" aria-labelledby="admin-edit-profile-title" noValidate onSubmit={(event)=>void saveProfile(event)} className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto space-y-4 rounded-2xl border border-[#E8DDD5] bg-[#fffdfa] p-5 shadow-2xl sm:p-6"><div className="flex items-center justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#C5A46D]">Administrator profile</p><h3 id="admin-edit-profile-title" className="mt-1 font-serif text-2xl text-[#32101E]">Edit account details</h3></div><button type="button" onClick={()=>{setEditProfile(null);setProfileError('');}} aria-label="Close" className="rounded-full p-2 text-[#806f65] hover:bg-[#f5eee8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60"><X size={16}/></button></div>{profileError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{profileError}</p>}{([['name','Name'],['email','Email'],['phone','Phone (optional)']] as const).map(([key,label])=><label key={key} className="block text-[10px] font-bold uppercase tracking-wider text-[#79675e]">{label}<input required={key!=='phone'} type={key==='email'?'email':'text'} maxLength={key==='name'?100:254} className={`${base} mt-1 w-full`} value={profileDraft[key]} onChange={(event)=>{setProfileError('');setProfileDraft((current)=>({...current,[key]:event.target.value}));}}/></label>)}<div className="flex justify-end gap-2"><button type="button" onClick={()=>{setEditProfile(null);setProfileError('');}} className="rounded-xl border border-[#E8DDD5] px-4 py-2.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60">Cancel</button><button type="submit" disabled={saving} className="rounded-xl bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60">{saving?'Saving…':'Save details'}</button></div></form></div>}
    {showCreate && <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) { setShowCreate(false); setCreateError(''); } }} className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-[#1b0e10]/55 p-3 sm:p-4"><form role="dialog" aria-modal="true" aria-labelledby="admin-create-staff-title" noValidate onSubmit={(event)=>void createStaff(event)} className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-xl overflow-y-auto space-y-4 rounded-2xl border border-[#E8DDD5] bg-[#fffdfa] p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#C5A46D]">Staff access</p><h3 id="admin-create-staff-title" className="mt-1 font-serif text-2xl text-[#32101E]">Create administrator</h3></div><button type="button" onClick={()=>{setShowCreate(false);setCreateError('');}} aria-label="Close" className="rounded-full p-2 text-[#806f65] hover:bg-[#f5eee8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60"><X size={16}/></button></div>{createError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{createError}</p>}<div className="grid gap-3 sm:grid-cols-2"><label className="text-[10px] font-bold uppercase tracking-wider text-[#79675e]">Name<input required minLength={2} maxLength={100} className={`${base} mt-1 w-full`} value={form.name} onChange={(e)=>{setCreateError('');setForm({...form,name:e.target.value});}}/></label><label className="text-[10px] font-bold uppercase tracking-wider text-[#79675e]">Email<input required type="email" maxLength={254} className={`${base} mt-1 w-full`} value={form.email} onChange={(e)=>{setCreateError('');setForm({...form,email:e.target.value});}}/></label><label className="text-[10px] font-bold uppercase tracking-wider text-[#79675e]">Phone (optional)<input className={`${base} mt-1 w-full`} value={form.phone} onChange={(e)=>{setCreateError('');setForm({...form,phone:e.target.value});}}/></label><label className="text-[10px] font-bold uppercase tracking-wider text-[#79675e]">Role<select className={`${base} mt-1 w-full`} value={form.staffRole} onChange={(e)=>{setCreateError('');setForm({...form,staffRole:e.target.value as StaffRole});}}>{roles.filter((role)=>role.id!=='super_admin').map((role)=><option key={role.id} value={role.id}>{role.label}</option>)}</select></label><label className="text-[10px] font-bold uppercase tracking-wider text-[#79675e] sm:col-span-2">Temporary password<input required minLength={12} type="password" autoComplete="new-password" className={`${base} mt-1 w-full`} value={form.password} onChange={(e)=>{setCreateError('');setForm({...form,password:e.target.value});}}/><span className="mt-1 block font-normal normal-case tracking-normal text-[#9a897f]">At least 12 characters. Share it with the new administrator through a secure channel.</span></label></div><div className="flex justify-end gap-2"><button type="button" onClick={()=>{setShowCreate(false);setCreateError('');}} className="rounded-xl border border-[#E8DDD5] px-4 py-2.5 text-xs font-semibold text-[#79675e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60">Cancel</button><button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#742D49]/60"><ShieldCheck size={14}/>{saving?'Creating…':'Create account'}</button></div></form></div>}
    <AdminConfirmModal
      open={Boolean(pendingAction)}
      title={pendingAction?.type === 'role' ? `Change ${pendingAction.member.name}'s role?` : `${pendingAction?.member.isActive ? 'Deactivate' : 'Activate'} ${pendingAction?.member.name}?`}
      description={pendingAction?.type === 'role' ? `Update staff role to ${pendingAction.nextRole.replace(/_/g, ' ')} and apply the role's permission ceiling.` : `This will ${pendingAction?.member.isActive ? 'revoke dashboard access for' : 'restore dashboard access for'} ${pendingAction?.member.name}.`}
      confirmLabel={pendingAction?.type === 'role' ? 'Update role' : pendingAction?.member.isActive ? 'Deactivate' : 'Activate'}
      tone={pendingAction?.type === 'toggle' && pendingAction.member.isActive ? 'danger' : 'primary'}
      busy={confirmBusy}
      onCancel={() => !confirmBusy && setPendingAction(null)}
      onConfirm={async () => {
        if (!pendingAction) return;
        setConfirmBusy(true);
        if (pendingAction.type === 'role') await updateStaff(pendingAction.member, { staffRole: pendingAction.nextRole });
        else await updateStaff(pendingAction.member, { isActive: !pendingAction.member.isActive });
        setConfirmBusy(false);
        setPendingAction(null);
      }}
    />
  </section>;
};
