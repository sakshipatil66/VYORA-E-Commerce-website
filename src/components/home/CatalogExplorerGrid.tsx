import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowRight, LayoutGrid, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { resolveCategoryMeta, getCuratedShowcaseTier, isWomensProduct, isMensProduct, isKidsProduct, isFestivalProduct } from '../../data/categories';
import { ProductCard } from '../common/ProductCard';
import { AnimatedNumber } from '../common/AnimatedNumber';
import {
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';

type ExplorerSort = 'popular' | 'discount-desc' | 'newest' | 'rating-desc' | 'price-asc' | 'price-desc';
type ExplorerLens = 'all' | 'women' | 'men' | 'kids' | 'festival' | 'budget';

const LENS_OPTIONS: { id: ExplorerLens; label: string }[] = [
  { id: 'all', label: 'All Creations' },
  { id: 'women', label: 'Women' },
  { id: 'men', label: 'Men' },
  { id: 'kids', label: 'Kids & Baby' },
  { id: 'festival', label: 'Festival Edit' },
  { id: 'budget', label: 'Under ₹1,500' }
];

const SORT_OPTIONS: { id: ExplorerSort; label: string }[] = [
  { id: 'popular', label: 'Most Popular' },
  { id: 'discount-desc', label: 'Highest Savings' },
  { id: 'newest', label: 'New Arrivals' },
  { id: 'rating-desc', label: 'Top Rated' },
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' }
];

const INITIAL_BATCH = 10;
const LOAD_STEP = 20;

export const CatalogExplorerGrid: React.FC = () => {
  const { products, categories, openCategoryPage } = useStore();
  const prefersReducedMotion = useReducedMotion();
  const [selectedCat, setSelectedCat] = useState<CategoryId>('all');
  const [selectedSub, setSelectedSub] = useState<string | null>(null);
  const [selectedLens, setSelectedLens] = useState<ExplorerLens>('all');
  const [sortBy, setSortBy] = useState<ExplorerSort>('popular');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_BATCH);

  const subCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (p.isActive === false) continue;
      if (selectedCat !== 'all' && p.category !== selectedCat) continue;
      if (p.subCategory) counts.set(p.subCategory, (counts.get(p.subCategory) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, selectedCat === 'all' ? 14 : 20);
  }, [products, selectedCat]);

  const activeProducts = useMemo(() => {
    const seenIds = new Set<string>();
    const filtered = products.filter((p) => {
      if (p.isActive === false || seenIds.has(p.id)) return false;
      if (selectedCat !== 'all' && p.category !== selectedCat) return false;
      if (selectedSub && p.subCategory !== selectedSub) return false;
      if (selectedLens === 'women' && !isWomensProduct(p)) return false;
      if (selectedLens === 'men' && !isMensProduct(p)) return false;
      if (selectedLens === 'kids' && !isKidsProduct(p)) return false;
      if (selectedLens === 'festival' && !isFestivalProduct(p)) return false;
      if (selectedLens === 'budget' && p.discountPrice >= 1500) return false;
      seenIds.add(p.id);
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'discount-desc') {
        return b.discountPercent - a.discountPercent || b.reviewCount - a.reviewCount;
      }
      if (sortBy === 'newest') {
        return (b.isNewArrival ? 1 : 0) - (a.isNewArrival ? 1 : 0) || b.id.localeCompare(a.id);
      }
      if (sortBy === 'rating-desc') {
        return b.rating - a.rating || b.reviewCount - a.reviewCount;
      }
      if (sortBy === 'price-asc') return a.discountPrice - b.discountPrice;
      if (sortBy === 'price-desc') return b.discountPrice - a.discountPrice;
      return (
        (selectedCat === 'all'
          ? getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category)
          : 0) ||
        (b.isBestseller ? 1 : 0) - (a.isBestseller ? 1 : 0) ||
        (b.isTrending ? 1 : 0) - (a.isTrending ? 1 : 0) ||
        b.reviewCount - a.reviewCount
      );
    });
  }, [products, selectedCat, selectedSub, selectedLens, sortBy]);

  const displayedProducts = activeProducts.slice(0, visibleCount);
  const remaining = Math.max(0, activeProducts.length - displayedProducts.length);

  const handleCategoryChange = (cat: CategoryId) => {
    setSelectedCat(cat);
    setSelectedSub(null);
    setVisibleCount(INITIAL_BATCH);
  };

  const resetExplorer = () => {
    setSelectedCat('all');
    setSelectedSub(null);
    setSelectedLens('all');
    setVisibleCount(INITIAL_BATCH);
  };

  if (products.length === 0) return null;

  return (
    <section
      id="marketplace-explorer-section"
      className="scroll-mt-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 border-t border-[#EAE0D6]"
    >
      <CinematicReveal>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 mb-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 typo-eyebrow text-[#7A1438]">
              <LayoutGrid className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Complete Discovery Feed</span>
              <span aria-hidden="true">·</span>
              <motion.span
                key={activeProducts.length}
                initial={prefersReducedMotion ? false : { opacity: 0.4, y: -2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: VYORA_EASE }}
                className="font-mono tabular-nums inline-block"
              >
                <AnimatedNumber value={activeProducts.length} mode="live" /> Live Creations
              </motion.span>
            </div>
            <h2 className="typo-h1 text-neutral-900">
              <CinematicTextReveal text="Products For You" stagger={0.05} />
            </h2>
            <p className="typo-body-sm text-neutral-600">
              Keep scrolling and discovering real creations across all <AnimatedNumber value={categories.length} /> departments — filter instantly by pavilion or sort by value, rating, and latest arrivals.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start lg:self-auto">
            <label className="inline-flex items-center gap-2 bg-white border border-[#DFD2C5] rounded-full px-3.5 py-2 text-xs text-neutral-700 shadow-2xs focus-within:ring-2 focus-within:ring-[#C9A24B]">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#7A1438] shrink-0" />
              <span className="sr-only">Sort products</span>
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as ExplorerSort);
                  setVisibleCount(INITIAL_BATCH);
                }}
                aria-label="Sort marketplace products"
                className="bg-transparent font-semibold text-[#380811] focus:outline-none cursor-pointer pr-1"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => openCategoryPage(selectedCat, null, { sortBy: sortBy === 'discount-desc' ? 'discount-desc' : sortBy })}
              className="vyora-btn-press inline-flex items-center gap-1.5 py-2 px-4 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white typo-btn-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
            >
              <span>Open Full Shop</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
            </button>
          </div>
        </div>

        {/* Category Discovery Tabs */}
        <div
          role="tablist"
          aria-label="Filter discovery feed by category"
          className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCat === 'all'}
            onClick={() => handleCategoryChange('all')}
            className={`relative vyora-btn-press px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] ${
              selectedCat === 'all'
                ? 'text-[#FAF7F5] border-[#4A0E17] shadow-2xs'
                : 'bg-white text-[#4A3E39] border-[#E2D4C6] hover:border-[#7A1438] hover:text-[#4A0E17]'
            }`}
          >
            {selectedCat === 'all' && (
              <motion.span
                layoutId="vyora-catalog-cat-pill"
                transition={{ duration: 0.3, ease: VYORA_EASE }}
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-[#4A0E17]"
              />
            )}
            <span className="relative z-10">All ({products.filter((p) => p.isActive !== false).length})</span>
          </button>
          {categories.map((cat) => {
            const meta = resolveCategoryMeta(cat.id, categories);
            const count = products.filter((p) => p.isActive !== false && p.category === cat.id).length;
            if (count === 0) return null;
            const isSelected = selectedCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleCategoryChange(cat.id)}
                className={`relative vyora-btn-press px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] ${
                  isSelected
                    ? 'text-[#FAF7F5] border-[#4A0E17] shadow-2xs'
                    : 'bg-white text-[#4A3E39] border-[#E2D4C6] hover:border-[#7A1438] hover:text-[#4A0E17]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="vyora-catalog-cat-pill"
                    transition={{ duration: 0.3, ease: VYORA_EASE }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-[#4A0E17]"
                  />
                )}
                <span className="relative z-10">{meta.shortLabel} ({count})</span>
              </button>
            );
          })}
        </div>
        {/* Audience / Price Lens Row */}
        <div className="flex flex-wrap items-center gap-1.5 pb-2.5 text-xs">
          {LENS_OPTIONS.map((lens) => {
            const active = selectedLens === lens.id;
            return (
              <button
                key={lens.id}
                type="button"
                onClick={() => {
                  setSelectedLens(lens.id);
                  setVisibleCount(INITIAL_BATCH);
                }}
                className={`px-3 py-1.5 rounded-md border font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#7A1438] text-[#FAF7F5] border-[#7A1438]'
                    : 'bg-[#FAF5EF] text-[#4A3E39] border-[#E5D9CE] hover:border-[#7A1438]'
                }`}
              >
                {lens.label}
              </button>
            );
          })}
          {(selectedCat !== 'all' || selectedSub || selectedLens !== 'all') && (
            <button
              type="button"
              onClick={resetExplorer}
              className="ml-1 text-xs font-semibold text-[#7A1438] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
        {/* Dynamic Subcategory Drill-down */}
        {subCategoryOptions.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="text-[11px] font-medium text-neutral-500 shrink-0 mr-1">Subcategory:</span>
            <button
              type="button"
              onClick={() => {
                setSelectedSub(null);
                setVisibleCount(INITIAL_BATCH);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                !selectedSub
                  ? 'bg-neutral-900 text-white border-neutral-900'
                  : 'bg-white text-neutral-600 border-[#E5D9CE] hover:border-[#7A1438]'
              }`}
            >
              All
            </button>
            {subCategoryOptions.map(([sub, count]) => (
              <button
                key={sub}
                type="button"
                onClick={() => {
                  setSelectedSub(selectedSub === sub ? null : sub);
                  setVisibleCount(INITIAL_BATCH);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  selectedSub === sub
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-white text-neutral-600 border-[#E5D9CE] hover:border-[#7A1438]'
                }`}
              >
                {sub} ({count})
              </button>
            ))}
          </div>
        )}
        <CinematicLightTrail className="mb-4" />
      </CinematicReveal>

      {/* Rich Responsive Product Grid */}
      {displayedProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D9C3AE] bg-white p-10 text-center space-y-3">
          <p className="font-serif text-lg font-bold text-neutral-900">
            No products match this filter combination
          </p>
          <p className="text-xs text-neutral-600">
            Clear your selected category, subcategory, or audience lens to continue exploring.
          </p>
          <button
            type="button"
            onClick={resetExplorer}
            className="py-2 px-5 rounded-full bg-[#4A0E17] hover:bg-[#7A1438] text-white text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${selectedCat}-${selectedSub || ''}-${selectedLens}-${sortBy}`}
            role="tabpanel"
            aria-label={`Filtered creations for ${selectedCat === 'all' ? 'all categories' : resolveCategoryMeta(selectedCat, categories).label}`}
            initial={prefersReducedMotion ? false : { opacity: 0.78, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0.78, y: -6 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.24, ease: VYORA_EASE }}
            className={`grid ${
              displayedProducts.length === 1
                ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl'
                : displayedProducts.length === 2
                ? 'grid-cols-2'
                : displayedProducts.length === 3
                ? 'grid-cols-2 sm:grid-cols-3'
                : displayedProducts.length === 4
                ? 'grid-cols-2 md:grid-cols-4'
                : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
            } gap-3 sm:gap-4`}
          >
            {displayedProducts.map((prod, idx) => (
              <motion.div
                key={prod.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 28, scale: 0.95 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.56,
                  delay: prefersReducedMotion ? 0 : Math.min(idx % 5, 4) * 0.055,
                  ease: VYORA_EASE
                }}
                className="h-full"
              >
                <ProductCard product={prod} compact />
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>
      )}

      {/* Pagination Footer */}
      <div className="mt-6 flex flex-col items-center gap-2.5">
        <p className="text-xs text-neutral-500 font-mono tabular-nums">
          Showing <AnimatedNumber value={displayedProducts.length} mode="live" /> of <AnimatedNumber value={activeProducts.length} mode="live" /> creations
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {remaining > 0 && (
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + LOAD_STEP)}
              className="vyora-btn-press py-3 px-7 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white typo-btn shadow-sm cursor-pointer"
            >
              Load More Creations (<AnimatedNumber value={remaining} mode="live" /> remaining)
            </button>
          )}
          <button
            type="button"
            onClick={() => openCategoryPage(selectedCat, null)}
            className="vyora-btn-press py-3 px-6 rounded-full bg-white hover:bg-[#FAF2EB] text-[#4A0E17] border border-[#D8C7B8] typo-btn inline-flex items-center gap-2 cursor-pointer"
          >
            <span>Browse with Advanced Filters</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#7A1438]" />
          </button>
        </div>
      </div>
    </section>
  );
};
