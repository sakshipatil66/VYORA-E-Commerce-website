import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowRight, Sparkles, Tag } from 'lucide-react';
import { useStore, ShopPricePreset } from '../../context/StoreContext';
import { ProductCard } from '../common/ProductCard';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';

interface PriceTierDef {
  id: 'under-1500' | '1500-3500' | '3500-7500' | 'above-7500';
  label: string;
  subtitle: string;
  min: number;
  max: number;
  shopPreset: ShopPricePreset;
}

const PRICE_TIERS: PriceTierDef[] = [
  {
    id: 'under-1500',
    label: 'Under ₹1,500',
    subtitle: 'Thoughtful gifts, Ayurvedic rituals, stationery & everyday heritage finds',
    min: 0,
    max: 1499,
    shopPreset: 'under2k'
  },
  {
    id: '1500-3500',
    label: '₹1,500 – ₹3,500',
    subtitle: 'Handcrafted footwear, artisan home accents, skincare elixirs & essentials',
    min: 1500,
    max: 3500,
    shopPreset: '2k-5k'
  },
  {
    id: '3500-7500',
    label: '₹3,500 – ₹7,500',
    subtitle: 'Signature handbags, fine jewellery, audio gear & handloom silhouettes',
    min: 3501,
    max: 7500,
    shopPreset: '5k-15k'
  },
  {
    id: 'above-7500',
    label: 'Heirloom Edit (₹7,500+)',
    subtitle: 'Pure Katan silk sarees, sherwanis, Polki sets & flagship teak acoustics',
    min: 7501,
    max: Infinity,
    shopPreset: 'all'
  }
];

export const PriceTierDiscoverySection: React.FC = () => {
  const { products, openCategoryPage } = useStore();
  const prefersReducedMotion = useReducedMotion();
  const [activeTierId, setActiveTierId] = useState<PriceTierDef['id']>('under-1500');

  const tierStats = useMemo(() => {
    return PRICE_TIERS.map((tier) => {
      const items = products
        .filter((p) => p.isActive !== false && p.discountPrice >= tier.min && p.discountPrice <= tier.max)
        .sort(
          (a, b) =>
            (b.isBestseller ? 1 : 0) - (a.isBestseller ? 1 : 0) ||
            b.discountPercent - a.discountPercent ||
            b.rating - a.rating
        );
      return { ...tier, items, count: items.length };
    });
  }, [products]);

  const activeTier = tierStats.find((t) => t.id === activeTierId) || tierStats[0];
  const visibleItems = activeTier ? activeTier.items.slice(0, 10) : [];

  if (products.length === 0) return null;

  return (
    <section
      id="price-tier-discovery-section"
      className="relative overflow-hidden scroll-mt-24 vyora-bg-silk py-6 sm:py-8 border-t border-[#E6D6C4]"
    >
      <CinematicAtmosphere preset="grid-minimal" variant="champagne" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <CinematicReveal>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-3.5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 typo-eyebrow text-[#7A1438]">
              <Tag className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Accessible Luxury</span>
              <span aria-hidden="true">·</span>
              <span>Real Catalogue Pricing</span>
            </div>
            <h2 className="typo-h1 text-neutral-900">
              <CinematicTextReveal text="Shop by Value & Price Edit" stagger={0.045} />
            </h2>
            <p className="typo-body-sm text-neutral-600">
              Effortlessly explore authentic creations across every budget — live counts and pricing directly from our current marketplace catalogue.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              openCategoryPage('all', null, {
                priceRange: activeTier.shopPreset,
                sortBy: activeTier.id === 'above-7500' ? 'price-desc' : 'popular'
              })
            }
            className="vyora-gold-underline inline-flex items-center gap-1.5 pb-1 typo-btn-sm text-[#5B112B] hover:text-[#380811] group cursor-pointer self-start md:self-auto shrink-0"
          >
            <span>Explore Full {activeTier.label} Range</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
          </button>
        </div>

        {/* Interactive Price-Tier Segmented Selector */}
        <div
          role="tablist"
          aria-label="Filter discoveries by price range"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4"
        >
          {tierStats.map((tier) => {
            const isSelected = tier.id === activeTier.id;
            return (
              <button
                key={tier.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTierId(tier.id)}
                className={`relative vyora-btn-press text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'text-white border-[#4A0E17] shadow-md'
                    : 'bg-white text-neutral-900 border-[#E5D9CE] hover:border-[#D4AF37] hover:bg-[#FAF5EF]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="vyora-price-tier-pill"
                    transition={{ duration: 0.34, ease: VYORA_EASE }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#4A0E17]"
                  />
                )}
                <div className="relative z-10 flex items-center justify-between gap-2 w-full">
                  <span className="font-serif text-base sm:text-lg font-bold leading-tight">
                    {tier.label}
                  </span>
                  <Sparkles
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-[#D4AF37]' : 'text-[#7A1438]/40'
                    }`}
                  />
                </div>
                <p
                  className={`relative z-10 text-[11px] leading-snug line-clamp-2 ${
                    isSelected ? 'text-rose-100/80' : 'text-neutral-500'
                  }`}
                >
                  {tier.subtitle}
                </p>
                <span
                  className={`relative z-10 text-[11px] font-mono tabular-nums font-semibold ${
                    isSelected ? 'text-[#D4AF37]' : 'text-[#7A1438]'
                  }`}
                >
                  {tier.count} {tier.count === 1 ? 'creation' : 'creations'}
                </span>
              </button>
            );
          })}
        </div>
        <CinematicLightTrail className="mb-4" />
      </CinematicReveal>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTier.id}
          initial={prefersReducedMotion ? false : { opacity: 0.72, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0.72, y: -6 }}
          transition={{ duration: prefersReducedMotion ? 0.1 : 0.28, ease: VYORA_EASE }}
        >
          {visibleItems.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-3.5">
              {visibleItems.map((prod, idx) => (
                <motion.div
                  key={prod.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.1 : 0.36,
                    delay: prefersReducedMotion ? 0 : Math.min(idx % 5, 4) * 0.035,
                    ease: VYORA_EASE
                  }}
                >
                  <ProductCard product={prod} compact />
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D9C3AE] bg-gradient-to-br from-[#FFFDFB] to-[#F6EDE3] p-8 text-center text-sm text-neutral-600">
              No creations currently fall in this price range. Explore our complete catalog to browse all items.
            </div>
          )}

          {activeTier.count > visibleItems.length && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  openCategoryPage('all', null, {
                    priceRange: activeTier.shopPreset,
                    sortBy: activeTier.id === 'above-7500' ? 'price-desc' : 'price-asc'
                  })
                }
                className="vyora-btn-press inline-flex items-center gap-2 py-2.5 px-6 rounded-full bg-white hover:bg-[#4A0E17] text-[#4A0E17] hover:text-white border border-[#D8C7B8] hover:border-[#4A0E17] typo-btn-sm shadow-2xs cursor-pointer"
              >
                <span>View All {activeTier.count} Creations in {activeTier.label}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      </div>
    </section>
  );
};
