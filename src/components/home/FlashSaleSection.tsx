import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Timer, ArrowRight, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../common/ProductCard';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';

const FlashSaleCountdown: React.FC = React.memo(() => {
  const prefersReducedMotion = useReducedMotion();
  const [timeLeft, setTimeLeft] = useState({
    hours: 4,
    minutes: 42,
    seconds: 18
  });

  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setTimeLeft((prev) => {
        if (prev.seconds > 0) {
          return { ...prev, seconds: prev.seconds - 1 };
        } else if (prev.minutes > 0) {
          return { ...prev, minutes: prev.minutes - 1, seconds: 59 };
        } else if (prev.hours > 0) {
          return { hours: prev.hours - 1, minutes: 59, seconds: 59 };
        }
        return { hours: 12, minutes: 0, seconds: 0 };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 bg-white px-3 sm:px-4 py-2.5 rounded-xl border border-[#C9A24B]/45 shadow-2xs shrink-0 self-start md:self-auto max-w-full">
      <div className="flex items-center gap-1.5 text-xs text-neutral-600 font-medium">
        <Timer className="w-4 h-4 text-[#7A1438]" />
        <span>Window closes in</span>
      </div>
      <div className="flex items-center gap-1.5 font-mono tabular-nums text-xs font-bold text-[#380811]">
        <motion.span
          key={`h-${timeLeft.hours}`}
          initial={prefersReducedMotion ? false : { y: -4, opacity: 0.5 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: VYORA_EASE }}
          className="inline-block bg-[#FAF7F5] border border-[#E8DDD3] px-2.5 py-1 rounded-md"
        >
          {String(timeLeft.hours).padStart(2, '0')}h
        </motion.span>
        <span className="text-[#8C6D58]">:</span>
        <motion.span
          key={`m-${timeLeft.minutes}`}
          initial={prefersReducedMotion ? false : { y: -4, opacity: 0.5 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: VYORA_EASE }}
          className="inline-block bg-[#FAF7F5] border border-[#E8DDD3] px-2.5 py-1 rounded-md"
        >
          {String(timeLeft.minutes).padStart(2, '0')}m
        </motion.span>
        <span className="text-[#8C6D58]">:</span>
        <motion.span
          key={`s-${timeLeft.seconds}`}
          initial={prefersReducedMotion ? false : { y: -4, opacity: 0.55 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: VYORA_EASE }}
          className="inline-block bg-[#FAF7F5] border border-[#D4AF37]/45 px-2.5 py-1 rounded-md"
        >
          {String(timeLeft.seconds).padStart(2, '0')}s
        </motion.span>
      </div>
    </div>
  );
});

export const FlashSaleSection: React.FC = () => {
  const { products, setActivePage, setSelectedCategory, openCategoryPage } = useStore();

  const activeCatalog = products.filter((p) => p.isActive !== false);
  const primaryFlash = activeCatalog.filter(
    (p) => p.isFlashSale || p.discountPercent >= 38
  );
  const flashPool =
    primaryFlash.length >= 5
      ? primaryFlash
      : [
          ...primaryFlash,
          ...activeCatalog
            .filter(
              (p) =>
                !primaryFlash.some((x) => x.id === p.id) &&
                p.discountPercent >= 30
            )
            .sort((a, b) => b.discountPercent - a.discountPercent || b.rating - a.rating)
        ];
  const flashProducts = flashPool.slice(0, 10);

  if (flashProducts.length === 0) return null;

  const maxDiscount = Math.max(...flashProducts.map((p) => p.discountPercent || 0));
  const flashGridCols =
    flashProducts.length === 1
      ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl'
      : flashProducts.length === 2
      ? 'grid-cols-2'
      : flashProducts.length === 3
      ? 'grid-cols-2 sm:grid-cols-3'
      : flashProducts.length === 4
      ? 'grid-cols-2 md:grid-cols-4'
      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

  return (
    <section className="relative overflow-hidden vyora-bg-cream border-y border-[#E2D0BC] py-5 sm:py-6">
      <CinematicAtmosphere preset="home" intensity="medium" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header & Tabular Countdown */}
        <div className="mb-3.5 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <CinematicCounterTrackHeading
            shiftX={6}
            shiftY={4}
            eyebrow={
              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#7A1438]">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Seasonal Guild Privileges</span>
                <span aria-hidden="true">·</span>
                <span>Up to {maxDiscount}% Off</span>
              </div>
            }
            heading={
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-neutral-900 mt-1">
                <CinematicTextReveal text="Curator’s Limited Vault" stagger={0.055} />
              </h2>
            }
            subtitle={
              <CinematicMaskLine delay={0.08} direction="up">
                <p className="text-xs sm:text-sm text-neutral-600 mt-1 max-w-xl">
                  Small-batch allocations across Chanderi couture, Hyderabadi jhumkas, smart audio, and carved rosewood decor.
                </p>
              </CinematicMaskLine>
            }
          />

          {/* Isolated Tabular Countdown Clock */}
          <FlashSaleCountdown />
        </div>
        <CinematicLightTrail className="mb-4" />

        {/* Product Grid */}
        <div className={`grid ${flashGridCols} gap-3 sm:gap-4`}>
          {flashProducts.map((prod, idx) => (
            <CinematicReveal
              key={prod.id}
              variant="fade-up"
              delay={Math.min(idx % 5, 4) * 0.045}
              duration={0.44}
              className="h-full"
            >
              <ProductCard product={prod} compact />
            </CinematicReveal>
          ))}
        </div>

        {/* View All Deals & Offers CTAs */}
        <CinematicReveal variant="fade-up" delay={0.14} className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => openCategoryPage('all', null, { sortBy: 'discount-desc', collectionFilter: 'deals', minDiscount: 30 })}
            className="vyora-btn-press inline-flex items-center gap-2 py-3 px-7 text-xs sm:text-sm font-semibold text-white bg-[#4A0E17] hover:bg-[#380811] rounded-full shadow-sm transition-all duration-300 cursor-pointer"
          >
            <span>Shop All Vault Deals (30%+ Off)</span>
            <ArrowRight className="w-4 h-4 text-[#D4AF37]" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setActivePage('offers');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="vyora-btn-press inline-flex items-center gap-2 py-3 px-7 text-xs sm:text-sm font-semibold text-[#380811] hover:text-white bg-white hover:bg-[#4A0E17] rounded-full border border-[#D8C7B8] hover:border-[#4A0E17] shadow-2xs transition-all duration-300 cursor-pointer"
          >
            <span>Explore All Festive Privileges & Coupons</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </CinematicReveal>
      </div>
    </section>
  );
};
