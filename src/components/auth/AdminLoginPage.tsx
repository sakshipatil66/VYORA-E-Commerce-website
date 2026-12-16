import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  UserRound
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { AdminSetupStatus, api } from '../../lib/api';

type AdminPortalMode = 'admin_signin' | 'admin_setup';

export const AdminLoginPage: React.FC = () => {
  const { authenticateUser, setActivePage } = useStore();
  const [mode, setMode] = useState<AdminPortalMode>('admin_signin');
  const [identity, setIdentity] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [setupStatus, setSetupStatus] = useState<AdminSetupStatus | null>(null);
  const [setupStatusLoading, setSetupStatusLoading] = useState(true);
  const [setupStatusError, setSetupStatusError] = useState('');
  const [setupStatusNonce, setSetupStatusNonce] = useState(0);
  const autoSelectedSetupRef = useRef(false);

  useEffect(() => {
    let active = true;
    setSetupStatusLoading(true);
    setSetupStatusError('');
    api.adminSetupStatus()
      .then((status) => {
        if (!active) return;
        setSetupStatus(status);
        setSetupStatusError('');
        if (status.setupRequired) {
          if (!autoSelectedSetupRef.current) {
            autoSelectedSetupRef.current = true;
            setMode('admin_setup');
            setPassword('');
            setConfirmPassword('');
            setSetupToken('');
            setError('');
          }
        } else {
          setMode('admin_signin');
        }
      })
      .catch((statusError: unknown) => {
        if (!active) return;
        setSetupStatus(null);
        setSetupStatusError(
          statusError instanceof Error && statusError.message
            ? statusError.message
            : 'Could not verify whether a Super Admin account exists yet.'
        );
      })
      .finally(() => {
        if (active) setSetupStatusLoading(false);
      });

    return () => {
      active = false;
    };
  }, [setupStatusNonce]);

  const switchMode = (nextMode: AdminPortalMode) => {
    setMode(nextMode);
    setError('');
    setPassword('');
    setConfirmPassword('');
    setSetupToken('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const cleanIdentity = identity.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanIdentity);
    const optionalPhoneDigits = phone.replace(/\D/g, '');

    if (mode === 'admin_setup') {
      if (name.trim().length < 2) {
        setError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (!isEmail) {
        setError('Enter a valid administrator email address.');
        return;
      }
      if (phone.trim() && !/^\d{10,15}$/.test(optionalPhoneDigits)) {
        setError('Enter a valid 10–15 digit phone number or leave it blank.');
        return;
      }
      if (password.length < 10) {
        setError('Super Admin password must be at least 10 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (setupStatus?.setupTokenRequired && !setupToken.trim()) {
        setError('Enter the administrator setup token configured on the server.');
        return;
      }
    } else {
      if (!cleanIdentity) {
        setError('Enter your administrator email or phone number.');
        return;
      }
      if (!password) {
        setError('Enter your administrator password.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      await authenticateUser(mode, {
        name: name.trim(),
        identity: cleanIdentity,
        email: isEmail ? cleanIdentity : '',
        phone: mode === 'admin_setup' ? optionalPhoneDigits : '',
        password,
        setupToken: mode === 'admin_setup' ? setupToken.trim() : undefined
      });
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f4ef] px-4 py-10 flex items-center justify-center">
      <section
        aria-labelledby="auth-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5D8CC] bg-[#FAF7F5] shadow-2xl"
      >
        <div className="bg-[#32101E] px-7 pb-7 pt-8 text-white">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B112B] font-serif text-lg font-bold text-[#D4AF37]">
                V
              </div>
              <span className="font-serif text-lg font-bold tracking-tight">VYORA</span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/40 bg-white/5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E4C986]">
              <ShieldCheck className="h-3 w-3" />
              Admin Portal
            </span>
          </div>

          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E4C986]">
            {mode === 'admin_setup' ? 'First-Run Store Setup' : 'Restricted Store Management'}
          </p>
          <h1 id="auth-title" className="font-serif text-2xl font-bold text-white">
            {mode === 'admin_setup' ? 'Initialize Super Admin' : 'Administrator Sign In'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-rose-100/80">
            {mode === 'admin_setup'
              ? 'No store administrator exists yet. Set up your initial Super Admin credentials to unlock the Admin Console.'
              : 'Sign in with an authorized VYORA administrator or staff account to access the 25-module management console.'}
          </p>
        </div>

        <form key={mode} onSubmit={handleSubmit} noValidate className="space-y-4 p-7">
          {setupStatusError && mode !== 'admin_setup' && (
            <div role="status" aria-live="polite" className="rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-3 text-xs text-[#4A0E17]">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-semibold">Unable to verify Super Admin setup status</p>
                  <p className="leading-relaxed text-neutral-700">
                    {setupStatusError} Sign in remains available, or retry checking whether first-run Super Admin setup is required.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={setupStatusLoading}
                  onClick={() => setSetupStatusNonce((prev) => prev + 1)}
                  className="shrink-0 rounded-lg border border-[#4A0E17]/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#4A0E17] transition hover:bg-[#FAF7F5] disabled:opacity-60 cursor-pointer"
                >
                  {setupStatusLoading ? 'Checking…' : 'Retry'}
                </button>
              </div>
            </div>
          )}

          {setupStatus?.setupRequired && mode !== 'admin_setup' && (
            <div className="rounded-xl border border-[#D4AF37]/45 bg-amber-50/80 px-3.5 py-3 text-xs text-[#4A0E17]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7A1438]" />
                <div className="space-y-1.5">
                  <p className="font-semibold">No administrator account exists in this database yet.</p>
                  <p className="leading-relaxed text-neutral-700">
                    Initialize your Super Admin account first to access the management console.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchMode('admin_setup')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#4A0E17] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#380811] cursor-pointer"
                  >
                    <span>Initialize Super Admin</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37]" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {mode === 'admin_setup' && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Full name</span>
              <span className="relative block">
                <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id="auth-name-admin_setup"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Store owner or administrator name"
                  required
                  minLength={2}
                  maxLength={100}
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                />
              </span>
            </label>
          )}

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-neutral-700">
              {mode === 'admin_setup' ? 'Super Admin email (Admin ID)' : 'Administrator email or phone'}
            </span>
            <span className="relative block">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                id={`auth-identity-${mode}`}
                name={mode === 'admin_setup' ? 'admin-email' : 'username'}
                type={mode === 'admin_setup' ? 'email' : 'text'}
                autoComplete={mode === 'admin_signin' ? 'username' : 'email'}
                value={identity}
                onChange={(event) => setIdentity(event.target.value)}
                placeholder={mode === 'admin_setup' ? 'admin@yourstore.com' : 'admin@yourstore.com'}
                required
                className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
              />
            </span>
            {mode === 'admin_setup' && setupStatus?.restrictedToConfiguredEmail && (
              <span className="mt-1 block text-[11px] text-neutral-500">
                Must match the administrator email configured on the server.
              </span>
            )}
          </label>

          {mode === 'admin_setup' && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Mobile number (optional)</span>
              <span className="relative block">
                <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id="auth-phone-admin_setup"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="Optional 10–15 digit phone number"
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                />
              </span>
            </label>
          )}

          <div className="block">
            <label htmlFor="auth-password-input" className="mb-1.5 block text-xs font-semibold text-neutral-700">
              Password
            </label>
            <span className="relative block">
              <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                id="auth-password-input"
                name={mode === 'admin_signin' ? 'current-password' : 'new-password-admin_setup'}
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'admin_signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={mode === 'admin_setup' ? 'At least 10 characters' : 'Enter your administrator password'}
                required
                minLength={mode === 'admin_setup' ? 10 : undefined}
                className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-11 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex min-h-6 min-w-6 items-center justify-center p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </div>

          {mode === 'admin_setup' && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Confirm password</span>
              <span className="relative block">
                <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id="auth-confirm-password-admin_setup"
                  name="confirm-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter your Super Admin password"
                  required
                  minLength={10}
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                />
              </span>
            </label>
          )}

          {mode === 'admin_setup' && setupStatus?.setupTokenRequired && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Administrator setup token</span>
              <span className="relative block">
                <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id="auth-setup-token-admin_setup"
                  name="setup-token"
                  type="password"
                  autoComplete="off"
                  value={setupToken}
                  onChange={(event) => setSetupToken(event.target.value)}
                  placeholder="Enter configured ADMIN_SETUP_TOKEN"
                  required
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                />
              </span>
            </label>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-800">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            data-testid={`admin-auth-submit-${mode}`}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#32101E] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#5B112B] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
          >
            <span>
              {isSubmitting
                ? 'Please wait…'
                : mode === 'admin_setup'
                  ? 'Initialize Super Admin & Open Panel'
                  : 'Sign in to Admin Console'}
            </span>
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </button>

          {mode === 'admin_setup' && (
            <p className="border-t border-[#EBE4DD] pt-4 text-center text-sm text-neutral-600">
              Already have an administrator account?
              <button
                type="button"
                onClick={() => switchMode('admin_signin')}
                className="ml-1 inline-flex min-h-6 items-center px-1 font-semibold text-[#7A1438] hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </p>
          )}

          <div className="border-t border-[#EBE4DD] pt-4 flex items-center justify-between text-xs text-neutral-500">
            <button
              type="button"
              data-testid="admin-back-to-login-selection"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '/');
                }
                setActivePage('login');
              }}
              className="inline-flex min-h-6 items-center gap-1.5 px-1 py-1 font-medium text-[#5B112B] hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Login Selection</span>
            </button>
            <span>RBAC &amp; Audit Protected</span>
          </div>
        </form>
      </section>
    </div>
  );
};
