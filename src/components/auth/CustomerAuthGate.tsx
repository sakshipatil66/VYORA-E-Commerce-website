import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  UserRound
} from 'lucide-react';
import { pageToPath, useStore } from '../../context/StoreContext';
import { api } from '../../lib/api';

type CustomerAuthMode = 'signin' | 'signup' | 'forgot_password';

interface CustomerAuthGateProps {
  onBackToSelection?: () => void;
}

export const CustomerAuthGate: React.FC<CustomerAuthGateProps> = ({ onBackToSelection }) => {
  const { authenticateUser, setCurrentUser, setActivePage, authReturnPage, setAuthReturnPage, addToast } = useStore();
  const [mode, setMode] = useState<CustomerAuthMode>('signin');
  const [identity, setIdentity] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetCode, setResetCode] = useState('');
  const [simulatedResetCode, setSimulatedResetCode] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const switchMode = (nextMode: CustomerAuthMode) => {
    setMode(nextMode);
    setError('');
    setPassword('');
    setConfirmPassword('');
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
        const targetPage =
          authReturnPage && !['admin', 'admin_login', 'login'].includes(authReturnPage)
            ? authReturnPage
            : 'home';
        setCurrentUser(result.user);
        try {
          if (result.user.role !== 'admin') {
            window.sessionStorage.removeItem('vyora_royal_entrance_seen');
            window.sessionStorage.setItem('vyora_royal_entrance_pending', '1');
          }
        } catch {
          // Ignore storage failures
        }
        setAuthReturnPage(null);
        setActivePage(targetPage);
        if (typeof window !== 'undefined') {
          const targetUrl = pageToPath(targetPage);
          if (window.location.pathname !== targetUrl) {
            window.history.replaceState({}, '', targetUrl);
          }
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        addToast('Your password has been updated and you are now signed in.');
      } catch (resetError) {
        setError((resetError as Error).message);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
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
        phone: !isEmail ? identityDigits : '',
        password
      });
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const heading =
    mode === 'forgot_password'
      ? 'Reset your password'
      : mode === 'signup'
        ? 'Create your patron account'
        : 'Welcome to VYORA';

  const subtitle =
    mode === 'forgot_password'
      ? resetStep === 'request'
        ? 'Enter your registered email or phone number to receive a 6-digit verification code.'
        : 'Enter the verification code and set a new password to enter the marketplace.'
      : mode === 'signup'
        ? 'Register for private access to the VYORA Indian Luxury Maison.'
        : 'Sign in with your VYORA patron credentials to enter the marketplace.';

  return (
    <div className="min-h-screen bg-[#FAF7F5] px-4 py-8 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="w-full max-w-5xl overflow-hidden rounded-3xl border border-[#E5D8CC] bg-white shadow-[0_24px_60px_rgba(45,10,17,0.12)] grid lg:grid-cols-12">
        <aside className="lg:col-span-5 bg-gradient-to-br from-[#2B060D] via-[#4A0E17] to-[#5B112B] p-8 sm:p-10 text-white flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/45 bg-[#5B112B] font-serif text-xl font-bold text-[#D4AF37] shadow-sm">
                V
              </div>
              <div>
                <p className="font-serif text-xl font-bold tracking-[0.14em] text-white">VYORA</p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E4C986]">
                  Indian Luxury Maison
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Private Patron Access</span>
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight text-white">
                Authentic Craft. Curated Access.
              </h1>
              <p className="text-sm leading-relaxed text-rose-100/85 font-light">
                Sign in or create a customer account to explore our private collections, curated editions, and personalised concierge services.
              </p>
            </div>
          </div>

          <div className="space-y-3 border-t border-white/15 pt-6 text-xs text-rose-100/85">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#D4AF37]" />
              <span>Protected patron session with encrypted credential storage</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#D4AF37]" />
              <span>Full order tracking, saved wishlist &amp; priority dispatch across India</span>
            </div>
          </div>
        </aside>

        <section
          aria-labelledby="customer-auth-title"
          className="lg:col-span-7 bg-[#FAF7F5] p-7 sm:p-10 flex flex-col justify-center"
        >
          <div className="mx-auto w-full max-w-md space-y-6">
            {onBackToSelection && (
              <div>
                <button
                  type="button"
                  data-testid="back-to-login-selection"
                  onClick={onBackToSelection}
                  className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-[#5B112B] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Login Selection</span>
                </button>
              </div>
            )}
            {mode !== 'forgot_password' && (
              <div
                role="tablist"
                aria-label="Customer authentication mode"
                className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5D8CC] bg-[#F2EAE2] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => switchMode('signin')}
                  className={`rounded-lg py-2.5 text-xs font-semibold transition cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-[#4A0E17] text-white shadow-xs'
                      : 'text-[#5A473E] hover:text-[#2D0A11]'
                  }`}
                >
                  Customer Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`rounded-lg py-2.5 text-xs font-semibold transition cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[#4A0E17] text-white shadow-xs'
                      : 'text-[#5A473E] hover:text-[#2D0A11]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7A1438]">
                {mode === 'forgot_password' ? 'Account Recovery' : 'Customer Portal'}
              </p>
              <h2 id="customer-auth-title" className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11]">
                {heading}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
                {subtitle}
              </p>
            </div>

            <form key={mode} onSubmit={handleSubmit} noValidate className="space-y-4">
              {mode === 'signup' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Full name</span>
                  <span className="relative block">
                    <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      id="customer-auth-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Your full name"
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
                  Email address or phone number
                </span>
                <span className="relative block">
                  {identity.includes('@') || !identity.trim()
                    ? <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    : <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />}
                  <input
                    id={`customer-auth-identity-${mode}`}
                    name="username"
                    type="text"
                    autoComplete={mode === 'signup' ? 'email' : 'username'}
                    value={identity}
                    disabled={mode === 'forgot_password' && resetStep === 'verify'}
                    onChange={(event) => setIdentity(event.target.value)}
                    placeholder="name@example.com or 10-digit mobile"
                    required
                    className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-3 text-sm outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10 disabled:bg-neutral-100"
                  />
                </span>
              </label>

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
                    <span className="mb-1.5 block text-xs font-semibold text-neutral-700">6-digit verification code</span>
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
                        className="w-full rounded-lg border border-[#EBE4DD] bg-white py-3 pl-10 pr-3 font-mono text-sm tracking-widest outline-none transition focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/10"
                      />
                    </span>
                  </label>
                </>
              )}

              {(mode !== 'forgot_password' || resetStep === 'verify') && (
                <div className="block">
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-neutral-700">
                    <label htmlFor={`customer-auth-password-${mode}`}>
                      {mode === 'forgot_password' ? 'New password' : 'Password'}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot_password')}
                        className="inline-flex min-h-6 items-center px-1 text-[11px] font-semibold text-[#7A1438] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <span className="relative block">
                    <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      id={`customer-auth-password-${mode}`}
                      name={mode === 'signin' ? 'current-password' : `new-password-${mode}`}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={mode === 'signin' ? 'Enter your password' : 'At least 8 characters'}
                      required
                      minLength={mode === 'signin' ? undefined : 8}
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
              )}

              {mode === 'forgot_password' && resetStep === 'verify' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Confirm new password</span>
                  <span className="relative block">
                    <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      id="customer-auth-confirm-password"
                      name="confirm-new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Re-enter your new password"
                      required
                      minLength={8}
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
                data-testid={`customer-auth-submit-${mode}`}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5B112B] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#430C1F] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {isSubmitting
                    ? 'Please wait…'
                    : mode === 'forgot_password'
                      ? resetStep === 'request'
                        ? 'Send Verification Code'
                        : 'Reset Password & Sign In'
                      : mode === 'signup'
                        ? 'Create customer account'
                        : 'Sign in securely'}
                </span>
                {!isSubmitting && <ArrowRight className="h-4 w-4" />}
              </button>

              {mode === 'forgot_password' ? (
                <p className="border-t border-[#EBE4DD] pt-4 text-center text-sm text-neutral-600">
                  Remember your password?
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="ml-1 inline-flex min-h-6 items-center px-1 font-semibold text-[#7A1438] hover:underline cursor-pointer"
                  >
                    Back to Sign in
                  </button>
                </p>
              ) : (
                <p className="border-t border-[#EBE4DD] pt-4 text-center text-sm text-neutral-600">
                  {mode === 'signin' ? 'New to VYORA?' : 'Already have a customer account?'}
                  <button
                    type="button"
                    onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                    className="ml-1 inline-flex min-h-6 items-center px-1 font-semibold text-[#7A1438] hover:underline cursor-pointer"
                  >
                    {mode === 'signin' ? 'Create an account' : 'Sign in'}
                  </button>
                </p>
              )}

              <p className="text-center text-[11px] leading-relaxed text-neutral-400">
                Protected by a secure server-side session. Customer self-registration provisions standard patron permissions only.
              </p>

              <div className="border-t border-[#EBE4DD] pt-4 flex items-center justify-between gap-3 text-xs text-neutral-600">
                <span>Store administrator?</span>
                <a
                  href="/admin/login"
                  data-testid="customer-gate-admin-login"
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
                      return;
                    }
                    event.preventDefault();
                    if (typeof window !== 'undefined' && window.location.pathname !== '/admin/login') {
                      window.history.pushState({}, '', '/admin/login');
                    }
                    setAuthReturnPage(null);
                    setActivePage('admin_login');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD2C5] bg-white px-3.5 py-1.5 font-semibold text-[#4A0E17] transition hover:border-[#7A1438] hover:bg-[#F3ECE7]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#7A1438]" />
                  <span>Admin Login</span>
                </a>
              </div>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
};
