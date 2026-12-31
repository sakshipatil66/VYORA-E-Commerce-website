import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { CinematicTextReveal } from '../common/CinematicMotion';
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

function useDesktopScrollTrack(): boolean {
  const prefersReducedMotion = useReducedMotion();
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return isDesktop && !prefersReducedMotion;
}

const DesktopHorizontalShowcase: React.FC<{
  onOpenCategory: (category: CategoryId) => void;
  categoryStats: Map<CategoryId, { count: number; minPrice: number }>;
}> = ({ onOpenCategory, categoryStats }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [maxShift, setMaxShift] = useState(0);
  const [activePlate, setActivePlate] = useState(0);

  useEffect(() => {
    const measure = () => {
      const track = trackRef.current;
      if (!track) return;
      const overflow = Math.max(0, track.scrollWidth - window.innerWidth + 96);
      setMaxShift(overflow);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end']
  });
  const x = useTransform(scrollYProgress, [0, 1], [0, -maxShift]);
  const bgPanelX = useTransform(scrollYProgress, [0, 1], [0, -140]);
  const titleX = useTransform(scrollYProgress, [0, 1], [0, -56]);
  const plateImageX = useTransform(scrollYProgress, [0, 1], [-34, 34]);
  const plateImageYUp = useTransform(scrollYProgress, [0, 1], [22, -22]);
  const plateImageYDown = useTransform(scrollYProgress, [0, 1], [-22, 22]);
  const progressScale = useTransform(scrollYProgress, [0, 1], [0.06, 1]);

  useEffect(() => {
    return scrollYProgress.on('change', (latest) => {
      const idx = Math.min(PLATES.length - 1, Math.max(0, Math.round(latest * (PLATES.length - 1))));
      setActivePlate(idx);
    });
  }, [scrollYProgress]);

  const scrollToPlate = (idx: number) => {
    const el = sectionRef.current;
    if (!el) return;
    const clamped = Math.min(PLATES.length - 1, Math.max(0, idx));
    const rect = el.getBoundingClientRect();
    const top = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const ratio = clamped / Math.max(1, PLATES.length - 1);
    window.scrollTo({ top: top + scrollable * ratio, behavior: 'smooth' });
  };

  return (
    <section
      ref={sectionRef}
      aria-label="VYORA horizontal campaign showcase"
      style={{ height: `${Math.max(165, Math.round(maxShift / 11) + 108)}vh` }}
      className="relative bg-[#1D0409] text-white border-y border-[#D4AF37]/25 overflow-x-clip"
    >
      <div className="sticky top-0 h-screen max-h-[820px] pt-20 lg:pt-32 pb-4 flex flex-col justify-center overflow-hidden">
        {/* Synchronized Architectural Background Panel (matte wine & hairline bands, zero glow) */}
        <motion.div
          aria-hidden="true"
          style={{ x: bgPanelX, willChange: 'transform' }}
          className="pointer-events-none absolute inset-y-0 -left-16 right-[-120px] flex items-center opacity-[0.045] select-none"
        >
          <span className="font-serif text-[18rem] xl:text-[22rem] font-bold tracking-[0.14em] text-[#D4AF37] whitespace-nowrap leading-none">
            VYORA · ATELIER
          </span>
        </motion.div>

        {/* Top Heading Row */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-8 pb-4 xl:pb-5 flex items-end justify-between gap-6">
          <motion.div style={{ x: titleX, willChange: 'transform' }} className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 typo-eyebrow text-[#D4AF37]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Campaign Archive</span>
              <span aria-hidden="true" className="text-rose-200/40">·</span>
              <span>Scroll to Journey Through the Ateliers</span>
            </div>
            <h2 className="typo-h1 text-white">
              <CinematicTextReveal text="Six Worlds of Indian Luxury" stagger={0.05} />
            </h2>
          </motion.div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollToPlate(activePlate - 1)}
                disabled={activePlate <= 0}
                aria-label="Scroll to previous campaign chapter"
                className="w-9 h-9 rounded-full border border-white/25 bg-white/8 hover:bg-[#D4AF37] hover:text-[#1D0409] hover:border-[#D4AF37] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToPlate(activePlate + 1)}
                disabled={activePlate >= PLATES.length - 1}
                aria-label="Scroll to next campaign chapter"
                className="w-9 h-9 rounded-full border border-white/25 bg-white/8 hover:bg-[#D4AF37] hover:text-[#1D0409] hover:border-[#D4AF37] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="w-36 space-y-2 pb-1 shrink-0">
              <div className="flex justify-between text-[10px] uppercase tracking-[0.2em] text-rose-100/70 font-mono tabular-nums">
                <span>{String(activePlate + 1).padStart(2, '0')}</span>
                <span>{String(PLATES.length).padStart(2, '0')}</span>
              </div>
              <div className="h-[2px] w-full bg-white/15 rounded-full overflow-hidden">
                <motion.div
                  style={{ scaleX: progressScale }}
                  className="h-full w-full origin-left bg-[#D4AF37]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Horizontal Parallax Track */}
        <motion.div
          ref={trackRef}
          style={{ x, willChange: 'transform' }}
          className="relative z-10 flex items-stretch gap-7 pl-8 pr-16"
        >
          {PLATES.map((plate, idx) => {
            const stat = categoryStats.get(plate.category);
            return (
            <button
              key={plate.id}
              type="button"
              onClick={() => onOpenCategory(plate.category)}
              className="vyora-luxury-card group relative shrink-0 w-[360px] xl:w-[400px] h-[390px] max-h-[54vh] xl:h-[430px] xl:max-h-[56vh] rounded-2xl overflow-hidden border border-[#D4AF37]/30 hover:border-[#D4AF37] bg-[#2C0710] text-left cursor-pointer"
            >
              <motion.div
                style={{
                  x: plateImageX,
                  y: idx % 2 === 0 ? plateImageYUp : plateImageYDown,
                  scale: 1.22,
                  willChange: 'transform'
                }}
                className="w-full h-full"
              >
                <picture className="block w-full h-full">
                  <source srcSet={plate.webp} type="image/webp" />
                  <img
                    src={plate.image}
                    alt={plate.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                </picture>
              </motion.div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#140206]/95 via-[#140206]/32 to-transparent" />
              <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#D4AF37]/0 group-hover:border-[#D4AF37]/45 transition-colors duration-300" />
              <div className="absolute inset-x-0 bottom-0 p-6 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                  {plate.chapter} · {plate.region}
                </p>
                <h3 className="font-serif text-2xl font-bold text-white leading-tight">
                  {plate.title}
                </h3>
                <p className="text-xs text-rose-100/82 leading-relaxed line-clamp-2">
                  {plate.caption}
                </p>
                <div className="pt-2 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-[#F3D77D]">
                    <span>{plate.cta}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                  </span>
                  {stat && stat.count > 0 && (
                    <span className="font-mono tabular-nums text-[11px] text-rose-100/80">
                      {stat.count} items · from ₹{stat.minPrice.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
          })}
        </motion.div>
      </div>
    </section>
  );
};

export const HorizontalEditorialShowcase: React.FC = () => {
  const { products, openCategoryPage } = useStore();
  const useStickyHorizontal = useDesktopScrollTrack();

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

  if (useStickyHorizontal) {
    return (
      <DesktopHorizontalShowcase
        categoryStats={categoryStats}
        onOpenCategory={(category) => openCategoryPage(category, null)}
      />
    );
  }

  // Mobile, tablet, touch, and reduced-motion: smooth native horizontal gallery (zero scroll trapping)
  return (
    <section
      aria-label="VYORA editorial campaign showcase"
      className="bg-[#1D0409] text-white py-6 sm:py-8 border-y border-[#D4AF37]/25 overflow-x-clip"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-3.5 space-y-1.5">
        <div className="flex items-center gap-2 typo-eyebrow text-[#D4AF37]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Campaign Archive · Swipe to Explore</span>
        </div>
        <h2 className="typo-h1 text-white">
          <CinematicTextReveal text="Six Worlds of Indian Luxury" stagger={0.05} />
        </h2>
      </div>

      <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory px-4 sm:px-6 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {PLATES.map((plate) => (
          <button
            key={plate.id}
            type="button"
            onClick={() => openCategoryPage(plate.category, null)}
            className="group relative snap-start shrink-0 w-[78vw] max-w-[310px] h-[360px] sm:h-[395px] rounded-2xl overflow-hidden border border-[#D4AF37]/30 bg-[#2C0710] text-left cursor-pointer"
          >
            <picture className="block w-full h-full">
              <source srcSet={plate.webp} type="image/webp" />
              <img
                src={plate.image}
                alt={plate.title}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
              />
            </picture>
            <div className="absolute inset-0 bg-gradient-to-t from-[#160307]/95 via-[#160307]/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                {plate.chapter} · {plate.region}
              </p>
              <h3 className="font-serif text-xl font-bold text-white leading-snug">
                {plate.title}
              </h3>
              <p className="text-xs text-rose-100/80 line-clamp-2">{plate.caption}</p>
              <span className="pt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F3D77D]">
                <span>{plate.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
