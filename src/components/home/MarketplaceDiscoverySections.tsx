import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { Product } from '../../types';
import { ProductCard } from '../common/ProductCard';
import { AnimatedNumber } from '../common/AnimatedNumber';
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

export type DiscoverySurface = 'ivory' | 'cream' | 'rose' | 'silk' | 'wine' | 'plum';

export interface DiscoveryFilterTab {
  id: string;
  label: string;
  predicate: (product: Product) => boolean;
}

interface DenseProductGridSectionProps {
  id: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  products: Product[];
  surface?: DiscoverySurface;
  initialCount?: number;
  loadStep?: number;
  viewAllLabel?: string;
  onViewAll?: () => void;
  tabs?: DiscoveryFilterTab[];
  defaultTabId?: string;
  tabLayoutId?: string;
}

const SURFACE_CLASSES: Record<
  DiscoverySurface,
  {
    section: string;
    eyebrow: string;
    title: string;
    subtitle: string;
    viewAll: string;
    loadMore: string;
    count: string;
    tabIdle: string;
    tabActiveBg: string;
    tabActiveText: string;
    atmosphere?: 'wine' | 'plum' | 'champagne' | 'ivory';
  }
> = {
  ivory: {
    section: 'bg-[#FAF7F5] border-t border-[#EAE0D6]',
    eyebrow: 'text-[#7A1438]',
    title: 'text-neutral-900',
    subtitle: 'text-neutral-600',
    viewAll: 'bg-[#4A0E17] hover:bg-[#7A1438] text-[#FAF7F5]',
    loadMore: 'bg-white hover:bg-[#4A0E17] text-[#4A0E17] hover:text-white border-[#D8C7B8]',
    count: 'text-neutral-500',
    tabIdle: 'bg-white text-[#4A3E39] border-[#E2D4C6] hover:border-[#7A1438]',
    tabActiveBg: 'bg-[#4A0E17]',
    tabActiveText: 'text-[#FAF7F5]',
    atmosphere: 'ivory'
  },
  cream: {
    section: 'vyora-bg-cream border-y border-[#E6D6C4]',
    eyebrow: 'text-[#7A1438]',
    title: 'text-[#2D0A11]',
    subtitle: 'text-[#5C4E46]',
    viewAll: 'bg-[#4A0E17] hover:bg-[#2E0710] text-[#FAF7F5]',
    loadMore: 'bg-[#FFFDFB] hover:bg-[#4A0E17] text-[#4A0E17] hover:text-white border-[#D9C4AF]',
    count: 'text-[#6A584E]',
    tabIdle: 'bg-[#FFFDFB] text-[#4A3E39] border-[#DFCFC0] hover:border-[#7A1438]',
    tabActiveBg: 'bg-[#4A0E17]',
    tabActiveText: 'text-[#FAF7F5]',
    atmosphere: 'ivory'
  },
  rose: {
    section: 'vyora-bg-rose border-y border-[#E6D2D4]',
    eyebrow: 'text-[#7A1438]',
    title: 'text-[#2D0A11]',
    subtitle: 'text-[#5F4B50]',
    viewAll: 'bg-[#4A0E17] hover:bg-[#7A1438] text-[#FAF7F5]',
    loadMore: 'bg-white hover:bg-[#4A0E17] text-[#4A0E17] hover:text-white border-[#DFC7CA]',
    count: 'text-[#6E565B]',
    tabIdle: 'bg-white/90 text-[#4A373C] border-[#E4CDD0] hover:border-[#7A1438]',
    tabActiveBg: 'bg-[#5B112B]',
    tabActiveText: 'text-[#FAF7F5]',
    atmosphere: 'champagne'
  },
  silk: {
    section: 'vyora-bg-silk border-y border-[#E4D5C5]',
    eyebrow: 'text-[#7A1438]',
    title: 'text-[#2D0A11]',
    subtitle: 'text-[#5D4F46]',
    viewAll: 'bg-[#4A0E17] hover:bg-[#7A1438] text-[#FAF7F5]',
    loadMore: 'bg-white hover:bg-[#4A0E17] text-[#4A0E17] hover:text-white border-[#D9C5B2]',
    count: 'text-[#6C5C52]',
    tabIdle: 'bg-white/90 text-[#4A3E39] border-[#E1D1C1] hover:border-[#7A1438]',
    tabActiveBg: 'bg-[#4A0E17]',
    tabActiveText: 'text-[#FAF7F5]',
    atmosphere: 'champagne'
  },
  wine: {
    section: 'vyora-bg-wine border-y border-[#D4AF37]/30 text-white',
    eyebrow: 'text-[#E5CE94]',
    title: 'text-white',
    subtitle: 'text-rose-100/80',
    viewAll: 'bg-[#FAF7F5] hover:bg-[#D4AF37] text-[#22050B]',
    loadMore: 'bg-white/10 hover:bg-[#D4AF37] text-white hover:text-[#22050B] border-[#D4AF37]/45',
    count: 'text-rose-100/75',
    tabIdle: 'bg-white/10 text-rose-100 border-white/20 hover:border-[#D4AF37]/60',
    tabActiveBg: 'bg-[#D4AF37]',
    tabActiveText: 'text-[#1E040A]',
    atmosphere: 'wine'
  },
  plum: {
    section: 'vyora-bg-plum border-y border-[#D4AF37]/25 text-white',
    eyebrow: 'text-[#E5CE94]',
    title: 'text-white',
    subtitle: 'text-rose-100/80',
    viewAll: 'bg-[#D4AF37] hover:bg-[#FAF7F5] text-[#1E0714]',
    loadMore: 'bg-white/10 hover:bg-[#D4AF37] text-white hover:text-[#1E0714] border-[#D4AF37]/45',
    count: 'text-rose-100/75',
    tabIdle: 'bg-white/10 text-rose-100 border-white/20 hover:border-[#D4AF37]/60',
    tabActiveBg: 'bg-[#D4AF37]',
    tabActiveText: 'text-[#1E0714]',
    atmosphere: 'plum'
  }
};

/**
 * Reusable luxury editorial discovery grid wrapped in distinct VYORA section
 * atmospheres (2-col mobile, 3-col tablet, 4-5 col desktop).
 * Strictly filters out inactive products and never renders an empty section.
 */
export const DenseProductGridSection: React.FC<DenseProductGridSectionProps> = ({
  id,
  eyebrow,
  title,
  subtitle,
  products,
  surface = 'ivory',
  initialCount = 5,
  loadStep = 10,
  viewAllLabel,
  onViewAll,
  tabs,
  defaultTabId,
  tabLayoutId
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [userTabId, setUserTabId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(initialCount);

  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products]
  );

  const resolvedTabId = userTabId || defaultTabId || tabs?.[0]?.id || 'all';
  const currentTab = tabs?.find((t) => t.id === resolvedTabId) || tabs?.[0];

  const filteredProducts = useMemo(() => {
    if (!currentTab) return activeProducts;
    const matched = activeProducts.filter(currentTab.predicate);
    if (matched.length === 0 && !userTabId && tabs && tabs.length > 0) {
      return activeProducts;
    }
    return matched;
  }, [activeProducts, currentTab, userTabId, tabs]);

  if (activeProducts.length === 0) return null;

  const styles = SURFACE_CLASSES[surface];
  const shown = filteredProducts.slice(0, visibleCount);
  const remaining = Math.max(0, filteredProducts.length - shown.length);
  const adaptiveGridCols =
    shown.length === 1
      ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl'
      : shown.length === 2
      ? 'grid-cols-2'
      : shown.length === 3
      ? 'grid-cols-2 sm:grid-cols-3'
      : shown.length === 4
      ? 'grid-cols-2 md:grid-cols-4'
      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

  return (
    <section
      id={id}
      className={`relative scroll-mt-32 overflow-hidden py-5 sm:py-6 ${styles.section}`}
    >
      {styles.atmosphere && (
        <CinematicAtmosphere
          preset={surface === 'wine' || surface === 'plum' ? 'fashion' : 'grid-minimal'}
          variant={styles.atmosphere}
          intensity={surface === 'wine' || surface === 'plum' ? 'medium' : 'subtle'}
        />
      )}

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <CinematicReveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-3">
            <CinematicCounterTrackHeading
              shiftX={7}
              shiftY={5}
              className="space-y-1.5 max-w-2xl"
              eyebrow={
                <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 typo-eyebrow ${styles.eyebrow}`}>
                  <span>{eyebrow}</span>
                  <span aria-hidden="true" className="opacity-45">·</span>
                  <span className="font-mono tabular-nums"><AnimatedNumber value={filteredProducts.length} mode="live" /> items</span>
                </div>
              }
              heading={
                <h2 className={`font-serif text-2xl sm:text-3xl font-bold leading-tight ${styles.title}`}>
                  <CinematicTextReveal text={title} stagger={0.04} />
                </h2>
              }
              subtitle={
                subtitle ? (
                  <CinematicMaskLine delay={0.1} direction="up">
                    <p className={`typo-body-sm font-light ${styles.subtitle}`}>
                      {subtitle}
                    </p>
                  </CinematicMaskLine>
                ) : undefined
              }
            />

            {onViewAll && viewAllLabel && (
              <button
                type="button"
                onClick={onViewAll}
                className={`vyora-btn-press inline-flex items-center gap-1.5 self-start md:self-auto py-2 px-4 rounded-full typo-btn-sm whitespace-nowrap shrink-0 shadow-2xs cursor-pointer ${styles.viewAll}`}
              >
                <span>{viewAllLabel}</span>
                <ArrowRight className={`w-3.5 h-3.5 ${surface === 'wine' || surface === 'plum' ? 'text-[#7A1438]' : 'text-[#D4AF37]'}`} />
              </button>
            )}
          </div>

          {tabs && tabs.length > 1 && (
            <div
              role="tablist"
              aria-label={`${title} filter tabs`}
              className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabs.map((tab) => {
                const count = activeProducts.filter(tab.predicate).length;
                if (count === 0) return null;
                const isSelected = tab.id === currentTab?.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setUserTabId(tab.id);
                      setVisibleCount(initialCount);
                    }}
                    className={`relative vyora-btn-press px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                      isSelected ? `${styles.tabActiveText} border-transparent shadow-2xs` : styles.tabIdle
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId={tabLayoutId || `vyora-dense-tab-${id}`}
                        transition={{ duration: 0.28, ease: VYORA_EASE }}
                        aria-hidden="true"
                        className={`absolute inset-0 rounded-full ${styles.tabActiveBg}`}
                      />
                    )}
                    <span className="relative z-10">
                      {tab.label} ({count})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <CinematicLightTrail className="mb-3 sm:mb-4" delay={0.05} />
        </CinematicReveal>

        <AnimatePresence mode="wait">
          <motion.div
            key={currentTab?.id || 'default'}
            initial={prefersReducedMotion ? false : { opacity: 0.78, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0.78, y: -6 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.24, ease: VYORA_EASE }}
            className={`grid ${adaptiveGridCols} gap-3 sm:gap-4`}
          >
            {shown.map((prod, idx) => (
              <motion.div
                key={prod.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{
                  duration: 0.38,
                  delay: Math.min(idx % 5, 4) * 0.04,
                  ease: VYORA_EASE
                }}
                className="h-full"
              >
                <ProductCard product={prod} compact />
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>

        {(remaining > 0 || filteredProducts.length > initialCount) && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <span className={`text-[11px] font-mono tabular-nums ${styles.count}`}>
              Showing <AnimatedNumber value={shown.length} mode="live" /> of <AnimatedNumber value={filteredProducts.length} mode="live" />
            </span>
            {remaining > 0 && (
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + loadStep)}
                className={`vyora-btn-press py-2 px-5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${styles.loadMore}`}
              >
                Load More (<AnimatedNumber value={remaining} mode="live" /> remaining)
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
