import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole, Mail, Phone, ShieldCheck, UserRound, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { AdminSetupStatus, api } from '../../lib/api';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';

type AuthModalMode = 'signin' | 'signup' | 'admin_setup' | 'forgot_password';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    currentUser,
    setCurrentUser,
    authenticateUser,
    activePage,
    setActivePage,
    authReturnPage,
    setAuthReturnPage,
    addToast
  } = useStore();
  const [mode, setMode] = useState<AuthModalMode>('signin');
  const [identity, setIdentity] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetCode, setResetCode] = useState('');
  const [simulatedResetCode, setSimulatedResetCode] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [setupStatus, setSetupStatus] = useState<AdminSetupStatus | null>(null);
  const [setupStatusLoading, setSetupStatusLoading] = useState(false);
  const [setupStatusError, setSetupStatusError] = useState('');
  const [setupStatusNonce, setSetupStatusNonce] = useState(0);
  const autoSelectedSetupRef = useRef(false);
  const dialogRef = useRef<HTMLElement>(null);
  const isAdminPath =
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/admin';
  const isAdminContext = authReturnPage === 'admin' || activePage === 'admin' || isAdminPath;

  useEffect(() => {
    if (!isAuthModalOpen) {
      autoSelectedSetupRef.current = false;
      setError('');
      setSetupStatusError('');
      setSetupStatusLoading(false);
      return;
    }

    let active = true;
    setSetupStatusLoading(true);
    setSetupStatusError('');
    api.adminSetupStatus()
      .then((status) => {
        if (!active) return;
        setSetupStatus(status);
        setSetupStatusError('');
        if (status.setupRequired) {
          if (isAdminContext && !autoSelectedSetupRef.current) {
            autoSelectedSetupRef.current = true;
            setMode('admin_setup');
            setPassword('');
            setConfirmPassword('');
            setSetupToken('');
            setError('');
          }
        } else {
          setMode((current) => {
            if (current === 'admin_setup') {
              setPassword('');
              setConfirmPassword('');
              setSetupToken('');
              setError('');
              return 'signin';
            }
            return current;
          });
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
  }, [isAuthModalOpen, isAdminContext, setupStatusNonce]);

  const resetFields = useCallback(() => {
    setIdentity('');
    setName('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');
    setSetupToken('');
    setResetStep('request');
    setResetCode('');
    setSimulatedResetCode('');
    setResetNotice('');
    setError('');
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setMode('signin');
    resetFields();
    if (isAdminContext) {
      setAuthReturnPage('admin');
      if (!currentUser && activePage !== 'login') {
        setActivePage('login');
      }
      return;
    }
    setAuthReturnPage(null);
    if (!currentUser && activePage === 'login') {
      setActivePage('home');
    }
  }, [
    activePage,
    currentUser,
    isAdminContext,
    resetFields,
    setActivePage,
    setAuthReturnPage,
    setIsAuthModalOpen
  ]);

  useAccessibleDialog({
    isOpen: isAuthModalOpen,
    containerRef: dialogRef,
    onClose: closeAuthModal
  });

  if (!isAuthModalOpen) return null;

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setError('');
    setPassword('');
    setConfirmPassword('');
    setSetupToken('');
    setResetStep('request');
    setResetCode('');
    setSimulatedResetCode('');
    setResetNotice('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const cleanIdentity = identity.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanIdentity);
    const identityDigits = cleanIdentity.replace(/\D/g, '');
    const optionalPhoneDigits = phone.replace(/\D/g, '');

    if (mode === 'forgot_password') {
      if (!cleanIdentity) {
        setError('Enter your registered email address or phone number.');
        return;
      }
      if (resetStep === 'request') {
        setIsSubmitting(true);
        try {
          const result = await api.forgotPassword(cleanIdentity);
          setResetNotice(result.message);
          setSimulatedResetCode(result.simulatedVerificationCode || '');
          if (result.simulatedVerificationCode) {
            setResetCode(result.simulatedVerificationCode);
          }
          setResetStep('verify');
        } catch (requestError) {
          setError((requestError as Error).message);
        } finally {
          setIsSubmitting(false);
        }
        return;
      }

      if (!/^\d{6}$/.test(resetCode.trim())) {
        setError('Enter the 6-digit verification code.');
        return;
      }
      if (password.length < 8) {
        setError('Your new password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setIsSubmitting(true);
      try {
        const result = await api.resetPassword(cleanIdentity, resetCode.trim(), password);
        setCurrentUser(result.user);
        setIsAuthModalOpen(false);
        const nextPage =
          result.user.role === 'admin'
            ? 'admin'
            : authReturnPage || 'home';
        setActivePage(nextPage);
        setAuthReturnPage(null);
        setMode('signin');
        resetFields();
        addToast('Your password has been updated and you are now signed in.');
      } catch (resetError) {
        setError((resetError as Error).message);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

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
      : mode === 'forgot_password'
        ? 'Reset your password'
        : mode === 'signin'
          ? 'Welcome back'
          : 'Create your account';

  const subtitleText =
    mode === 'admin_setup'
      ? 'No store administrator exists yet. Set up your initial Super Admin credentials to unlock the Admin Panel.'
      : mode === 'forgot_password'
        ? resetStep === 'request'
          ? 'Enter your registered customer email or phone number to receive a 6-digit verification code.'
          : 'Enter your verification code and choose a new password for your account.'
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
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#EBE4DD] bg-[#FAF7F5] shadow-2xl focus:outline-none"
      >
        <div className="relative bg-[#380811] px-5 pb-4 pt-5 text-white border-b border-[#C9A24B]/30">
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign in"
            className="absolute right-3.5 top-3.5 rounded-full p-1.5 text-rose-200 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#5B112B] font-serif text-base font-bold text-[#D4AF37]">V</div>
            <span className="font-serif text-base font-bold tracking-tight">VYORA</span>
          </div>
          <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E4C986]">
            {mode === 'admin_setup'
              ? 'First-Run Store Setup'
              : mode === 'forgot_password'
                ? 'Account Recovery'
                : 'Your private atelier'}
          </p>
          <h2 id="auth-title" className="font-serif text-xl font-bold leading-snug">
            {titleText}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-rose-100/82">
            {subtitleText}
          </p>
        </div>

        <form key={mode} onSubmit={handleSubmit} noValidate className="space-y-3 p-5">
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
              <span className="mb-1 block text-xs font-semibold text-neutral-700">Full name</span>
              <span className="relative block">
                <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id={`auth-name-${mode}`}
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={mode === 'admin_setup' ? 'Store owner or administrator name' : 'Your full name'}
                  required
                  minLength={2}
                  maxLength={100}
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                />
              </span>
            </label>
          )}

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-neutral-700">
              {mode === 'admin_setup'
                ? 'Super Admin email (Admin ID)'
                : mode === 'signin' || mode === 'forgot_password'
                  ? 'Email or phone number'
                  : 'Email address or phone number'}
            </span>
            <span className="relative block">
              {mode === 'admin_setup' || identity.includes('@')
                ? <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                : <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />}
              <input
                id={`auth-identity-${mode}`}
                name={mode === 'admin_setup' ? 'admin-email' : 'username'}
                type={mode === 'admin_setup' ? 'email' : 'text'}
                autoComplete={mode === 'signin' || mode === 'forgot_password' ? 'username' : 'email'}
                value={identity}
                disabled={mode === 'forgot_password' && resetStep === 'verify'}
                onChange={(event) => setIdentity(event.target.value)}
                placeholder={mode === 'admin_setup' ? 'admin@yourstore.com' : 'name@example.com or phone'}
                required
                className="w-full rounded-lg border border-[#EBE4DD] bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10 disabled:bg-neutral-100"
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
              <span className="mb-1 block text-xs font-semibold text-neutral-700">Mobile number (optional)</span>
              <span className="relative block">
                <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id={`auth-phone-${mode}`}
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="Optional 10–15 digit phone number"
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                />
              </span>
            </label>
          )}

          {mode === 'forgot_password' && resetStep === 'verify' && (
            <>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>{resetNotice || 'Verification code ready'}</span>
                </div>
                {simulatedResetCode && (
                  <p className="font-mono text-[11px] text-emerald-800">
                    Verification code: <strong className="text-sm">{simulatedResetCode}</strong>
                  </p>
                )}
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-neutral-700">6-digit verification code</span>
                <span className="relative block">
                  <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    value={resetCode}
                    onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    required
                    className="w-full rounded-lg border border-[#EBE4DD] bg-white py-2.5 pl-10 pr-3 font-mono text-sm tracking-widest outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                  />
                </span>
              </label>
            </>
          )}

          {(mode !== 'forgot_password' || resetStep === 'verify') && (
            <div className="block">
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-neutral-700">
                <label htmlFor="auth-password-input">
                  {mode === 'forgot_password' ? 'New password' : 'Password'}
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot_password')}
                    className="text-[11px] font-semibold text-[#7A1438] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <span className="relative block">
                <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id="auth-password-input"
                  name={mode === 'signin' ? 'current-password' : `new-password-${mode}`}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={
                    mode === 'admin_setup'
                      ? 'At least 10 characters'
                      : mode === 'signup' || mode === 'forgot_password'
                        ? 'At least 8 characters'
                        : 'Enter your password'
                  }
                  required
                  minLength={mode === 'admin_setup' ? 10 : mode === 'signup' || mode === 'forgot_password' ? 8 : undefined}
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-2.5 pl-10 pr-11 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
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
            </div>
          )}

          {(mode === 'admin_setup' || (mode === 'forgot_password' && resetStep === 'verify')) && (
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-neutral-700">
                {mode === 'forgot_password' ? 'Confirm new password' : 'Confirm password'}
              </span>
              <span className="relative block">
                <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id={`auth-confirm-password-${mode}`}
                  name="confirm-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder={mode === 'forgot_password' ? 'Re-enter your new password' : 'Re-enter your Super Admin password'}
                  required
                  minLength={mode === 'admin_setup' ? 10 : 8}
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                />
              </span>
            </label>
          )}

          {mode === 'admin_setup' && setupStatus?.setupTokenRequired && (
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-neutral-700">Administrator setup token</span>
              <span className="relative block">
                <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id={`auth-setup-token-${mode}`}
                  name="setup-token"
                  type="password"
                  autoComplete="off"
                  value={setupToken}
                  onChange={(event) => setSetupToken(event.target.value)}
                  placeholder="Enter configured ADMIN_SETUP_TOKEN"
                  required
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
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
            className="flex min-h-10.5 w-full items-center justify-center gap-2 rounded-lg bg-[#5B112B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#430C1F] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
          >
            <span>
              {isSubmitting
                ? 'Please wait…'
                : mode === 'admin_setup'
                  ? 'Initialize Super Admin'
                  : mode === 'forgot_password'
                    ? resetStep === 'request'
                      ? 'Send Verification Code'
                      : 'Reset Password & Sign In'
                    : mode === 'signin'
                      ? 'Sign in securely'
                      : 'Create account'}
            </span>
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </button>

          {mode === 'forgot_password' ? (
            <p className="border-t border-[#E4D8CC] pt-3 text-center text-xs sm:text-sm text-neutral-600">
              Remember your password?
              <button type="button" onClick={() => switchMode('signin')} className="ml-1 font-semibold text-[#7A1438] hover:underline cursor-pointer">
                Back to Sign in
              </button>
            </p>
          ) : mode === 'admin_setup' ? (
            <p className="border-t border-[#E4D8CC] pt-3 text-center text-xs sm:text-sm text-neutral-600">
              Already have an account?
              <button type="button" onClick={() => switchMode('signin')} className="ml-1 font-semibold text-[#7A1438] hover:underline cursor-pointer">
                Sign in
              </button>
            </p>
          ) : (
            <p className="border-t border-[#E4D8CC] pt-3 text-center text-xs sm:text-sm text-neutral-600">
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
          <p className="text-center text-[10.5px] leading-snug text-neutral-500">
            Your account is protected with a secure server-side session. Passwords are never stored as plain text.
          </p>
        </form>
      </section>
    </div>
  );
};

