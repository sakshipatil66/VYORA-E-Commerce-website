import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles, CheckCircle2, Pause, Play } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api, HomeBanner } from '../../lib/api';
import { CategoryId } from '../../types';
import { VYORA_EASE } from '../common/CinematicMotion';
import { CinematicVideoBackground } from '../common/CinematicVideoBackground';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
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

let cachedWebpSupport: boolean | null = null;
const supportsWebp = (): boolean => {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    if (probe.getContext && probe.getContext('2d')) {
      cachedWebpSupport = probe.toDataURL('image/webp').startsWith('data:image/webp');
      return cachedWebpSupport;
    }
  } catch {
    // Fall back to JPG if canvas WebP probe is unavailable
  }
  cachedWebpSupport = false;
  return false;
};

// Smooth cinematic easing curves tuned for the RiverSmile-inspired wipe choreography
const WIPE_EASE = [0.25, 0.46, 0.45, 0.94] as const;

// Split each exact slide title into two balanced serif lines (preserving exact wording & spacing)
const splitHeadlineLines = (title: string): [string, string | null] => {
  const normalized = title.trim();
  if (!normalized) return ['', null];

  const ampersandIdx = normalized.indexOf(' & ');
  if (ampersandIdx !== -1) {
    const first = normalized.slice(0, ampersandIdx + 2).trim();
    const second = normalized.slice(ampersandIdx + 3).trim();
    // Keep Slide 1 balanced as "The Royal Opulence of" / "Varanasi & Rajputana"
    if (normalized.startsWith('The Royal Opulence of ')) {
      return ['The Royal Opulence of', normalized.slice('The Royal Opulence of '.length)];
    }
    if (first && second) return [first, second];
  }

  const words = normalized.split(/\s+/);
  if (words.length <= 3) return [normalized, null];
  const midpoint = Math.ceil(words.length / 2);
  return [words.slice(0, midpoint).join(' '), words.slice(midpoint).join(' ')];
};

interface Slide {
  id: string;
  kicker: string;
  edition: string;
  title: string;
  subtitle: string;
  image: string;
  webpImage?: string;
  imageAlt?: string;
  videoSrc?: string;
  mobileVideoSrc?: string;
  category: CategoryId;
  ctaText: string;
  secondaryCta: string;
  secondaryCategory: CategoryId;
  objectPositionClass?: string;
  kenBurnsScale?: [number, number, number];
  kenBurnsX?: [string, string, string];
  kenBurnsY?: [string, string, string];
}

const DEFAULT_OBJECT_POSITION_CLASS = 'object-center';
const DEFAULT_KEN_BURNS_SCALE: [number, number, number] = [1.0, 1.048, 1.02];
const DEFAULT_KEN_BURNS_X: [string, string, string] = ['0%', '-0.5%', '0.2%'];
const DEFAULT_KEN_BURNS_Y: [string, string, string] = ['0%', '-0.3%', '0%'];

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
    videoSrc: '/assets/videos/hero_royal_couture.mp4',
    mobileVideoSrc: '/assets/videos/hero_royal_couture_mobile.mp4',
    category: 'fashion',
    ctaText: 'Explore Couture & Sarees',
    secondaryCta: 'Shop All 12 Departments',
    secondaryCategory: 'all',
    objectPositionClass: 'object-[76%_24%] md:object-[78%_28%]',
    kenBurnsScale: [1.0, 1.042, 1.018],
    kenBurnsX: ['0%', '-0.6%', '0.2%'],
    kenBurnsY: ['0%', '-0.3%', '0.1%']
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
    secondaryCategory: 'footwear',
    objectPositionClass: 'object-[66%_52%] md:object-[64%_55%]',
    kenBurnsScale: [1.0, 1.045, 1.02],
    kenBurnsX: ['0%', '-0.5%', '0.2%'],
    kenBurnsY: ['0%', '-0.3%', '0%']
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
    secondaryCategory: 'bags',
    objectPositionClass: 'object-[52%_58%] md:object-[50%_58%]',
    kenBurnsScale: [1.0, 1.048, 1.022],
    kenBurnsX: ['0%', '-0.4%', '0.2%'],
    kenBurnsY: ['0%', '-0.5%', '0%']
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
    secondaryCategory: 'essentials',
    objectPositionClass: 'object-[50%_46%]',
    kenBurnsScale: [1.0, 1.05, 1.02],
    kenBurnsX: ['0%', '-0.5%', '0.3%'],
    kenBurnsY: ['0%', '-0.25%', '0.15%']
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
    secondaryCategory: 'gifting',
    objectPositionClass: 'object-[36%_56%] md:object-[42%_52%]',
    kenBurnsScale: [1.0, 1.05, 1.02],
    kenBurnsX: ['0%', '0.6%', '-0.2%'],
    kenBurnsY: ['0%', '-0.25%', '0.1%']
  }
];

interface HeroCarouselProps {
  externalPaused?: boolean;
}

export const HeroCarousel: React.FC<HeroCarouselProps> = ({ externalPaused = false }) => {
  const [current, setCurrent] = useState(0);
  const [prevSlideIdx, setPrevSlideIdx] = useState<number | null>(null);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [interactionNonce, setInteractionNonce] = useState(0);
  const [campaigns, setCampaigns] = useState<HomeBanner[]>([]);
  const [bannerLoadError, setBannerLoadError] = useState<string | null>(null);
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
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const currentRef = useRef(0);
  const heroSectionRef = useRef<HTMLElement>(null);
  const heroCanvasRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start']
  });
  const bgDepthY = useTransform(heroScrollProgress, [0, 1], ['0%', '5%']);
  const copyDepthY = useTransform(heroScrollProgress, [0, 1], ['0%', '-3.5%']);
  const { setActivePage, setSelectedCategory, setSelectedSubCategory } = useStore();

  useEffect(() => {
    currentRef.current = current;
  }, [current]);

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
    isUserPaused ||
    isTabHidden ||
    prefersReducedMotion;

  const goToSlide = React.useCallback(
    (targetIdx: number, directionOverride?: 1 | -1) => {
      if (slides.length <= 1) return;
      const fromIdx = currentRef.current % slides.length;
      const nextIdx = ((targetIdx % slides.length) + slides.length) % slides.length;
      if (nextIdx === fromIdx) return;
      setPrevSlideIdx(fromIdx);
      setSlideDirection(directionOverride ?? (nextIdx > fromIdx ? 1 : -1));
      setCurrent(nextIdx);
    },
    [slides.length]
  );

  useEffect(() => {
    if (slides.length <= 1 || isAutoplayPaused) return;
    const timer = window.setTimeout(() => {
      goToSlide(currentRef.current + 1, 1);
    }, HERO_AUTOPLAY_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [current, interactionNonce, slides.length, isAutoplayPaused, goToSlide]);

  const slideIndex = current % slides.length;
  const nextSlideIndex = slides.length > 1 ? (slideIndex + 1) % slides.length : slideIndex;
  const slide = slides[slideIndex];
  const [headlineLine1, headlineLine2] = splitHeadlineLines(slide.title);

  // Preload only the upcoming slide in a single format (WebP if supported, otherwise JPG fallback).
  // Slide 1 WebP is statically preloaded via index.html in Vite config.
  useEffect(() => {
    if (typeof window === 'undefined' || slides.length <= 1) return;
    const useWebp = supportsWebp();
    const upcomingSlide = slides[nextSlideIndex];
    if (!upcomingSlide) return;
    const fallbackSlide = SLIDES[nextSlideIndex % SLIDES.length];
    const preferredSrc =
      useWebp && !failedImages[upcomingSlide.id] && upcomingSlide.webpImage
        ? upcomingSlide.webpImage
        : failedImages[upcomingSlide.id] || !upcomingSlide.image
          ? fallbackSlide.image
          : upcomingSlide.image;
    if (!preferredSrc) return;
    const img = new window.Image();
    img.decoding = 'async';
    img.src = preferredSrc;
  }, [nextSlideIndex, slides, failedImages]);

  const handleCta = (cat: CategoryId) => {
    setSelectedCategory(cat);
    setSelectedSubCategory(null);
    setActivePage('shop');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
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
      setInteractionNonce((n) => n + 1);
      if (dx < 0) {
        goToSlide(currentRef.current + 1, 1);
      } else {
        goToSlide(currentRef.current - 1, -1);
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
      goToSlide(currentRef.current + 1, 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setInteractionNonce((n) => n + 1);
      goToSlide(currentRef.current - 1, -1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setInteractionNonce((n) => n + 1);
      goToSlide(0, -1);
    } else if (e.key === 'End') {
      e.preventDefault();
      setInteractionNonce((n) => n + 1);
      goToSlide(slides.length - 1, 1);
    }
  };

  const handleToggleAutoplay = () => {
    setIsUserPaused((prev) => {
      const nextPaused = !prev;
      if (!nextPaused) {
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
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      className="relative overflow-hidden touch-pan-y bg-[#22050B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
    >
      {/* Main Hero Canvas */}
      <div
        ref={heroCanvasRef}
        className="relative min-h-[480px] sm:min-h-[540px] lg:min-h-[590px] xl:min-h-[615px] flex items-center"
      >
        {/* Persistently Mounted Background Slides: Steady During Text Reveal, Smooth Wipe + Fade + Subtle Zoom Only on Slide Change */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: bgDepthY }}
          className="absolute -inset-y-[6%] inset-x-0 bg-[#22050B] overflow-hidden will-change-transform"
          aria-hidden="true"
        >
          {slides.map((s, idx) => {
            const isActive = idx === slideIndex;
            const isPrevious = prevSlideIdx === idx && idx !== slideIndex;
            const fallbackSlide = SLIDES[idx % SLIDES.length];
            const imgSrc = failedImages[s.id] || !s.image ? fallbackSlide.image : s.image;
            const webpSrc = !failedImages[s.id] ? s.webpImage : undefined;

            const wipeFrom =
              slideDirection === 1 ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)';
            const wipeInitial =
              prefersReducedMotion
                ? false
                : prevSlideIdx === null
                  ? { clipPath: 'inset(0% 0% 0% 0%)', opacity: 0.88 }
                  : { clipPath: wipeFrom, opacity: 0.78 };

            const kenBurnsScale = s.kenBurnsScale || fallbackSlide.kenBurnsScale || DEFAULT_KEN_BURNS_SCALE;
            const kenBurnsDriftX = s.kenBurnsX || fallbackSlide.kenBurnsX || DEFAULT_KEN_BURNS_X;
            const kenBurnsDriftY = s.kenBurnsY || fallbackSlide.kenBurnsY || DEFAULT_KEN_BURNS_Y;
            const objectPosClass =
              s.objectPositionClass || fallbackSlide.objectPositionClass || DEFAULT_OBJECT_POSITION_CLASS;

            return (
              <motion.div
                key={s.id}
                initial={false}
                animate={
                  isActive
                    ? {
                        clipPath: 'inset(0% 0% 0% 0%)',
                        opacity: 1
                      }
                    : isPrevious
                      ? {
                          clipPath: 'inset(0% 0% 0% 0%)',
                          opacity: 1
                        }
                      : {
                          clipPath: 'inset(0% 0% 0% 0%)',
                          opacity: 0
                        }
                }
                transition={{
                  clipPath: { duration: 0 },
                  opacity: { duration: prefersReducedMotion ? 0.16 : 0.42, ease: WIPE_EASE }
                }}
                className={`absolute inset-0 ${
                  isActive ? 'z-[2]' : isPrevious ? 'z-[1]' : 'z-0 pointer-events-none'
                }`}
              >
                {isActive && (
                  <motion.div
                    key={`bg-wipe-${s.id}-${slideIndex}`}
                    initial={wipeInitial}
                    animate={{ clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 }}
                    transition={{
                      clipPath: {
                        duration: prefersReducedMotion ? 0 : 0.76,
                        ease: VYORA_EASE
                      },
                      opacity: {
                        duration: prefersReducedMotion ? 0.16 : 0.56,
                        ease: WIPE_EASE
                      }
                    }}
                    className="relative w-full h-full will-change-[clip-path,opacity]"
                  >
                    <motion.div
                      key={`ken-burns-${s.id}-${slideIndex}`}
                      initial={
                        prefersReducedMotion
                          ? false
                          : { scale: kenBurnsScale[0], x: kenBurnsDriftX[0], y: kenBurnsDriftY[0] }
                      }
                      animate={
                        prefersReducedMotion
                          ? { scale: 1, x: '0%', y: '0%' }
                          : {
                              scale: kenBurnsScale,
                              x: kenBurnsDriftX,
                              y: kenBurnsDriftY
                            }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : {
                              duration: 7.5,
                              repeat: Infinity,
                              repeatType: 'reverse',
                              ease: 'easeInOut'
                            }
                      }
                      className="w-full h-full will-change-transform"
                    >
                      <picture className="block w-full h-full">
                        {webpSrc && <source srcSet={webpSrc} type="image/webp" />}
                        <img
                          src={imgSrc}
                          alt={s.imageAlt || s.title}
                          width={1600}
                          height={900}
                          sizes="100vw"
                          loading="eager"
                          decoding={idx === 0 ? 'sync' : 'async'}
                          fetchPriority={idx === 0 ? 'high' : 'low'}
                          referrerPolicy="no-referrer"
                          onError={() => {
                            setFailedImages((prev) =>
                              prev[s.id] ? prev : { ...prev, [s.id]: true }
                            );
                          }}
                          className={`w-full h-full object-cover ${objectPosClass}`}
                        />
                      </picture>
                    </motion.div>
                    {!prefersReducedMotion && (
                      <motion.div
                        key={`hero-sheen-${s.id}-${slideIndex}`}
                        aria-hidden="true"
                        initial={{ x: '-120%', opacity: 0 }}
                        animate={{ x: '220%', opacity: [0, 0.24, 0] }}
                        transition={{ duration: 1.55, delay: 0.15, ease: VYORA_EASE }}
                        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-[#FBE7A1]/22 to-transparent"
                      />
                    )}
                  </motion.div>
                )}
                {!isActive && (
                  <picture className="block w-full h-full">
                    {webpSrc && <source srcSet={webpSrc} type="image/webp" />}
                    <img
                      src={imgSrc}
                      alt=""
                      width={1600}
                      height={900}
                      sizes="100vw"
                      loading={isPrevious || idx === nextSlideIndex ? 'eager' : 'lazy'}
                      decoding="async"
                      fetchPriority="low"
                      referrerPolicy="no-referrer"
                      onError={() => {
                        setFailedImages((prev) =>
                          prev[s.id] ? prev : { ...prev, [s.id]: true }
                        );
                      }}
                      className={`w-full h-full object-cover ${objectPosClass}`}
                    />
                  </picture>
                )}
                {s.videoSrc && (
                  <CinematicVideoBackground
                    src={s.videoSrc}
                    mobileSrc={s.mobileVideoSrc}
                    poster={webpSrc || imgSrc}
                    active={isActive && !isUserPaused && !isTabHidden}
                    lazy={false}
                    preload="metadata"
                    objectPositionClass="object-center md:object-right"
                  />
                )}
              </motion.div>
            );
          })}
          {/* Measured Luxury Contrast Scrim */}
          <div className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-r from-[#1E040A]/94 via-[#2A0710]/72 to-[#1E040A]/24" />
          <div className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-[#1E040A]/84 via-transparent to-transparent" />
          {/* Restrained cinema vignette edges */}
          <div className="pointer-events-none absolute inset-0 z-[3] shadow-[inset_0_0_120px_rgba(18,2,5,0.42)]" />
          {/* Subtle drifting champagne spotlight & diagonal beam over dark scrim */}
          <CinematicAtmosphere
            preset="hero"
            particles={false}
            blendMode="screen-lights"
            pointerHostRef={heroCanvasRef}
            className="z-[4] opacity-75"
          />
        </motion.div>

        {/* Visible Three.js / 2D Golden Atmospheric Particles */}
        {!prefersReducedMotion && (
          <HeroParticlesErrorBoundary>
            <Suspense fallback={null}>
              <GoldenParticlesLayer className="z-[5]" count={48} />
            </Suspense>
          </HeroParticlesErrorBoundary>
        )}

        {/* Editorial Foreground Copy with Clean Exit + RiverSmile-Inspired Left-to-Right Clip-Path Reveal */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: copyDepthY }}
          className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24 w-full"
        >
          <div className="min-h-[285px] sm:min-h-[305px] lg:min-h-[325px] flex flex-col justify-center">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`hero-copy-${slide.id}-${slideIndex}`}
                initial={prefersReducedMotion ? false : { opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0, transition: { duration: 0.1 } }
                    : {
                        opacity: 0,
                        x: slideDirection === 1 ? -10 : 10,
                        transition: { duration: 0.11, ease: WIPE_EASE }
                      }
                }
                aria-live={isAutoplayPaused ? 'polite' : 'off'}
                aria-atomic="true"
                className="max-w-2xl space-y-4 sm:space-y-5"
              >
                {/* Luxury Pill Badge Above Headline */}
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0.2, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.26,
                    delay: 0,
                    ease: VYORA_EASE
                  }}
                >
                  <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#D4AF37]/45 bg-[#1E040A]/70 backdrop-blur-xs px-3.5 py-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E8C96A] shadow-sm">
                    <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>{slide.kicker}</span>
                    <span aria-hidden="true" className="text-rose-200/45">
                      ·
                    </span>
                    <span className="text-rose-100/90">{slide.edition}</span>
                  </span>
                </motion.div>

                {/* Playfair Display Headline — Coordinated Left-to-Right Clip-Path Wipe */}
                <h1 className="typo-display text-white leading-[1.08] tracking-tight">
                  <span className="relative block overflow-hidden pb-[0.08em] -mb-[0.08em]">
                    <motion.span
                      className="block will-change-[clip-path,transform]"
                      initial={
                        prefersReducedMotion
                          ? false
                          : { clipPath: 'inset(0% 100% 0% 0%)', x: -6 }
                      }
                      animate={{ clipPath: 'inset(0% 0% 0% 0%)', x: 0 }}
                      transition={{
                        clipPath: {
                          duration: prefersReducedMotion ? 0 : 0.36,
                          delay: 0,
                          ease: WIPE_EASE
                        },
                        x: {
                          duration: prefersReducedMotion ? 0 : 0.36,
                          delay: 0,
                          ease: VYORA_EASE
                        }
                      }}
                    >
                      {headlineLine1}
                    </motion.span>
                  </span>
                  {headlineLine2 && (
                    <span className="relative block overflow-hidden mt-0.5 sm:mt-1 pb-[0.08em] -mb-[0.08em]">
                      {' '}
                      <motion.span
                        className="block bg-gradient-to-r from-[#FBE7A1] via-[#D4AF37] to-[#E8C96A] bg-clip-text text-transparent will-change-[clip-path,transform]"
                        initial={
                          prefersReducedMotion
                            ? false
                            : { clipPath: 'inset(0% 100% 0% 0%)', x: -6 }
                        }
                        animate={{ clipPath: 'inset(0% 0% 0% 0%)', x: 0 }}
                        transition={{
                          clipPath: {
                            duration: prefersReducedMotion ? 0 : 0.38,
                            delay: prefersReducedMotion ? 0 : 0.08,
                            ease: WIPE_EASE
                          },
                          x: {
                            duration: prefersReducedMotion ? 0 : 0.38,
                            delay: prefersReducedMotion ? 0 : 0.08,
                            ease: VYORA_EASE
                          }
                        }}
                      >
                        {headlineLine2}
                      </motion.span>
                    </span>
                  )}
                </h1>

                {/* Gold Hairline Accent Sweep */}
                <motion.div
                  aria-hidden="true"
                  initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0.35 }}
                  animate={{ scaleX: 1, opacity: 1 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.32,
                    delay: prefersReducedMotion ? 0 : 0.14,
                    ease: VYORA_EASE
                  }}
                  className="w-20 h-[1.5px] origin-left bg-gradient-to-r from-[#FBE7A1] via-[#D4AF37] to-transparent"
                />

                {/* Subtitle Revealed After Headline */}
                <motion.p
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.3,
                    delay: prefersReducedMotion ? 0 : 0.18,
                    ease: VYORA_EASE
                  }}
                  className="typo-body text-rose-100/90 max-w-xl font-light"
                >
                  {slide.subtitle}
                </motion.p>

                {/* Dual Functional CTAs with Delayed Fade-Up & Restrained Gold Hover Sheen */}
                <div className="pt-2 flex flex-wrap items-center gap-3.5">
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.28,
                      delay: prefersReducedMotion ? 0 : 0.24,
                      ease: VYORA_EASE
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleCta(slide.category)}
                      className="vyora-btn-press vyora-gold-cta-sheen h-11 px-7 typo-btn text-[#2A070F] bg-[#FAF7F5] hover:bg-[#D4AF37] hover:text-neutral-950 rounded-full shadow-lg hover:shadow-[0_12px_28px_-6px_rgba(212,175,55,0.45)] inline-flex items-center gap-2 hover:-translate-y-0.5 whitespace-nowrap cursor-pointer group/cta"
                    >
                      <span>{slide.ctaText}</span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover/cta:translate-x-1" />
                    </button>
                  </motion.div>
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.28,
                      delay: prefersReducedMotion ? 0 : 0.28,
                      ease: VYORA_EASE
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleCta(slide.secondaryCategory)}
                      className="vyora-btn-press vyora-gold-cta-sheen h-11 px-6 typo-btn text-white bg-[#1E040A]/65 hover:bg-[#1E040A]/85 border border-white/30 hover:border-[#D4AF37]/65 rounded-full inline-flex items-center whitespace-nowrap cursor-pointer"
                    >
                      {slide.secondaryCta}
                    </button>
                  </motion.div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom Interactive Slide Progress Indicators */}
          <div className="mt-10 sm:mt-12 flex flex-wrap items-center justify-between gap-4">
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
                      goToSlide(idx);
                    }}
                    className="min-h-8 min-w-8 px-1 py-2 flex items-center justify-center cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-full"
                  >
                    <span
                      className={`relative block h-1.5 rounded-full overflow-hidden transition-all duration-500 ${
                        active
                          ? 'w-10 bg-white/30'
                          : 'w-2.5 bg-white/35 group-hover:bg-white/65'
                      }`}
                    >
                      {active && (
                        isAutoplayPaused ? (
                          <span className="absolute inset-0 rounded-full bg-[#D4AF37]" />
                        ) : (
                          <motion.span
                            key={`dot-fill-${s.id}-${slideIndex}-${interactionNonce}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{
                              duration: HERO_AUTOPLAY_INTERVAL_MS / 1000,
                              ease: 'linear'
                            }}
                            className="absolute inset-0 origin-left rounded-full bg-[#D4AF37]"
                          />
                        )
                      )}
                    </span>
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
                  goToSlide(currentRef.current - 1, -1);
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
                  goToSlide(currentRef.current + 1, 1);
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
        </motion.div>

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
