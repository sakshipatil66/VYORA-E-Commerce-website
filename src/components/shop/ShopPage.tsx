import React, { useState, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  SlidersHorizontal,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Award,
  Truck,
  MapPin,
  X,
  Star,
  ArrowUpRight
} from 'lucide-react';
import { useStore, ShopSortOption, ShopCollectionPreset, ShopPricePreset } from '../../context/StoreContext';
import { ProductCard } from '../common/ProductCard';
import { ProductCarousel } from '../common/ProductCarousel';
import { ProductImage } from '../common/ProductImage';
import { AnimatedNumber } from '../common/AnimatedNumber';
import {
  CinematicAmbientDivider,
  CinematicChapterParallax,
  CinematicDollyFrame,
  CinematicKenBurnsFrame,
  CinematicLightTrail,
  CinematicReveal,
  CinematicScrollAperture,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicEditorialMarquee,
  CinematicLetterReveal,
  CinematicMaskLine
} from '../common/CinematicTypography';
import {
  CinematicVideoBackground,
  VYORA_VIDEO_ASSETS
} from '../common/CinematicVideoBackground';
import {
  HERO_BANNER_PATHS,
  resolveCategoryMeta,
  isMensProduct,
  isWomensProduct,
  isKidsProduct,
  isFestivalProduct,
  resolveProductGender,
  ProductGenderGroup,
  getCuratedShowcaseTier
} from '../../data/categories';
import { formatEstimatedDate, formatLocationLabel } from '../../data/locations';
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

const LOCAL_HERO_BANNER_SOURCES: Record<string, { webp: string; jpg: string }> = {
  [HERO_BANNER_PATHS.royalCouture]: { webp: heroRoyalCoutureWebp, jpg: heroRoyalCouture },
  [HERO_BANNER_PATHS.polkiJewels]: { webp: heroPolkiJewelsWebp, jpg: heroPolkiJewels },
  [HERO_BANNER_PATHS.brassLiving]: { webp: heroBrassLivingWebp, jpg: heroBrassLiving },
  [HERO_BANNER_PATHS.acousticTech]: { webp: heroAcousticTechWebp, jpg: heroAcousticTech },
  [HERO_BANNER_PATHS.ayurvedaAtelier]: { webp: heroAyurvedaAtelierWebp, jpg: heroAyurvedaAtelier }
};

type SortOption = ShopSortOption;

const PRICE_RANGE_LABELS: Record<ShopPricePreset, string> = {
  all: 'All Prices',
  under1k: 'Under ₹1,000',
  under2k: 'Under ₹2,000',
  '2k-5k': '₹2,000 – ₹5,000',
  '5k-15k': '₹5,000 – ₹15,000',
  above15k: 'Above ₹15,000'
};

const COLLECTION_PRESET_LABELS: Record<ShopCollectionPreset, string> = {
  all: 'All Creations',
  bestsellers: 'Best Sellers',
  new: 'New Arrivals',
  featured: 'Featured Edits',
  trending: 'Trending Now',
  festival: 'Festival Collections',
  deals: 'Vault Deals'
};

export const ShopPage: React.FC = () => {
  const {
    products,
    categories,
    selectedCategory,
    selectedSubCategory,
    setSelectedSubCategory,
    shopPreset,
    openCategoryPage,
    openProductDetail,
    setActivePage,
    selectedLocation,
    requestLocationPicker
  } = useStore();
  const prefersReducedMotion = useReducedMotion();

  const [priceRange, setPriceRange] = useState<ShopPricePreset>('all');
  const [customMinPrice, setCustomMinPrice] = useState<string>('');
  const [customMaxPrice, setCustomMaxPrice] = useState<string>('');
  const [selectedGender, setSelectedGender] = useState<'all' | ProductGenderGroup>('all');
  const [collectionFilter, setCollectionFilter] = useState<ShopCollectionPreset>('all');
  const [genderSubFilter, setGenderSubFilter] = useState<string | null>(null);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [minRating, setMinRating] = useState<number>(0);
  const [minDiscount, setMinDiscount] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  const pageSize = 20;
  const [visibleCount, setVisibleCount] = useState<number>(pageSize);

  // Reset or apply preset whenever user navigates between categories or homepage "View All" presets
  useEffect(() => {
    setPriceRange(shopPreset?.priceRange ?? 'all');
    setCustomMinPrice('');
    setCustomMaxPrice('');
    setSelectedGender('all');
    setCollectionFilter(shopPreset?.collectionFilter ?? 'all');
    setGenderSubFilter(null);
    setSelectedBrands([]);
    setSelectedColors([]);
    setSelectedSizes([]);
    setMinRating(0);
    setMinDiscount(shopPreset?.minDiscount ?? 0);
    setInStockOnly(false);
    setSortBy(shopPreset?.sortBy ?? 'popular');
    setVisibleCount(pageSize);
  }, [selectedCategory, selectedSubCategory, shopPreset]);

  // Reset visibleCount when facets change
  useEffect(() => {
    setVisibleCount(pageSize);
  }, [priceRange, customMinPrice, customMaxPrice, selectedGender, collectionFilter, genderSubFilter, selectedBrands, selectedColors, selectedSizes, minRating, minDiscount, inStockOnly, sortBy]);

  // Allow Escape to close the mobile filter panel cleanly
  useEffect(() => {
    if (!isMobileFilterOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileFilterOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileFilterOpen]);

  const activeCatalogCount = useMemo(
    () => products.filter((p) => p.isActive !== false).length,
    [products]
  );

  // Strictly scope pool to selected category (never show unrelated products!)
  const categoryPool = useMemo(() => {
    const active = products.filter((p) => p.isActive !== false);
    if (selectedSubCategory === '__kids__') return active.filter(isKidsProduct);
    if (selectedCategory === 'all') return active;
    if (selectedSubCategory === '__women__') return active.filter(isWomensProduct);
    if (selectedSubCategory === '__men__') return active.filter(isMensProduct);
    return active.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory, selectedSubCategory]);

  const activeFashionCounts = useMemo(() => {
    const active = products.filter((p) => p.isActive !== false);
    return {
      women: active.filter(isWomensProduct).length,
      men: active.filter(isMensProduct).length
    };
  }, [products]);

  // Multi-slide Carousel 1 within active category: Trending & Best Sellers
  const categoryTrendingSlidePool = useMemo(() => {
    return [...categoryPool].sort(
      (a, b) =>
        (selectedCategory === 'all'
          ? getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category)
          : 0) ||
        (b.isBestseller ? 1 : 0) - (a.isBestseller ? 1 : 0) ||
        (b.isTrending ? 1 : 0) - (a.isTrending ? 1 : 0) ||
        b.reviewCount - a.reviewCount
    );
  }, [categoryPool, selectedCategory]);

  // Multi-slide Carousel 2 within active category: New Arrivals & Featured
  const categoryNewAndFeaturedPool = useMemo(() => {
    return [...categoryPool].sort(
      (a, b) =>
        (selectedCategory === 'all'
          ? getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category)
          : 0) ||
        (b.isNewArrival ? 1 : 0) - (a.isNewArrival ? 1 : 0) ||
        (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
        b.id.localeCompare(a.id)
    );
  }, [categoryPool, selectedCategory]);

  // Available subcategories within active category, cross-category All view, or Men's/Women's/Kids' edit
  const availableSubCategories = useMemo(() => {
    const base =
      selectedCategory === 'all' || selectedSubCategory?.startsWith('__')
        ? categoryPool
        : products.filter((p) => p.isActive !== false && p.category === selectedCategory);
    const counts = new Map<string, number>();
    base.forEach((p) => {
      if (p.subCategory) counts.set(p.subCategory, (counts.get(p.subCategory) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([sub]) => sub);
  }, [products, categoryPool, selectedCategory, selectedSubCategory]);

  // Dynamic facets derived strictly from the active category pool
  const availableBrands = useMemo(() => {
    const counts = new Map<string, number>();
    categoryPool.forEach((p) => {
      counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [categoryPool]);

  const availableColors = useMemo(() => {
    const map = new Map<string, string>();
    categoryPool.forEach((p) => {
      (p.colors || []).forEach((c) => {
        if (!map.has(c.name)) {
          map.set(c.name, c.hex);
        }
      });
    });
    return Array.from(map.entries());
  }, [categoryPool]);

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    categoryPool.forEach((p) => {
      (p.sizes || []).forEach((s) => {
        if (s && s.length <= 22) set.add(s);
      });
    });
    return Array.from(set);
  }, [categoryPool]);

  // Filtered + Sorted Products
  const filteredProducts = useMemo(() => {
    return categoryPool
      .filter((p) => {
        const activeSubChoice = selectedSubCategory?.startsWith('__')
          ? genderSubFilter
          : selectedSubCategory;
        if (activeSubChoice) {
          const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (normalize(p.subCategory) !== normalize(activeSubChoice)) return false;
        }

        if (collectionFilter === 'bestsellers' && !p.isBestseller) return false;
        if (collectionFilter === 'new' && !p.isNewArrival) return false;
        if (collectionFilter === 'featured' && !p.featured) return false;
        if (collectionFilter === 'trending' && !p.isTrending) return false;
        if (collectionFilter === 'festival' && !isFestivalProduct(p)) return false;
        if (collectionFilter === 'deals' && !(p.isFlashSale || p.discountPercent >= 30)) return false;

        if (selectedGender !== 'all' && resolveProductGender(p) !== selectedGender) return false;

        if (priceRange === 'under1k' && p.discountPrice >= 1000) return false;
        if (priceRange === 'under2k' && p.discountPrice >= 2000) return false;
        if (priceRange === '2k-5k' && (p.discountPrice < 2000 || p.discountPrice >= 5000)) return false;
        if (priceRange === '5k-15k' && (p.discountPrice < 5000 || p.discountPrice > 15000)) return false;
        if (priceRange === 'above15k' && p.discountPrice <= 15000) return false;

        const minVal = customMinPrice.trim() !== '' ? Number(customMinPrice) : null;
        const maxVal = customMaxPrice.trim() !== '' ? Number(customMaxPrice) : null;
        if (minVal !== null && Number.isFinite(minVal) && p.discountPrice < minVal) return false;
        if (maxVal !== null && Number.isFinite(maxVal) && p.discountPrice > maxVal) return false;

        if (selectedBrands.length > 0 && !selectedBrands.includes(p.brand)) return false;

        if (selectedColors.length > 0) {
          const prodColors = (p.colors || []).map((c) => c.name);
          if (!selectedColors.some((sc) => prodColors.includes(sc))) return false;
        }

        if (selectedSizes.length > 0) {
          const prodSizes = p.sizes || [];
          if (!selectedSizes.some((ss) => prodSizes.includes(ss))) return false;
        }

        if (minRating > 0 && p.rating < minRating) return false;
        if (minDiscount > 0 && p.discountPercent < minDiscount) return false;

        if (inStockOnly && !p.inStock) return false;

        return true;
      })
      .sort((a, b) => {
        const tierDiff =
          selectedCategory === 'all'
            ? getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category)
            : 0;
        if (sortBy === 'popular') {
          return (
            tierDiff ||
            (b.isBestseller ? 1 : 0) - (a.isBestseller ? 1 : 0) ||
            b.reviewCount - a.reviewCount ||
            b.rating - a.rating
          );
        }
        if (sortBy === 'newest') {
          return (
            (b.isNewArrival ? 1 : 0) - (a.isNewArrival ? 1 : 0) ||
            b.id.localeCompare(a.id)
          );
        }
        if (sortBy === 'price-asc') return a.discountPrice - b.discountPrice;
        if (sortBy === 'price-desc') return b.discountPrice - a.discountPrice;
        if (sortBy === 'rating-desc') {
          return b.rating - a.rating || b.reviewCount - a.reviewCount;
        }
        if (sortBy === 'discount-desc') {
          return b.discountPercent - a.discountPercent || b.rating - a.rating;
        }
        return tierDiff || (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || b.rating - a.rating;
      });
  }, [
    categoryPool,
    selectedCategory,
    selectedSubCategory,
    genderSubFilter,
    collectionFilter,
    selectedGender,
    priceRange,
    customMinPrice,
    customMaxPrice,
    selectedBrands,
    selectedColors,
    selectedSizes,
    minRating,
    minDiscount,
    inStockOnly,
    sortBy
  ]);

  const toggleBrand = (brand: string) => {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const toggleColor = (colorName: string) => {
    setSelectedColors((prev) =>
      prev.includes(colorName) ? prev.filter((c) => c !== colorName) : [...prev, colorName]
    );
  };

  const toggleSize = (size: string) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const resetFilters = () => {
    setPriceRange('all');
    setCustomMinPrice('');
    setCustomMaxPrice('');
    setSelectedGender('all');
    setCollectionFilter('all');
    setGenderSubFilter(null);
    setSelectedBrands([]);
    setSelectedColors([]);
    setSelectedSizes([]);
    setMinRating(0);
    setMinDiscount(0);
    setInStockOnly(false);
    if (selectedSubCategory && !selectedSubCategory.startsWith('__')) {
      setSelectedSubCategory(null);
    }
    setSortBy('popular');
  };

  const scrollToFullCatalog = () => {
    resetFilters();
    setVisibleCount(Math.max(pageSize, categoryPool.length));
    const el = document.getElementById('complete-category-catalog');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeFilterCount =
    (priceRange !== 'all' ? 1 : 0) +
    (customMinPrice.trim() !== '' || customMaxPrice.trim() !== '' ? 1 : 0) +
    (selectedGender !== 'all' ? 1 : 0) +
    (collectionFilter !== 'all' ? 1 : 0) +
    selectedBrands.length +
    selectedColors.length +
    selectedSizes.length +
    (minRating > 0 ? 1 : 0) +
    (minDiscount > 0 ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (selectedSubCategory?.startsWith('__')
      ? genderSubFilter !== null ? 1 : 0
      : selectedSubCategory !== null ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0;

  // Category Metadata & Dynamic Title for Women / Men / Kids / Specific Category
  const activeMeta = resolveCategoryMeta(selectedCategory, categories);
  const isWomenView = selectedCategory === 'fashion' && selectedSubCategory === '__women__';
  const isMenView = selectedCategory === 'fashion' && selectedSubCategory === '__men__';
  const isKidsView = selectedSubCategory === '__kids__';

  const pageTitle = isKidsView
    ? 'Kids & Baby Collection'
    : isWomenView
    ? "Women's Designer Fashion & Couture"
    : isMenView
    ? "Men's Royal Ethnic & Tailoring"
    : activeMeta.label;

  const pageDescription = isKidsView
    ? 'Organic vegetable-dyed Channapatna toys, Montessori wooden learning sets, heirloom puzzles, and festive kids apparel.'
    : isWomenView
    ? 'Handwoven Banarasi Katan sarees, Patan Patola silks, embroidered bridal lehengas, Chanderi kurtis, velvet anarkalis, and zari linen co-ords crafted exclusively for women.'
    : isMenView
    ? 'Hand-embroidered raw silk sherwanis, Jodhpur bandhgala Nehru jackets, mulberry silk kurtas, tailored Supima shirts, chinos, and artisan casual wear tailored for men.'
    : activeMeta.description;

  const estDate = formatEstimatedDate(selectedLocation.expressDays);
  const locationLabel = formatLocationLabel(selectedLocation);
  const visibleSlice = filteredProducts.slice(0, visibleCount);
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const currentExpandedPages = Math.min(totalPages, Math.ceil(visibleCount / pageSize));

  // Real department metrics & editorial trio derived strictly from active categoryPool
  const departmentStats = useMemo(() => {
    if (categoryPool.length === 0) return null;
    const ratedItems = categoryPool.filter((item) => item.rating > 0);
    const avgRating =
      ratedItems.length > 0
        ? (ratedItems.reduce((sum, item) => sum + item.rating, 0) / ratedItems.length).toFixed(1)
        : null;
    const brands = new Set(categoryPool.map((item) => item.brand)).size;
    const minPrice = Math.min(...categoryPool.map((item) => item.discountPrice));
    return { avgRating, brands, minPrice };
  }, [categoryPool]);

  const sectionDisplayLabel = isKidsView
    ? 'Kids & Baby'
    : isWomenView
    ? "Women's Collection"
    : isMenView
    ? "Men's Collection"
    : activeMeta.shortLabel;

  const getEditorialFocalClass = (item: { category: string; subCategory?: string }) => {
    if (item.category !== 'fashion') return 'object-center';
    const sub = (item.subCategory || '').toLowerCase();
    if (sub.includes('accessories') || sub.includes('trousers') || sub.includes('watch')) {
      return 'object-center';
    }
    return 'object-[50%_18%]';
  };

  const menHeroProduct = useMemo(() => {
    if (!isMenView) return null;
    return (
      categoryPool.find((p) => p.category === 'fashion' && p.featured && p.primaryImage) ||
      categoryPool.find((p) => p.category === 'fashion' && p.primaryImage) ||
      categoryPool.find((p) => p.primaryImage) ||
      null
    );
  }, [isMenView, categoryPool]);

  const kidsHeroProduct = useMemo(() => {
    if (!isKidsView) return null;
    return (
      categoryPool.find((p) => p.category === 'fashion' && p.featured && p.primaryImage) ||
      categoryPool.find((p) => p.category === 'fashion' && p.primaryImage) ||
      categoryPool.find((p) => p.primaryImage) ||
      null
    );
  }, [isKidsView, categoryPool]);

  const customHeroProduct = menHeroProduct || kidsHeroProduct;

  const curatorsTrio = useMemo(() => {
    if (categoryPool.length < 3) return [];
    const sorted = [...categoryPool].sort(
      (a, b) =>
        (selectedCategory === 'all'
          ? getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category)
          : 0) ||
        (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
        b.rating - a.rating ||
        b.reviewCount - a.reviewCount
    );
    const picked: typeof sorted = [];
    const seenKeys = new Set<string>();
    for (const item of sorted) {
      const diversityKey = selectedCategory === 'all' ? item.category : (item.subCategory || item.brand || item.id);
      if (seenKeys.has(diversityKey)) continue;
      picked.push(item);
      seenKeys.add(diversityKey);
      if (picked.length === 3) break;
    }
    if (picked.length < 3) {
      for (const item of sorted) {
        if (!picked.some((p) => p.id === item.id)) picked.push(item);
        if (picked.length === 3) break;
      }
    }
    return picked;
  }, [categoryPool, selectedCategory]);

  // Prioritize non-trio items at the front of Slide Rail 01 to avoid repeating the same 3 cards immediately below Curator's Trio
  const railOneProducts = useMemo(() => {
    if (curatorsTrio.length === 0 || categoryTrendingSlidePool.length <= curatorsTrio.length) {
      return categoryTrendingSlidePool;
    }
    const trioIds = new Set(curatorsTrio.map((item) => item.id));
    return [
      ...categoryTrendingSlidePool.filter((item) => !trioIds.has(item.id)),
      ...categoryTrendingSlidePool.filter((item) => trioIds.has(item.id))
    ];
  }, [categoryTrendingSlidePool, curatorsTrio]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-4">
      {/* 1. Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 font-medium">
        <button
          onClick={() => setActivePage('home')}
          className="hover:text-[#7A1438] transition-colors cursor-pointer"
        >
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
        <button
          onClick={() => openCategoryPage('all', null)}
          className={`transition-colors cursor-pointer ${
            selectedCategory === 'all' ? 'text-neutral-900 font-semibold' : 'hover:text-[#7A1438]'
          }`}
        >
          Categories
        </button>
        {selectedCategory !== 'all' && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
            <button
              onClick={() => openCategoryPage(selectedCategory, null)}
              className={`transition-colors cursor-pointer ${
                !selectedSubCategory ? 'text-neutral-900 font-semibold' : 'hover:text-[#7A1438]'
              }`}
            >
              {activeMeta.shortLabel}
            </button>
          </>
        )}
        {selectedSubCategory && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
            <span className="text-[#7A1438] font-semibold">
              {selectedSubCategory === '__women__'
                ? "Women's Collection"
                : selectedSubCategory === '__men__'
                  ? "Men's Collection"
                  : selectedSubCategory === '__kids__'
                    ? 'Kids & Baby'
                    : selectedSubCategory}
            </span>
          </>
        )}
      </nav>

      {/* 2. Distinct Asymmetric Split Editorial Department Hero */}
      <section className="relative rounded-2xl overflow-hidden bg-[#24050B] border border-[#D4AF37]/30 shadow-lg">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Typography & Department Dossier (7 cols) */}
          <CinematicChapterParallax offsetY={16} className="lg:col-span-7 p-4 sm:p-6 lg:p-7 flex flex-col justify-between gap-3 sm:gap-4 bg-gradient-to-br from-[#1B0308] via-[#2F0810] to-[#4A0E17]">
            <CinematicCounterTrackHeading
              shiftX={0}
              shiftY={8}
              className="space-y-2.5 min-w-0"
              eyebrow={
                <div className="flex flex-wrap items-center gap-2 typo-eyebrow text-[#D4AF37]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeMeta.eyebrow}</span>
                </div>
              }
              heading={
                <h1 className="font-serif text-2xl sm:text-4xl lg:text-[2.3rem] font-bold text-white leading-[1.1] tracking-tight">
                  {pageTitle.length <= 26 ? (
                    <CinematicLetterReveal key={pageTitle} text={pageTitle} immediate stagger={0.02} />
                  ) : (
                    <CinematicTextReveal key={pageTitle} text={pageTitle} immediate stagger={0.036} />
                  )}
                </h1>
              }
              subtitle={
                <CinematicMaskLine key={pageDescription} immediate delay={0.14} direction="up">
                  <p className="typo-body-sm text-rose-100/85 font-light max-w-xl leading-relaxed">
                    {pageDescription}
                  </p>
                </CinematicMaskLine>
              }
            />

            <div className="space-y-4">
              {departmentStats && (
                <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2 border-y border-white/15 py-3 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">Curations</span>
                    <span className="font-mono tabular-nums font-bold text-white text-sm"><AnimatedNumber value={filteredProducts.length} mode="live" /></span>
                  </div>
                  <div className="h-6 w-px bg-white/15 hidden sm:block" aria-hidden="true" />
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">Ateliers</span>
                    <span className="font-mono tabular-nums font-bold text-white text-sm"><AnimatedNumber value={departmentStats.brands} mode="live" /></span>
                  </div>
                  {departmentStats.avgRating !== null && (
                    <>
                      <div className="h-6 w-px bg-white/15 hidden sm:block" aria-hidden="true" />
                      <div>
                        <span className="block text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">Avg Rating</span>
                        <span className="font-mono tabular-nums font-bold text-white text-sm"><AnimatedNumber value={Number(departmentStats.avgRating)} decimals={1} mode="live" /> ★</span>
                      </div>
                    </>
                  )}
                  <div className="h-6 w-px bg-white/15 hidden sm:block" aria-hidden="true" />
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">Starting At</span>
                    <span className="font-mono tabular-nums font-bold text-white text-sm">₹{departmentStats.minPrice.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
                <div className="flex items-center gap-1.5 text-rose-100/90">
                  <Award className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{activeMeta.assuranceBadge}</span>
                </div>
                <button
                  type="button"
                  onClick={requestLocationPicker}
                  className="flex items-center gap-1.5 text-emerald-300 hover:text-white font-medium transition-colors cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5 shrink-0" />
                  <span>Delivering to {locationLabel} · Est. {estDate}</span>
                  <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                </button>
              </div>
            </div>
          </CinematicChapterParallax>

          {/* Right Framed Editorial Media with Genuine Couture Video (All/Fashion/Women) or Uncropped Real Catalog/Banner Photo */}
          <div className="lg:col-span-5 relative h-[320px] sm:h-[360px] lg:h-auto lg:min-h-[320px] lg:max-h-[420px] bg-[#160307] overflow-hidden">
            {(() => {
              const localBanner = isMenView || isKidsView ? undefined : LOCAL_HERO_BANNER_SOURCES[activeMeta.bannerImage];
              const useCoutureVideo =
                (selectedCategory === 'all' && !isKidsView) ||
                (selectedCategory === 'fashion' && !isMenView && !isKidsView);
              const heroImgSrc = customHeroProduct?.primaryImage || activeMeta.bannerImage;
              const posterSrc = localBanner ? localBanner.webp : heroImgSrc;
              const heroFocalClass = customHeroProduct
                ? getEditorialFocalClass(customHeroProduct)
                : activeMeta.bannerImage === HERO_BANNER_PATHS.royalCouture
                  ? 'object-[78%_10%]'
                  : 'object-center';
              return (
                <>
                  <div className="absolute inset-0">
                    {localBanner ? (
                      <CinematicDollyFrame mode="out" panX={8} panY={0} tiltDeg={0.8} className="w-full h-full">
                        <picture className="block w-full h-full">
                          <source srcSet={localBanner.webp} type="image/webp" />
                          <img
                            src={localBanner.jpg}
                            alt={pageTitle}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover ${heroFocalClass} opacity-95`}
                          />
                        </picture>
                      </CinematicDollyFrame>
                    ) : (
                      <motion.div
                        initial={prefersReducedMotion ? false : { opacity: 0.85, scale: 1 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: prefersReducedMotion ? 0 : 0.65, ease: VYORA_EASE }}
                        className="w-full h-full flex items-center justify-center px-6 pt-6 pb-16 lg:px-7 lg:py-7 bg-[#1D0409]"
                      >
                        <img
                          src={heroImgSrc}
                          alt={customHeroProduct ? `${pageTitle} — ${customHeroProduct.name}` : pageTitle}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain object-center rounded-lg"
                        />
                      </motion.div>
                    )}
                  </div>
                  {useCoutureVideo && (
                    <CinematicVideoBackground
                      src={VYORA_VIDEO_ASSETS.royalCouture.desktop}
                      mobileSrc={VYORA_VIDEO_ASSETS.royalCouture.mobile}
                      poster={posterSrc}
                      lazy={false}
                      preload="metadata"
                      objectPositionClass="object-[80%_22%]"
                      opacityClass="opacity-92"
                      exclusiveGroup="editorial-flow"
                    />
                  )}
                </>
              );
            })()}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B0308]/55 via-transparent to-transparent lg:bg-gradient-to-l lg:from-transparent lg:via-transparent lg:to-[#2D070F]/35" />
            <div className="pointer-events-none absolute inset-2.5 sm:inset-3 rounded-xl border border-[#D4AF37]/30" />
            <button
              type="button"
              onClick={scrollToFullCatalog}
              className="absolute bottom-5 right-5 sm:bottom-6 sm:right-6 inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F5]/95 hover:bg-[#D4AF37] text-[#2A070F] px-4 py-2 text-[11px] font-semibold shadow-md transition-colors cursor-pointer"
            >
              <span>Shop Grid</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <CinematicLightTrail className="absolute inset-x-0 bottom-0 z-10" />
      </section>

      <CinematicEditorialMarquee
        variant="gold-hairline"
        speedSeconds={46}
        ariaLabel="VYORA Atelier Departments"
        items={[
          'Royal Couture',
          'Banarasi Katan Silk',
          'Uncut Polki Jewels',
          'Ayurveda Atelier',
          'Moradabad Brass',
          'Acoustic Living',
          'Insured Dispatch'
        ]}
      />

      {/* 3. Quick Category Switcher Bar (Includes Women, Men & All 12 Categories) */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            onClick={() => openCategoryPage('all', null)}
            className={`py-2 px-3.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#4A0E17] text-white shadow-2xs'
                : 'bg-white hover:bg-[#F3ECE7] text-neutral-700 border border-[#E5D9CE]'
            }`}
          >
            All Categories ({activeCatalogCount})
          </button>
          <button
            onClick={() => openCategoryPage('fashion', '__women__')}
            className={`py-2 px-3.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors cursor-pointer ${
              isWomenView
                ? 'bg-[#4A0E17] text-white shadow-2xs'
                : 'bg-white hover:bg-[#F3ECE7] text-neutral-700 border border-[#E5D9CE]'
            }`}
          >
            Women’s Fashion
          </button>
          <button
            onClick={() => openCategoryPage('fashion', '__men__')}
            className={`py-2 px-3.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors cursor-pointer ${
              isMenView
                ? 'bg-[#4A0E17] text-white shadow-2xs'
                : 'bg-white hover:bg-[#F3ECE7] text-neutral-700 border border-[#E5D9CE]'
            }`}
          >
            Men’s Fashion
          </button>
          <button
            onClick={() => openCategoryPage('all', '__kids__')}
            className={`py-2 px-3.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors cursor-pointer ${
              isKidsView
                ? 'bg-[#4A0E17] text-white shadow-2xs'
                : 'bg-white hover:bg-[#F3ECE7] text-neutral-700 border border-[#E5D9CE]'
            }`}
          >
            Kids & Baby
          </button>
          {categories.map((cat) => {
            const isSelected =
              !isKidsView &&
              selectedCategory === cat.id &&
              !(cat.id === 'fashion' && (isWomenView || isMenView));
            return (
              <button
                key={cat.id}
                onClick={() => openCategoryPage(cat.id, null)}
                className={`py-2 px-3.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#4A0E17] text-white shadow-2xs'
                    : 'bg-white hover:bg-[#F3ECE7] text-neutral-700 border border-[#E5D9CE]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Subcategory Pills for All Categories, Selected Category, or Men's/Women's/Kids' Edits */}
        {availableSubCategories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-1 text-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="text-neutral-400 font-semibold uppercase text-[10px] tracking-wider shrink-0">
              Subcategories:
            </span>
            <button
              onClick={() => {
                if (selectedSubCategory?.startsWith('__')) {
                  setGenderSubFilter(null);
                } else {
                  setSelectedSubCategory(null);
                }
              }}
              className={`py-1 px-3 rounded-full text-xs transition-colors shrink-0 cursor-pointer ${
                (selectedSubCategory?.startsWith('__') ? genderSubFilter === null : selectedSubCategory === null)
                  ? 'bg-neutral-900 text-white font-semibold'
                  : 'bg-[#F3ECE7] text-neutral-700 hover:bg-[#E8DCD2]'
              }`}
            >
              All {sectionDisplayLabel}
            </button>
            {selectedCategory === 'fashion' && !selectedSubCategory?.startsWith('__') && (
              <>
                <button
                  onClick={() => {
                    setGenderSubFilter(null);
                    setSelectedSubCategory('__women__');
                  }}
                  className="py-1 px-3 rounded-full text-xs transition-colors shrink-0 cursor-pointer bg-[#F3ECE7] text-neutral-700 hover:bg-[#E8DCD2]"
                >
                  Women’s Edit ({activeFashionCounts.women})
                </button>
                <button
                  onClick={() => {
                    setGenderSubFilter(null);
                    setSelectedSubCategory('__men__');
                  }}
                  className="py-1 px-3 rounded-full text-xs transition-colors shrink-0 cursor-pointer bg-[#F3ECE7] text-neutral-700 hover:bg-[#E8DCD2]"
                >
                  Men’s Edit ({activeFashionCounts.men})
                </button>
              </>
            )}
            {availableSubCategories.map((sub) => {
              const isGenderMode = Boolean(selectedSubCategory?.startsWith('__'));
              const isSelected = isGenderMode ? genderSubFilter === sub : selectedSubCategory === sub;
              return (
                <button
                  key={sub}
                  onClick={() => {
                    if (isGenderMode) {
                      setGenderSubFilter(isSelected ? null : sub);
                    } else {
                      setSelectedSubCategory(isSelected ? null : sub);
                    }
                  }}
                  className={`py-1 px-3 rounded-full text-xs transition-colors shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#7A1438] text-white font-semibold'
                      : 'bg-[#F3ECE7] text-neutral-700 hover:bg-[#E8DCD2]'
                  }`}
                >
                  {sub}
                </button>
              );
            })}
          </div>
        )}

        {/* Collection Quick-Slice Bar (Best Sellers, New Arrivals, Featured, Trending, Deals) */}
        <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-1 text-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="text-neutral-400 font-semibold uppercase text-[10px] tracking-wider shrink-0">
            Edits:
          </span>
          {(Object.entries(COLLECTION_PRESET_LABELS) as [ShopCollectionPreset, string][]).map(([key, label]) => {
            const active = collectionFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setCollectionFilter(key)}
                className={`py-1 px-3 rounded-full text-xs transition-colors shrink-0 cursor-pointer border ${
                  active
                    ? 'bg-[#4A0E17] text-[#FAF7F5] border-[#4A0E17] font-semibold shadow-2xs'
                    : 'bg-white text-neutral-700 border-[#E5D9CE] hover:border-[#7A1438]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3b. Curator's Trio Asymmetric Spotlight Interlude */}
      {curatorsTrio.length === 3 && !hasActiveFilters && (
        <CinematicReveal>
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="typo-eyebrow text-[#7A1438]">Atelier Lookbook</p>
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-neutral-900">
                  Signature Trio in {sectionDisplayLabel}
                </h2>
              </div>
              <button
                type="button"
                onClick={scrollToFullCatalog}
                className="vyora-gold-underline pb-0.5 text-xs font-semibold text-[#5B112B] cursor-pointer"
              >
                Explore Complete Grid
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {curatorsTrio.map((item, idx) => (
                <motion.button
                  key={item.id}
                  type="button"
                  onClick={() => openProductDetail(item.id)}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 26, scale: 0.96 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.58, delay: idx * 0.08, ease: VYORA_EASE }}
                  className="vyora-luxury-card group flex flex-col overflow-hidden rounded-2xl border border-[#E5D9CE] hover:border-[#D4AF37]/80 bg-[#FCFBF9] text-left cursor-pointer shadow-xs"
                >
                  <div className="relative w-full aspect-[3/4] max-h-[420px] overflow-hidden bg-[#FCFBF9] flex items-center justify-center p-3 sm:p-4">
                    <ProductImage
                      src={item.primaryImage}
                      alt={item.name}
                      category={item.category}
                      label={item.brand}
                      className="w-full h-full object-contain object-center"
                    />
                  </div>
                  <div className="w-full bg-[#24050B] px-4 py-3 text-white space-y-1 border-t border-[#D4AF37]/25">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37] truncate">
                      {item.brand} · {item.subCategory || sectionDisplayLabel}
                    </p>
                    <h3 className="font-serif font-bold leading-snug line-clamp-1 text-base sm:text-[17px]">
                      {item.name}
                    </h3>
                    <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                      <span className="font-mono tabular-nums text-[#FAF7F5]">
                        ₹{item.discountPrice.toLocaleString('en-IN')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#D4AF37] font-semibold group-hover:translate-x-1 transition-transform duration-300">
                        View <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
            <CinematicAmbientDivider className="pt-2" />
          </section>
        </CinematicReveal>
      )}

      {/* 4. Multi-Slide Horizontal Carousels Strictly Scoped to Selected Category */}
      {categoryPool.length >= 5 && !hasActiveFilters && (
        <div className="space-y-4 sm:space-y-5">
          <ProductCarousel
            eyebrow={`${sectionDisplayLabel} · Slide Rail 01`}
            title={`Trending & Best Sellers in ${sectionDisplayLabel}`}
            subtitle="Slide horizontally through patron-acclaimed creations belonging strictly to this department."
            products={railOneProducts}
            onViewAll={scrollToFullCatalog}
            viewAllLabel={`View All ${categoryPool.length}`}
            compactHeader
            bgVariant="card"
            density="dense"
          />

          <ProductCarousel
            eyebrow={`${sectionDisplayLabel} · Slide Rail 02`}
            title={`New Arrivals & Featured in ${sectionDisplayLabel}`}
            subtitle="Fresh atelier releases and connoisseur editions curated for this category."
            products={categoryNewAndFeaturedPool}
            onViewAll={scrollToFullCatalog}
            viewAllLabel="Browse Full Grid"
            compactHeader
            bgVariant="ivory"
            density="dense"
          />
        </div>
      )}

      {/* 5. Main Layout: Faceted Filters Sidebar + Complete Category Product Grid */}
      <div id="complete-category-catalog" className="scroll-mt-32 grid grid-cols-1 lg:grid-cols-4 gap-5 lg:gap-7 items-start">
        {/* Mobile Filter & Sort Bar */}
        <div className="lg:hidden flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#EBE4DD]">
          <button
            type="button"
            aria-expanded={isMobileFilterOpen}
            onClick={() => setIsMobileFilterOpen(!isMobileFilterOpen)}
            className="flex items-center gap-2 text-xs font-semibold text-[#5B112B] min-h-[40px] px-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-neutral-500">Sort:</span>
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="text-xs font-semibold text-neutral-800 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md py-1.5 px-2.5 min-h-[40px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438] cursor-pointer"
            >
              <option value="popular">Popularity</option>
              <option value="newest">Newest</option>
              <option value="rating-desc">Customer Rating: High to Low</option>
              <option value="discount-desc">Discount: High to Low</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="featured">Curated</option>
            </select>
          </div>
        </div>

        {/* Faceted Filters Sidebar */}
        <aside
          aria-label="Product filters"
          className={`space-y-5 bg-white p-5 rounded-2xl border border-[#EBE4DD] shadow-2xs ${
            isMobileFilterOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#F3ECE7]">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-900">
              <SlidersHorizontal className="w-4 h-4 text-[#7A1438]" />
              <span>Filter Products</span>
            </div>
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-900 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear All</span>
              </button>
            )}
          </div>

          {/* 1. Price Filter (Presets + Custom Range) */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-neutral-800 uppercase tracking-wider block">
              Price
            </label>
            <div className="space-y-1.5 text-xs">
              {[
                { id: 'all', label: 'All Prices' },
                { id: 'under1k', label: 'Under ₹1,000' },
                { id: 'under2k', label: 'Under ₹2,000' },
                { id: '2k-5k', label: '₹2,000 – ₹5,000' },
                { id: '5k-15k', label: '₹5,000 – ₹15,000' },
                { id: 'above15k', label: 'Above ₹15,000' }
              ].map((range) => (
                <label
                  key={range.id}
                  className="flex items-center gap-2 cursor-pointer text-neutral-700 hover:text-black"
                >
                  <input
                    type="radio"
                    name="priceRange"
                    checked={priceRange === range.id}
                    onChange={() => setPriceRange(range.id as typeof priceRange)}
                    className="accent-[#7A1438]"
                  />
                  <span>{range.label}</span>
                </label>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1.5">
              <input
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Min ₹"
                aria-label="Minimum price in rupees"
                value={customMinPrice}
                onChange={(e) => {
                  setCustomMinPrice(e.target.value);
                  if (e.target.value) setPriceRange('all');
                }}
                className="w-full rounded-md border border-[#E5D9CE] bg-[#FAF7F5] px-2.5 py-1.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-[#7A1438] focus:outline-none tabular-nums"
              />
              <input
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Max ₹"
                aria-label="Maximum price in rupees"
                value={customMaxPrice}
                onChange={(e) => {
                  setCustomMaxPrice(e.target.value);
                  if (e.target.value) setPriceRange('all');
                }}
                className="w-full rounded-md border border-[#E5D9CE] bg-[#FAF7F5] px-2.5 py-1.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-[#7A1438] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          {/* 1b. Gender / Audience Filter */}
          <div className="space-y-2 pt-4 border-t border-[#F3ECE7]">
            <label className="text-xs font-semibold text-neutral-800 uppercase tracking-wider block">
              Gender / Audience
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'women', label: 'Women' },
                { id: 'men', label: 'Men' },
                { id: 'kids', label: 'Kids & Baby' },
                { id: 'unisex', label: 'Unisex' }
              ].map((g) => {
                const active = selectedGender === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGender(g.id as 'all' | ProductGenderGroup)}
                    className={`py-1 px-2.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#5B112B] text-white border-[#5B112B]'
                        : 'bg-white text-neutral-700 border-[#EBE4DD] hover:border-[#7A1438]'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Brand Filter */}
          {availableBrands.length > 0 && (
            <div className="space-y-2 pt-4 border-t border-[#F3ECE7]">
              <label className="text-xs font-semibold text-neutral-800 uppercase tracking-wider block">
                Brand ({availableBrands.length})
              </label>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 text-xs">
                {availableBrands.map(([brand, count]) => (
                  <label
                    key={brand}
                    className="flex items-center justify-between gap-2 cursor-pointer text-neutral-700 hover:text-black"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedBrands.includes(brand)}
                        onChange={() => toggleBrand(brand)}
                        className="rounded accent-[#7A1438]"
                      />
                      <span className="truncate">{brand}</span>
                    </span>
                    <span className="text-[11px] text-neutral-400 font-mono tabular-nums">
                      ({count})
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* 3. Color Filter */}
          {availableColors.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t border-[#F3ECE7]">
              <label className="text-xs font-semibold text-neutral-800 uppercase tracking-wider block">
                Color
              </label>
              <div className="flex flex-wrap gap-1.5">
                {availableColors.map(([colorName, hex]) => {
                  const active = selectedColors.includes(colorName);
                  return (
                    <button
                      key={colorName}
                      type="button"
                      onClick={() => toggleColor(colorName)}
                      className={`inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full text-[11px] border transition-[border-color,background-color,color] cursor-pointer ${
                        active
                          ? 'border-[#7A1438] bg-[#FAF2EB] text-[#4A0E17] font-semibold'
                          : 'border-[#EBE4DD] bg-[#FAF7F5] text-neutral-700 hover:border-neutral-400'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: hex }}
                      />
                      <span className="truncate max-w-[115px]">{colorName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Size / Edition Filter (where applicable) */}
          {availableSizes.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t border-[#F3ECE7]">
              <label className="text-xs font-semibold text-neutral-800 uppercase tracking-wider block">
                Size / Variant
              </label>
              <div className="flex flex-wrap gap-1.5">
                {availableSizes.map((sz) => {
                  const active = selectedSizes.includes(sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => toggleSize(sz)}
                      className={`py-1 px-2.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#5B112B] text-white border-[#5B112B]'
                          : 'bg-white text-neutral-700 border-[#EBE4DD] hover:border-[#7A1438]'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Customer Rating Filter */}
          <div className="space-y-2 pt-4 border-t border-[#F3ECE7]">
            <label className="text-xs font-semibold text-neutral-800 uppercase tracking-wider block">
              Customer Rating
            </label>
            <div className="space-y-1.5 text-xs">
              {[
                { val: 0, label: 'Any Rating' },
                { val: 4.8, label: '4.8★ & above' },
                { val: 4.5, label: '4.5★ & above' },
                { val: 4.0, label: '4.0★ & above' }
              ].map((rat) => (
                <label
                  key={rat.val}
                  className="flex items-center gap-2 cursor-pointer text-neutral-700 hover:text-black"
                >
                  <input
                    type="radio"
                    name="rating"
                    checked={minRating === rat.val}
                    onChange={() => setMinRating(rat.val)}
                    className="accent-[#7A1438]"
                  />
                  <span className="inline-flex items-center gap-1">
                    {rat.val > 0 && <Star className="w-3 h-3 fill-amber-400 text-amber-400" />}
                    {rat.label}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* 6. Discount Filter */}
          <div className="space-y-2 pt-4 border-t border-[#F3ECE7]">
            <label className="text-xs font-semibold text-neutral-800 uppercase tracking-wider block">
              Discount Privilege
            </label>
            <div className="space-y-1.5 text-xs">
              {[
                { val: 0, label: 'Any Discount' },
                { val: 10, label: '10% & above' },
                { val: 20, label: '20% & above' },
                { val: 30, label: '30% & above' },
                { val: 40, label: '40% & above' }
              ].map((disc) => (
                <label
                  key={disc.val}
                  className="flex items-center gap-2 cursor-pointer text-neutral-700 hover:text-black"
                >
                  <input
                    type="radio"
                    name="discount"
                    checked={minDiscount === disc.val}
                    onChange={() => setMinDiscount(disc.val)}
                    className="accent-[#7A1438]"
                  />
                  <span>{disc.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 7. Availability Toggle */}
          <div className="pt-4 border-t border-[#F3ECE7]">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-neutral-800">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded accent-[#7A1438]"
              />
              <span>In Stock Only</span>
            </label>
          </div>

          <div className="lg:hidden pt-3 border-t border-[#F3ECE7]">
            <button
              type="button"
              onClick={() => setIsMobileFilterOpen(false)}
              className="w-full min-h-[42px] rounded-lg bg-[#5B112B] hover:bg-[#380811] text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
            >
              Show {filteredProducts.length} {filteredProducts.length === 1 ? 'Result' : 'Results'}
            </button>
          </div>
        </aside>

        {/* Product Grid + Toolbar + Pagination / Load More */}
        <div className="lg:col-span-3 space-y-4">
          {/* Desktop Sort & Count Toolbar */}
          <div className="hidden lg:flex items-center justify-between bg-white px-5 py-3.5 rounded-xl border border-[#EBE4DD] shadow-2xs">
            <p className="text-xs text-neutral-600 font-medium">
              Complete Catalog:{' '}
              <strong className="text-neutral-900 font-mono tabular-nums">
                <AnimatedNumber value={visibleSlice.length} mode="live" />
              </strong>{' '}
              of{' '}
              <strong className="text-neutral-900 font-mono tabular-nums">
                <AnimatedNumber value={filteredProducts.length} mode="live" />
              </strong>{' '}
              {filteredProducts.length === 1 ? 'product' : 'products'} in{' '}
              <span className="text-[#7A1438] font-semibold">{pageTitle}</span>
            </p>

            <div className="flex items-center gap-2.5">
              <label htmlFor="desktop-sort" className="text-xs font-semibold text-neutral-600">
                Sort by:
              </label>
              <div className="relative">
                <select
                  id="desktop-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="appearance-none bg-[#FAF7F5] border border-[#E5D9CE] rounded-lg py-1.5 pl-3 pr-8 text-xs font-semibold text-neutral-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438] cursor-pointer"
                >
                  <option value="popular">Popularity</option>
                  <option value="newest">Newest Arrivals</option>
                  <option value="rating-desc">Customer Rating: High to Low</option>
                  <option value="discount-desc">Discount: High to Low</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="featured">Featured Curations</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-500 absolute right-2.5 top-2 pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'} found in {pageTitle}.
          </div>

          {/* Active Filter Chips */}
          <AnimatePresence initial={false}>
          {hasActiveFilters && (
            <motion.div
              key="active-filter-chips"
              initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: VYORA_EASE }}
              className="flex flex-wrap items-center gap-2"
            >
              {collectionFilter !== 'all' && (
                <button
                  onClick={() => setCollectionFilter('all')}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#4A0E17] text-white text-xs font-medium cursor-pointer"
                >
                  <span>Edit: {COLLECTION_PRESET_LABELS[collectionFilter]}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {((selectedSubCategory && !selectedSubCategory.startsWith('__')) || genderSubFilter) && (
                <button
                  onClick={() => {
                    if (selectedSubCategory?.startsWith('__')) {
                      setGenderSubFilter(null);
                    } else {
                      setSelectedSubCategory(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>Subcategory: {selectedSubCategory?.startsWith('__') ? genderSubFilter : selectedSubCategory}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {selectedBrands.map((b) => (
                <button
                  key={b}
                  onClick={() => toggleBrand(b)}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>Brand: {b}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
              {selectedColors.map((c) => (
                <button
                  key={c}
                  onClick={() => toggleColor(c)}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>Color: {c}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
              {selectedSizes.map((s) => (
                <button
                  key={s}
                  onClick={() => toggleSize(s)}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>Size: {s}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
              {selectedGender !== 'all' && (
                <button
                  onClick={() => setSelectedGender('all')}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>Audience: {selectedGender === 'kids' ? 'Kids & Baby' : selectedGender.charAt(0).toUpperCase() + selectedGender.slice(1)}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {priceRange !== 'all' && (
                <button
                  onClick={() => setPriceRange('all')}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>{PRICE_RANGE_LABELS[priceRange]}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {(customMinPrice.trim() !== '' || customMaxPrice.trim() !== '') && (
                <button
                  onClick={() => {
                    setCustomMinPrice('');
                    setCustomMaxPrice('');
                  }}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>
                    ₹{customMinPrice || '0'} – {customMaxPrice ? `₹${customMaxPrice}` : 'Any'}
                  </span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {minRating > 0 && (
                <button
                  onClick={() => setMinRating(0)}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>{minRating}★+</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {minDiscount > 0 && (
                <button
                  onClick={() => setMinDiscount(0)}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>{minDiscount}%+ Off</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {inStockOnly && (
                <button
                  onClick={() => setInStockOnly(false)}
                  className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-[#FAF2EB] border border-[#D8C2B0] text-xs font-medium text-[#4A0E17] cursor-pointer"
                >
                  <span>In Stock Only</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </motion.div>
          )}
          </AnimatePresence>

          {/* Product Cards Grid */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-[#EBE4DD] text-center space-y-4">
              <h3 className="font-serif text-xl font-bold text-neutral-800">
                No matching products in {pageTitle}
              </h3>
              <p className="text-xs sm:text-sm text-neutral-500 max-w-md mx-auto">
                Try clearing one of your selected brand, color, size, or price filters to view all items in this category.
              </p>
              <button
                onClick={resetFilters}
                className="py-2.5 px-6 text-xs font-semibold text-white bg-[#5B112B] rounded-full hover:bg-[#380811] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
              >
                View All Products in {activeMeta.shortLabel}
              </button>
            </div>
          ) : (
            <>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${selectedCategory}-${selectedSubCategory || ''}-${genderSubFilter || ''}-${collectionFilter}-${selectedGender}-${priceRange}-${customMinPrice}-${customMaxPrice}-${sortBy}-${minRating}-${minDiscount}-${inStockOnly ? 1 : 0}-${selectedBrands.join(',')}-${selectedColors.join(',')}-${selectedSizes.join(',')}`}
                  initial={prefersReducedMotion ? false : { opacity: 0.72, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0.72, y: -4 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: VYORA_EASE }}
                  className={`grid ${
                    visibleSlice.length === 1
                      ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl'
                      : visibleSlice.length === 2
                      ? 'grid-cols-2'
                      : visibleSlice.length === 3
                      ? 'grid-cols-2 md:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4'
                  } gap-3 sm:gap-3.5`}
                >
                  {visibleSlice.map((prod, idx) => (
                    <motion.div
                      key={prod.id}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 28, scale: 0.95 }}
                      whileInView={{ opacity: 1, y: 0, scale: 1 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{
                        duration: prefersReducedMotion ? 0.08 : 0.56,
                        delay: prefersReducedMotion ? 0 : Math.min(idx % 8, 6) * 0.055,
                        ease: VYORA_EASE
                      }}
                      className="h-full"
                    >
                      <ProductCard product={prod} compact />
                    </motion.div>
                  ))}
                </motion.div>
              </AnimatePresence>

              {/* Pagination & Load More Footer */}
              <div className="pt-6 border-t border-[#EAE0D6] flex flex-col items-center gap-4">
                <p className="text-xs text-neutral-500 font-mono tabular-nums">
                  Displaying {visibleSlice.length} of {filteredProducts.length} verified creations
                </p>

                {visibleCount < filteredProducts.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + pageSize)}
                    className="py-3 px-8 rounded-full bg-[#4A0E17] hover:bg-[#7A1438] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                  >
                    Load More Products ({filteredProducts.length - visibleCount} remaining)
                  </button>
                )}

                {totalPages > 1 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentExpandedPages <= 1}
                      onClick={() => setVisibleCount(Math.max(pageSize, (currentExpandedPages - 1) * pageSize))}
                      className="px-3 h-8 rounded-lg text-xs font-semibold border border-[#EBE4DD] bg-white text-[#4A0E17] hover:border-[#7A1438] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Prev
                    </button>
                    {Array.from({ length: totalPages }, (_, idx) => {
                      const pageNum = idx + 1;
                      const isLoaded = pageNum <= currentExpandedPages;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          aria-current={pageNum === currentExpandedPages ? 'page' : undefined}
                          aria-label={`Show up to page ${pageNum}`}
                          onClick={() => setVisibleCount(pageNum * pageSize)}
                          className={`w-8 h-8 rounded-lg text-xs font-mono font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                            pageNum === currentExpandedPages
                              ? 'bg-[#5B112B] text-white'
                              : isLoaded
                              ? 'bg-[#FAF2EB] text-[#4A0E17] border border-[#DFD2C5]'
                              : 'bg-white text-neutral-600 border border-[#EBE4DD] hover:border-[#7A1438]'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      disabled={currentExpandedPages >= totalPages}
                      onClick={() => setVisibleCount(Math.min(filteredProducts.length, (currentExpandedPages + 1) * pageSize))}
                      className="px-3 h-8 rounded-lg text-xs font-semibold border border-[#EBE4DD] bg-white text-[#4A0E17] hover:border-[#7A1438] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
