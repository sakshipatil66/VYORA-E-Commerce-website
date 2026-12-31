import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, ArrowRight, Check, Copy, LoaderCircle, AlertCircle } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api } from '../../lib/api';
import { ProductImage } from '../common/ProductImage';
import {
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  CinematicZoomReveal
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine,
  CinematicScrollTrackText
} from '../common/CinematicTypography';

const NEWSLETTER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const NewsletterSection: React.FC = () => {
  const {
    products,
    applyCoupon,
    addToast,
    setActivePage,
    openProductDetail,
    appliedCoupon,
    coupons,
    isCouponsLoading,
    cart,
    cartSubtotal,
    currentUser
  } = useStore();
  const [email, setEmail] = useState('');
  const [joined, setJoined] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'error' | 'info' } | null>(null);
  const [couponCode, setCouponCode] = useState<string | null>('FIRST500');
  const [copied, setCopied] = useState(false);
  const copyResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
    };
  }, []);

  const previewItems = useMemo(() => {
    const active = products.filter((p) => p.isActive !== false && p.primaryImage);
    const cats = ['fashion', 'jewellery', 'beauty', 'home'];
    const picked: typeof active = [];
    for (const cat of cats) {
      const match = active.find((p) => p.category === cat && !picked.some((x) => x.id === p.id));
      if (match) picked.push(match);
    }
    return picked.length >= 4 ? picked : active.slice(0, 4);
  }, [products]);

  const nowMs = Date.now();
  const safeCoupons = Array.isArray(coupons) ? coupons : [];
  const activeCouponCount = safeCoupons.filter((coupon) => {
    if (coupon.isActive === false) return false;
    if (coupon.startsAt) {
      const startsMs = Date.parse(coupon.startsAt);
      if (Number.isFinite(startsMs) && nowMs < startsMs) return false;
    }
    if (coupon.expiresAt) {
      const expiresMs = Date.parse(coupon.expiresAt);
      if (Number.isFinite(expiresMs) && nowMs > expiresMs) return false;
    }
    if (
      coupon.usageLimit !== null &&
      coupon.usageLimit !== undefined &&
      (coupon.usedCount ?? 0) >= coupon.usageLimit
    ) {
      return false;
    }
    return true;
  }).length;

  const couponsLinkLabel =
    isCouponsLoading && coupons.length === 0
      ? 'View privilege coupons →'
      : activeCouponCount === 0
        ? 'View festive offers →'
        : activeCouponCount === 1
          ? 'View 1 active coupon →'
          : `View all ${activeCouponCount} coupons →`;

  const canAutoApplyFirst500 =
    currentUser?.role !== 'admin' &&
    !appliedCoupon &&
    cart.length > 0 &&
    cartSubtotal >= 2000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || trimmed.length > 254 || !NEWSLETTER_EMAIL_PATTERN.test(trimmed)) {
      const msg = 'Please enter a valid email address to unlock your welcome privilege.';
      setFeedback({ text: msg, tone: 'error' });
      addToast(msg, 'warning');
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await api.subscribeNewsletter(trimmed, 'homepage');
      if (result.duplicate) {
        setFeedback({ text: result.message, tone: 'info' });
        addToast(result.message, 'info');
        return;
      }

      setJoined(true);
      setCouponCode(result.couponEligible ? (result.couponCode || 'FIRST500') : null);
      setEmail('');

      if (result.couponEligible && canAutoApplyFirst500) {
        await applyCoupon(result.couponCode || 'FIRST500');
      } else if (result.couponEligible) {
        addToast('Subscribed to The Vyora Inner Circle. Use code FIRST500 on orders ₹2,000+.', 'success');
      } else {
        addToast('Welcome to The Vyora Inner Circle.', 'success');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to subscribe right now. Please try again.';
      setFeedback({ text: message, tone: 'error' });
      addToast(message, 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async () => {
    const codeToUse = couponCode || 'FIRST500';
    if (navigator.clipboard) {
      navigator.clipboard.writeText(codeToUse).catch(() => {});
    }
    setCopied(true);
    if (canAutoApplyFirst500) {
      await applyCoupon(codeToUse);
    } else {
      addToast(`Code ${codeToUse} copied — valid on orders ₹2,000+.`, 'info');
    }
    if (copyResetTimerRef.current !== null) {
      window.clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyResetTimerRef.current = null;
    }, 2000);
  };

  return (
    <section
      aria-label="First-order welcome privilege"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-6 sm:pb-7"
    >
      <CinematicZoomReveal direction="in" duration={0.72}>
      <div
        className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#F4EBE2] via-[#FAF5F0] to-[#F1E4DA] border border-[#D9C3AE] p-5 sm:p-6 lg:p-7 shadow-sm"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute -right-8 -top-8 w-36 h-36 rounded-2xl border border-[#C9A24B]/25 rotate-12"
        />
        <CinematicLightTrail className="absolute inset-x-0 top-0" delay={0.14} />
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <CinematicCounterTrackHeading
            shiftX={7}
            shiftY={5}
            className="lg:col-span-5 space-y-3"
            eyebrow={
              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#7A1438]">
                <Sparkles className="w-3.5 h-3.5 text-[#B8860B]" />
                <span>New Patron Invitation · FIRST500</span>
              </div>
            }
            heading={
              <h2 className="font-serif text-2xl sm:text-3xl lg:text-[2.15rem] font-bold text-[#2D0A11] leading-tight">
                <CinematicTextReveal text="Claim ₹500 Off Your First Atelier Order" stagger={0.04} />
              </h2>
            }
            subtitle={
              <CinematicMaskLine delay={0.14} direction="up">
                <p className="text-xs sm:text-sm text-[#5C493E] leading-relaxed">
                  Register once with your email to unlock instant ₹500 savings on orders of ₹2,000 or more across our handcrafted pavilions, plus private drop alerts.
                </p>
              </CinematicMaskLine>
            }
          />

          <CinematicReveal variant="slide-right" delay={0.16} duration={0.58} className="lg:col-span-4">
            {joined ? (
              <div role="status" className="bg-white rounded-xl border border-[#D4AF37]/60 p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>
                    {couponCode
                      ? 'Welcome to The Vyora Inner Circle — ₹500 Privilege Unlocked'
                      : 'Welcome to The Vyora Inner Circle — Subscription Saved'}
                  </span>
                </div>
                {couponCode && (
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF7F5] border border-[#E6DBD1] rounded-lg px-3.5 py-2.5">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-neutral-500 block">
                        Active Privilege Code (Min. ₹2,000)
                      </span>
                      <span className="font-mono text-sm font-bold text-[#4A0E17] tracking-wider">
                        {couponCode}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { void handleCopyCode(); }}
                      className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-md bg-[#4A0E17] hover:bg-[#2D0A11] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-[#D4AF37]" /> : <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />}
                      <span>{copied ? (canAutoApplyFirst500 ? 'Applied' : 'Copied') : (canAutoApplyFirst500 ? 'Copy & Apply' : 'Copy Code')}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={(e) => { void handleSubmit(e); }} noValidate className="space-y-2.5">
                <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (feedback) setFeedback(null);
                    }}
                    disabled={submitting}
                    placeholder="Enter your email address"
                    aria-label="Email address for newsletter"
                    aria-invalid={feedback?.tone === 'error' ? true : undefined}
                    className="flex-1 py-3 px-4 text-xs sm:text-sm bg-white border border-[#D8C7B8] rounded-full text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#7A1438] disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="py-3 px-6 text-xs sm:text-sm font-semibold bg-[#4A0E17] hover:bg-[#2D0A11] text-[#FAF7F5] rounded-full transition-colors flex items-center justify-center gap-2 shrink-0 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <LoaderCircle className="w-4 h-4 animate-spin text-[#D4AF37]" />
                        <span>Subscribing…</span>
                      </>
                    ) : (
                      <>
                        <span>Unlock ₹500 Off</span>
                        <ArrowRight className="w-4 h-4 text-[#D4AF37]" />
                      </>
                    )}
                  </button>
                </div>
                {feedback && (
                  <p
                    role={feedback.tone === 'error' ? 'alert' : 'status'}
                    className={`flex items-center gap-1.5 px-2 text-xs font-medium ${
                      feedback.tone === 'error' ? 'text-rose-700' : 'text-[#7A1438]'
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{feedback.text}</span>
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] text-[#7A665A]">
                  <span>Valid on orders ₹2,000+.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('offers');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="font-semibold text-[#7A1438] hover:underline cursor-pointer"
                  >
                    {couponsLinkLabel}
                  </button>
                </div>
              </form>
            )}
          </CinematicReveal>

          {previewItems.length > 0 && (
            <CinematicScrollTrackText offsetX={0} offsetY={10} className="hidden lg:block lg:col-span-3">
              <div className="grid grid-cols-2 gap-2">
                {previewItems.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`View ${item.name}`}
                    onClick={() => openProductDetail(item.id)}
                    className="group aspect-square rounded-xl overflow-hidden border border-[#D9C3AE] bg-white shadow-2xs cursor-pointer"
                  >
                    <ProductImage
                      src={item.primaryImage}
                      alt={item.name}
                      category={item.category}
                      compact
                      className={`w-full h-full object-cover ${
                        item.category === 'fashion' ? 'object-top' : 'object-center'
                      } transition-transform duration-500 group-hover:scale-108`}
                    />
                  </button>
                ))}
              </div>
            </CinematicScrollTrackText>
          )}
        </div>
      </div>
      </CinematicZoomReveal>
    </section>
  );
};

