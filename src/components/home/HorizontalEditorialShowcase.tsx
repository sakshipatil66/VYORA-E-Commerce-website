import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { CinematicTextReveal } from '../common/CinematicMotion';
import { CinematicCounterTrackHeading, CinematicMaskLine } from '../common/CinematicTypography';
import { CinematicVideoBackground, VYORA_VIDEO_ASSETS } from '../common/CinematicVideoBackground';
import heroRoyalCouture from '../../assets/images/hero_royal_couture_1793694603599.jpg';
import heroRoyalCoutureWebp from '../../assets/images/hero_royal_couture_1793694603599.webp';
import heroPolkiJewels from '../../assets/images/hero_polki_jewels_1793694605573.jpg';
import heroPolkiJewelsWebp from '../../assets/images/hero_polki_jewels_1793694605573.webp';
import heroAcousticTech from '../../assets/images/hero_acoustic_tech_1793696284624.jpg';
import heroAcousticTechWebp from '../../assets/images/hero_acoustic_tech_1793696284624.webp';
import heroAyurvedaAtelier from '../../assets/images/hero_ayurveda_atelier_1793696297589.jpg';
import heroAyurvedaAtelierWebp from '../../assets/images/hero_ayurveda_atelier_1793696297589.webp';
import heroBrassLiving from '../../assets/images/hero_brass_living_1793694607275.jpg';
import heroBrassLivingWebp from '../../assets/images/hero_brass_living_1793694607275.webp';
import editorialSilkLoom from '../../assets/images/editorial_silk_loom_1793694607835.jpg';
import editorialSilkLoomWebp from '../../assets/images/editorial_silk_loom_1793694607835.webp';

interface CampaignPlate {
  id: string;
  chapter: string;
  region: string;
  title: string;
  caption: string;
  image: string;
  webp: string;
  videoSrc?: string;
  category: CategoryId;
  cta: string;
}

const PLATES: CampaignPlate[] = [
  {
    id: 'plate-01',
    chapter: '01 · Couture Looms',
    region: 'Varanasi & Chanderi',
    title: 'Pure Katan Silks & Ceremonial Drapes',
    caption: 'Generational pit-loom artistry rendered in antique zari and luminous jewel tones.',
    image: editorialSilkLoom,
    webp: editorialSilkLoomWebp,
    videoSrc: VYORA_VIDEO_ASSETS.maisonSilk.editorial,
    category: 'fashion',
    cta: 'Shop Couture'
  },
  {
    id: 'plate-02',
    chapter: '02 · Royal Wardrobe',
    region: 'Jaipur & Rajputana',
    title: 'Bridal Lehengas & Tailored Sherwanis',
    caption: 'Regal silhouettes composed for weddings, receptions, and heirloom keepsakes.',
    image: heroRoyalCouture,
    webp: heroRoyalCoutureWebp,
    videoSrc: VYORA_VIDEO_ASSETS.royalCouture.desktop,
    category: 'fashion',
    cta: 'Explore Festive Edit'
  },
  {
    id: 'plate-03',
    chapter: '03 · Fine Jewellery',
    region: 'Johari Bazaar Atelier',
    title: 'Uncut Polki & Hallmarked Silver',
    caption: '22K gold vermeil chokers, temple kadas, and baroque pearl drops with purity assurance.',
    image: heroPolkiJewels,
    webp: heroPolkiJewelsWebp,
    category: 'jewellery',
    cta: 'Discover Vault'
  },
  {
    id: 'plate-04',
    chapter: '04 · Acoustic Tech',
    region: 'Contemporary Design Studios',
    title: 'Walnut Audio & AMOLED Chronographs',
    caption: 'Warm natural teak paired with Bluetooth 5.3 engineering and burnished leather straps.',
    image: heroAcousticTech,
    webp: heroAcousticTechWebp,
    category: 'electronics',
    cta: 'Shop Tech Atelier'
  },
  {
    id: 'plate-05',
    chapter: '05 · Apothecary',
    region: 'Kannauj & Kashmir',
    title: 'Saffron Elixirs & Aged Assam Oudh',
    caption: 'Cold-pressed 26-herb Kumkumadi oils and copper-distilled floral hydrosols.',
    image: heroAyurvedaAtelier,
    webp: heroAyurvedaAtelierWebp,
    category: 'beauty',
    cta: 'Shop Apothecary'
  },
  {
    id: 'plate-06',
    chapter: '06 · Sanctuary Living',
    region: 'Moradabad & Sanganer',
    title: 'Hand-Hammered Brass & Mulmul Linens',
    caption: 'Solid peetal urlis, artisan lamps, and hand-block textiles for serene interiors.',
    image: heroBrassLiving,
    webp: heroBrassLivingWebp,
    category: 'home',
    cta: 'Shop Home & Living'
  }
];

/**
 * Editorial image journey across VYORA's six flagship worlds.
 * Uses native horizontal snap scrolling, keyboard arrows, pure MotionValue progress,
 * and IntersectionObserver plate detection — zero pinned scroll traps, zero scroll-linked React state,
 * and zero fake infinite loops.
 */
export const HorizontalEditorialShowcase: React.FC = () => {
  const { products, openCategoryPage } = useStore();
  const prefersReducedMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const plateRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dragStateRef = useRef({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const suppressClickRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const [activePlate, setActivePlate] = useState(0);

  const { scrollXProgress } = useScroll({ container: trackRef });
  const smoothProgress = useSpring(scrollXProgress, {
    stiffness: 220,
    damping: 32,
    mass: 0.45
  });

  const categoryStats = useMemo(() => {
    const map = new Map<CategoryId, { count: number; minPrice: number }>();
    for (const p of products) {
      if (p.isActive === false) continue;
      const existing = map.get(p.category);
      if (!existing) {
        map.set(p.category, { count: 1, minPrice: p.discountPrice });
      } else {
        existing.count += 1;
        if (p.discountPrice < existing.minPrice) existing.minPrice = p.discountPrice;
      }
    }
    return map;
  }, [products]);

  // Observe which plate is most centered inside the horizontal viewport (no scroll-event setState)
  useEffect(() => {
    const root = trackRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const raw = entry.target.getAttribute('data-plate-index');
            const parsed = raw ? Number(raw) : -1;
            if (parsed >= 0) {
              bestRatio = entry.intersectionRatio;
              bestIdx = parsed;
            }
          }
        }
        if (bestIdx >= 0) {
          setActivePlate(bestIdx);
        }
      },
      { root, threshold: [0.45, 0.7, 0.9] }
    );
    plateRefs.current.forEach((el) => {
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  const scrollToPlate = (idx: number) => {
    const clamped = Math.min(PLATES.length - 1, Math.max(0, idx));
    const target = plateRefs.current[clamped];
    const track = trackRef.current;
    setActivePlate(clamped);
    if (!target || !track) return;
    const targetLeft = target.offsetLeft - track.offsetLeft;
    track.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: prefersReducedMotion ? 'auto' : 'smooth'
    });
  };

  const handleTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      scrollToPlate(activePlate + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      scrollToPlate(activePlate - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      scrollToPlate(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      scrollToPlate(PLATES.length - 1);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const track = trackRef.current;
    if (!track) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: track.scrollLeft,
      moved: false
    };
    suppressClickRef.current = false;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || !trackRef.current) return;
    const dx = e.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > 6) {
      state.moved = true;
      suppressClickRef.current = true;
    }
    if (state.moved) {
      trackRef.current.scrollLeft = state.startScrollLeft - dx;
    }
  };

  const endPointerDrag = (e?: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active) return;
    state.active = false;
    setIsDragging(false);
    if (e) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
    if (state.moved) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
  };

  return (
    <section
      aria-label="VYORA editorial campaign journey"
      className="relative bg-[#1D0409] text-white border-y border-[#D4AF37]/25 py-6 sm:py-8 overflow-x-clip"
    >
      {/* Subtle static matte gold architectural hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-gradient-to-r from-transparent via-[#C9A24B]/18 to-transparent"
      />

      {/* Editorial Heading & Bounded Chapter Controls */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <CinematicCounterTrackHeading
          shiftX={8}
          shiftY={5}
          className="space-y-1.5 max-w-2xl"
          eyebrow={
            <div className="flex items-center gap-2 typo-eyebrow text-[#D4AF37]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Campaign Archive</span>
              <span aria-hidden="true" className="text-rose-200/40">·</span>
              <span>Swipe or Use Arrows</span>
            </div>
          }
          heading={
            <h2 className="typo-h1 text-white">
              <CinematicTextReveal text="Six Worlds of Indian Luxury" stagger={0.05} />
            </h2>
          }
          subtitle={
            <CinematicMaskLine delay={0.1} direction="up">
              <p className="typo-body-sm text-rose-100/80 font-light max-w-xl">
                Journey through genuine photography across our flagship Indian ateliers, from Varanasi looms to Moradabad brass.
              </p>
            </CinematicMaskLine>
          }
        />

        <div className="flex items-center gap-4 shrink-0 self-start sm:self-end">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollToPlate(activePlate - 1)}
              disabled={activePlate <= 0}
              aria-label="Previous campaign chapter"
              className="w-9 h-9 rounded-full border border-white/25 bg-white/8 hover:bg-[#D4AF37] hover:text-[#1D0409] hover:border-[#D4AF37] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToPlate(activePlate + 1)}
              disabled={activePlate >= PLATES.length - 1}
              aria-label="Next campaign chapter"
              className="w-9 h-9 rounded-full border border-white/25 bg-white/8 hover:bg-[#D4AF37] hover:text-[#1D0409] hover:border-[#D4AF37] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="w-28 sm:w-36 space-y-2 pb-1 shrink-0">
            <div className="flex justify-between text-[10px] uppercase tracking-[0.2em] text-rose-100/75 font-mono tabular-nums">
              <span>{String(activePlate + 1).padStart(2, '0')}</span>
              <span>{String(PLATES.length).padStart(2, '0')}</span>
            </div>
            <div className="h-[2px] w-full bg-white/15 rounded-full overflow-hidden">
              <motion.div
                style={{
                  scaleX: prefersReducedMotion
                    ? (activePlate + 1) / PLATES.length
                    : smoothProgress
                }}
                className="h-full w-full origin-left bg-[#C9A24B] will-change-transform"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bounded Native Horizontal Snap Track (Touch + Wheel + Keyboard Accessible) */}
      <div
        ref={trackRef}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label="Six Worlds campaign gallery"
        onKeyDown={handleTrackKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointerDrag}
        onPointerCancel={endPointerDrag}
        onPointerLeave={endPointerDrag}
        onDragStart={(e) => e.preventDefault()}
        className={`relative z-10 flex items-stretch gap-4 sm:gap-6 overflow-x-auto px-4 sm:px-6 lg:px-8 xl:px-[max(2rem,calc((100vw-80rem)/2+2rem))] pb-2 [touch-action:pan-x_pan-y_pinch-zoom] [&_img]:[-webkit-user-drag:none] select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B]/60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          isDragging ? 'cursor-grabbing' : 'snap-x snap-mandatory scroll-smooth cursor-grab'
        }`}
      >
        {PLATES.map((plate, idx) => {
          const stat = categoryStats.get(plate.category);
          const isFocused = activePlate === idx;
          return (
            <button
              key={plate.id}
              ref={(el) => {
                plateRefs.current[idx] = el;
              }}
              data-plate-index={idx}
              type="button"
              onClick={() => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                openCategoryPage(plate.category, null);
              }}
              style={
                prefersReducedMotion
                  ? undefined
                  : {
                      transform: isFocused ? 'scale(1)' : 'scale(0.975)',
                      transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), border-color 300ms ease'
                    }
              }
              className={`vyora-luxury-card group relative snap-start shrink-0 w-[82vw] max-w-[340px] sm:w-[360px] sm:max-w-none lg:w-[390px] xl:w-[410px] h-[320px] sm:h-[360px] lg:h-[380px] rounded-2xl overflow-hidden border bg-[#2C0710] text-left cursor-pointer will-change-transform ${
                isFocused
                  ? 'border-[#D4AF37]/75'
                  : 'border-[#D4AF37]/25 hover:border-[#D4AF37]'
              }`}
            >
              <picture className="block w-full h-full">
                <source srcSet={plate.webp} type="image/webp" />
                <img
                  src={plate.image}
                  alt={plate.title}
                  loading={idx <= 1 ? 'eager' : 'lazy'}
                  decoding="async"
                  className={`w-full h-full object-cover ${
                    plate.id === 'plate-02' ? 'object-[78%_12%]' : 'object-center'
                  } transition-transform duration-700 ease-out group-hover:scale-105`}
                />
              </picture>
              {plate.videoSrc && (
                <CinematicVideoBackground
                  src={plate.videoSrc}
                  poster={plate.webp}
                  lazy
                  preload="none"
                  active={isFocused}
                  objectPositionClass="object-center"
                  opacityClass="opacity-88"
                  exclusiveGroup="editorial-flow"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#140206]/95 via-[#140206]/34 to-transparent" />
              <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#D4AF37]/0 group-hover:border-[#D4AF37]/45 transition-colors duration-300" />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 space-y-1.5">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                  {plate.chapter} · {plate.region}
                </p>
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-white leading-tight">
                  {plate.title}
                </h3>
                <p className="text-xs text-rose-100/82 leading-relaxed line-clamp-2">
                  {plate.caption}
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#F3D77D] whitespace-nowrap">
                    <span>{plate.cta}</span>
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
                  </span>
                  {stat && stat.count > 0 && (
                    <span className="font-mono tabular-nums text-[11px] text-rose-100/80 whitespace-nowrap">
                      {stat.count} items · from ₹{stat.minPrice.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bounded Chapter Jump Selector */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 flex items-center justify-center sm:justify-start gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {PLATES.map((plate, idx) => {
          const isCurrent = activePlate === idx;
          return (
            <button
              key={`jump-${plate.id}`}
              type="button"
              onClick={() => scrollToPlate(idx)}
              aria-current={isCurrent ? 'true' : undefined}
              className={`inline-flex items-center gap-1.5 py-1 px-2 text-[10px] font-mono uppercase tracking-[0.18em] transition-colors cursor-pointer shrink-0 border-b ${
                isCurrent
                  ? 'text-[#F3D77D] border-[#C9A24B]'
                  : 'text-rose-100/55 border-transparent hover:text-white'
              }`}
            >
              <span>{String(idx + 1).padStart(2, '0')}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
