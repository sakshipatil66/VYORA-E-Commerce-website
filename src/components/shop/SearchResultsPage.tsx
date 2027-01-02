import React, { useState, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Search,
  X,
  ChevronRight,
  ChevronDown,
  Sparkles,
  ArrowRight,
  Truck,
  MapPin,
  RotateCcw,
  SlidersHorizontal
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { ProductCard } from '../common/ProductCard';
import { AnimatedNumber } from '../common/AnimatedNumber';
import {
  CinematicAmbientDivider,
  CinematicChapterParallax,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicEditorialMarquee,
  CinematicMaskLine
} from '../common/CinematicTypography';
import {
  resolveCategoryMeta,
  searchProducts,
  getCuratedShowcaseTier,
  resolveProductGender,
  isFestivalProduct,
  type ProductGenderGroup
} from '../../data/categories';
import { formatEstimatedDate, formatLocationLabel } from '../../data/locations';

const RECOVERY_KEYWORDS = [
  'Banarasi Saree',
  'Polki Necklace',
  'Kumkumadi',
  'Bluetooth Speaker',
  'Smartwatch',
  'Bridal Juttis',
  'Brass Urli',
  'Leather Bag',
  'vyo-fash-01'
];

type PriceFilterId = 'all' | 'under1k' | 'under2k' | '2k-5k' | '5k-15k' | 'above15k';
const SEARCH_PAGE_SIZE = 20;

export const SearchResultsPage: React.FC = () => {
  const {
    products,
    categories,
    searchQuery,
    submitSearch,
    setActivePage,
    openCategoryPage,
    selectedLocation,
    requestLocationPicker
  } = useStore();
  const prefersReducedMotion = useReducedMotion();

  const [refineInput, setRefineInput] = useState(searchQuery || '');
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>('all');
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | ProductGenderGroup>('all');
  const [festivalOnly, setFestivalOnly] = useState<boolean>(false);
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [priceFilter, setPriceFilter] = useState<PriceFilterId>('all');
  const [colorFilter, setColorFilter] = useState<string>('all');
  const [sizeFilter, setSizeFilter] = useState<string>('all');
  const [minRating, setMinRating] = useState<number>(0);
  const [minDiscount, setMinDiscount] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<
    'relevance' | 'popular' | 'newest' | 'rating-desc' | 'discount-desc' | 'price-asc' | 'price-desc'
  >('relevance');
  const [visibleCount, setVisibleCount] = useState(SEARCH_PAGE_SIZE);
  const [currentPage, setCurrentPage] = useState(1);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const activeQuery = refineInput.trim();

  useEffect(() => {
    setRefineInput(searchQuery || '');
    setCategoryFilter('all');
    setSubCategoryFilter('all');
    setGenderFilter('all');
    setFestivalOnly(false);
    setBrandFilter('all');
    setPriceFilter('all');
    setColorFilter('all');
    setSizeFilter('all');
    setMinRating(0);
    setMinDiscount(0);
    setInStockOnly(false);
    setVisibleCount(SEARCH_PAGE_SIZE);
    setCurrentPage(1);
  }, [searchQuery]);

  const activeCatalogCount = useMemo(
    () => products.filter((p) => p.isActive !== false).length,
    [products]
  );

  // Core catalog search across name, category, brand, keywords, and product ID
  const rawMatchedProducts = useMemo(() => {
    const active = products.filter((p) => p.isActive !== false);
    if (!activeQuery) return active;
    return searchProducts(active, activeQuery);
  }, [products, activeQuery]);

  // Count per category within search results
  const matchedCategoryCounts = useMemo(() => {
    const counts = new Map<CategoryId, number>();
    rawMatchedProducts.forEach((p) => {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    });
    return counts;
  }, [rawMatchedProducts]);

  // Available brands strictly within matched products
  const matchedBrands = useMemo(() => {
    const counts = new Map<string, number>();
    rawMatchedProducts.forEach((p) => {
      counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [rawMatchedProducts]);

  // Available colors & sizes strictly within matched products
  const matchedColors = useMemo(() => {
    const set = new Set<string>();
    rawMatchedProducts.forEach((p) => (p.colors || []).forEach((c) => set.add(c.name)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rawMatchedProducts]);

  const matchedSizes = useMemo(() => {
    const set = new Set<string>();
    rawMatchedProducts.forEach((p) => (p.sizes || []).forEach((s) => {
      if (s && s.length <= 22) set.add(s);
    }));
    return Array.from(set);
  }, [rawMatchedProducts]);

  // Available subcategories strictly within matched products (filtered by category if selected)
  const matchedSubCategories = useMemo(() => {
    const counts = new Map<string, number>();
    rawMatchedProducts.forEach((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return;
      if (p.subCategory) {
        counts.set(p.subCategory, (counts.get(p.subCategory) || 0) + 1);
      }
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [rawMatchedProducts, categoryFilter]);

  const activeSubFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (subCategoryFilter !== 'all' ? 1 : 0) +
    (genderFilter !== 'all' ? 1 : 0) +
    (festivalOnly ? 1 : 0) +
    (brandFilter !== 'all' ? 1 : 0) +
    (priceFilter !== 'all' ? 1 : 0) +
    (colorFilter !== 'all' ? 1 : 0) +
    (sizeFilter !== 'all' ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (minDiscount > 0 ? 1 : 0) +
    (inStockOnly ? 1 : 0);

  const hasSubFilters = activeSubFilterCount > 0;

  const resetSubFilters = () => {
    setCategoryFilter('all');
    setSubCategoryFilter('all');
    setGenderFilter('all');
    setFestivalOnly(false);
    setBrandFilter('all');
    setPriceFilter('all');
    setColorFilter('all');
    setSizeFilter('all');
    setMinRating(0);
    setMinDiscount(0);
    setInStockOnly(false);
    setSortBy('relevance');
    setVisibleCount(SEARCH_PAGE_SIZE);
    setCurrentPage(1);
  };

  const displayedProducts = useMemo(() => {
    const filtered = rawMatchedProducts.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (subCategoryFilter !== 'all' && p.subCategory !== subCategoryFilter) return false;
      if (genderFilter !== 'all' && resolveProductGender(p) !== genderFilter) return false;
      if (festivalOnly && !isFestivalProduct(p)) return false;
      if (brandFilter !== 'all' && p.brand !== brandFilter) return false;
      if (priceFilter === 'under1k' && p.discountPrice >= 1000) return false;
      if (priceFilter === 'under2k' && p.discountPrice >= 2000) return false;
      if (priceFilter === '2k-5k' && (p.discountPrice < 2000 || p.discountPrice >= 5000)) return false;
      if (priceFilter === '5k-15k' && (p.discountPrice < 5000 || p.discountPrice > 15000)) return false;
      if (priceFilter === 'above15k' && p.discountPrice <= 15000) return false;
      if (colorFilter !== 'all' && !(p.colors || []).some((c) => c.name === colorFilter)) return false;
      if (sizeFilter !== 'all' && !(p.sizes || []).includes(sizeFilter)) return false;
      if (minRating > 0 && p.rating < minRating) return false;
      if (minDiscount > 0 && p.discountPercent < minDiscount) return false;
      if (inStockOnly && !p.inStock) return false;
      return true;
    });

    const copy = [...filtered];
    if (sortBy === 'popular') {
      copy.sort((a, b) => b.reviewCount - a.reviewCount || b.rating - a.rating);
    } else if (sortBy === 'newest') {
      copy.sort((a, b) => (b.isNewArrival ? 1 : 0) - (a.isNewArrival ? 1 : 0) || b.id.localeCompare(a.id));
    } else if (sortBy === 'rating-desc') {
      copy.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    } else if (sortBy === 'discount-desc') {
      copy.sort((a, b) => b.discountPercent - a.discountPercent || b.rating - a.rating);
    } else if (sortBy === 'price-asc') {
      copy.sort((a, b) => a.discountPrice - b.discountPrice);
    } else if (sortBy === 'price-desc') {
      copy.sort((a, b) => b.discountPrice - a.discountPrice);
    }
    return copy;
  }, [rawMatchedProducts, categoryFilter, subCategoryFilter, genderFilter, festivalOnly, brandFilter, priceFilter, colorFilter, sizeFilter, minRating, minDiscount, inStockOnly, sortBy]);

  const totalPages = Math.max(1, Math.ceil(displayedProducts.length / SEARCH_PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageProducts = useMemo(() => {
    if (visibleCount > SEARCH_PAGE_SIZE && safeCurrentPage === 1) {
      return displayedProducts.slice(0, visibleCount);
    }
    const start = (safeCurrentPage - 1) * SEARCH_PAGE_SIZE;
    return displayedProducts.slice(start, start + SEARCH_PAGE_SIZE);
  }, [displayedProducts, safeCurrentPage, visibleCount]);

  const handleRefineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitSearch(refineInput);
  };

  const handleRefineChange = (value: string) => {
    setRefineInput(value);
    setCategoryFilter('all');
    setSubCategoryFilter('all');
    setGenderFilter('all');
    setFestivalOnly(false);
    setBrandFilter('all');
    setPriceFilter('all');
    setColorFilter('all');
    setSizeFilter('all');
    setMinRating(0);
    setMinDiscount(0);
    setInStockOnly(false);
    setSortBy('relevance');
    setVisibleCount(SEARCH_PAGE_SIZE);
    setCurrentPage(1);
  };

  const estDate = formatEstimatedDate(selectedLocation.expressDays);
  const locationLabel = formatLocationLabel(selectedLocation);

  const fallbackShowcase = useMemo(() => {
    return [...products]
      .sort(
        (a, b) =>
          getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category) ||
          b.rating - a.rating ||
          b.reviewCount - a.reviewCount
      )
      .slice(0, 4);
  }, [products]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 font-medium">
        <button
          onClick={() => setActivePage('home')}
          className="hover:text-[#7A1438] transition-colors cursor-pointer"
        >
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
        <span className="text-neutral-900 font-semibold">Search Results</span>
        {activeQuery && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
            <span className="text-[#7A1438] truncate max-w-[240px]">“{activeQuery}”</span>
          </>
        )}
      </nav>

      {/* Sunlit Ivory Archival Search Hero (distinct from Shop dark split hero) */}
      <CinematicReveal immediate variant="slide-left">
      <section className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#FFFDF9] via-[#FAF4EC] to-[#F3E7DA] border border-[#E2D3C3] shadow-sm p-4 sm:p-5 space-y-3">
        <CinematicLightTrail className="absolute inset-x-0 top-0" />
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 sm:gap-4">
          <CinematicChapterParallax offsetY={16} className="space-y-2 min-w-0">
            <CinematicCounterTrackHeading
              shiftX={7}
              shiftY={5}
              className="space-y-2"
              eyebrow={
                <p className="typo-eyebrow text-[#7A1438] flex items-start gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#B8922E] mt-0.5" />
                  <span>VYORA Archive Search · <AnimatedNumber value={activeCatalogCount} /> Indexed Creations</span>
                </p>
              }
              heading={
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11] leading-tight">
                  <CinematicTextReveal
                    key={activeQuery || 'all'}
                    text={activeQuery ? `Results for “${activeQuery}”` : 'Explore the Complete Archive'}
                    immediate
                    stagger={0.04}
                  />
                </h1>
              }
              subtitle={
                <CinematicMaskLine immediate delay={0.12} direction="up">
                  <div className="text-xs sm:text-sm text-[#6B584E] flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono tabular-nums font-semibold text-[#5B112B]">
                      <AnimatedNumber value={displayedProducts.length} mode="live" />{' '}
                      {displayedProducts.length === 1 ? 'creation' : 'creations'} shown
                      {hasSubFilters ? ` (of ${rawMatchedProducts.length} matched)` : ''}
                    </span>
                    <span aria-hidden="true" className="hidden sm:inline">·</span>
                    <button
                      type="button"
                      onClick={requestLocationPicker}
                      className="inline-flex items-center gap-1.5 text-left text-[#5A463B] hover:text-[#5B112B] transition-colors cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5 text-[#7A1438] shrink-0" />
                      <span>Delivering to {locationLabel} · Est. {estDate}</span>
                      <MapPin className="w-3 h-3 text-[#B8922E] shrink-0" />
                    </button>
                  </div>
                </CinematicMaskLine>
              }
            />
          </CinematicChapterParallax>

          {/* Inline Refine Search Form */}
          <form onSubmit={handleRefineSubmit} className="w-full lg:w-[440px] flex items-center bg-white rounded-full p-1 border border-[#DCCBB8] shadow-xs min-w-0 focus-within:border-[#7A1438]">
            <Search className="w-4 h-4 text-[#7A1438] ml-3 shrink-0" />
            <input
              type="text"
              aria-label="Refine search by name, category, brand, keyword, or ID"
              value={refineInput}
              onChange={(e) => handleRefineChange(e.target.value)}
              placeholder="Search name, category, brand, keyword, or ID..."
              className="min-w-0 flex-1 py-2 px-2.5 text-xs sm:text-sm text-neutral-900 placeholder:text-neutral-400 bg-transparent focus:outline-none"
            />
            {refineInput && (
              <button
                type="button"
                onClick={() => {
                  handleRefineChange('');
                  submitSearch('');
                }}
                aria-label="Clear search query"
                className="p-1.5 text-neutral-400 hover:text-neutral-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              className="py-2 px-4 sm:px-5 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              Search
            </button>
          </form>
        </div>
        <CinematicEditorialMarquee
          variant="ivory"
          speedSeconds={50}
          ariaLabel="Archive discovery keywords"
          items={RECOVERY_KEYWORDS.slice(0, 7)}
          className="rounded-full"
        />

        {/* Category Facet Filter Row when results exist */}
        {rawMatchedProducts.length > 0 && (
          <div className="space-y-2.5 pt-3 border-t border-[#E5D7C8]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  aria-pressed={!hasSubFilters}
                  onClick={resetSubFilters}
                  className={`py-1.5 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    !hasSubFilters
                      ? 'bg-[#4A0E17] text-white'
                      : 'bg-white text-[#4A0E17] border border-[#DFCFC0] hover:border-[#7A1438]'
                  }`}
                >
                  View All Results ({rawMatchedProducts.length})
                </button>
                {Array.from(matchedCategoryCounts.entries()).map(([catId, count]) => (
                  <button
                    key={catId}
                    type="button"
                    aria-pressed={categoryFilter === catId}
                    onClick={() => {
                      setCategoryFilter(categoryFilter === catId ? 'all' : catId);
                      setSubCategoryFilter('all');
                      setVisibleCount(SEARCH_PAGE_SIZE);
                      setCurrentPage(1);
                    }}
                    className={`py-1.5 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      categoryFilter === catId
                        ? 'bg-[#4A0E17] text-white'
                        : 'bg-white text-[#4A0E17] border border-[#DFCFC0] hover:border-[#7A1438]'
                    }`}
                  >
                    {resolveCategoryMeta(catId, categories).shortLabel} ({count})
                  </button>
                ))}
              </div>

              {activeQuery && (
                <button
                  type="button"
                  onClick={() => {
                    handleRefineChange('');
                    submitSearch('');
                  }}
                  className="text-xs font-semibold text-[#7A1438] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Browse All {activeCatalogCount} Catalog Products →
                </button>
              )}
            </div>

            {/* Secondary Filter & Sort Controls (Brand, Price, Color, Size, Rating, Discount, In Stock, Sort) */}
            <div className="bg-[#FFFDFB]/90 rounded-xl p-3 border border-[#E2D3C3] shadow-2xs space-y-2.5 md:space-y-0">
              <div className="flex flex-wrap items-center justify-between gap-2 md:hidden">
                <button
                  type="button"
                  aria-expanded={showMobileFilters}
                  onClick={() => setShowMobileFilters((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#FAF7F5] border border-[#DCCBB8] text-xs font-semibold text-[#5B112B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>
                    Filters{activeSubFilterCount > 0 ? ` (${activeSubFilterCount})` : ''}
                  </span>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] text-[#6B584E]">Sort:</span>
                  <div className="relative">
                    <select
                      aria-label="Sort search results"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-semibold rounded-lg min-h-[38px] py-1.5 pl-2.5 pr-7 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438] cursor-pointer"
                    >
                      <option value="relevance">Relevance</option>
                      <option value="popular">Popularity</option>
                      <option value="newest">Newest</option>
                      <option value="rating-desc">Rating: High–Low</option>
                      <option value="discount-desc">Discount: High–Low</option>
                      <option value="price-asc">Price: Low–High</option>
                      <option value="price-desc">Price: High–Low</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className={`${showMobileFilters ? 'flex' : 'hidden'} md:flex flex-wrap items-center justify-between gap-3`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#7A1438]">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Filters:</span>
                  </span>

                  {/* Subcategory Filter */}
                  {matchedSubCategories.length > 0 && (
                    <div className="relative">
                      <select
                        aria-label="Filter search results by subcategory"
                        value={subCategoryFilter}
                        onChange={(e) => {
                          setSubCategoryFilter(e.target.value);
                          setVisibleCount(SEARCH_PAGE_SIZE);
                          setCurrentPage(1);
                        }}
                        className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-medium rounded-lg py-1.5 pl-3 pr-7 focus:outline-none focus:border-[#7A1438] cursor-pointer max-w-[190px]"
                      >
                        <option value="all">All Subcategories ({matchedSubCategories.length})</option>
                        {matchedSubCategories.map(([sub, cnt]) => (
                          <option key={sub} value={sub}>
                            {sub} ({cnt})
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-2 pointer-events-none" />
                    </div>
                  )}

                  {/* Audience / Gender Filter */}
                  <div className="relative">
                    <select
                      aria-label="Filter search results by audience"
                      value={genderFilter}
                      onChange={(e) => {
                        setGenderFilter(e.target.value as 'all' | ProductGenderGroup);
                        setVisibleCount(SEARCH_PAGE_SIZE);
                        setCurrentPage(1);
                      }}
                      className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-medium rounded-lg py-1.5 pl-3 pr-7 focus:outline-none focus:border-[#7A1438] cursor-pointer"
                    >
                      <option value="all">All Audiences</option>
                      <option value="women">Women</option>
                      <option value="men">Men</option>
                      <option value="kids">Kids &amp; Baby</option>
                      <option value="unisex">Unisex / Home</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-2 pointer-events-none" />
                  </div>

                  {/* Brand Filter */}
                  <div className="relative">
                    <select
                    aria-label="Filter search results by brand"
                    value={brandFilter}
                    onChange={(e) => {
                      setBrandFilter(e.target.value);
                      setVisibleCount(SEARCH_PAGE_SIZE);
                      setCurrentPage(1);
                    }}
                    className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-medium rounded-lg py-1.5 pl-3 pr-7 focus:outline-none focus:border-[#7A1438] cursor-pointer"
                  >
                    <option value="all">All Brands ({matchedBrands.length})</option>
                    {matchedBrands.map(([brand, cnt]) => (
                      <option key={brand} value={brand}>
                        {brand} ({cnt})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-2 pointer-events-none" />
                </div>

                {/* Price Filter */}
                <div className="relative">
                  <select
                    aria-label="Filter search results by price"
                    value={priceFilter}
                    onChange={(e) => {
                      setPriceFilter(e.target.value as PriceFilterId);
                      setVisibleCount(SEARCH_PAGE_SIZE);
                      setCurrentPage(1);
                    }}
                    className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-medium rounded-lg py-1.5 pl-3 pr-7 focus:outline-none focus:border-[#7A1438] cursor-pointer"
                  >
                    <option value="all">All Prices</option>
                    <option value="under1k">Under ₹1,000</option>
                    <option value="under2k">Under ₹2,000</option>
                    <option value="2k-5k">₹2,000 – ₹5,000</option>
                    <option value="5k-15k">₹5,000 – ₹15,000</option>
                    <option value="above15k">Above ₹15,000</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-2 pointer-events-none" />
                </div>

                {/* Color Filter */}
                {matchedColors.length > 0 && (
                  <div className="relative">
                    <select
                      aria-label="Filter search results by color"
                      value={colorFilter}
                      onChange={(e) => {
                        setColorFilter(e.target.value);
                        setVisibleCount(20);
                      }}
                      className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-medium rounded-lg py-1.5 pl-3 pr-7 focus:outline-none focus:border-[#7A1438] cursor-pointer"
                    >
                      <option value="all">All Colors ({matchedColors.length})</option>
                      {matchedColors.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-2 pointer-events-none" />
                  </div>
                )}

                {/* Size Filter */}
                {matchedSizes.length > 0 && (
                  <div className="relative">
                    <select
                      aria-label="Filter search results by size"
                      value={sizeFilter}
                      onChange={(e) => {
                        setSizeFilter(e.target.value);
                        setVisibleCount(20);
                      }}
                      className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-medium rounded-lg py-1.5 pl-3 pr-7 focus:outline-none focus:border-[#7A1438] cursor-pointer"
                    >
                      <option value="all">All Sizes ({matchedSizes.length})</option>
                      {matchedSizes.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-2 pointer-events-none" />
                  </div>
                )}

                {/* Rating Filter */}
                <div className="relative">
                  <select
                    aria-label="Filter search results by customer rating"
                    value={minRating}
                    onChange={(e) => {
                      setMinRating(Number(e.target.value));
                      setVisibleCount(20);
                    }}
                    className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-medium rounded-lg py-1.5 pl-3 pr-7 focus:outline-none focus:border-[#7A1438] cursor-pointer"
                  >
                    <option value={0}>Any Rating</option>
                    <option value={4.8}>4.8★ & above</option>
                    <option value={4.5}>4.5★ & above</option>
                    <option value={4.0}>4.0★ & above</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-2 pointer-events-none" />
                </div>

                {/* Discount Filter */}
                <div className="relative">
                  <select
                    aria-label="Filter search results by minimum discount"
                    value={minDiscount}
                    onChange={(e) => {
                      setMinDiscount(Number(e.target.value));
                      setVisibleCount(20);
                    }}
                    className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-medium rounded-lg py-1.5 pl-3 pr-7 focus:outline-none focus:border-[#7A1438] cursor-pointer"
                  >
                    <option value={0}>Any Discount</option>
                    <option value={10}>10%+ Off</option>
                    <option value={20}>20%+ Off</option>
                    <option value={30}>30%+ Off</option>
                    <option value={40}>40%+ Off</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2 top-2 pointer-events-none" />
                </div>

                {/* Festival Edit Toggle */}
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FAF7F5] border border-[#DCCBB8] text-xs font-medium text-[#2D0A11] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={festivalOnly}
                    onChange={(e) => {
                      setFestivalOnly(e.target.checked);
                      setVisibleCount(SEARCH_PAGE_SIZE);
                      setCurrentPage(1);
                    }}
                    className="accent-[#7A1438]"
                  />
                  <span>Festival Edit</span>
                </label>

                {/* In-Stock Toggle */}
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FAF7F5] border border-[#DCCBB8] text-xs font-medium text-[#2D0A11] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => {
                      setInStockOnly(e.target.checked);
                      setVisibleCount(SEARCH_PAGE_SIZE);
                      setCurrentPage(1);
                    }}
                    className="accent-[#7A1438]"
                  />
                  <span>In Stock</span>
                </label>

                {hasSubFilters && (
                  <button
                    type="button"
                    onClick={resetSubFilters}
                    className="inline-flex items-center gap-1 py-1.5 px-3 rounded-lg bg-[#FAF2EB] hover:bg-[#4A0E17] text-[#4A0E17] hover:text-white border border-[#DCCBB8] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Filters</span>
                  </button>
                )}
                </div>

                {/* Sort Selector (Desktop) */}
                <div className="hidden md:flex items-center gap-2 shrink-0">
                  <span className="text-xs text-[#6B584E]">Sort by:</span>
                  <div className="relative">
                    <select
                      aria-label="Sort search results"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      className="appearance-none bg-[#FAF7F5] border border-[#DCCBB8] text-[#2D0A11] text-xs font-semibold rounded-lg py-1.5 pl-3 pr-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438] cursor-pointer"
                    >
                      <option value="relevance">Relevance</option>
                      <option value="popular">Popularity</option>
                      <option value="newest">Newest Arrivals</option>
                      <option value="rating-desc">Customer Rating: High to Low</option>
                      <option value="discount-desc">Discount: High to Low</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#7A1438] absolute right-2.5 top-2 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
      </CinematicReveal>

      {/* Results Grid or Helpful Empty State */}
      {displayedProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5D9CE] p-8 sm:p-12 text-center space-y-6 shadow-2xs">
          <div className="w-14 h-14 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center mx-auto">
            <Search className="w-6 h-6" />
          </div>

          {rawMatchedProducts.length > 0 && hasSubFilters ? (
            <div className="space-y-3 max-w-lg mx-auto">
              <h2 className="font-serif text-2xl font-bold text-neutral-900">
                No products match your active sub-filters
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                We found {rawMatchedProducts.length} matching creations for “{activeQuery}”, but none match your narrow brand, price, or rating filter.
              </p>
              <button
                type="button"
                onClick={resetSubFilters}
                className="py-2.5 px-6 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                View All {rawMatchedProducts.length} Matching Results
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2 max-w-lg mx-auto">
                <h2 className="font-serif text-2xl font-bold text-neutral-900">
                  We couldn’t find any products matching “{activeQuery}”
                </h2>
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                  Double-check your spelling, search by product ID (such as “vyo-fash-01” or “vyo-elec-01”), try general keywords (“saree”, “earrings”, “perfume”, “speaker”, “sandals”), or explore our categories below.
                </p>
              </div>

              {/* Helpful Suggested Keywords */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#8C6D58]">
                  Try Searching For
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {RECOVERY_KEYWORDS.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => submitSearch(kw)}
                      className="py-1.5 px-3.5 rounded-full bg-[#FAF7F5] hover:bg-[#4A0E17] text-[#380811] hover:text-white border border-[#E5D9CE] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Browse Curated Categories */}
          <div className="pt-6 border-t border-[#F1E8E0] text-left">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#7A1438] text-center mb-4">
              Or Explore Marketplace Categories
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {categories.slice(0, 6).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => openCategoryPage(cat.id, null)}
                  className="group p-3 rounded-xl border border-[#EBE4DD] hover:border-[#7A1438] bg-[#FAF7F5] hover:bg-white text-left transition-[border-color,background-color] cursor-pointer"
                >
                  <p className="font-serif text-sm font-bold text-neutral-900 group-hover:text-[#7A1438]">
                    {cat.label}
                  </p>
                  <p className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">{cat.description || cat.id}</p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7A1438] mt-2">
                    Shop Now <ArrowRight className="w-3 h-3" />
                  </span>
                </button>
              ))}
            </div>
          </div>

          {fallbackShowcase.length > 0 && (
            <CinematicReveal className="pt-4 space-y-4 text-left">
              <CinematicAmbientDivider />
              <div className="text-center">
                <p className="typo-eyebrow text-[#7A1438]">While You Are Here</p>
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-neutral-900 mt-0.5">
                  Collector’s Favorites to Explore
                </h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {fallbackShowcase.map((item) => (
                  <ProductCard key={item.id} product={item} compact />
                ))}
              </div>
            </CinematicReveal>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-3.5">
            <AnimatePresence mode="popLayout" initial={false}>
              {pageProducts.map((prod, idx) => (
                <motion.div
                  key={prod.id}
                  layout={!prefersReducedMotion}
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0, y: 16, clipPath: 'inset(0% 0% 10% 0%)' }
                  }
                  animate={{ opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)' }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.96, transition: { duration: 0.2 } }
                  }
                  transition={{
                    duration: prefersReducedMotion ? 0.08 : 0.4,
                    delay: prefersReducedMotion ? 0 : Math.min(idx % 5, 4) * 0.035,
                    ease: VYORA_EASE
                  }}
                  className="h-full"
                >
                  <ProductCard product={prod} compact />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Load More / View All & Prev / Next Pagination Controls */}
          {displayedProducts.length > SEARCH_PAGE_SIZE && (
            <div className="text-center pt-4 space-y-3">
              <p className="text-xs text-neutral-500 font-mono tabular-nums">
                Showing {pageProducts.length} of {displayedProducts.length} matching products
                {visibleCount <= SEARCH_PAGE_SIZE || safeCurrentPage > 1
                  ? ` · Page ${safeCurrentPage} of ${totalPages}`
                  : ''}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {visibleCount < displayedProducts.length && safeCurrentPage === 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + SEARCH_PAGE_SIZE)}
                      className="py-2.5 px-6 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm cursor-pointer"
                    >
                      Load More ({displayedProducts.length - visibleCount} remaining)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleCount(displayedProducts.length)}
                      className="py-2.5 px-5 rounded-full bg-white hover:bg-[#FAF2EB] text-[#4A0E17] border border-[#D8C7B8] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                    >
                      View All {displayedProducts.length}
                    </button>
                  </>
                )}
                {totalPages > 1 && (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeCurrentPage <= 1}
                      onClick={() => {
                        setVisibleCount(SEARCH_PAGE_SIZE);
                        setCurrentPage((p) => Math.max(1, p - 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="py-2 px-4 rounded-full bg-white border border-[#D8C7B8] text-xs font-semibold text-[#4A0E17] disabled:opacity-40 hover:bg-[#FAF2EB] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Prev
                    </button>
                    <span className="text-xs font-mono tabular-nums text-[#6B584E] px-1">
                      {safeCurrentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeCurrentPage >= totalPages}
                      onClick={() => {
                        setVisibleCount(SEARCH_PAGE_SIZE);
                        setCurrentPage((p) => Math.min(totalPages, p + 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="py-2 px-4 rounded-full bg-white border border-[#D8C7B8] text-xs font-semibold text-[#4A0E17] disabled:opacity-40 hover:bg-[#FAF2EB] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
