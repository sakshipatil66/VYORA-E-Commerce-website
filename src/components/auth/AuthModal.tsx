import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, LockKeyhole, Mail, Phone, ShieldCheck, UserRound, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { AdminSetupStatus, api } from '../../lib/api';

type AuthModalMode = 'signin' | 'signup' | 'admin_setup';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    currentUser,
    authenticateUser,
    activePage,
    setActivePage,
    authReturnPage,
    setAuthReturnPage
  } = useStore();
  const [mode, setMode] = useState<AuthModalMode>('signin');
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
  const autoSelectedSetupRef = useRef(false);

  useEffect(() => {
    if (!isAuthModalOpen) {
      autoSelectedSetupRef.current = false;
      setError('');
      return;
    }

    let active = true;
    api.adminSetupStatus()
      .then((status) => {
        if (!active) return;
        setSetupStatus(status);
        if (status.setupRequired) {
          if (authReturnPage === 'admin' && !autoSelectedSetupRef.current) {
            autoSelectedSetupRef.current = true;
            setMode('admin_setup');
          }
        } else {
          setMode((current) => (current === 'admin_setup' ? 'signin' : current));
        }
      })
      .catch(() => {
        if (active) setSetupStatus(null);
      });

    return () => {
      active = false;
    };
  }, [isAuthModalOpen, authReturnPage]);

  if (!isAuthModalOpen) return null;

  const resetFields = () => {
    setIdentity('');
    setName('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');
    setSetupToken('');
    setError('');
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
    setAuthReturnPage(null);
    setMode('signin');
    resetFields();
    if (!currentUser && activePage === 'login') {
      setActivePage('home');
    }
  };

  const switchMode = (nextMode: AuthModalMode) => {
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
    const identityDigits = cleanIdentity.replace(/\D/g, '');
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
      if (password.length < 12) {
        setError('Super Admin password must be at least 12 characters.');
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
    } else if (mode === 'signup') {
      if (name.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!isEmail && !/^\d{10,15}$/.test(identityDigits)) {
        setError('Enter a valid email address or phone number.');
        return;
      }
      if (password.length < 8) {
        setError('Your password must be at least 8 characters.');
        return;
      }
    } else {
      if (!cleanIdentity) {
        setError('Enter your email address or phone number.');
        return;
      }
      if (!password) {
        setError('Enter your password.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      await authenticateUser(mode, {
        name: name.trim(),
        identity: cleanIdentity,
        email: isEmail ? cleanIdentity : '',
        phone: mode === 'admin_setup' ? optionalPhoneDigits : !isEmail ? identityDigits : '',
        password,
        setupToken: mode === 'admin_setup' ? setupToken.trim() : undefined
      });
      setMode('signin');
      resetFields();
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const titleText =
    mode === 'admin_setup'
      ? 'Initialize Super Admin'
      : mode === 'signin'
        ? 'Welcome back'
        : 'Create your account';

  const subtitleText =
    mode === 'admin_setup'
      ? 'No store administrator exists yet. Set up your initial Super Admin credentials to unlock the Admin Panel.'
      : mode === 'signin'
        ? 'Sign in to continue to your saved creations, orders, or store workspace.'
        : 'Join VYORA to save your favourites and manage your orders.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 sm:items-center"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeAuthModal();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#EBE4DD] bg-[#FAF7F5] shadow-2xl"
      >
        <div className="relative bg-[#4A0E17] px-7 pb-7 pt-8 text-white">
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign in"
            className="absolute right-4 top-4 rounded-full p-2 text-rose-200 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="mb-6 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B112B] font-serif text-lg font-bold text-[#D4AF37]">V</div>
            <span className="font-serif text-lg font-bold tracking-tight">VYORA</span>
          </div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E4C986]">
            {mode === 'admin_setup' ? 'First-Run Store Setup' : 'Your private atelier'}
          </p>
          <h2 id="auth-title" className="font-serif text-2xl font-bold">
            {titleText}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-rose-100/80">
            {subtitleText}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-7">
          {setupStatus?.setupRequired && mode !== 'admin_setup' && (
            <div className="rounded-xl border border-[#D4AF37]/45 bg-amber-50/80 px-3.5 py-3 text-xs text-[#4A0E17]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7A1438]" />
                <div className="space-y-1.5">
                  <p className="font-semibold">No administrator account exists in this database yet.</p>
                  <p className="leading-relaxed text-neutral-700">
                    If you are trying to open the Admin Panel for the first time, initialize your Super Admin account first.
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

          {(mode === 'signup' || mode === 'admin_setup') && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Full name</span>
              <span className="relative block">
                <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={mode === 'admin_setup' ? 'Store owner or administrator name' : 'Your full name'}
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
              {mode === 'admin_setup'
                ? 'Super Admin email (Admin ID)'
                : mode === 'signin'
                  ? 'Email or phone number'
                  : 'Email address or phone number'}
            </span>
            <span className="relative block">
              {mode === 'admin_setup' || identity.includes('@')
                ? <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                : <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />}
              <input
                type={mode === 'admin_setup' ? 'email' : 'text'}
                autoComplete={mode === 'signin' ? 'username' : 'email'}
                value={identity}
                onChange={(event) => setIdentity(event.target.value)}
                placeholder={mode === 'admin_setup' ? 'admin@yourstore.com' : 'name@example.com or phone'}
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

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Password</span>
            <span className="relative block">
              <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={
                  mode === 'admin_setup'
                    ? 'At least 12 characters'
                    : mode === 'signup'
                      ? 'At least 8 characters'
                      : 'Enter your password'
                }
                required
                minLength={mode === 'admin_setup' ? 12 : mode === 'signup' ? 8 : undefined}
                className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-11 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </label>

          {mode === 'admin_setup' && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Confirm password</span>
              <span className="relative block">
                <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter your Super Admin password"
                  required
                  minLength={12}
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
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5B112B] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#430C1F] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
          >
            <span>
              {isSubmitting
                ? 'Please wait…'
                : mode === 'admin_setup'
                  ? 'Initialize Super Admin & Open Panel'
                  : mode === 'signin'
                    ? 'Sign in securely'
                    : 'Create account'}
            </span>
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </button>

          {mode === 'admin_setup' ? (
            <p className="border-t border-[#EBE4DD] pt-4 text-center text-sm text-neutral-600">
              Already have an account?
              <button type="button" onClick={() => switchMode('signin')} className="ml-1 font-semibold text-[#7A1438] hover:underline cursor-pointer">
                Sign in
              </button>
            </p>
          ) : (
            <p className="border-t border-[#EBE4DD] pt-4 text-center text-sm text-neutral-600">
              {mode === 'signin' ? 'New to VYORA?' : 'Already have an account?'}
              <button
                type="button"
                onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                className="ml-1 font-semibold text-[#7A1438] hover:underline cursor-pointer"
              >
                {mode === 'signin' ? 'Create an account' : 'Sign in'}
              </button>
            </p>
          )}
          <p className="text-center text-[11px] leading-relaxed text-neutral-400">
            Your account is protected with a secure server-side session. Passwords are never stored as plain text.
          </p>
        </form>
      </section>
    </div>
  );
};
