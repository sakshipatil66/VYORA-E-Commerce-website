import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CinematicDepthReveal,
  CinematicKenBurnsFrame,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicLetterReveal,
  CinematicMaskLine
} from '../common/CinematicTypography';
import {
  CinematicVideoBackground,
  VYORA_VIDEO_ASSETS
} from '../common/CinematicVideoBackground';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  LockKeyhole,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserRound
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CustomerAuthGate } from './CustomerAuthGate';
import heroRoyalCouture from '../../assets/images/hero_royal_couture_1793694603599.jpg';
import heroRoyalCoutureWebp from '../../assets/images/hero_royal_couture_1793694603599.webp';
import heroPolkiJewels from '../../assets/images/hero_polki_jewels_1793694605573.jpg';
import heroPolkiJewelsWebp from '../../assets/images/hero_polki_jewels_1793694605573.webp';
import editorialSilkLoom from '../../assets/images/editorial_silk_loom_1793694607835.jpg';
import editorialSilkLoomWebp from '../../assets/images/editorial_silk_loom_1793694607835.webp';

export const LoginSelectionPage: React.FC = () => {
  const { setActivePage, setAuthReturnPage } = useStore();
  const prefersReducedMotion = useReducedMotion();
  const [selectedPortal, setSelectedPortal] = useState<'selection' | 'customer'>('selection');

  if (selectedPortal === 'customer') {
    return <CustomerAuthGate onBackToSelection={() => setSelectedPortal('selection')} />;
  }

  const handleSelectAdmin = (event: React.MouseEvent<HTMLAnchorElement>) => {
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
  };

  return (
    <div className="min-h-screen flex flex-col vyora-surface-auth text-[#1c1917] overflow-x-clip">
      {/* Top Maison Strip matching AnnouncementBar */}
      <div className="bg-[#380811] text-[#FAF6F2] text-[11px] sm:text-xs py-2 px-4 border-b border-[#D4AF37]/20">
        <div className="max-w-7xl mx-auto flex items-center justify-center sm:justify-between gap-3">
          <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#E4C986] tracking-wide">
            <span>Varanasi</span>
            <span aria-hidden="true" className="text-[#D4AF37]/50">·</span>
            <span>Jaipur</span>
            <span aria-hidden="true" className="text-[#D4AF37]/50">·</span>
            <span>Moradabad</span>
            <span aria-hidden="true" className="text-[#D4AF37]/50">·</span>
            <span>Kannauj</span>
          </div>
          <div className="flex items-center justify-center gap-2 text-center min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="font-medium tracking-wide truncate">
              Indian Luxury Maison · Private Patron &amp; Management Access
            </span>
          </div>
          <div className="hidden md:flex items-center gap-1.5 text-[11px] text-rose-100/85 shrink-0">
            <LockKeyhole className="w-3 h-3 text-[#D4AF37]" />
            <span>Encrypted Gateway</span>
          </div>
        </div>
      </div>

      {/* Signature VYORA Brand Bar */}
      <div className="bg-[#FAF7F5] border-b border-[#DFD2C5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-15 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-md bg-gradient-to-br from-[#5B112B] to-[#380811] border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] font-serif text-lg sm:text-xl font-bold shadow-xs shrink-0">
              V
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-serif text-xl sm:text-2xl font-bold tracking-[0.06em] text-[#4A0E17] leading-none">
                VYORA
              </span>
              <span className="text-[9px] sm:text-[11px] uppercase tracking-[0.06em] sm:tracking-[0.2em] text-[#8C6D58] font-sans font-semibold mt-1 leading-tight whitespace-nowrap">
                Indian Luxury Marketplace
              </span>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-[#DFD2C5] bg-white px-2.5 sm:px-4 py-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.16em] text-[#4A0E17] shadow-2xs shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-[#7A1438] shrink-0" />
            <span className="hidden sm:inline">Verified Portal Entry</span>
            <span className="sm:hidden">Portal Entry</span>
          </div>
        </div>
      </div>

      {/* Main Editorial Showcase + Portal Selection Split */}
      <main
        aria-labelledby="login-selection-title"
        className="flex-1 flex items-center py-2.5 sm:py-3.5 lg:py-3 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-5 items-stretch">
          {/* Left Editorial Showcase (7 Columns on Desktop) */}
          <motion.section
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.62, ease: VYORA_EASE }}
            aria-label="VYORA Maison Showcase"
            className="lg:col-span-7 relative overflow-hidden rounded-2xl bg-[#22050B] border border-[#D4AF37]/30 shadow-[0_20px_48px_rgba(34,5,11,0.18)] flex flex-col justify-between min-h-[185px] sm:min-h-[250px] lg:min-h-[380px]"
          >
            {/* Full-bleed Curated Photography with Paused Drift */}
            <div className="absolute inset-0">
              <CinematicKenBurnsFrame direction="drift-up" duration={16} className="w-full h-full">
                <picture className="block w-full h-full">
                  <source srcSet={heroRoyalCoutureWebp} type="image/webp" />
                  <img
                    src={heroRoyalCouture}
                    alt="VYORA Varanasi Banarasi silk couture and royal heritage craft"
                    width={1600}
                    height={900}
                    decoding="sync"
                    fetchPriority="high"
                    className="w-full h-full object-cover object-[76%_24%]"
                  />
                </picture>
              </CinematicKenBurnsFrame>
              <CinematicVideoBackground
                src={VYORA_VIDEO_ASSETS.royalCouture.desktop}
                mobileSrc={VYORA_VIDEO_ASSETS.royalCouture.mobile}
                poster={heroRoyalCoutureWebp}
                lazy={false}
                preload="metadata"
                objectPositionClass="object-[76%_24%]"
                opacityClass="opacity-88"
                exclusiveGroup="editorial-flow"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#1E040A]/94 via-[#2A0710]/76 to-[#1E040A]/30" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#180308]/92 via-transparent to-[#1E040A]/45" />
            </div>

            {/* Top Row: Editorial Kicker + Atelier Lookbook Inset */}
            <div className="relative z-10 p-4 sm:p-5 lg:p-6 flex items-start justify-between gap-4">
              <div className="inline-flex items-center gap-2 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>2026 Grand Edit · 12 Curated Pavilions</span>
              </div>

              {/* Dual Framed Atelier Thumbnails (Tablet & Desktop) */}
              <div className="hidden sm:flex items-center gap-2.5 shrink-0">
                <div className="w-14 h-14 lg:w-16 lg:h-16 rounded-xl overflow-hidden border border-[#D4AF37]/50 bg-[#22050B] shadow-lg">
                  <picture className="block w-full h-full">
                    <source srcSet={heroPolkiJewelsWebp} type="image/webp" />
                    <img
                      src={heroPolkiJewels}
                      alt="Johari Bazaar uncut Polki jewellery"
                      className="w-full h-full object-cover"
                    />
                  </picture>
                </div>
                <div className="w-14 h-14 lg:w-16 lg:h-16 rounded-xl overflow-hidden border border-[#D4AF37]/50 bg-[#22050B] shadow-lg">
                  <picture className="block w-full h-full">
                    <source srcSet={editorialSilkLoomWebp} type="image/webp" />
                    <img
                      src={editorialSilkLoom}
                      alt="Master handloom weaver crafting silk brocade"
                      className="w-full h-full object-cover"
                    />
                  </picture>
                </div>
              </div>
            </div>

            {/* Middle & Bottom Editorial Copy + Provenance Highlights */}
            <div className="relative z-10 p-4 sm:p-5 lg:p-6 pt-1 space-y-2.5 sm:space-y-3">
              <div className="max-w-xl space-y-2.5 sm:space-y-3">
                <h1
                  id="login-selection-title"
                  className="font-serif text-2xl sm:text-3xl lg:text-[2.25rem] font-bold text-white tracking-tight leading-[1.1] text-balance"
                >
                  <CinematicTextReveal
                    text="The Royal Opulence of Indian Craft, Curated for You"
                    immediate
                    stagger={0.04}
                  />
                </h1>

                <CinematicLightTrail className="w-24" />

                <CinematicMaskLine immediate delay={0.14} direction="up">
                  <p className="text-xs sm:text-sm text-rose-100/88 leading-relaxed font-light">
                    Enter the VYORA Maison to explore pure Katan Banarasi silks, hallmarked Polki heirlooms, Kannauj attars, and acoustic craft—or sign in to the store management console.
                  </p>
                </CinematicMaskLine>
              </div>

              {/* Provenance Bar inside Showcase */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4 pt-2.5 border-t border-white/15">
                <div className="min-w-0">
                  <span className="block font-serif text-base sm:text-xl font-bold text-[#D4AF37] tabular-nums">
                    12
                  </span>
                  <span className="block text-[10px] sm:text-[11px] text-rose-100/80 leading-snug">
                    Luxury Pavilions
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block font-serif text-base sm:text-xl font-bold text-[#D4AF37] tabular-nums">
                    180+
                  </span>
                  <span className="block text-[10px] sm:text-[11px] text-rose-100/80 leading-snug">
                    Craft Guilds
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block font-serif text-base sm:text-xl font-bold text-[#D4AF37] tabular-nums">
                    4.92 ★
                  </span>
                  <span className="block text-[10px] sm:text-[11px] text-rose-100/80 leading-snug">
                    Patron Rating
                  </span>
                </div>
              </div>
            </div>
          </motion.section>

          {/* Right Portal Selection Column (5 Columns on Desktop) */}
          <CinematicReveal immediate variant="slide-right" delay={0.06} className="lg:col-span-5 flex flex-col justify-between gap-2.5">
            <div className="space-y-0.5 px-0.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#7A1438]">
                Select Access Portal
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#2D0A11] tracking-tight">
                <CinematicLetterReveal text="Welcome to VYORA" immediate stagger={0.025} />
              </h2>
              <CinematicMaskLine immediate delay={0.12} direction="up">
                <p className="text-xs text-[#5A473E] leading-snug">
                  Choose your portal below to continue with your registered customer or administrator account.
                </p>
              </CinematicMaskLine>
            </div>

            <div className="flex-1 flex flex-col justify-center gap-2.5">
              {/* Customer Login Card */}
              <CinematicDepthReveal immediate tiltAxis="x" delay={0.1}>
              <section
                aria-labelledby="customer-portal-heading"
                className="group rounded-2xl border border-[#DFD2C5] bg-[#FFFDFB] p-3.5 sm:p-4 shadow-[0_10px_28px_rgba(45,10,17,0.06)] transition-[border-color,box-shadow] duration-300 hover:border-[#7A1438]/50 hover:shadow-[0_14px_34px_rgba(74,14,23,0.1)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5B112B] to-[#380811] text-[#D4AF37] border border-[#D4AF37]/30 shadow-xs">
                      <ShoppingBag className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7A1438]">
                        Patron Storefront
                      </span>
                      <h3
                        id="customer-portal-heading"
                        className="font-serif text-xl sm:text-2xl font-bold text-[#2D0A11] leading-tight"
                      >
                        Customer Login
                      </h3>
                    </div>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-neutral-600">
                  Browse curated collections, manage wishlists, checkout securely, and track orders.
                </p>

                <ul className="mt-2 space-y-1 text-[11.5px] text-[#4A3E39]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#7A1438]" />
                    <span>Sign in with email or mobile, or create a patron account</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#7A1438]" />
                    <span>Instant access to saved bag, orders &amp; boutique privileges</span>
                  </li>
                </ul>

                <div className="mt-3">
                  <button
                    type="button"
                    data-testid="select-customer-login"
                    onClick={() => {
                      setSelectedPortal('customer');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="flex w-full min-h-10 items-center justify-center gap-2 rounded-full bg-[#4A0E17] hover:bg-[#5B112B] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#FAF7F5] shadow-md transition-[background-color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus-visible:ring-offset-2 cursor-pointer"
                  >
                    <UserRound className="h-4 w-4 text-[#D4AF37]" />
                    <span>Customer Login</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </section>
              </CinematicDepthReveal>

              {/* Admin Login Card */}
              <CinematicDepthReveal immediate tiltAxis="x" delay={0.18}>
              <section
                aria-labelledby="admin-portal-heading"
                className="group rounded-2xl border border-[#D4AF37]/40 bg-[#320711] p-3.5 sm:p-4 text-white shadow-[0_14px_34px_rgba(34,5,11,0.16)] transition-[border-color,box-shadow] duration-300 hover:border-[#D4AF37]/70"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#5B112B] text-[#E4C986] border border-[#D4AF37]/40 shadow-xs">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#E4C986]">
                        Management Console
                      </span>
                      <h3
                        id="admin-portal-heading"
                        className="font-serif text-xl sm:text-2xl font-bold text-white leading-tight"
                      >
                        Admin Login
                      </h3>
                    </div>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-rose-100/82 font-light">
                  Authorized administrators and store staff sign in here to manage products, orders, inventory, analytics, and CMS settings.
                </p>

                <div className="mt-3">
                  <a
                    href="/admin/login"
                    data-testid="select-admin-login"
                    onClick={handleSelectAdmin}
                    className="flex w-full min-h-10 items-center justify-center gap-2 rounded-full bg-[#FAF7F5] hover:bg-[#D4AF37] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#22050B] shadow-md transition-[background-color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-[#2B060D] cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#5B112B]" />
                    <span>Admin Login</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </a>
                </div>
              </section>
              </CinematicDepthReveal>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#DCD0C3] pt-2.5 text-[11px] text-[#6B5A50]">
              <span className="inline-flex items-center gap-1.5">
                <LockKeyhole className="h-3.5 w-3.5 text-[#7A1438] shrink-0" />
                <span>Server-side session &amp; role separation enforced</span>
              </span>
              <span className="hidden sm:inline font-medium text-[#4A0E17]">vyora.maison</span>
            </div>
          </CinematicReveal>
        </div>
      </main>

      {/* Bottom Provenance Strip matching HeroCarousel */}
      <footer className="bg-[#180308] border-t border-[#4A0E17]/80 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 text-[11px] sm:text-xs tabular-nums">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="text-rose-100/80 truncate">
              <strong className="text-white font-semibold">12 Curated Pavilions</strong> · Authentic
            </span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="text-rose-100/80 truncate">
              <strong className="text-white font-semibold">180+ Craft Clusters</strong> Direct
            </span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="text-rose-100/80 truncate">
              <strong className="text-white font-semibold">48-Hour Metro Air</strong> Dispatch
            </span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="text-rose-100/80 truncate">
              <strong className="text-white font-semibold">Silk Mark &amp; BIS</strong> Hallmarked
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
