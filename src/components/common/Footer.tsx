import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ShieldCheck,
  Truck,
  RotateCcw,
  Award,
  ArrowRight,
  Check,
  MapPin,
  Mail,
  Sparkles,
  LoaderCircle
} from 'lucide-react';
import { pageToPath, useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { formatLocationLabel } from '../../data/locations';
import { useCmsContent } from '../../hooks/useCmsContent';
import { api } from '../../lib/api';
import { getWhatsAppConfig } from '../../lib/whatsapp';
import { WhatsAppIcon } from './WhatsAppFloatButton';
import { CinematicAtmosphere } from './CinematicAtmosphere';
import {
  CinematicAmbientDivider,
  CinematicChapterParallax,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from './CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicEditorialMarquee,
  CinematicMaskLine
} from './CinematicTypography';

const FOOTER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const POPULAR_PRODUCT_LINKS: { id: string; label: string }[] = [
  { id: 'vyo-fash-01', label: 'Varanasi Raw Silk Zari Embroidered Sherwani Set' },
  { id: 'vyo-jewel-01', label: 'Padmavati Royal Polki & Zambian Emerald Choker Set' },
  { id: 'vyo-beauty-01', label: 'Kumkumadi Tailam Miraculous Saffron Glow Elixir (30ml)' },
  { id: 'vyo-elec-01', label: 'Acoustic Soul Teak Wood Retro Bluetooth Speaker' },
  { id: 'vyo-foot-01', label: 'Jharokha Zardozi Handcrafted Leather Mojaris' },
  { id: 'vyo-home-01', label: 'Moradabad Hand-Hammered Brass Urli with Floral Engravings' }
];

export const Footer: React.FC = () => {
  const cmsContent = useCmsContent();
  const prefersReducedMotion = useReducedMotion();
  const {
    products,
    activePage,
    setActivePage,
    openCategoryPage,
    openProductDetail,
    applyCoupon,
    appliedCoupon,
    cart,
    cartSubtotal,
    currentUser,
    addToast,
    selectedLocation,
    requestLocationPicker
  } = useStore();

  const [emailInput, setEmailInput] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [subscriptionNote, setSubscriptionNote] = useState<{ text: string; tone: 'error' | 'info' | 'success' } | null>(null);

  const activeLocationText = formatLocationLabel(selectedLocation);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed || trimmed.length > 254 || !FOOTER_EMAIL_PATTERN.test(trimmed)) {
      const msg = 'Please enter a valid email address to subscribe.';
      setSubscriptionNote({ text: msg, tone: 'error' });
      addToast(msg, 'warning');
      return;
    }

    setSubscribing(true);
    setSubscriptionNote(null);
    try {
      const result = await api.subscribeNewsletter(trimmed, 'footer');
      if (result.duplicate) {
        setSubscriptionNote({ text: result.message, tone: 'info' });
        addToast(result.message, 'info');
        return;
      }

      setSubscribed(true);
      setEmailInput('');

      const canAutoApplyFirst500 =
        result.couponEligible &&
        currentUser?.role !== 'admin' &&
        !appliedCoupon &&
        cart.length > 0 &&
        cartSubtotal >= 2000;

      if (canAutoApplyFirst500) {
        await applyCoupon(result.couponCode || 'FIRST500');
        setSubscriptionNote({ text: 'Subscribed and FIRST500 applied to your cart.', tone: 'success' });
      } else if (result.couponEligible) {
        setSubscriptionNote({ text: 'Subscribed! Use code FIRST500 on orders ₹2,000+.', tone: 'success' });
        addToast('Subscribed to VYORA dispatch. Use code FIRST500 on orders ₹2,000+.', 'success');
      } else {
        setSubscriptionNote({ text: 'Welcome to The Vyora Inner Circle.', tone: 'success' });
        addToast('Welcome to The Vyora Inner Circle.', 'success');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to subscribe right now. Please try again.';
      setSubscriptionNote({ text: message, tone: 'error' });
      addToast(message, 'warning');
    } finally {
      setSubscribing(false);
    }
  };

  const handleNav = (page: string, category?: CategoryId, subCategory?: string | null) => {
    if (category) {
      openCategoryPage(category, subCategory ?? null);
    } else {
      setActivePage(page);
      if (typeof window !== 'undefined') {
        const targetUrl = pageToPath(page);
        const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
        if (currentPath !== targetUrl && ['privacy', 'terms', 'shipping', 'returns'].includes(page)) {
          window.history.pushState({}, '', targetUrl);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const pendingJumpRef = useRef<{
    sectionId: string;
    fallbackCategory: CategoryId;
    deadline: number;
    leftHome: boolean;
  } | null>(null);
  const jumpRafRef = useRef<number | null>(null);
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;

  const cancelPendingJump = () => {
    if (jumpRafRef.current !== null) {
      window.cancelAnimationFrame(jumpRafRef.current);
      jumpRafRef.current = null;
    }
    pendingJumpRef.current = null;
  };

  useEffect(() => {
    return () => {
      cancelPendingJump();
    };
  }, []);

  useEffect(() => {
    const pending = pendingJumpRef.current;
    if (!pending) return;
    if (activePage === 'home') {
      pending.leftHome = false;
      return;
    }
    // User navigated to another route while a jump to home was pending — abort.
    if (!pending.leftHome) {
      cancelPendingJump();
    }
  }, [activePage]);

  const handleCollectionJump = (sectionId: string, fallbackCategory: CategoryId = 'all') => {
    cancelPendingJump();
    const startingOffHome = activePageRef.current !== 'home';
    const deadline = Date.now() + 900;
    pendingJumpRef.current = {
      sectionId,
      fallbackCategory,
      deadline,
      leftHome: startingOffHome
    };

    const homePath = pageToPath('home');
    const targetHash = `#${sectionId}`;
    const targetUrl = `${homePath}${targetHash}`;

    if (typeof window !== 'undefined') {
      const normalizedCurrentPath = window.location.pathname.replace(/\/+$/, '') || '/';
      if (normalizedCurrentPath !== homePath || window.location.hash !== targetHash) {
        window.history.pushState({}, '', targetUrl);
      }
    }

    if (startingOffHome) {
      setActivePage('home');
    }

    const attemptScroll = () => {
      const pending = pendingJumpRef.current;
      if (!pending) {
        jumpRafRef.current = null;
        return;
      }

      if (activePageRef.current === 'home') {
        pending.leftHome = false;
        const target = document.getElementById(pending.sectionId);
        if (target) {
          cancelPendingJump();
          target.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'start'
          });
          return;
        }
      } else if (!pending.leftHome) {
        cancelPendingJump();
        return;
      }

      if (Date.now() >= pending.deadline) {
        const fallback = pending.fallbackCategory;
        cancelPendingJump();
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', pageToPath('shop'));
        }
        openCategoryPage(fallback, null);
        return;
      }

      jumpRafRef.current = window.requestAnimationFrame(attemptScroll);
    };

    jumpRafRef.current = window.requestAnimationFrame(attemptScroll);
  };

  const handleSocialClick = async (channelName: string, handle: string) => {
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(handle);
        copied = true;
      } catch {
        copied = false;
      }
    }
    addToast(
      copied
        ? `Copied VYORA ${channelName} handle (${handle}) to clipboard.`
        : `VYORA ${channelName} handle: ${handle}`,
      'info'
    );
  };

  return (
    <footer className="relative overflow-hidden vyora-bg-wine text-[#FAF6F2] border-t border-[#D4AF37]/30 mt-6">
      <CinematicAtmosphere preset="footer" />
      <CinematicLightTrail className="absolute inset-x-0 top-0 z-10" />
      {/* Top 4 Luxury Assurance Pillars */}
      <div className="relative z-10 border-b border-[#D4AF37]/15 bg-[#1D040A]/45 backdrop-blur-[1px]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          <CinematicReveal variant="fade-up" delay={0} duration={0.48}>
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-[#4A0E17] border border-[#D4AF37]/35 flex items-center justify-center shrink-0 text-[#D4AF37]">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h4 className="typo-h5 text-white">Certified Authenticity</h4>
              <p className="typo-caption text-rose-200/75 mt-0.5 leading-relaxed">
                Silk Mark, BIS 925, Ayush GMP & warranty backed across 12 categories
              </p>
            </div>
          </div>
          </CinematicReveal>

          <CinematicReveal variant="fade-up" delay={0.07} duration={0.48}>
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-[#4A0E17] border border-[#D4AF37]/35 flex items-center justify-center shrink-0 text-[#D4AF37]">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="typo-h5 text-white">Insured Express Dispatch</h4>
              <p className="typo-caption text-rose-200/75 mt-0.5 leading-relaxed">
                Priority hub in Pune, Maharashtra, India · Free shipping above ₹999
              </p>
            </div>
          </div>
          </CinematicReveal>

          <CinematicReveal variant="fade-up" delay={0.14} duration={0.48}>
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-[#4A0E17] border border-[#D4AF37]/35 flex items-center justify-center shrink-0 text-[#D4AF37]">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h4 className="typo-h5 text-white">7-Day Effortless Returns</h4>
              <p className="typo-caption text-rose-200/75 mt-0.5 leading-relaxed">
                Complimentary doorstep reverse pickup with swift source refund
              </p>
            </div>
          </div>
          </CinematicReveal>

          <CinematicReveal variant="fade-up" delay={0.21} duration={0.48}>
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-[#4A0E17] border border-[#D4AF37]/35 flex items-center justify-center shrink-0 text-[#D4AF37]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="typo-h5 text-white">256-Bit Encrypted Checkout</h4>
              <p className="typo-caption text-rose-200/75 mt-0.5 leading-relaxed">
                UPI, cards, NetBanking, wallets & Cash on Delivery via payment partners
              </p>
            </div>
          </div>
          </CinematicReveal>
        </div>
      </div>

      <CinematicEditorialMarquee
        variant="wine"
        speedSeconds={54}
        ariaLabel="VYORA Indian craft capitals"
        items={[
          'Varanasi Silk Guilds',
          'Jaipur Polki Ateliers',
          'Moradabad Brass Foundry',
          'Kannauj Attar Distilleries',
          'Chanderi Handloom',
          'Jodhpur Leathercraft',
          'Pune Flagship Hub'
        ]}
        className="relative z-10"
      />

      {/* Luxury Newsletter & Private Dispatch Strip */}
      <div className="relative z-10 border-b border-[#D4AF37]/15 bg-gradient-to-r from-[#21040B]/48 via-[#440B1C]/44 to-[#21040B]/48">
        <CinematicLightTrail className="absolute inset-x-0 top-0" delay={0.08} />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <CinematicCounterTrackHeading
            shiftX={6}
            shiftY={4}
            className="space-y-1.5 max-w-xl"
            eyebrow={
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>VYORA Connoisseur Newsletter</span>
              </div>
            }
            heading={
              <h3 className="font-serif text-xl sm:text-2xl font-bold text-white">
                <CinematicTextReveal
                  text={cmsContent?.footer.newsletterTitle || 'Join Our Private Dispatch & Unlock ₹500 Off (Code: FIRST500)'}
                  stagger={0.025}
                />
              </h3>
            }
            subtitle={
              <CinematicMaskLine delay={0.1} direction="up">
                <p className="text-xs text-rose-100/75 leading-relaxed">
                  {cmsContent?.footer.newsletterDescription || 'Receive early invitations to seasonal Banarasi weaves, Polki jewellery drops, teak audio releases, and festive gifting privileges.'}
                </p>
              </CinematicMaskLine>
            }
          />

          <CinematicReveal variant="slide-right" delay={0.12} duration={0.55} className="w-full min-w-0 lg:w-[440px] space-y-2">
            <form onSubmit={(e) => { void handleSubscribe(e); }} noValidate className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="email"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (subscriptionNote) setSubscriptionNote(null);
                  if (subscribed) setSubscribed(false);
                }}
                disabled={subscribing}
                placeholder="Enter your email address"
                aria-label="Subscribe to VYORA newsletter"
                aria-invalid={subscriptionNote?.tone === 'error' ? true : undefined}
                className="flex-1 min-w-0 py-2.5 px-4 text-xs sm:text-sm bg-[#1A0308] border border-[#6E1733] rounded-full text-white placeholder:text-rose-200/45 focus:outline-none focus:border-[#D4AF37] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={subscribing}
                className="py-2.5 px-6 text-xs sm:text-sm font-semibold bg-[#D4AF37] hover:bg-[#C69F26] text-neutral-950 rounded-full transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
              >
                {subscribing ? (
                  <>
                    <LoaderCircle className="w-4 h-4 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    {subscribed ? <Check className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                    <span>{subscribed ? 'Subscribed' : 'Subscribe'}</span>
                  </>
                )}
              </button>
            </form>
            {subscriptionNote && (
              <p
                role={subscriptionNote.tone === 'error' ? 'alert' : 'status'}
                className={`px-2 text-xs ${
                  subscriptionNote.tone === 'error'
                    ? 'text-rose-300'
                    : subscriptionNote.tone === 'success'
                      ? 'text-emerald-300'
                      : 'text-[#F3D77D]'
                }`}
              >
                {subscriptionNote.text}
              </p>
            )}
          </CinematicReveal>
        </div>
      </div>

      {/* Main Multi-Column Footer */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5 sm:gap-7 lg:gap-8">
          {/* Column 1: Brand Identity, Pune Location & Social Channels (4 Cols) */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.56, ease: VYORA_EASE }}
            className="lg:col-span-4 space-y-3.5 sm:space-y-5"
          >
            <button
              type="button"
              onClick={() => handleNav('home')}
              className="flex items-center gap-3 text-left cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-md bg-gradient-to-br from-[#5B112B] to-[#380811] border border-[#D4AF37]/45 flex items-center justify-center text-[#D4AF37] font-serif text-xl font-bold transition-transform group-hover:scale-105">
                V
              </div>
              <div>
                <span className="font-serif text-2xl font-bold tracking-[0.06em] text-white block leading-none">
                  VYORA
                </span>
                <span className="text-[10px] uppercase tracking-[0.22em] text-[#D4AF37] font-semibold mt-1 block">
                  Modern Indian Marketplace
                </span>
              </div>
            </button>

            <p className="text-xs text-rose-100/75 leading-relaxed max-w-sm">
              {cmsContent?.footer.description || 'India’s luxury multi-category marketplace celebrating certified handloom fashion, fine jewellery, Ayurvedic beauty, acoustic electronics, handcrafted footwear, home décor, bags, and royal gifting.'}
            </p>

            {/* Verified Location & Concierge Details */}
            <div className="space-y-2 sm:space-y-2.5 text-xs text-rose-100/85 bg-[#28060E] border border-[#4A0E17] rounded-xl p-3 sm:p-4 max-w-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-rose-200/60 block">
                      Marketplace Location
                    </span>
                    <span className="font-semibold text-white block">Pune, Maharashtra, India</span>
                    {activeLocationText !== 'Pune, Maharashtra, India' && (
                      <span className="text-[11px] text-[#D4AF37] block mt-0.5">
                        Delivering to: {activeLocationText}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={requestLocationPicker}
                  className="text-[11px] font-semibold text-[#D4AF37] hover:underline shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>

              <div className="flex items-center gap-2.5 pt-2 border-t border-[#4A0E17]/70">
                <Mail className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <button
                  type="button"
                  onClick={() => handleNav('contact')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {cmsContent?.footer.email || 'concierge@vyora.in'}
                </button>
              </div>
            </div>

            {/* Social Media Icons (Copy Official Handles) */}
            <div className="space-y-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-200/60 block">
                Follow VYORA · Copy Official Handle
              </span>
              <div className="flex items-center gap-2.5">
                {/* Instagram */}
                <button
                  type="button"
                  aria-label="Copy VYORA Instagram handle (@vyoraindia)"
                  title="Copy Instagram handle (@vyoraindia)"
                  onClick={() => void handleSocialClick('Instagram', '@vyoraindia')}
                  className="vyora-btn-press w-9 h-9 rounded-full bg-[#2E0710] hover:bg-[#D4AF37] border border-[#5B112B] text-rose-100 hover:text-neutral-950 flex items-center justify-center hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] cursor-pointer"
                >
                  <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                </button>

                {/* Pinterest */}
                <button
                  type="button"
                  aria-label="Copy VYORA Pinterest handle (@vyoramarketplace)"
                  title="Copy Pinterest handle (@vyoramarketplace)"
                  onClick={() => void handleSocialClick('Pinterest', '@vyoramarketplace')}
                  className="vyora-btn-press w-9 h-9 rounded-full bg-[#2E0710] hover:bg-[#D4AF37] border border-[#5B112B] text-rose-100 hover:text-neutral-950 flex items-center justify-center hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] cursor-pointer"
                >
                  <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M8 20l4-9" />
                    <path d="M10.7 14c.437 1.263 1.43 2 2.55 2c2.071 0 3.75-1.554 3.75-4a5 5 0 1 0-9.7 1.7" />
                  </svg>
                </button>

                {/* YouTube */}
                <button
                  type="button"
                  aria-label="Copy VYORA YouTube handle (@VyoraOfficial)"
                  title="Copy YouTube handle (@VyoraOfficial)"
                  onClick={() => void handleSocialClick('YouTube', '@VyoraOfficial')}
                  className="vyora-btn-press w-9 h-9 rounded-full bg-[#2E0710] hover:bg-[#D4AF37] border border-[#5B112B] text-rose-100 hover:text-neutral-950 flex items-center justify-center hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] cursor-pointer"
                >
                  <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
                    <path d="m10 15 5-3-5-3z" />
                  </svg>
                </button>

                {/* X */}
                <button
                  type="button"
                  aria-label="Copy VYORA X handle (@vyora_in)"
                  title="Copy X handle (@vyora_in)"
                  onClick={() => void handleSocialClick('X', '@vyora_in')}
                  className="vyora-btn-press w-9 h-9 rounded-full bg-[#2E0710] hover:bg-[#D4AF37] border border-[#5B112B] text-rose-100 hover:text-neutral-950 flex items-center justify-center hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] cursor-pointer"
                >
                  <svg aria-hidden="true" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </button>

                {/* Facebook */}
                <button
                  type="button"
                  aria-label="Copy VYORA Facebook profile (fb.com/vyoraindia)"
                  title="Copy Facebook profile (fb.com/vyoraindia)"
                  onClick={() => void handleSocialClick('Facebook', 'fb.com/vyoraindia')}
                  className="vyora-btn-press w-9 h-9 rounded-full bg-[#2E0710] hover:bg-[#D4AF37] border border-[#5B112B] text-rose-100 hover:text-neutral-950 flex items-center justify-center hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] cursor-pointer"
                >
                  <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                  </svg>
                </button>
              </div>
              <p className="text-[10px] text-rose-200/55">
                Select any channel icon to copy VYORA’s handle.
              </p>
            </div>
          </motion.div>

          {/* Column 2: Shop by Category (3 Cols) */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.54, delay: 0.08, ease: VYORA_EASE }}
            className="lg:col-span-3 space-y-2 sm:space-y-3"
          >
            <h5 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              Shop by Category
            </h5>
            <ul className="space-y-1.5 sm:space-y-2 text-xs text-rose-100/75">
              <li>
                <button type="button" onClick={() => handleNav('shop', 'fashion', '__women__')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Women’s Designer Fashion
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'fashion', '__men__')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Men’s Royal Ethnic Wear
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'jewellery')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Fine & Heritage Jewellery
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'beauty')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Beauty, Skincare & Parfum
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'electronics')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Electronics, Audio & Wearables
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'footwear')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Handcrafted Footwear & Juttis
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'home')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Home Décor & Brass Living
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'bags')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Leather Bags & Bridal Clutches
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'toys')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Toys & Heritage Board Games
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'stationery')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Books, Fitness & Gourmet Pantry
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'gifting')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Royal Gift Hampers
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop', 'all')} className="text-[#D4AF37] hover:text-amber-200 font-semibold transition-colors cursor-pointer text-left">
                  Explore All 12 Categories →
                </button>
              </li>
            </ul>
          </motion.div>

          {/* Column 3: Popular Products & Collections (3 Cols) */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.54, delay: 0.16, ease: VYORA_EASE }}
            className="lg:col-span-3 space-y-2 sm:space-y-3"
          >
            <h5 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              Popular & Collections
            </h5>
            <ul className="space-y-1.5 sm:space-y-2 text-xs text-rose-100/75">
              <li>
                <button
                  type="button"
                  onClick={() => handleCollectionJump('trending-products-section')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Trending Products
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCollectionJump('best-sellers-section')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Best Sellers Across India
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleCollectionJump('new-arrivals-section')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  New Season Arrivals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNav('offers')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Festive Offers & Privilege Codes
                </button>
              </li>
              <li className="pt-2 border-t border-[#4A0E17]/60">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-200/55 block mb-1.5">
                  Signature Creations
                </span>
              </li>
              {POPULAR_PRODUCT_LINKS.map((item) => {
                const liveProduct = products.find((p) => p.id === item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openProductDetail(item.id)}
                      className="hover:text-white transition-colors cursor-pointer text-left line-clamp-1"
                    >
                      {liveProduct?.name || item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>

          {/* Column 4: Customer Support, Company & Legal Policies (2 Cols) */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.54, delay: 0.24, ease: VYORA_EASE }}
            className="lg:col-span-2 space-y-2 sm:space-y-3"
          >
            <h5 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              Support & Policies
            </h5>
            <ul className="space-y-1.5 sm:space-y-2 text-xs text-rose-100/75">
              <li>
                <button type="button" onClick={() => handleNav('contact')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Customer Support
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('about')} className="hover:text-white transition-colors cursor-pointer text-left">
                  About Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('contact')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Contact Us
                </button>
              </li>
              <li>
                {(() => {
                  const whatsapp = getWhatsAppConfig();
                  if (whatsapp.isConfigured && whatsapp.url) {
                    return (
                      <a
                        href={whatsapp.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 transition-colors text-left"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>WhatsApp Concierge</span>
                      </a>
                    );
                  }
                  return (
                    <button
                      type="button"
                      onClick={() => handleNav('contact')}
                      className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer text-left"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                      <span>WhatsApp Concierge</span>
                    </button>
                  );
                })()}
              </li>
              <li>
                <button type="button" onClick={() => handleNav('faq')} className="hover:text-white transition-colors cursor-pointer text-left">
                  FAQs
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shipping')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Shipping and Delivery
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('returns')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Returns and Refunds
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('privacy')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('terms')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Terms and Conditions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('my_orders')} className="hover:text-white transition-colors cursor-pointer text-left">
                  My Orders & Tracking
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('wishlist')} className="hover:text-white transition-colors cursor-pointer text-left">
                  Saved Wishlist
                </button>
              </li>
              {currentUser?.role === 'admin' && (
                <li>
                  <button
                    type="button"
                    onClick={() => handleNav('admin')}
                    className="text-[#D4AF37] hover:text-amber-200 transition-colors font-semibold cursor-pointer text-left"
                  >
                    Store Admin
                  </button>
                </li>
              )}
            </ul>
          </motion.div>
        </div>

        {/* Cinematic Closing Scene Crest */}
        <CinematicReveal variant="fade-up" duration={0.65} className="mt-3.5 sm:mt-5 text-center space-y-2">
          <CinematicChapterParallax offsetY={20} className="text-center">
            <span className="block text-[9.5px] sm:text-[10px] uppercase tracking-[0.18em] sm:tracking-[0.32em] text-[#E5CE94]/80 font-semibold leading-snug mb-1.5">
              Crafted Across India · Curated in Pune
            </span>
            <span className="block font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[0.22em] pl-[0.22em] text-[#E5CE94]">
              VYORA
            </span>
          </CinematicChapterParallax>
          <CinematicAmbientDivider className="pt-1.5" />
        </CinematicReveal>

        {/* Bottom Copyright, Location & Payment Method Icons Bar */}
        <CinematicReveal variant="fade-in" duration={0.55} className="pt-3.5 sm:pt-5 flex flex-col lg:flex-row items-center justify-between gap-2.5 sm:gap-4 text-xs text-rose-200/70">
          <div className="text-center lg:text-left space-y-1.5">
            <p className="text-rose-100/90 font-medium">
              © {new Date().getFullYear()} VYORA — Modern Indian Marketplace · Pune, Maharashtra, India. All rights reserved.
            </p>
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-3.5 gap-y-1 text-[11px] text-rose-200/60">
              <button type="button" onClick={() => handleNav('privacy')} className="hover:text-white cursor-pointer">
                Privacy Policy
              </button>
              <button type="button" onClick={() => handleNav('terms')} className="hover:text-white cursor-pointer">
                Terms & Conditions
              </button>
              <button type="button" onClick={() => handleNav('shipping')} className="hover:text-white cursor-pointer">
                Shipping & Delivery
              </button>
              <button type="button" onClick={() => handleNav('returns')} className="hover:text-white cursor-pointer">
                Returns & Refunds
              </button>
            </div>
          </div>

          {/* Payment Method Icons */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
            <span className="font-medium text-rose-200/80 mr-1">Accepted Payments:</span>

            {/* UPI */}
            <span className="inline-flex items-center gap-1.5 bg-[#2C0710] border border-[#5B112B] px-2.5 py-1 rounded-md text-white font-mono font-semibold">
              <span className="w-2 h-2 rounded-xs bg-emerald-400" aria-hidden="true" />
              UPI
            </span>

            {/* RuPay */}
            <span className="inline-flex items-center gap-1.5 bg-[#2C0710] border border-[#5B112B] px-2.5 py-1 rounded-md text-white font-mono font-semibold">
              <span className="w-2 h-2 rounded-xs bg-amber-400" aria-hidden="true" />
              RuPay
            </span>

            {/* Visa */}
            <span className="inline-flex items-center bg-[#2C0710] border border-[#5B112B] px-2.5 py-1 rounded-md text-white font-serif italic font-bold tracking-wider">
              VISA
            </span>

            {/* Mastercard */}
            <span className="inline-flex items-center gap-1.5 bg-[#2C0710] border border-[#5B112B] px-2.5 py-1 rounded-md text-white font-sans font-semibold">
              <span className="inline-flex -space-x-1" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500/90" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400/90" />
              </span>
              Mastercard
            </span>

            {/* NetBanking */}
            <span className="inline-flex items-center bg-[#2C0710] border border-[#5B112B] px-2.5 py-1 rounded-md text-rose-100 font-mono">
              NetBanking
            </span>

            <span className="inline-flex items-center bg-[#2C0710] border border-[#5B112B] px-2.5 py-1 rounded-md text-rose-100 font-mono">
              Wallets
            </span>

            {/* Cash on Delivery */}
            <span className="inline-flex items-center bg-[#2C0710] border border-[#5B112B] px-2.5 py-1 rounded-md text-[#D4AF37] font-mono font-semibold">
              COD
            </span>
          </div>
        </CinematicReveal>
      </div>
    </footer>
  );
};
