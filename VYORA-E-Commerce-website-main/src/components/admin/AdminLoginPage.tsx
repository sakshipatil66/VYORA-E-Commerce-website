import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export const AdminLoginPage: React.FC = () => {
  const { authenticateUser, currentUser, logout, setAuthReturnPage, setActivePage } = useStore();
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isAdministrator = currentUser?.role === 'admin' || currentUser?.role === 'super_admin';
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    setAuthReturnPage('admin');
    try {
      await authenticateUser('signin', { identity: identity.trim(), password });
    } catch (submitError) {
      setAuthReturnPage(null);
      setError((submitError as Error).message || 'Sign in could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-[calc(100vh-80px)] place-items-center bg-[#F6F1EC] px-4 py-12 text-[#32101E]">
      <section className="w-full max-w-md overflow-hidden rounded-3xl border border-[#E8DDD5] bg-white shadow-[0_25px_80px_rgba(50,16,30,.14)]">
        <header className="bg-[#32101E] px-8 py-9 text-white sm:px-10">
          <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl border border-[#C5A46D]/50 bg-[#5B112B] font-serif text-2xl text-[#C5A46D]">V</span><div><p className="font-serif text-xl tracking-[.18em]">VYORA</p><p className="mt-1 text-[10px] uppercase tracking-[.2em] text-[#E8DDD5]">Administration</p></div></div>
          <h1 className="mt-8 font-serif text-3xl font-semibold">Welcome back</h1>
          <p className="mt-2 text-sm text-[#E8DDD5]">Sign in with your administrator account to manage your store.</p>
        </header>
        <form onSubmit={handleSubmit} className="space-y-5 p-8 sm:p-10">
          {isAdministrator ? (
            <div className="rounded-xl border border-[#E8DDD5] bg-[#F6F1EC] p-4 text-sm">You are signed in as <strong>{currentUser?.name}</strong>.<button type="button" onClick={() => setActivePage('admin')} className="mt-3 flex items-center gap-2 font-semibold text-[#5B112B]">Open dashboard <ArrowRight size={16}/></button></div>
          ) : currentUser ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">This account does not have administrator access.<button type="button" onClick={async () => { await logout(); window.history.replaceState({}, '', '/admin/login'); setActivePage('admin_login'); }} className="mt-3 block font-semibold underline">Sign out and switch account</button></div>
          ) : <>
            <label className="block"><span className="mb-2 block text-xs font-semibold text-neutral-700">Email or phone</span><span className="relative block"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"/><input autoComplete="username" value={identity} onChange={(event) => setIdentity(event.target.value)} required className="w-full rounded-xl border border-[#E8DDD5] bg-[#FCFAF8] py-3 pl-10 pr-3 text-sm outline-none transition focus:border-[#C5A46D] focus:ring-2 focus:ring-[#C5A46D]/20" placeholder="name@vyora.com"/></span></label>
            <label className="block"><span className="mb-2 block text-xs font-semibold text-neutral-700">Password</span><span className="relative block"><LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"/><input autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} required className="w-full rounded-xl border border-[#E8DDD5] bg-[#FCFAF8] py-3 pl-10 pr-12 text-sm outline-none transition focus:border-[#C5A46D] focus:ring-2 focus:ring-[#C5A46D]/20" placeholder="Enter your password"/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500">{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
            {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
            <button disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#5B112B] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#742D49] disabled:cursor-wait disabled:opacity-60">{submitting ? 'Signing in…' : 'Sign in securely'} {!submitting && <ArrowRight size={16}/>}</button>
            <p className="text-center text-xs text-neutral-500">Administrator access is limited to authorized VYORA staff.</p>
          </>}
          <button type="button" onClick={() => { window.history.replaceState({}, '', '/'); setActivePage('home'); }} className="w-full text-center text-xs text-neutral-500 transition hover:text-[#5B112B]">Return to storefront</button>
        </form>
      </section>
    </main>
  );
};
