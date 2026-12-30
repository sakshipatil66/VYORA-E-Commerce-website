import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  UserRound
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useStore } from '../../context/StoreContext';
import { AdminSetupStatus, api } from '../../lib/api';
import { CinematicTextReveal, VYORA_EASE } from '../common/CinematicMotion';
import heroRoyalCoutureWebp from '../../assets/images/hero_royal_couture_1793694603599.webp';
import heroRoyalCoutureJpg from '../../assets/images/hero_royal_couture_1793694603599.jpg';

type AdminPortalMode = 'admin_signin' | 'admin_setup';

const VyoraMonogramCrest: React.FC<{
  prefersReducedMotion: boolean;
  size?: 'md' | 'lg';
}> = ({ prefersReducedMotion, size = 'md' }) => {
  const frameSize = size === 'lg' ? 'h-12 w-12 rounded-xl' : 'h-9 w-9 rounded-lg';
  const svgSize = size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';

  return (
    <div
      className={`relative flex ${frameSize} shrink-0 items-center justify-center overflow-hidden border border-[#D4AF37]/45 bg-[#5B112B] shadow-[0_6px_18px_-6px_rgba(212,175,55,0.45)] ${
        prefersReducedMotion ? '' : 'vyora-gold-sweep vyora-admin-crest-sweep'
      }`}
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={svgSize}
        aria-hidden="true"
      >
        <motion.path
          d="M20 3.5L35 20L20 36.5L5 20L20 3.5Z"
          stroke="#E4C986"
          strokeWidth="1.2"
          strokeOpacity="0.6"
          initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.25 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.85, ease: VYORA_EASE, delay: 0.14 }}
        />
        <motion.path
          d="M11.5 13L20 28.5L28.5 13"
          stroke="#F3D77D"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.15 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.78, ease: VYORA_EASE, delay: 0.26 }}
        />
        <motion.path
          d="M15.2 13L20 22L24.8 13"
          stroke="#D4AF37"
          strokeWidth="1.15"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.85"
          initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.62, ease: VYORA_EASE, delay: 0.44 }}
        />
      </svg>
    </div>
  );
};

export const AdminLoginPage: React.FC = () => {
  const { authenticateUser, setActivePage } = useStore();
  const prefersReducedMotion = Boolean(useReducedMotion());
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
  const hasEnteredRef = useRef(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(max-width: 639px)');
    const handleChange = () => setIsMobileViewport(mediaQuery.matches);
    handleChange();
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      hasEnteredRef.current = true;
    }, 650);
    return () => window.clearTimeout(id);
  }, []);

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

  const inputClassName =
    'w-full rounded-lg border border-[#E6DCD1] bg-white py-3 pl-10 pr-3 text-sm text-[#1c1917] placeholder:text-neutral-400 outline-none transition-all duration-300 focus:border-[#D4AF37] focus:bg-[#FFFDF9] focus:shadow-[0_0_0_3px_rgba(212,175,55,0.14)] focus-visible:outline-none';

  const baseFieldDelay = hasEnteredRef.current ? 0.02 : 0.24;

  const revealItem = (delay: number) =>
    prefersReducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.4, delay, ease: VYORA_EASE }
        };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-[#f8f4ef] px-4 py-8 sm:px-6 sm:py-10">
      {/* Opening Dark-to-Ivory Cinematic Veil */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0.62 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.56, ease: VYORA_EASE }}
          className="pointer-events-none fixed inset-0 z-30 bg-[radial-gradient(circle_at_50%_40%,#4A1023_0%,#240710_65%,#19040A_100%)]"
        />
      )}

      {/* Subtle Ambient Gold & Burgundy Atmospheric Glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className={`absolute -left-24 -top-24 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(212,175,55,0.16)_0%,rgba(212,175,55,0.04)_45%,transparent_72%)] ${
            prefersReducedMotion ? '' : 'vyora-admin-ambient'
          }`}
        />
        <div
          className={`absolute -bottom-28 -right-24 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(91,17,43,0.12)_0%,rgba(212,175,55,0.06)_48%,transparent_74%)] ${
            prefersReducedMotion ? '' : 'vyora-admin-ambient'
          }`}
          style={prefersReducedMotion ? undefined : { animationDelay: '-6s' }}
        />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/25 to-transparent" />
      </div>

      {/* Main Editorial Portal Card with Directional Curtain / Mask Reveal */}
      <motion.section
        aria-labelledby="auth-title"
        initial={
          prefersReducedMotion
            ? false
            : { opacity: 0.68, clipPath: 'inset(4% 0% 4% 0% round 16px)', y: 12 }
        }
        animate={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0% round 16px)', y: 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.62, delay: 0.04, ease: VYORA_EASE }}
        className="relative z-10 grid w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#DFD0C1] bg-[#FAF7F5] shadow-[0_28px_70px_-24px_rgba(50,16,30,0.28),0_12px_28px_-14px_rgba(212,175,55,0.16)] lg:max-w-[920px] lg:grid-cols-12"
      >
        {/* Left Editorial Brand Showcase (Desktop Split / Compact Mobile-Tablet Header) */}
        <aside className="relative flex flex-col justify-between overflow-hidden bg-[#32101E] px-6 py-6 text-white sm:px-7 sm:py-7 lg:col-span-5 lg:px-9 lg:py-10">
          {/* Genuine VYORA Couture Background Asset */}
          <picture aria-hidden="true" className="pointer-events-none absolute inset-0">
            <source srcSet={heroRoyalCoutureWebp} type="image/webp" />
            <img
              src={heroRoyalCoutureJpg}
              alt=""
              loading="eager"
              decoding="async"
              className={`h-full w-full object-cover object-center opacity-35 lg:opacity-45 ${
                prefersReducedMotion ? '' : 'vyora-ken-burns-soft'
              }`}
            />
          </picture>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#2A0B17]/88 via-[#32101E]/78 to-[#220712]/94 lg:from-[#260914]/82 lg:via-[#32101E]/68 lg:to-[#1E060F]/95"
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_22%,rgba(228,201,134,0.2)_0%,transparent_58%)] ${
              prefersReducedMotion ? '' : 'vyora-silk-sheen'
            }`}
          />

          {/* Top Brand Header */}
          <div className="relative z-10 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <VyoraMonogramCrest prefersReducedMotion={prefersReducedMotion} size="md" />
              <div className="flex min-w-0 flex-col">
                <motion.span
                  initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.45, delay: 0.2, ease: VYORA_EASE }}
                  className="font-serif text-base font-bold tracking-[0.14em] text-white sm:text-lg"
                >
                  VYORA
                </motion.span>
                <motion.span
                  initial={prefersReducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.42, delay: 0.3, ease: VYORA_EASE }}
                  className="whitespace-nowrap text-[8.5px] font-medium uppercase tracking-[0.18em] text-[#E4C986]/80 sm:text-[9px] sm:tracking-[0.26em]"
                >
                  Atelier Console
                </motion.span>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#D4AF37]/40 bg-[#220712]/65 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-[#E4C986] sm:gap-1.5 sm:px-2.5 sm:text-[10px] sm:tracking-[0.16em]">
              <ShieldCheck className="h-3 w-3 shrink-0" />
              Admin Portal
            </span>
          </div>

          {/* Desktop Editorial Maison Copy */}
          <div className="relative z-10 mt-10 hidden lg:block">
            <motion.div
              aria-hidden="true"
              initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.72, delay: 0.34, ease: VYORA_EASE }}
              className="mb-6 h-px w-16 origin-left bg-gradient-to-r from-[#D4AF37] via-[#F3D77D] to-transparent"
            />
            <motion.p
              {...revealItem(0.38)}
              className="mb-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#E4C986]"
            >
              House of Indian Luxury
            </motion.p>
            <motion.p
              {...revealItem(0.46)}
              className="font-serif text-[26px] leading-[1.28] tracking-[-0.01em] text-white/95"
            >
              Stewarding heirloom couture, clientele, and craft across every touchpoint.
            </motion.p>
            <motion.p
              {...revealItem(0.54)}
              className="mt-4 text-xs leading-relaxed text-rose-100/75"
            >
              Authorized access only. All administrative sessions are protected by role-based controls and audit logging.
            </motion.p>
          </div>

          {/* Desktop Bottom Monogram Watermark Line */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.6, delay: 0.62, ease: VYORA_EASE }}
            className="relative z-10 mt-8 hidden items-center justify-between border-t border-[#D4AF37]/20 pt-4 text-[10px] uppercase tracking-[0.2em] text-[#E4C986]/75 lg:flex"
          >
            <span>25-Module Console</span>
            <span>RBAC Protected</span>
          </motion.div>

          {/* Subtle Gold Vertical Divider Accent on Desktop */}
          <motion.div
            aria-hidden="true"
            initial={prefersReducedMotion ? false : { scaleY: 0, opacity: 0 }}
            animate={{ scaleY: 1, opacity: 1 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.85, delay: 0.2, ease: VYORA_EASE }}
            className="pointer-events-none absolute inset-y-0 right-0 hidden w-px origin-top bg-gradient-to-b from-transparent via-[#D4AF37]/55 to-transparent lg:block"
          />
          {/* Subtle Gold Horizontal Divider Accent on Mobile/Tablet */}
          <motion.div
            aria-hidden="true"
            initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.78, delay: 0.2, ease: VYORA_EASE }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-left bg-gradient-to-r from-transparent via-[#D4AF37]/60 to-transparent lg:hidden"
          />
        </aside>

        {/* Right Ivory Form Panel */}
        <div className="flex flex-col justify-center bg-[#FAF7F5] px-6 py-7 sm:px-8 sm:py-8 lg:col-span-7 lg:px-11 lg:py-10">
          {/* Heading Block */}
          <div className="mb-6">
            <motion.p
              {...revealItem(0.24)}
              className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#7A1438]"
            >
              {mode === 'admin_setup' ? 'First-Run Store Setup' : 'Restricted Store Management'}
            </motion.p>
            <h1 id="auth-title" className="font-serif text-[26px] font-bold leading-tight text-[#32101E] sm:text-[30px]">
              <CinematicTextReveal
                key={mode}
                text={mode === 'admin_setup' ? 'Initialize Super Admin' : 'Administrator Sign In'}
                immediate
                delay={0.28}
                stagger={0.05}
              />
            </h1>
            <motion.p
              {...revealItem(0.38)}
              className="mt-2 text-sm leading-relaxed text-neutral-600"
            >
              {mode === 'admin_setup'
                ? 'No store administrator exists yet. Set up your initial Super Admin credentials to unlock the Admin Console.'
                : 'Sign in with an authorized VYORA administrator or staff account to access the 25-module management console.'}
            </motion.p>
            <motion.div
              aria-hidden="true"
              initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0.2 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.72, delay: 0.4, ease: VYORA_EASE }}
              className="mt-4 h-px w-full origin-left bg-gradient-to-r from-[#D4AF37]/75 via-[#D4AF37]/30 to-transparent"
            />
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.form
              key={mode}
              onSubmit={handleSubmit}
              noValidate
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.28, ease: VYORA_EASE }}
              className="space-y-4"
            >
              <AnimatePresence initial={false}>
                {setupStatusError && mode !== 'admin_setup' && (
                  <motion.div
                    key="setup-status-error"
                    role="status"
                    aria-live="polite"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.26, ease: VYORA_EASE }}
                    className="rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-3 text-xs text-[#4A0E17]"
                  >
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
                  </motion.div>
                )}

                {setupStatus?.setupRequired && mode !== 'admin_setup' && (
                  <motion.div
                    key="setup-required"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.26, ease: VYORA_EASE }}
                    className="rounded-xl border border-[#D4AF37]/45 bg-amber-50/80 px-3.5 py-3 text-xs text-[#4A0E17]"
                  >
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
                          className="vyora-btn-press inline-flex items-center gap-1 rounded-lg bg-[#4A0E17] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#380811] cursor-pointer"
                        >
                          <span>Initialize Super Admin</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37]" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {mode === 'admin_setup' && (
                <motion.label {...revealItem(baseFieldDelay)} className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Full name</span>
                  <span className="vyora-admin-field group relative block">
                    <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors duration-300 group-focus-within:text-[#7A1438]" />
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
                      className={inputClassName}
                    />
                  </span>
                </motion.label>
              )}

              <motion.label {...revealItem(mode === 'admin_setup' ? baseFieldDelay + 0.04 : baseFieldDelay)} className="block">
                <span className="mb-1.5 block text-xs font-semibold text-neutral-700">
                  {mode === 'admin_setup' ? 'Super Admin email (Admin ID)' : 'Administrator email or phone'}
                </span>
                <span className="vyora-admin-field group relative block">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors duration-300 group-focus-within:text-[#7A1438]" />
                  <input
                    id={`auth-identity-${mode}`}
                    name={mode === 'admin_setup' ? 'admin-email' : 'username'}
                    type={mode === 'admin_setup' ? 'email' : 'text'}
                    autoComplete={mode === 'admin_signin' ? 'username' : 'email'}
                    value={identity}
                    onChange={(event) => setIdentity(event.target.value)}
                    placeholder={mode === 'admin_setup' ? 'admin@yourstore.com' : 'admin@yourstore.com'}
                    required
                    className={inputClassName}
                  />
                </span>
                {mode === 'admin_setup' && setupStatus?.restrictedToConfiguredEmail && (
                  <span className="mt-1 block text-[11px] text-neutral-500">
                    Must match the administrator email configured on the server.
                  </span>
                )}
              </motion.label>

              {mode === 'admin_setup' && (
                <motion.label {...revealItem(baseFieldDelay + 0.08)} className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Mobile number (optional)</span>
                  <span className="vyora-admin-field group relative block">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors duration-300 group-focus-within:text-[#7A1438]" />
                    <input
                      id="auth-phone-admin_setup"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="Optional 10–15 digit phone number"
                      className={inputClassName}
                    />
                  </span>
                </motion.label>
              )}

              <motion.div {...revealItem(mode === 'admin_setup' ? baseFieldDelay + 0.12 : baseFieldDelay + 0.05)} className="block">
                <label htmlFor="auth-password-input" className="mb-1.5 block text-xs font-semibold text-neutral-700">
                  Password
                </label>
                <span className="vyora-admin-field group relative block">
                  <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors duration-300 group-focus-within:text-[#7A1438]" />
                  <input
                    id="auth-password-input"
                    name={mode === 'admin_signin' ? 'current-password' : 'new-password-admin_setup'}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'admin_signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={
                      mode === 'admin_setup'
                        ? 'At least 10 characters'
                        : isMobileViewport
                          ? 'Enter admin password'
                          : 'Enter your administrator password'
                    }
                    required
                    minLength={mode === 'admin_setup' ? 10 : undefined}
                    className="w-full rounded-lg border border-[#E6DCD1] bg-white py-3 pl-10 pr-11 text-sm text-[#1c1917] placeholder:text-neutral-400 outline-none transition-all duration-300 focus:border-[#D4AF37] focus:bg-[#FFFDF9] focus:shadow-[0_0_0_3px_rgba(212,175,55,0.14)] focus-visible:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-neutral-400 transition-colors duration-200 hover:bg-[#F5EBE1]/70 hover:text-[#5B112B] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
              </motion.div>

              {mode === 'admin_setup' && (
                <motion.label {...revealItem(baseFieldDelay + 0.16)} className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Confirm password</span>
                  <span className="vyora-admin-field group relative block">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors duration-300 group-focus-within:text-[#7A1438]" />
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
                      className={inputClassName}
                    />
                  </span>
                </motion.label>
              )}

              {mode === 'admin_setup' && setupStatus?.setupTokenRequired && (
                <motion.label {...revealItem(baseFieldDelay + 0.2)} className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-neutral-700">Administrator setup token</span>
                  <span className="vyora-admin-field group relative block">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors duration-300 group-focus-within:text-[#7A1438]" />
                    <input
                      id="auth-setup-token-admin_setup"
                      name="setup-token"
                      type="password"
                      autoComplete="off"
                      value={setupToken}
                      onChange={(event) => setSetupToken(event.target.value)}
                      placeholder="Enter configured ADMIN_SETUP_TOKEN"
                      required
                      className={inputClassName}
                    />
                  </span>
                </motion.label>
              )}

              <AnimatePresence mode="wait" initial={false}>
                {error && (
                  <motion.p
                    key={error}
                    role="alert"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.24, ease: VYORA_EASE }}
                    className="rounded-lg border border-rose-200 bg-rose-50/95 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800 shadow-xs"
                  >
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>

              <motion.div {...revealItem(mode === 'admin_setup' ? baseFieldDelay + 0.22 : baseFieldDelay + 0.1)} className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-testid={`admin-auth-submit-${mode}`}
                  className={`vyora-btn-press vyora-gold-cta-sheen group relative flex min-h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-lg border border-[#D4AF37]/30 bg-[#32101E] px-4 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(50,16,30,0.55)] hover:-translate-y-[1px] hover:border-[#D4AF37]/55 hover:bg-[#4B1026] hover:shadow-[0_14px_30px_-12px_rgba(50,16,30,0.6),0_0_0_1px_rgba(212,175,55,0.2)] disabled:cursor-wait disabled:opacity-75 disabled:hover:translate-y-0 cursor-pointer ${
                    isSubmitting ? 'vyora-admin-loading-bar' : ''
                  }`}
                >
                  {isSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin text-[#E4C986]" aria-hidden="true" />
                  )}
                  <span className="relative z-10">
                    {isSubmitting
                      ? 'Please wait…'
                      : mode === 'admin_setup'
                        ? 'Initialize Super Admin & Open Panel'
                        : 'Sign in to Admin Console'}
                  </span>
                  {!isSubmitting && (
                    <ArrowRight className="relative z-10 h-4 w-4 text-[#E4C986] transition-transform duration-300 group-hover:translate-x-1" />
                  )}
                </button>
              </motion.div>

              {mode === 'admin_setup' && (
                <p className="border-t border-[#EBE4DD] pt-4 text-center text-sm text-neutral-600">
                  Already have an administrator account?
                  <button
                    type="button"
                    onClick={() => switchMode('admin_signin')}
                    className="vyora-gold-underline ml-1 inline-flex min-h-6 items-center px-1 font-semibold text-[#7A1438] cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              )}

              <motion.div
                {...revealItem(baseFieldDelay + 0.16)}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBE4DD] pt-4 text-xs text-neutral-500"
              >
                <button
                  type="button"
                  data-testid="admin-back-to-login-selection"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      window.history.pushState({}, '', '/');
                    }
                    setActivePage('login');
                  }}
                  className="vyora-gold-underline group inline-flex min-h-8 items-center gap-1.5 px-1 py-1 font-medium text-[#5B112B] cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-0.5" />
                  <span>Back to Login Selection</span>
                </button>
                <span className="text-[11px] text-neutral-500">RBAC &amp; Audit Protected</span>
              </motion.div>
            </motion.form>
          </AnimatePresence>
        </div>
      </motion.section>
    </div>
  );
};
