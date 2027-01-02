import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { ProductImage } from '../common/ProductImage';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { CinematicReveal, CinematicTextReveal, VYORA_EASE } from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicEditorialMarquee,
  CinematicMaskLine,
  CinematicScrollScaleHeadline
} from '../common/CinematicTypography';
import { CATEGORIES } from './CategoryStrip';

interface FanCardItem {
  id: CategoryId;
  title: string;
  subtitle: string;
  count: number;
  image: string;
}

export const CollectionFanCarousel: React.FC = () => {
  const { categories, products, openCategoryPage } = useStore();
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isInViewport, setIsInViewport] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [isTabActive, setIsTabActive] = useState(
    () => typeof document === 'undefined' || !document.hidden
  );
  const sectionRef = useRef<HTMLElement>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const items: FanCardItem[] = useMemo(() => {
    const source = categories.slice(0, 7);
    return source
      .map((cat) => {
        const catProducts = products.filter((p) => p.isActive !== false && p.category === cat.id);
        const featured = catProducts.find((p) => p.featured && p.primaryImage) || catProducts.find((p) => p.primaryImage);
        const fallback = CATEGORIES.find((c) => c.id === cat.id);
        return {
          id: cat.id,
          title: cat.label,
          subtitle: cat.description || fallback?.subtitle || 'Explore the curated VYORA collection',
          count: catProducts.length,
          image: featured?.primaryImage || cat.image || fallback?.image || ''
        };
      })
      .filter((item) => item.count > 0 || item.image);
  }, [categories, products]);

  const total = items.length;
  if (total < 3) return null;

  const safeActive = ((activeIndex % total) + total) % total;

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % total);

  const getCircularOffset = (index: number): number => {
    let diff = index - safeActive;
    if (diff > total / 2) diff -= total;
    if (diff < -total / 2) diff += total;
    return diff;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartX.current;
    const startY = touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;
    if (startX === null || startY === null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsInViewport(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => setIsInViewport(entry.isIntersecting),
      { threshold: 0.2 }
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const onVisibility = () => setIsTabActive(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (isPaused || !isInViewport || prefersReducedMotion || total < 3) return;
    if (typeof window === 'undefined') return;
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      window.matchMedia('(max-width: 639px)').matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setActiveIndex((prev) => (prev + 1) % total);
      }
    }, 4500);
    return () => window.clearInterval(id);
  }, [isPaused, isInViewport, prefersReducedMotion, total]);

  const activeItem = items[safeActive];

  return (
    <section
      ref={sectionRef}
      aria-roledescription="carousel"
      aria-label="Interactive 3D collection showcase"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
      className="relative overflow-x-clip py-6 sm:py-7 bg-gradient-to-b from-[#FAF7F5] via-[#F4EAE0]/75 to-[#FAF7F5] border-y border-[#EAE0D6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading + Controls */}
        <CinematicReveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-4">
            <CinematicCounterTrackHeading
              shiftX={8}
              shiftY={5}
              className="space-y-1.5 max-w-2xl"
              eyebrow={
                <div className="flex items-center gap-2 typo-eyebrow text-[#7A1438]">
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Curated Atelier Deck</span>
                  <span aria-hidden="true">·</span>
                  <span>Interactive Collection Preview</span>
                </div>
              }
              heading={
                <CinematicScrollScaleHeadline scaleFrom={0.96} scaleTo={1.01} driftX={10}>
                  <h2 className="typo-h1 text-neutral-900">
                    <CinematicTextReveal text="Step Inside Every Maison Pavilion" stagger={0.05} />
                  </h2>
                </CinematicScrollScaleHeadline>
              }
              subtitle={
                <CinematicMaskLine delay={0.12} direction="up">
                  <p className="typo-body-sm text-neutral-600">
                    Rotate through our flagship departments crafted with genuine catalogue photography — select the center card to enter.
                  </p>
                </CinematicMaskLine>
              }
            />

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous collection"
                className="vyora-btn-press w-10 h-10 rounded-full border border-[#D8C7B8] bg-white hover:bg-[#4A0E17] hover:text-white hover:border-[#4A0E17] text-[#380811] flex items-center justify-center shadow-2xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 text-xs font-mono tabular-nums text-[#5C493E]">
                {String(safeActive + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next collection"
                className="vyora-btn-press w-10 h-10 rounded-full border border-[#D8C7B8] bg-white hover:bg-[#4A0E17] hover:text-white hover:border-[#4A0E17] text-[#380811] flex items-center justify-center shadow-2xs cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </CinematicReveal>

        {/* Fanned 3D Perspective Stage */}
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative h-[340px] sm:h-[400px] lg:h-[445px] w-full flex items-center justify-center touch-pan-y select-none"
          style={prefersReducedMotion ? undefined : { perspective: '1300px' }}
        >
          {items.map((item, idx) => {
            const offset = getCircularOffset(idx);
            const absOffset = Math.abs(offset);
            if (absOffset > 2) return null;

            const isCenter = offset === 0;
            const translateXPercent = offset * (prefersReducedMotion ? 56 : 58);
            const rotateY = prefersReducedMotion ? 0 : -offset * 18;
            const rotateZ = prefersReducedMotion ? 0 : offset * 2.2;
            const scale = isCenter ? 1 : absOffset === 1 ? 0.86 : 0.74;
            const translateZ = prefersReducedMotion ? 0 : isCenter ? 48 : absOffset === 1 ? -40 : -110;
            const opacity = isCenter ? 1 : absOffset === 1 ? 0.88 : 0.56;
            const zIndex = 30 - absOffset * 10;

            return (
              <motion.button
                key={item.id}
                type="button"
                aria-label={isCenter ? `Open ${item.title}` : `Focus ${item.title}`}
                aria-current={isCenter ? 'true' : undefined}
                onClick={() => {
                  if (isCenter) {
                    openCategoryPage(item.id, null);
                  } else {
                    setActiveIndex(idx);
                  }
                }}
                initial={false}
                animate={{
                  x: `${translateXPercent}%`,
                  y: isCenter ? 0 : absOffset * 14,
                  scale,
                  rotateY,
                  rotateZ,
                  z: translateZ,
                  opacity
                }}
                transition={{
                  duration: prefersReducedMotion ? 0.12 : 0.62,
                  ease: VYORA_EASE
                }}
                style={{
                  zIndex,
                  transformStyle: prefersReducedMotion ? undefined : 'preserve-3d'
                }}
                className={`group absolute w-[228px] sm:w-[270px] lg:w-[300px] aspect-3/4 rounded-2xl overflow-hidden text-left border cursor-pointer transition-shadow duration-300 ${
                  isCenter
                    ? 'border-[#C9A24B] shadow-[0_24px_50px_-14px_rgba(28,25,23,0.34)]'
                    : 'border-[#E2D4C6] shadow-[0_18px_36px_-16px_rgba(45,7,15,0.24)]'
                } ${absOffset === 2 ? 'hidden sm:block' : 'block'}`}
              >
                <ProductImage
                  src={item.image}
                  alt={item.title}
                  category={item.id}
                  loading="lazy"
                  decoding="async"
                  className={`w-full h-full object-cover ${
                    item.id === 'fashion' ? 'object-[70%_12%]' : 'object-center'
                  } transition-transform duration-700 ease-out group-hover:scale-105 ${
                    isCenter
                      ? `vyora-editorial-pan ${!isInViewport || isPaused || !isTabActive ? 'vyora-drift-paused' : ''}`
                      : ''
                  }`}
                />
                <div
                  className={`absolute inset-0 bg-gradient-to-t from-[#1E040A]/92 via-[#1E040A]/30 to-transparent transition-opacity duration-300 ${
                    isCenter ? 'opacity-100' : 'opacity-80'
                  }`}
                />
                {isCenter && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#D4AF37]/45"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 p-5 space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#D4AF37] tabular-nums block">
                    <AnimatedNumber value={item.count} /> {item.count === 1 ? 'Creation' : 'Creations'}
                  </span>
                  <h3 className="font-serif text-lg sm:text-xl font-bold text-white leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-rose-100/85 line-clamp-2 leading-relaxed">
                    {item.subtitle}
                  </p>
                  {isCenter && (
                    <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F3D77D]">
                      <span>Explore Collection</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                    </span>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Active Pavilion Editorial Caption Strip */}
        <div className="mt-3.5 min-h-[2.5rem] flex items-center justify-center px-2">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={activeItem.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: VYORA_EASE }}
              className="text-center text-xs sm:text-sm text-[#5C493E] max-w-xl line-clamp-2 sm:line-clamp-none"
            >
              <span className="font-serif font-semibold text-[#380811]">{activeItem.title}</span>
              <span aria-hidden="true" className="mx-2 text-[#C9A24B]">·</span>
              <span>{activeItem.subtitle}</span>
            </motion.p>
          </AnimatePresence>
        </div>

        {/* Accessible Dots & Active CTA Bar */}
        <div className="mt-3 flex flex-col sm:flex-row items-center justify-center gap-3.5">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Collection slides">
            {items.map((item, idx) => {
              const selected = idx === safeActive;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Show ${item.title}`}
                  onClick={() => setActiveIndex(idx)}
                  className="p-1.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer group"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                      selected
                        ? 'w-8 bg-[#4A0E17]'
                        : 'w-2 bg-[#D3C2B2] group-hover:bg-[#7A1438]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => openCategoryPage(activeItem.id, null)}
            className="vyora-btn-press inline-flex items-center gap-2 py-2 px-5 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-[#FAF7F5] text-xs font-semibold shadow-sm cursor-pointer"
          >
            <span>Open {activeItem.title}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
          </button>
        </div>
      </div>

      <CinematicEditorialMarquee
        variant="ivory"
        speedSeconds={48}
        ariaLabel="Featured Maison pavilions"
        items={items.map((item) => item.title)}
        className="mt-6"
      />
    </section>
  );
};
