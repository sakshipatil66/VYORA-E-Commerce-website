import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { motion, useMotionValue, useScroll, useSpring, useTransform } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles, CheckCircle2, Pause, Play } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api, HomeBanner } from '../../lib/api';
import { CategoryId } from '../../types';
import { VYORA_EASE, CinematicTextReveal, useCanHoverMotion } from '../common/CinematicMotion';
import heroRoyalCouture from '../../assets/images/hero_royal_couture_1793694603599.jpg';
import heroRoyalCoutureWebp from '../../assets/images/hero_royal_couture_1793694603599.webp';
import heroPolkiJewels from '../../assets/images/hero_polki_jewels_1793694605573.jpg';
import heroPolkiJewelsWebp from '../../assets/images/hero_polki_jewels_1793694605573.webp';
import heroBrassLiving from '../../assets/images/hero_brass_living_1793694607275.jpg';
import heroBrassLivingWebp from '../../assets/images/hero_brass_living_1793694607275.webp';
import heroAcousticTech from '../../assets/images/hero_acoustic_tech_1793696284624.jpg';
import heroAcousticTechWebp from '../../assets/images/hero_acoustic_tech_1793696284624.webp';
import heroAyurvedaAtelier from '../../assets/images/hero_ayurveda_atelier_1793696297589.jpg';
import heroAyurvedaAtelierWebp from '../../assets/images/hero_ayurveda_atelier_1793696297589.webp';

const GoldenParticlesLayer = lazy(() =>
  import('../immersive/GoldenParticlesLayer').then((m) => ({ default: m.GoldenParticlesLayer }))
);

class HeroParticlesErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('Hero decorative particles unavailable:', error);
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const HERO_AUTOPLAY_INTERVAL_MS = 2500;

// Subtle directional Ken Burns vectors (zoom + gentle pan) per slide so transitions feel alive without edge gaps
const KEN_BURNS_VECTORS = [
  { x: '-1.4%', y: '-0.8%', scale: 1.07 },
  { x: '1.2%', y: '-0.6%', scale: 1.065 },
  { x: '-1.0%', y: '0.8%', scale: 1.065 },
  { x: '1.4%', y: '0.6%', scale: 1.07 },
  { x: '0%', y: '-1.1%', scale: 1.068 }
] as const;

interface Slide {
  id: string;
  kicker: string;
  edition: string;
  title: string;
  subtitle: string;
  image: string;
  webpImage?: string;
  imageAlt?: string;
  category: CategoryId;
  ctaText: string;
  secondaryCta: string;
  secondaryCategory: CategoryId;
}

const SLIDES: Slide[] = [
  {
    id: 'slide-01',
    kicker: 'Couture & Handloom Pavilion',
    edition: '2026 Grand Edit',
    title: 'The Royal Opulence of Varanasi & Rajputana',
    subtitle:
      'Pure Katan silk Banarasi sarees, hand-embroidered raw silk sherwanis, and gossamer organza lehengas woven by generational master looms.',
    image: heroRoyalCouture,
    webpImage: heroRoyalCoutureWebp,
    category: 'fashion',
    ctaText: 'Explore Couture & Sarees',
    secondaryCta: 'Shop All 12 Departments',
    secondaryCategory: 'all'
  },
  {
    id: 'slide-02',
    kicker: 'Fine Jewellery & Bridal Vault',
    edition: 'Johari Bazaar Atelier',
    title: 'Uncut Polki, Emeralds & Temple Heirlooms',
    subtitle:
      'Hallmarked 925 sterling silver and 22K gold vermeil chokers, Navratna kadas, and baroque pearl jhumkas crafted with lifetime plating assurance.',
    image: heroPolkiJewels,
    webpImage: heroPolkiJewelsWebp,
    category: 'jewellery',
    ctaText: 'Discover Fine Jewellery',
    secondaryCta: 'Bridal Potlis & Footwear',
    secondaryCategory: 'footwear'
  },
  {
    id: 'slide-03',
    kicker: 'Acoustic Tech & Timepieces',
    edition: 'Design Engineering',
    title: 'Warm Teak Acoustics & AMOLED Chronographs',
    subtitle:
      'Hand-finished walnut & spun-brass Bluetooth speakers, leather-strap smartwatches, MagSafe walnut chargers, and hybrid ANC audio.',
    image: heroAcousticTech,
    webpImage: heroAcousticTechWebp,
    category: 'electronics',
    ctaText: 'Explore Electronics & Audio',
    secondaryCta: 'Leather Travel & Desk',
    secondaryCategory: 'bags'
  },
  {
    id: 'slide-04',
    kicker: 'Ayurveda, Parfum & Leather Craft',
    edition: 'Botanical Apothecary',
    title: 'Kashmiri Saffron Elixirs & Kannauj Oudh',
    subtitle:
      '26-herb Kumkumadi facial oils, copper-distilled Damask rose mists, aged Assam oudh extraits, and hand-burnished leather companions.',
    image: heroAyurvedaAtelier,
    webpImage: heroAyurvedaAtelierWebp,
    category: 'beauty',
    ctaText: 'Shop Beauty & Perfumery',
    secondaryCta: 'Explore Gourmet Pantry',
    secondaryCategory: 'essentials'
  },
  {
    id: 'slide-05',
    kicker: 'Sanctuary Home & Gifting',
    edition: 'Artisanal Living',
    title: 'Hand-Hammered Brass & Block-Printed Linens',
    subtitle:
      'Moradabad solid peetal urlis, Sanganer mulmul cotton dohars, carved Sheesham diffuser lamps, and bespoke festive gift trunks.',
    image: heroBrassLiving,
    webpImage: heroBrassLivingWebp,
    category: 'home',
    ctaText: 'Shop Home & Living',
    secondaryCta: 'Royal Gift Hampers',
    secondaryCategory: 'gifting'
  }
];

interface HeroCarouselProps {
  externalPaused?: boolean;
}

export const HeroCarousel: React.FC<HeroCarouselProps> = ({ externalPaused = false }) => {
  const [current, setCurrent] = useState(0);
  const [interactionNonce, setInteractionNonce] = useState(0);
  const [campaigns, setCampaigns] = useState<HomeBanner[]>([]);
  const [bannerLoadError, setBannerLoadError] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusWithin, setIsFocusWithin] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const ignoreHoverUntilLeaveRef = useRef(false);
  const lastTouchTimeRef = useRef(0);
  const pointerDownInsideRef = useRef(false);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const canHoverMotion = useCanHoverMotion();
  const { scrollYProgress } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start']
  });
  // Clamped subtle vertical parallax kept well inside the overscanned wrapper below
  const bgScrollY = useTransform(scrollYProgress, [0, 1], ['0%', '5%'], { clamp: true });
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const depthX = useSpring(pointerX, { stiffness: 90, damping: 24, mass: 0.9 });
  const depthY = useSpring(pointerY, { stiffness: 90, damping: 24, mass: 0.9 });
  const { setActivePage, setSelectedCategory, setSelectedSubCategory } = useStore();

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    setPrefersReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleMotionChange);
    return () => mediaQuery.removeEventListener('change', handleMotionChange);
  }, []);

  const loadBanners = React.useCallback(() => {
    let active = true;
    setBannerLoadError(null);
    api.publicHomeBanners().then(({ banners }) => {
      if (!active) return;
      const customBanners = banners.filter((banner) => !banner._demoSeed?.demoSeed);
      setCampaigns(customBanners);
      setBannerLoadError(null);
    }).catch((error: Error) => {
      if (!active) return;
      console.warn('Could not load CMS home banners:', error);
      setBannerLoadError(error.message || 'Unable to sync live hero campaigns.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => loadBanners(), [loadBanners]);

  const slides: Slide[] = campaigns.length
    ? campaigns.map((banner) => ({ ...banner, category: banner.category as CategoryId, secondaryCategory: banner.secondaryCategory as CategoryId }))
    : SLIDES;

  const isAutoplayPaused =
    externalPaused ||
    isHovered ||
    isFocusWithin ||
    isUserPaused ||
    isTabHidden ||
    prefersReducedMotion;

  useEffect(() => {
    if (slides.length <= 1 || isAutoplayPaused) return;
    const timer = window.setTimeout(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, HERO_AUTOPLAY_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [current, interactionNonce, slides.length, isAutoplayPaused]);

  const slideIndex = current % slides.length;
  const slide = slides[slideIndex];

  // Preload all hero slides quietly upfront so transitions never flash dark/blank on desktop or mobile
  useEffect(() => {
    if (typeof document === 'undefined' || slides.length === 0) return;
    const firstSrc = slides[0]?.webpImage || slides[0]?.image;
    const links: HTMLLinkElement[] = [];
    if (firstSrc) {
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'image';
      link.href = firstSrc;
      document.head.appendChild(link);
      links.push(link);
    }
    slides.slice(1).forEach((s) => {
      const src = s.webpImage || s.image;
      if (src && typeof window !== 'undefined') {
        const img = new window.Image();
        img.decoding = 'async';
        img.src = src;
      }
    });
    return () => {
      links.forEach((l) => l.remove());
    };
  }, [slides]);

  const handleCta = (cat: CategoryId) => {
    setSelectedCategory(cat);
    setSelectedSubCategory(null);
    setActivePage('shop');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    lastTouchTimeRef.current = Date.now();
    pointerDownInsideRef.current = true;
    setIsHovered(false);
    setIsFocusWithin(false);
    const touch = e.touches[0];
    if (!touch) return;
    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
  };

  const handleTouchCancel = () => {
    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    lastTouchTimeRef.current = Date.now();
    const startX = touchStartXRef.current;
    const startY = touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    if (startX === null || startY === null || slides.length <= 1) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      setIsHovered(false);
      setIsFocusWithin(false);
      setInteractionNonce((n) => n + 1);
      if (dx < 0) {
        setCurrent((prev) => (prev + 1) % slides.length);
      } else {
        setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
      }
    }
  };

  const handleCarouselKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (slides.length <= 1) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setInteractionNonce((n) => n + 1);
      setCurrent((prev) => (prev + 1) % slides.length);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setInteractionNonce((n) => n + 1);
      setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setInteractionNonce((n) => n + 1);
      setCurrent(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setInteractionNonce((n) => n + 1);
      setCurrent(slides.length - 1);
    }
  };

  const handleToggleAutoplay = () => {
    setIsUserPaused((prev) => {
      const nextPaused = !prev;
      if (!nextPaused) {
        // Explicit Resume should take effect immediately even while cursor/focus remains on the toggle button
        ignoreHoverUntilLeaveRef.current = true;
        setIsHovered(false);
        setIsFocusWithin(false);
        setInteractionNonce((n) => n + 1);
      }
      return nextPaused;
    });
  };

  return (
    <section
      ref={heroSectionRef}
      aria-roledescription="carousel"
      aria-label="Featured marketplace campaigns"
      tabIndex={0}
      onKeyDown={handleCarouselKeyDown}
      onMouseMove={(e) => {
        if (!canHoverMotion || Date.now() - lastTouchTimeRef.current < 800) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        pointerX.set(-nx * 14);
        pointerY.set(-ny * 10);
      }}
      onMouseEnter={() => {
        if (Date.now() - lastTouchTimeRef.current < 800) {
          return;
        }
        if (!ignoreHoverUntilLeaveRef.current) {
          setIsHovered(true);
        }
      }}
      onMouseLeave={() => {
        ignoreHoverUntilLeaveRef.current = false;
        setIsHovered(false);
        pointerDownInsideRef.current = false;
        pointerX.set(0);
        pointerY.set(0);
      }}
      onPointerDown={() => {
        pointerDownInsideRef.current = true;
      }}
      onPointerUp={() => {
        window.setTimeout(() => {
          pointerDownInsideRef.current = false;
        }, 0);
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      onFocusCapture={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-hero-autoplay-toggle="true"]')) {
          pointerDownInsideRef.current = false;
          return;
        }
        if (pointerDownInsideRef.current) {
          pointerDownInsideRef.current = false;
          return;
        }
        const isKeyboardFocus =
          typeof target?.matches === 'function' ? target.matches(':focus-visible') : true;
        if (isKeyboardFocus) {
          setIsFocusWithin(true);
        }
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocusWithin(false);
        }
      }}
      className="relative overflow-hidden touch-pan-y bg-[#22050B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
    >
      {/* Main Hero Canvas */}
      <div className="relative min-h-[500px] sm:min-h-[580px] lg:min-h-[640px] flex items-center">
        {/* Persistently Mounted Crossfading Slide Layers with Subtle Depth Parallax (zero remounting, zero black flashes) */}
        <motion.div
          style={
            prefersReducedMotion
              ? undefined
              : canHoverMotion
                ? { y: bgScrollY, x: depthX, willChange: 'transform' }
                : { y: bgScrollY, willChange: 'transform' }
          }
          className={`absolute bg-[#22050B] ${
            prefersReducedMotion ? 'inset-0' : '-inset-y-[9%] -inset-x-[2.5%]'
          }`}
          aria-hidden="true"
        >
          <motion.div
            style={canHoverMotion ? { y: depthY } : undefined}
            className="absolute inset-0"
          >
            {slides.map((s, idx) => {
              const isActive = idx === slideIndex;
              const fallbackSlide = SLIDES[idx % SLIDES.length];
              const imgSrc = failedImages[s.id] || !s.image ? fallbackSlide.image : s.image;
              const webpSrc = !failedImages[s.id] ? s.webpImage : undefined;

              const kenBurns = KEN_BURNS_VECTORS[idx % KEN_BURNS_VECTORS.length];

              return (
                <motion.div
                  key={s.id}
                  initial={false}
                  animate={{
                    opacity: isActive ? 1 : 0,
                    scale: prefersReducedMotion ? 1 : isActive ? kenBurns.scale : 1.015,
                    x: prefersReducedMotion ? '0%' : isActive ? kenBurns.x : '0%',
                    y: prefersReducedMotion ? '0%' : isActive ? kenBurns.y : '0%'
                  }}
                  transition={{
                    opacity: { duration: prefersReducedMotion ? 0.15 : 0.88, ease: VYORA_EASE },
                    scale: { duration: prefersReducedMotion ? 0 : 4.8, ease: 'easeOut' },
                    x: { duration: prefersReducedMotion ? 0 : 4.8, ease: 'easeOut' },
                    y: { duration: prefersReducedMotion ? 0 : 4.8, ease: 'easeOut' }
                  }}
                  className={`absolute inset-0 will-change-[opacity,transform] ${
                    isActive ? 'z-[1]' : 'z-0 pointer-events-none'
                  }`}
                >
                  <picture className="block w-full h-full">
                    {webpSrc && <source srcSet={webpSrc} type="image/webp" />}
                    <img
                      src={imgSrc}
                      alt={isActive ? s.imageAlt || s.title : ''}
                      width={1600}
                      height={900}
                      sizes="100vw"
                      loading="eager"
                      decoding={idx === 0 ? 'sync' : 'async'}
                      fetchPriority={idx === 0 ? 'high' : 'low'}
                      referrerPolicy="no-referrer"
                      onError={() => {
                        setFailedImages((prev) => (prev[s.id] ? prev : { ...prev, [s.id]: true }));
                      }}
                      className="w-full h-full object-cover object-center"
                    />
                  </picture>
                </motion.div>
              );
            })}
          </motion.div>
          {/* Measured Luxury Contrast Scrim */}
          <div className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-r from-[#1E040A]/92 via-[#2A0710]/70 to-[#1E040A]/22" />
          <div className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-[#1E040A]/82 via-transparent to-transparent" />
        </motion.div>

        {/* Subtle Three.js Golden Atmospheric Particles */}
        <HeroParticlesErrorBoundary>
          <Suspense fallback={null}>
            <GoldenParticlesLayer className="z-[3]" count={48} />
          </Suspense>
        </HeroParticlesErrorBoundary>

        {/* Editorial Foreground Copy (always immediately readable, smooth staggered GPU reveal) */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24 w-full">
          <div key={slide.id} className="max-w-2xl space-y-4 sm:space-y-5">
            {/* Unboxed Editorial Kicker */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0.72, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.34, delay: 0.02, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-2.5 typo-eyebrow text-[#D4AF37]"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{slide.kicker}</span>
              <span aria-hidden="true" className="text-rose-200/50">
                ·
              </span>
              <span className="text-rose-100/85">{slide.edition}</span>
            </motion.div>

            {/* Serif Display Headline with Staggered Masked Word Reveal */}
            <h1 className="typo-display text-white">
              <CinematicTextReveal
                key={slide.id}
                text={slide.title}
                delay={0.04}
                stagger={0.04}
                immediate
              />
            </h1>

            {/* Gold Hairline Accent */}
            <motion.div
              initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0.4 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.48, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="w-16 h-[1.5px] origin-left bg-gradient-to-r from-[#D4AF37] to-transparent"
            />

            {/* Subtitle */}
            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0.75, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.4, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="typo-body text-rose-100/88 max-w-xl font-light"
            >
              {slide.subtitle}
            </motion.p>

            {/* Dual Functional CTAs */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0.85, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.38, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="pt-2 flex flex-wrap items-center gap-3.5"
            >
              <button
                type="button"
                onClick={() => handleCta(slide.category)}
                className="vyora-btn-press vyora-gold-cta-sheen h-11 px-7 typo-btn text-[#2A070F] bg-[#FAF7F5] hover:bg-[#D4AF37] hover:text-neutral-950 rounded-full shadow-lg hover:shadow-[0_12px_28px_-6px_rgba(212,175,55,0.45)] inline-flex items-center gap-2 hover:-translate-y-0.5 whitespace-nowrap cursor-pointer group/cta"
              >
                <span>{slide.ctaText}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover/cta:translate-x-1" />
              </button>
              <button
                type="button"
                onClick={() => handleCta(slide.secondaryCategory)}
                className="vyora-btn-press h-11 px-6 typo-btn text-white bg-[#1E040A]/65 hover:bg-[#1E040A]/85 border border-white/30 hover:border-[#D4AF37]/65 rounded-full inline-flex items-center whitespace-nowrap cursor-pointer"
              >
                {slide.secondaryCta}
              </button>
            </motion.div>
          </div>

          {/* Bottom Interactive Slide Progress Indicators */}
          <div className="mt-12 sm:mt-14 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1" role="tablist" aria-label="Hero campaign slides">
              {slides.map((s, idx) => {
                const active = idx === slideIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Slide ${idx + 1}: ${s.kicker}`}
                    onClick={() => {
                      setInteractionNonce((n) => n + 1);
                      setCurrent(idx);
                    }}
                    className="min-h-6 min-w-6 px-1 py-2 flex items-center justify-center cursor-pointer group"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-500 ${
                        active
                          ? 'w-10 bg-[#D4AF37]'
                          : 'w-2.5 bg-white/35 group-hover:bg-white/65'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-hero-autoplay-toggle="true"
                onClick={handleToggleAutoplay}
                aria-label={isUserPaused ? 'Resume slide autoplay' : 'Pause slide autoplay'}
                aria-pressed={isUserPaused}
                title={isUserPaused ? 'Resume slide autoplay' : 'Pause slide autoplay'}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center border border-white/20 hover:border-[#D4AF37]/60 transition-colors cursor-pointer"
              >
                {isUserPaused ? (
                  <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
                ) : (
                  <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setInteractionNonce((n) => n + 1);
                  setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
                }}
                aria-label="Previous campaign slide"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center border border-white/20 hover:border-[#D4AF37]/60 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <span className="px-3 py-1 bg-black/55 rounded-full border border-white/15 text-[11px] text-rose-100 font-mono tabular-nums">
                {String(slideIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setInteractionNonce((n) => n + 1);
                  setCurrent((prev) => (prev + 1) % slides.length);
                }}
                aria-label="Next campaign slide"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center border border-white/20 hover:border-[#D4AF37]/60 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>
          {bannerLoadError && (
            <div
              role="status"
              className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-lg border border-white/20 bg-black/65 px-3 py-1.5 text-[11px] text-rose-100/90"
            >
              <span>Showing curated campaign slides while live banner sync retries ({bannerLoadError}).</span>
              <button
                type="button"
                onClick={() => {
                  loadBanners();
                }}
                className="font-semibold text-[#D4AF37] underline underline-offset-2 hover:text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
        </div>

        {/* Subtle Slide Progress Indicator */}
        {slides.length > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px] bg-white/10 overflow-hidden" aria-hidden="true">
            {isAutoplayPaused ? (
              <div
                className="h-full bg-[#D4AF37]/70 transition-all duration-300"
                style={{ width: `${((slideIndex + 1) / slides.length) * 100}%` }}
              />
            ) : (
              <motion.div
                key={`progress-${slide.id}-${slideIndex}-${interactionNonce}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: HERO_AUTOPLAY_INTERVAL_MS / 1000, ease: 'linear' }}
                className="h-full w-full origin-left bg-[#D4AF37]"
              />
            )}
          </div>
        )}
      </div>

      {/* 4-Column Marketplace Provenance Strip */}
      <div className="bg-[#180308] border-t border-[#4A0E17]/80 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs tabular-nums">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="text-rose-100/80">
              <strong className="text-white font-semibold">12 Curated Pavilions</strong> · 100% Authentic
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="text-rose-100/80">
              <strong className="text-white font-semibold">180+ Craft Clusters</strong> & Design Studios
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="text-rose-100/80">
              <strong className="text-white font-semibold">48-Hour Metro Air</strong> Express Dispatch
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="text-rose-100/80">
              <strong className="text-white font-semibold">4.92 / 5.0</strong> Verified Patron Score
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
