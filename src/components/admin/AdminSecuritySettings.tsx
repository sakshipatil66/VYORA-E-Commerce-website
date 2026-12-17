import React, { useState } from 'react';
import { Copy, DatabaseZap, ShieldCheck, UserCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { User } from '../../types';

interface Stage3PreflightUiState {
  status: number;
  ok: boolean;
  cacheControl: string | null;
  rateLimitRemaining: string | null;
  payload: Record<string, unknown>;
}

export const AdminSecuritySettings: React.FC<{ currentUser?: User | null }> = ({ currentUser }) => {
  const [values,setValues]=useState({currentPassword:'',newPassword:'',confirmPassword:''});
  const [saving,setSaving]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');
  const [preflightBusy,setPreflightBusy]=useState(false);
  const [preflightError,setPreflightError]=useState('');
  const [preflightResult,setPreflightResult]=useState<Stage3PreflightUiState|null>(null);
  const [copiedJson,setCopiedJson]=useState(false);

  const isSuperAdmin = currentUser?.role === 'admin' && currentUser?.staffRole === 'super_admin';

  const update=async(event:React.FormEvent)=>{event.preventDefault();setError('');setSuccess('');if(values.newPassword.length<12){setError('New password must be at least 12 characters.');return;}if(values.newPassword!==values.confirmPassword){setError('Password confirmation does not match.');return;}setSaving(true);try{await api.changePassword(values.currentPassword,values.newPassword);setValues({currentPassword:'',newPassword:'',confirmPassword:''});setSuccess('Password updated. Other active sessions were signed out.');}catch(cause){setError((cause as Error).message||'Could not update your password.');}finally{setSaving(false);}};

  const runPreflight = async () => {
    if (!isSuperAdmin || preflightBusy) return;
    setPreflightBusy(true);
    setPreflightError('');
    setCopiedJson(false);
    try {
      const result = await api.stage3PreflightDiagnostic();
      setPreflightResult(result);
      if (!result.ok) {
        const msg = typeof result.payload?.error === 'string'
          ? result.payload.error
          : `Diagnostic request returned HTTP ${result.status}.`;
        setPreflightError(msg);
      }
    } catch (cause) {
      setPreflightError((cause as Error).message || 'Could not execute Stage 3 preflight diagnostic.');
    } finally {
      setPreflightBusy(false);
    }
  };

  const copyPreflightJson = async () => {
    if (!preflightResult) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(preflightResult.payload, null, 2));
      setCopiedJson(true);
    } catch {
      setCopiedJson(false);
    }
  };

  const input='mt-1 w-full rounded-xl border border-[#e7dbd0] bg-white px-3 py-2.5 text-xs text-[#49352f] outline-none focus:border-[#8c3448] sm:max-w-md';
  const roleLabel = (currentUser?.staffRole || currentUser?.role || 'admin').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return <section className="space-y-5"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a88243]">Account security</p><h2 className="mt-1 font-serif text-3xl text-[#3b191e]">Security settings</h2><p className="mt-2 text-sm text-[#83736b]">Review your active administrator profile, update your password, and manage session protections.</p></div>{currentUser && <div className="max-w-2xl rounded-2xl border border-[#eadfd5] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f5eee0] text-[#5b112b]"><UserCheck className="h-5 w-5" /></span><div><h3 className="font-serif text-xl text-[#3b191e]">{currentUser.name}</h3><p className="text-xs text-[#83736b]">{currentUser.email}{currentUser.phone ? ` · ${currentUser.phone}` : ''}</p></div></div><span className="rounded-full border border-[#dfc8a2] bg-[#f5eee0] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#5b112b]">{roleLabel}</span></div><div className="mt-4 grid gap-2.5 text-xs sm:grid-cols-3"><div className="rounded-xl bg-[#faf6f1] px-3 py-2.5"><span className="text-[10px] uppercase tracking-wider text-[#8d796e]">Account status</span><p className="mt-0.5 font-semibold text-emerald-800">{currentUser.isActive === false ? 'Inactive' : 'Active & verified'}</p></div><div className="rounded-xl bg-[#faf6f1] px-3 py-2.5"><span className="text-[10px] uppercase tracking-wider text-[#8d796e]">Permissions scope</span><p className="mt-0.5 font-semibold text-[#3b191e]">{currentUser.permissions ? `${currentUser.permissions.length} granted rights` : 'Role-based'}</p></div><div className="rounded-xl bg-[#faf6f1] px-3 py-2.5"><span className="text-[10px] uppercase tracking-wider text-[#8d796e]">Last login</span><p className="mt-0.5 font-semibold text-[#3b191e]">{currentUser.lastLoginAt ? new Date(currentUser.lastLoginAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Current session'}</p></div></div></div>}<div className="max-w-2xl rounded-2xl border border-[#eadfd5] bg-white p-5"><div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#9b7541]"/><h3 className="font-serif text-xl text-[#3b191e]">Change password</h3></div><p className="mt-2 text-xs leading-5 text-[#88786e]">Passwords are verified and stored using the server’s scrypt password hash. Updating your password signs out other active sessions; this session is renewed.</p>{error&&<p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">{error}</p>}{success&&<p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{success}</p>}<form onSubmit={(event)=>void update(event)} className="mt-5 space-y-4">{([['currentPassword','Current password'],['newPassword','New password'],['confirmPassword','Confirm new password']] as const).map(([key,label])=><label key={key} className="block text-[10px] font-bold uppercase tracking-wider text-[#79675e]">{label}<input required minLength={key==='currentPassword'?1:12} type="password" autoComplete={key==='currentPassword'?'current-password':'new-password'} className={input} value={values[key]} onChange={(event)=>setValues((current)=>({...current,[key]:event.target.value}))}/></label>)}<button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#5b112b] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><ShieldCheck size={14}/>{saving?'Updating…':'Update password'}</button></form></div><div className="max-w-2xl rounded-2xl border border-[#eadfd5] bg-[#fffdfa] p-5"><h3 className="font-serif text-lg text-[#3b191e]">Session protection</h3><p className="mt-2 text-xs leading-5 text-[#88786e]">Admin sessions use HttpOnly cookies with hashed server-side session tokens and a 30-day expiry. Inactive administrator accounts are rejected and their sessions are revoked.</p></div>{isSuperAdmin && <div data-testid="superadmin-stage3-preflight" className="max-w-3xl rounded-2xl border border-[#dfc8a2] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.055)]"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#9A7652]">Super Admin · Read-Only Database Diagnostics</p><h3 className="mt-1 flex items-center gap-2 font-serif text-xl text-[#3b191e]"><DatabaseZap className="h-4 w-4 text-[#9b7541]" />Stage 3 Recovery &amp; Database Preflight</h3><p className="mt-1 text-xs leading-5 text-[#83736b]">Executes <code className="rounded bg-[#faf6f1] px-1.5 py-0.5 text-[11px] text-[#5b112b]">GET /api/admin/diagnostics/stage3-preflight</code> using your authenticated Super Admin session. Enforces runtime read-only SQL guards, never modifies database records, and omits secrets and PII.</p></div><button type="button" data-testid="run-stage3-preflight-btn" onClick={() => void runPreflight()} disabled={preflightBusy} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#5b112b] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#3b191e] disabled:opacity-50"><DatabaseZap size={14} />{preflightBusy ? 'Running read-only preflight…' : 'Run Stage 3 Preflight'}</button></div>{preflightError && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{preflightError}</p>}{preflightResult && <div className="mt-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eadfd5] bg-[#faf6f1] px-3.5 py-2.5 text-xs"><div className="flex flex-wrap items-center gap-2"><span data-testid="stage3-preflight-status" className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${preflightResult.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>HTTP {preflightResult.status}</span>{preflightResult.rateLimitRemaining !== null && <span className="text-[11px] text-[#624E46]">Rate limit remaining: {preflightResult.rateLimitRemaining}</span>}{preflightResult.cacheControl && <span className="text-[11px] text-[#83736b]">Cache-Control: {preflightResult.cacheControl}</span>}</div><button type="button" onClick={() => void copyPreflightJson()} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfc8a2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5b112b] hover:bg-[#f5eee0]"><Copy size={12} />{copiedJson ? 'Copied JSON' : 'Copy JSON'}</button></div><pre data-testid="stage3-preflight-json" className="max-h-96 overflow-auto rounded-xl border border-[#eadfd5] bg-[#1e0a12] p-4 text-[11px] leading-5 text-[#f7efe8]">{JSON.stringify(preflightResult.payload, null, 2)}</pre></div>}</div>}</section>;
};

