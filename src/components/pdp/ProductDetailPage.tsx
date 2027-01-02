import React, { useState, useEffect, useCallback } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ShoppingBag,
  Star,
  Truck,
  RotateCcw,
  ShieldCheck,
  Check,
  ArrowRight,
  Share2,
  Sparkles,
  Award,
  ChevronRight,
  Plus,
  Minus,
  HelpCircle,
  MapPin
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api } from '../../lib/api';
import { ProductCarousel } from '../common/ProductCarousel';
import { ProductImage, getVariantProductImage } from '../common/ProductImage';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import { ProductMedia3DViewer } from './ProductMedia3DViewer';
import {
  CinematicAmbientDivider,
  CinematicDepthReveal,
  CinematicLightTrail,
  CinematicParallaxSplit,
  CinematicReveal,
  CinematicScrollAperture,
  VYORA_EASE
} from '../common/CinematicMotion';
import { CinematicMaskLine } from '../common/CinematicTypography';
import { Review } from '../../types';
import { resolveCategoryMeta } from '../../data/categories';
import {
  SELECTABLE_INDIAN_LOCATIONS,
  LocationLookupResult,
  formatLocationLabel
} from '../../data/locations';

export const ProductDetailPage: React.FC = () => {
  const {
    products,
    isProductsLoading,
    categories,
    selectedProductId,
    addToCart,
    toggleWishlist,
    isInWishlist,
    setActivePage,
    openCategoryPage,
    checkLocationDelivery,
    selectLocationByQuery,
    selectedLocation,
    setSelectedLocation,
    toggleCompare,
    isInCompare,
    recentlyViewedIds,
    currentUser,
    setIsAuthModalOpen,
    setAuthReturnPage,
    addToast
  } = useStore();
  const prefersReducedMotion = useReducedMotion();

  const product = selectedProductId
    ? products.find((p) => p.id === selectedProductId)
    : products[0];

  const [selectedSize, setSelectedSize] = useState<string>(
    product?.sizes && product.sizes.length > 0 ? product.sizes[0] : ''
  );
  const [selectedColor, setSelectedColor] = useState<string>(
    product?.colors && product.colors.length > 0 ? product.colors[0].name : ''
  );
  const [activeImage, setActiveImage] = useState(
    product ? getVariantProductImage(product, product.colors?.[0]?.name) : ''
  );
  const [quantity, setQuantity] = useState(1);

  const [locationInput, setLocationInput] = useState<string>(() =>
    formatLocationLabel(selectedLocation)
  );
  const [deliveryResult, setDeliveryResult] = useState<LocationLookupResult>(() =>
    checkLocationDelivery(formatLocationLabel(selectedLocation))
  );

  // Sync location input & delivery estimate whenever global selectedLocation changes
  useEffect(() => {
    const label = formatLocationLabel(selectedLocation);
    setLocationInput(label);
    setDeliveryResult(checkLocationDelivery(label));
  }, [selectedLocation, checkLocationDelivery]);

  // Sync image, size, and color when product changes
  useEffect(() => {
    if (product) {
      const initialColor = product.colors && product.colors.length > 0 ? product.colors[0].name : '';
      setSelectedColor(initialColor);
      setActiveImage(getVariantProductImage(product, initialColor));
      setSelectedSize(product.sizes && product.sizes.length > 0 ? product.sizes[0] : '');
      setQuantity(1);
    }
  }, [product?.id, product?.primaryImage]);

  // Color change switches both main image and full multi-angle gallery
  const handleColorSelection = (colorName: string) => {
    setSelectedColor(colorName);
    const variantGallery = product?.colorGalleries?.[colorName];
    if (variantGallery && variantGallery.length > 0) {
      setActiveImage(variantGallery[0]);
    } else if (product) {
      setActiveImage(getVariantProductImage(product, colorName));
    }
  };

  // Reviews state (never fabricated; loaded strictly from catalog data & database API)
  const [reviewsList, setReviewsList] = useState<Review[]>(product?.reviews || []);
  const [isWriteReviewOpen, setIsWriteReviewOpen] = useState(false);
  const [newReviewAuthor, setNewReviewAuthor] = useState(currentUser?.name || '');
  const [newReviewCity, setNewReviewCity] = useState('Pune, Maharashtra, India');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewTitle, setNewReviewTitle] = useState('');
  const [newReviewText, setNewReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewsLoadError, setReviewsLoadError] = useState<string | null>(null);
  const [helpfulVotedIds, setHelpfulVotedIds] = useState<string[]>([]);

  const loadProductReviews = useCallback(() => {
    if (!product?.id) return () => {};
    let active = true;
    const baseReviews = product.reviews && product.reviews.length > 0 ? product.reviews : [];
    setReviewsList(baseReviews);
    setReviewsLoadError(null);
    api
      .productReviews(product.id)
      .then((res) => {
        if (!active) return;
        const dbReviews = res.reviews || [];
        const dbIds = new Set(dbReviews.map((item) => item.id));
        const merged = [...dbReviews, ...baseReviews.filter((item) => !dbIds.has(item.id))];
        setReviewsList(merged);
        setReviewsLoadError(null);
      })
      .catch((cause: Error) => {
        if (!active) return;
        // Keep bundled curated reviews when API fails, while exposing non-401 error
        if (cause.message !== 'Please sign in to continue') {
          console.warn('Could not load live product reviews:', cause);
          setReviewsLoadError(cause.message || 'Unable to load latest patron reviews. Showing curated reviews.');
        }
      });
    return () => {
      active = false;
    };
  }, [product?.id, product?.reviews]);

  useEffect(() => loadProductReviews(), [loadProductReviews]);

  useEffect(() => {
    if (isWriteReviewOpen && currentUser?.name) {
      setNewReviewAuthor((prev) => prev || currentUser.name);
    }
  }, [isWriteReviewOpen, currentUser?.name]);

  if (!product && selectedProductId && isProductsLoading) {
    return (
      <div className="min-h-[55vh] flex flex-col items-center justify-center gap-3 px-4 py-16 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#7A1438] border-t-transparent" />
        <p className="font-serif text-lg text-[#380811]">Loading creation details…</p>
        <p className="text-xs text-[#6B5A52]">Fetching live availability from the VYORA archive.</p>
      </div>
    );
  }

  if (!product) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#FFFFFF] p-7 sm:p-10 text-center shadow-[0_18px_40px_-24px_rgba(45,7,15,0.22)]">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#FAF7F5] text-[#4A0E17]">
            <ShoppingBag className="h-6 w-6 text-[#7A1438]" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7A1438] mb-2">
            VYORA Archive Notice
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#380811]">
            Product Not Found
          </h1>
          <p className="mt-3 text-sm text-[#5C493E] max-w-md mx-auto leading-relaxed">
            The creation you requested is unavailable or its link may be incorrect. Please browse our curated collections to continue exploring VYORA.
          </p>
          {selectedProductId && (
            <p className="mt-3 inline-block rounded-full border border-[#EBE4DD] bg-[#FAF7F5] px-3.5 py-1 text-[11px] font-mono text-[#6B5A52] break-all max-w-full">
              Reference: {selectedProductId}
            </p>
          )}
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openCategoryPage('all', null)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#4A0E17] hover:bg-[#380811] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <span>Browse Shop</span>
              <ArrowRight className="h-4 w-4 text-[#D4AF37]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePage('home');
                if (typeof window !== 'undefined' && window.location.pathname !== '/') {
                  window.history.pushState({}, '', '/');
                }
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-full border border-[#D4AF37]/60 bg-[#FAF7F5] hover:bg-[#F3ECE4] px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#380811] transition-colors cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      </section>
    );
  }

  const isWishlisted = isInWishlist(product.id);
  const isCompared = isInCompare(product.id);
  const maxAvailableQty = Math.max(0, product.stockQuantity || 0);
  const isOutOfStock = product.isActive === false || !product.inStock || maxAvailableQty <= 0;

  const rawGallery =
    selectedColor && product.colorGalleries?.[selectedColor]?.length
      ? product.colorGalleries[selectedColor]
      : [product.primaryImage, ...(product.images || [])];
  const dedupedGalleryImages = Array.from(new Set(rawGallery.filter(Boolean)));

  const handleLocationCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const res = selectLocationByQuery(locationInput);
    setDeliveryResult(res);
    if (res.serviceable && res.location) {
      addToast(
        `Delivering to ${formatLocationLabel(res.location)} by ${res.estimatedDateLabel}`
      );
    } else {
      addToast(res.message, 'warning');
    }
  };

  const handleQuickLocationSelect = (locId: string) => {
    const loc = SELECTABLE_INDIAN_LOCATIONS.find((l) => l.id === locId);
    if (!loc) return;
    setSelectedLocation(loc);
    const label = formatLocationLabel(loc);
    setLocationInput(label);
    const res = checkLocationDelivery(label);
    setDeliveryResult(res);
    addToast(`Delivery location updated to ${label}`);
  };

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    const safeQty = Math.min(Math.max(1, quantity), maxAvailableQty || 1);
    addToCart(product, safeQty, selectedSize, selectedColor);
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    if (!currentUser) {
      setAuthReturnPage('checkout');
      setIsAuthModalOpen(true);
      addToast('Sign in to add items and proceed to checkout', 'info');
      return;
    }
    const safeQty = Math.min(Math.max(1, quantity), maxAvailableQty || 1);
    addToCart(product, safeQty, selectedSize, selectedColor);
    setActivePage('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleShareProduct = () => {
    const shareText = `${product.name} (${product.id}) — ₹${product.discountPrice.toLocaleString('en-IN')} on VYORA`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    addToast('Product link & details copied to clipboard!');
  };

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || submittingReview) return;
    if (!newReviewAuthor.trim() || newReviewText.trim().length < 10) {
      setReviewError('Please enter your name and at least 10 characters in your review.');
      return;
    }
    setReviewError('');
    setSubmittingReview(true);
    try {
      const response = await api.createProductReview({
        productId: product.id,
        userName: newReviewAuthor.trim(),
        userCity: newReviewCity.trim() || 'Pune, Maharashtra, India',
        rating: newReviewRating,
        title: newReviewTitle.trim() || 'Patron Experience',
        comment: newReviewText.trim()
      });
      if (response.review.status === 'approved') {
        setReviewsList((prev) => [response.review, ...prev.filter((r) => r.id !== response.review.id)]);
      }
      setIsWriteReviewOpen(false);
      setNewReviewTitle('');
      setNewReviewText('');
      addToast(response.moderationMessage || 'Thank you! Your review has been received.');
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : 'Could not submit your review. Please try again.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleMarkHelpful = async (reviewId: string) => {
    if (helpfulVotedIds.includes(reviewId)) {
      addToast('You have already marked this review as helpful.');
      return;
    }
    setHelpfulVotedIds((prev) => [...prev, reviewId]);
    if (reviewId.startsWith('r-seed-') || reviewId.startsWith('rev-seed')) {
      setReviewsList((prev) =>
        prev.map((item) =>
          item.id === reviewId ? { ...item, helpfulCount: item.helpfulCount + 1 } : item
        )
      );
      addToast('Thank you for your feedback!');
      return;
    }
    try {
      const res = await api.markReviewHelpful(reviewId);
      setReviewsList((prev) =>
        prev.map((item) =>
          item.id === reviewId ? { ...item, helpfulCount: res.helpfulCount } : item
        )
      );
      addToast('Thank you for your feedback!');
    } catch {
      setReviewsList((prev) =>
        prev.map((item) =>
          item.id === reviewId ? { ...item, helpfulCount: item.helpfulCount + 1 } : item
        )
      );
      addToast('Thank you for your feedback!');
    }
  };

  // Frequently Bought Together Items
  const bundleItems = products.filter((p) =>
    (product.frequentlyBoughtTogetherIds || []).includes(p.id)
  );
  const bundleTotal =
    product.discountPrice + bundleItems.reduce((acc, b) => acc + b.discountPrice, 0);
  const bundleSavings = 300;
  const bundlePayable = Math.max(0, bundleTotal - bundleSavings);

  const handleAddBundleToBag = () => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      addToast('Sign in to add items to your shopping bag', 'info');
      return;
    }
    addToCart(product, 1, selectedSize, selectedColor);
    bundleItems.forEach((it) => addToCart(it, 1));
    addToast('Complete ensemble bundle added to bag with ₹300 bonus savings!');
  };

  // Strictly same-category related products (multi-slide carousel) & recently viewed
  const relatedProducts = products.filter(
    (p) => p.category === product.category && p.id !== product.id
  );

  const recentlyViewedProducts = products.filter(
    (p) => recentlyViewedIds.includes(p.id) && p.id !== product.id
  );

  const catShortLabel = resolveCategoryMeta(product.category, categories).shortLabel;

  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[380px] sm:h-[440px] overflow-hidden vyora-bg-cream border-b border-[#E8D9C8]/70"
      >
        <CinematicAtmosphere preset="grid-minimal" />
      </div>
      <div className="relative z-10 max-w-7xl mx-auto pl-4 sm:pl-6 lg:pl-8 pr-4 sm:max-md:pr-6 md:max-[1400px]:pr-14 min-[1400px]:pr-8 pt-4 pb-24 md:pb-8">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mb-3.5 font-medium">
        <button onClick={() => setActivePage('home')} className="hover:text-neutral-900 cursor-pointer">
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
        <button
          onClick={() => openCategoryPage(product.category, null)}
          className="hover:text-[#7A1438] cursor-pointer"
        >
          {catShortLabel}
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
        <span className="text-neutral-800 truncate max-w-xs">{product.name}</span>
      </nav>

      {/* Main PDP Grid: Gallery Left, Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
        {/* Left Column: Gallery & Interactive Inspection (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <ProductMedia3DViewer
            productName={product.name}
            brand={product.brand}
            category={product.category}
            badge={product.badge}
            selectedColor={selectedColor}
            galleryImages={dedupedGalleryImages}
            activeImage={activeImage || getVariantProductImage(product, selectedColor)}
            onSelectImage={(img) => setActiveImage(img)}
            model3dUrl={product.model3dUrl}
            isWishlisted={isWishlisted}
            isCompared={isCompared}
            onToggleWishlist={() => toggleWishlist(product.id)}
            onToggleCompare={() => toggleCompare(product.id)}
          />

          {/* Artisan & Heritage Story Module */}
          <CinematicDepthReveal tiltAxis="x" delay={0.08}>
            <div className="bg-[#FFFDFB] p-5 sm:p-6 rounded-2xl border border-[#E5D9CE] shadow-2xs space-y-3 mt-5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[#7A1438]">
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Artisan Provenance</span>
                </span>
                <span className="font-mono text-[11px] text-neutral-500">ID: {product.id}</span>
              </div>
            <h4 className="font-serif text-base font-bold text-neutral-900">
              Direct from {product.artisanOrigin || 'Master Guild Artisans of India'}
            </h4>
            <CinematicMaskLine delay={0.08} direction="up">
              <p className="text-xs text-neutral-600 leading-relaxed font-light">
                {product.tagline || `Handcrafted under verified atelier provenance — explore the complete story in the Atelier Dossier below.`}
              </p>
            </CinematicMaskLine>
            {product.fabricDetails && (
              <div className="pt-2 text-xs text-neutral-700">
                <strong className="text-neutral-900">Craft Composition:</strong>{' '}
                {product.fabricDetails}
              </div>
            )}
            </div>
          </CinematicDepthReveal>
        </div>

        {/* Right Column: Contiguous Purchase Module (5 cols sticky) */}
        <div className="lg:col-span-5 lg:sticky lg:top-32 space-y-4 sm:space-y-5">
          {/* Header & Title */}
          <CinematicReveal immediate variant="fade-up" duration={0.42} className="space-y-2 pb-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-widest text-[#8C7A70] font-semibold">
                {product.brand} · {product.subCategory}
              </span>
              <button
                type="button"
                onClick={handleShareProduct}
                title="Share creation details"
                className="flex items-center gap-1 py-1 px-2.5 text-[11px] font-semibold text-[#5B112B] bg-[#FAF2EB] hover:bg-[#F3ECE7] rounded border border-[#E5D9CE] transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#7A1438]" />
                <span>Share</span>
              </button>
            </div>

            <CinematicMaskLine immediate key={product.id} delay={0.04} direction="up">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-neutral-900 leading-tight">
                {product.name}
              </h1>
            </CinematicMaskLine>
            <CinematicMaskLine immediate key={`${product.id}-tag`} delay={0.12} direction="up">
              <p className="text-xs text-neutral-500">{product.tagline}</p>
            </CinematicMaskLine>
            <CinematicLightTrail className="pt-2" />

            {/* Rating Stars & Count */}
            {product.rating > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-xs">
                <div className="flex items-center gap-1 bg-[#F5EFEA] px-2.5 py-1 rounded text-neutral-800 font-semibold">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>{product.rating}</span>
                </div>
                <span className="text-neutral-500">
                  <AnimatedNumber value={product.reviewCount} /> Verified {product.reviewCount === 1 ? 'Rating' : 'Ratings'}
                  {reviewsList.length > 0 && (
                    <>
                      {' · '}
                      <AnimatedNumber value={reviewsList.length} mode="live" /> Written{' '}
                      {reviewsList.length === 1 ? 'Review' : 'Reviews'}
                    </>
                  )}
                </span>
              </div>
            )}
          </CinematicReveal>

          {/* Pricing Module with Tabular Numerals */}
          <div className="space-y-1">
            <div className="flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-3xl font-bold text-[#4A0E17]">
                ₹{product.discountPrice.toLocaleString('en-IN')}
              </span>
              {product.originalPrice > product.discountPrice && (
                <>
                  <span className="text-base text-neutral-400 line-through">
                    ₹{product.originalPrice.toLocaleString('en-IN')}
                  </span>
                  <span className="text-sm font-semibold text-emerald-700 font-sans">
                    Save {product.discountPercent}% (₹
                    {(product.originalPrice - product.discountPrice).toLocaleString('en-IN')})
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px] text-neutral-400">
              Inclusive of all taxes · Complimentary delivery on orders over ₹999
            </p>
          </div>

          {/* Color Selection with Live Image Switching */}
          {product.colors && product.colors.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-neutral-800">Select Color / Finish:</span>
                <span className="text-[#7A1438] font-bold">{selectedColor}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {product.colors.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    aria-pressed={selectedColor === c.name}
                    onClick={() => handleColorSelection(c.name)}
                    className={`flex items-center gap-2 min-h-[40px] py-1.5 px-3 rounded-md text-xs border transition-[border-color,background-color,color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                      selectedColor === c.name
                        ? 'border-[#7A1438] bg-rose-50/70 font-semibold text-[#4A0E17] shadow-xs ring-1 ring-[#7A1438]'
                        : 'border-[#EBE4DD] bg-white text-neutral-700 hover:border-neutral-400'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Size Selection */}
          {product.sizes && product.sizes.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-neutral-800">Select Size:</span>
                <span className="text-emerald-700 font-medium">True to Indian Fit</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={selectedSize === s}
                    onClick={() => setSelectedSize(s)}
                    className={`min-h-[40px] py-2 px-3.5 text-xs font-semibold rounded-md border transition-[border-color,background-color,color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                      selectedSize === s
                        ? 'bg-[#5B112B] text-white border-[#5B112B] shadow-xs'
                        : 'bg-white text-neutral-800 border-[#EBE4DD] hover:border-neutral-400'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Stock & Quantity Selection */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs">
              {isOutOfStock ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded">
                  Currently Out of Stock
                </span>
              ) : product.stockQuantity < 15 ? (
                <span className="text-[11px] text-amber-700 font-medium">
                  Only {product.stockQuantity} handcrafted units remaining in this allocation
                </span>
              ) : (
                <span className="text-[11px] text-emerald-700 font-medium">
                  In Stock · Ready for Insured Dispatch
                </span>
              )}
            </div>

            {!isOutOfStock && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-neutral-700">Qty:</span>
                <div className="inline-flex items-center border border-[#EBE4DD] rounded-md bg-white">
                  <button
                    type="button"
                    disabled={quantity <= 1}
                    aria-label="Decrease product quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-1.5 text-neutral-700 hover:text-[#5B112B] hover:bg-[#FAF7F5] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center text-xs font-mono font-bold text-neutral-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= Math.max(1, maxAvailableQty)}
                    aria-label="Increase product quantity"
                    onClick={() =>
                      setQuantity((q) => Math.min(Math.max(1, maxAvailableQty), q + 1))
                    }
                    className="p-1.5 text-neutral-700 hover:text-[#5B112B] hover:bg-[#FAF7F5] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Primary Action Buttons: Add to Bag + Buy Now */}
          <div className="space-y-2.5 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAddToCart}
                className="vyora-btn-press h-12 px-4 typo-btn text-neutral-900 bg-white hover:bg-[#F3ECE7] border-2 border-[#5B112B] rounded-md flex items-center justify-center gap-2 shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4 text-[#5B112B]" />
                <span>{isOutOfStock ? 'Out of Stock' : 'Add to Bag'}</span>
              </button>
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleBuyNow}
                className="vyora-btn-press h-12 px-4 typo-btn text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <span>{isOutOfStock ? 'Unavailable' : 'Express Buy Now'}</span>
                {!isOutOfStock && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Delivery Location & Availability (Default: Pune, Maharashtra, India) */}
          <div className="bg-[#FAF7F5] p-4 rounded-xl border border-[#EBE4DD] space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-neutral-800">
              <span className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#7A1438]" />
                <span>Delivery Location & Availability</span>
              </span>
              <span className="text-[#7A1438]">
                {formatLocationLabel(selectedLocation)}
              </span>
            </div>

            {/* Quick Location Dropdown */}
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedLocation.id}
                onChange={(e) => handleQuickLocationSelect(e.target.value)}
                aria-label="Choose delivery location"
                className="flex-1 text-xs py-2 px-3 bg-white border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438] font-medium text-neutral-900 cursor-pointer"
              >
                {SELECTABLE_INDIAN_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {formatLocationLabel(loc)}
                    {loc.isPune ? ' (Default)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Check by City Name Input */}
            <form onSubmit={handleLocationCheck} className="flex gap-2">
              <input
                type="text"
                aria-label="Enter delivery city or location"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="Pune, Maharashtra, India"
                className="flex-1 min-h-[38px] text-xs py-1.5 px-3 bg-white border border-[#EBE4DD] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438]"
              />
              <button
                type="submit"
                className="min-h-[38px] py-1.5 px-3.5 text-xs font-semibold text-white bg-[#5B112B] hover:bg-[#380811] rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
              >
                Check
              </button>
            </form>

            {deliveryResult && (
              <div className="text-xs pt-0.5">
                {deliveryResult.serviceable ? (
                  <div className="space-y-0.5 text-neutral-700">
                    <p className="text-emerald-800 font-semibold flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Estimated Delivery by {deliveryResult.estimatedDateLabel} (
                        {deliveryResult.days}{' '}
                        {deliveryResult.days === 1 ? 'Day' : 'Days'}) to{' '}
                        {deliveryResult.location
                          ? formatLocationLabel(deliveryResult.location)
                          : formatLocationLabel(selectedLocation)}
                      </span>
                    </p>
                    <p className="text-neutral-500 text-[11px]">
                      {deliveryResult.codAvailable ? 'Cash on Delivery Available · ' : ''}
                      Insured Dispatch · 7-Day Doorstep Return
                    </p>
                  </div>
                ) : (
                  <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2 text-[11px]">
                    {deliveryResult.message}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Trust Guarantees */}
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#EBE4DD] text-[11px] text-neutral-600">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Silk Mark & BIS Hallmarked</span>
            </div>
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#7A1438] shrink-0" />
              <span>7-Day Return Policy</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Fair Wage Certified</span>
            </div>
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#7A1438] shrink-0" />
              <span>Insured Air Shipping</span>
            </div>
          </div>
        </div>
      </div>

      {/* Frequently Bought Together Bundle Section */}
      {bundleItems.length > 0 && (
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: VYORA_EASE }}
          className="mt-6 p-5 bg-[#FFFDFB] rounded-2xl border border-[#E5D9CE] shadow-xs"
        >
          <div className="flex items-center gap-2 typo-eyebrow text-[#7A1438] mb-1">
            <Sparkles className="w-4 h-4" />
            <span>Complete The Ensemble</span>
          </div>
          <h3 className="font-serif text-xl font-bold text-neutral-900 mb-4">
            Frequently Bought Together (Save Extra ₹{bundleSavings})
          </h3>

          <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4">
              <div className="w-28 text-center text-xs">
                <ProductImage
                  src={getVariantProductImage(product, selectedColor)}
                  alt={product.name}
                  category={product.category}
                  compact
                  className="w-24 h-28 object-contain object-center p-1 bg-[#FCFBF9] rounded-lg border border-[#EBE4DD] mx-auto mb-1.5"
                />
                <p className="font-semibold line-clamp-1 text-neutral-900">{product.name}</p>
                <p className="font-mono font-bold text-[#4A0E17]">
                  ₹{product.discountPrice.toLocaleString('en-IN')}
                </p>
              </div>

              {bundleItems.map((bItem) => (
                <React.Fragment key={bItem.id}>
                  <Plus className="w-5 h-5 text-neutral-400" />
                  <div className="w-28 text-center text-xs">
                    <ProductImage
                      src={bItem.primaryImage}
                      alt={bItem.name}
                      category={bItem.category}
                      compact
                      className="w-24 h-28 object-contain object-center p-1 bg-[#FCFBF9] rounded-lg border border-[#EBE4DD] mx-auto mb-1.5"
                    />
                    <p className="font-semibold line-clamp-1 text-neutral-900">{bItem.name}</p>
                    <p className="font-mono font-bold text-[#4A0E17]">
                      ₹{bItem.discountPrice.toLocaleString('en-IN')}
                    </p>
                  </div>
                </React.Fragment>
              ))}
            </div>

            <div className="w-full sm:w-auto bg-[#FAF7F5] p-5 rounded-xl border border-[#EBE4DD] text-center lg:text-right space-y-2 shrink-0">
              <div className="text-xs text-neutral-500">
                Total Combined Price:{' '}
                <span className="line-through font-mono">
                  ₹{bundleTotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="text-xl font-bold font-mono text-[#4A0E17]">
                Bundle Price: ₹{bundlePayable.toLocaleString('en-IN')}
              </div>
              <button
                onClick={handleAddBundleToBag}
                className="vyora-btn-press py-2.5 px-6 bg-[#5B112B] hover:bg-[#430C1F] text-white typo-btn-sm rounded-md shadow-xs flex items-center justify-center gap-1.5 mx-auto lg:ml-auto cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Add All {bundleItems.length + 1} to Bag</span>
              </button>
            </div>
          </div>
        </motion.section>
      )}

      {/* Atelier Provenance & Craft Story Editorial Split */}
      <section className="mt-6 pt-5 space-y-5">
        <CinematicAmbientDivider />
        <CinematicParallaxSplit
          mediaOffset={42}
          contentOffset={-28}
          media={
            <CinematicScrollAperture direction="center" zoomFrom={1} shiftY={0} shiftX={0} className="rounded-2xl aspect-[3/4] sm:aspect-[4/5] max-h-[560px] bg-[#FCFBF9] border border-[#E6DAD0] shadow-md">
              <ProductImage
                src={product.secondaryImage || product.primaryImage}
                alt={`${product.name} — craft detail`}
                category={product.category}
                label={product.brand}
                className="w-full h-full object-contain object-center p-4 sm:p-5 bg-[#FCFBF9]"
              />
              <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#D4AF37]/30" />
            </CinematicScrollAperture>
          }
          content={
            <div className="space-y-4">
              <p className="typo-eyebrow text-[#7A1438]">
                Atelier Dossier · {product.brand}
              </p>
              <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11] leading-snug">
                {product.tagline || `The Story Behind ${product.name}`}
              </h3>
              <p className="text-sm text-neutral-600 leading-relaxed font-light">
                {product.description}
              </p>
              <div className="pt-3 border-t border-[#E6DAD0] grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="block text-[10px] uppercase tracking-[0.18em] text-[#8C7567]">Department</span>
                  <span className="font-semibold text-neutral-900 mt-0.5 block">{catShortLabel}</span>
                </div>
                {product.subCategory && (
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-[#8C7567]">Collection</span>
                    <span className="font-semibold text-neutral-900 mt-0.5 block">{product.subCategory}</span>
                  </div>
                )}
                {product.artisanOrigin && (
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-[#8C7567]">Provenance</span>
                    <span className="font-semibold text-neutral-900 mt-0.5 block">{product.artisanOrigin}</span>
                  </div>
                )}
                {product.rating > 0 && (
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-[#8C7567]">Patron Score</span>
                    <span className="font-mono tabular-nums font-semibold text-[#4A0E17] mt-0.5 block">
                      {product.rating} ★ ({product.reviewCount})
                    </span>
                  </div>
                )}
              </div>
            </div>
          }
        />
      </section>

      {/* Product Highlights & Specifications */}
      <div className="mt-6 pt-5 border-t border-[#EBE4DD] space-y-5">
        <CinematicReveal>
        <div>
          <h3 className="font-serif text-2xl font-bold text-neutral-900 mb-4">
            Highlights & Craft Specifications
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-6 rounded-xl border border-[#EBE4DD]">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7A1438] mb-3">
                Key Details & Dimensions
              </h4>
              <ul className="space-y-2 text-xs text-neutral-700">
                {product.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-[#D4AF37] font-bold">✓</span>
                    <span>{h}</span>
                  </li>
                ))}
                {product.dimensions && (
                  <li className="flex items-start gap-2 pt-1">
                    <strong className="text-neutral-900 font-sans">Dimensions:</strong>
                    <span>{product.dimensions}</span>
                  </li>
                )}
                {product.weight && (
                  <li className="flex items-start gap-2">
                    <strong className="text-neutral-900 font-sans">Net Weight:</strong>
                    <span>{product.weight}</span>
                  </li>
                )}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7A1438] mb-3">
                Preservation & Care
              </h4>
              <ul className="space-y-2 text-xs text-neutral-700">
                {(
                  product.careInstructions || [
                    'Store wrapped in pure cotton muslin',
                    'Keep away from moisture',
                    'Follow artisan care label'
                  ]
                ).map((c, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-neutral-400">·</span>
                    <span>{c}</span>
                  </li>
                ))}
                {product.warranty && (
                  <li className="pt-2">
                    <strong className="text-neutral-900">Warranty:</strong> {product.warranty}
                  </li>
                )}
                {product.returnPolicy && (
                  <li>
                    <strong className="text-neutral-900">Return Policy:</strong>{' '}
                    {product.returnPolicy}
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
        </CinematicReveal>

        {/* Product Q&A Module */}
        {product.qaList && product.qaList.length > 0 && (
          <div className="bg-white p-6 rounded-xl border border-[#EBE4DD] space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#7A1438]">
              <HelpCircle className="w-4 h-4" />
              <span>Questions & Answers</span>
            </div>
            <h4 className="font-serif text-lg font-bold text-neutral-900">
              Patron Inquiries about this Creation
            </h4>
            <div className="space-y-3 divide-y divide-[#F3ECE7]">
              {product.qaList.map((qa, idx) => (
                <motion.div
                  key={qa.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{
                    duration: prefersReducedMotion ? 0.1 : 0.34,
                    delay: prefersReducedMotion ? 0 : Math.min(idx, 5) * 0.04,
                    ease: VYORA_EASE
                  }}
                  className="pt-3 first:pt-0 space-y-1 text-xs"
                >
                  <p className="font-bold text-neutral-900 flex items-start gap-2">
                    <span className="text-[#7A1438] font-mono">Q:</span>
                    <span>{qa.question}</span>
                  </p>
                  <p className="text-neutral-600 pl-4 leading-relaxed font-light">
                    <span className="font-semibold text-neutral-800">Answer:</span> {qa.answer}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        <CinematicAmbientDivider />

        {/* Customer Reviews & Ratings Module */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-serif text-xl font-bold text-neutral-900">
                Patron Reviews ({reviewsList.length})
              </h3>
              <p className="text-xs text-neutral-500">Verified experiences from real collectors</p>
            </div>
            <button
              onClick={() => {
                if (!currentUser) {
                  setIsAuthModalOpen(true);
                  addToast('Sign in to write a review', 'info');
                  return;
                }
                setReviewError('');
                setIsWriteReviewOpen(true);
              }}
              className="py-2 px-4 text-xs font-semibold text-[#5B112B] bg-[#F3ECE7] hover:bg-[#5B112B] hover:text-white rounded-md transition-colors cursor-pointer"
            >
              Write a Review
            </button>
          </div>

          {isWriteReviewOpen && (
            <div className="mb-6 p-6 bg-white rounded-xl border border-[#EBE4DD] space-y-4 shadow-sm">
              <h4 className="font-serif text-base font-bold text-[#4A0E17]">
                Share Your Experience with {product.name}
              </h4>
              <form onSubmit={(e) => void handleAddReview(e)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newReviewAuthor}
                      onChange={(e) => setNewReviewAuthor(e.target.value)}
                      placeholder="e.g. Shalini Roy"
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Your Location
                    </label>
                    <input
                      type="text"
                      value={newReviewCity}
                      onChange={(e) => setNewReviewCity(e.target.value)}
                      placeholder="Pune, Maharashtra, India"
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Rating
                    </label>
                    <select
                      value={newReviewRating}
                      onChange={(e) => setNewReviewRating(Number(e.target.value))}
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                    >
                      <option value={5}>5 Stars - Exquisite / Masterpiece</option>
                      <option value={4}>4 Stars - High Quality</option>
                      <option value={3}>3 Stars - Good</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Review Title
                    </label>
                    <input
                      type="text"
                      value={newReviewTitle}
                      onChange={(e) => setNewReviewTitle(e.target.value)}
                      placeholder="e.g. Stunning craftsmanship"
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Your Review
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={newReviewText}
                    onChange={(e) => setNewReviewText(e.target.value)}
                    placeholder="Describe the craftsmanship, finish, and packaging..."
                    className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                  />
                </div>

                {reviewError && (
                  <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {reviewError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => setIsWriteReviewOpen(false)}
                    className="py-2 px-4 text-xs text-neutral-600 hover:text-neutral-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="py-2 px-5 text-xs font-semibold text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submittingReview ? 'Submitting…' : 'Publish Review'}
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="space-y-4">
            {reviewsLoadError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-[#4A0E17]"
              >
                <span>{reviewsLoadError}</span>
                <button
                  type="button"
                  onClick={() => loadProductReviews()}
                  className="rounded-md border border-[#4A0E17]/20 bg-white px-3 py-1 text-[11px] font-semibold text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}
            {reviewsList.length === 0 && !reviewsLoadError && (
              <div className="p-6 bg-[#FAF7F5] rounded-xl border border-[#EBE4DD] text-center space-y-1.5">
                <p className="font-serif text-sm font-bold text-[#4A0E17]">
                  No written patron reviews yet for this creation
                </p>
                <p className="text-xs text-neutral-500">
                  Be the first verified collector to share your experience using “Write a Review” above.
                </p>
              </div>
            )}
            {reviewsList.map((rev, idx) => (
              <motion.div
                key={rev.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{
                  duration: prefersReducedMotion ? 0.1 : 0.36,
                  delay: prefersReducedMotion ? 0 : Math.min(idx % 4, 3) * 0.045,
                  ease: VYORA_EASE
                }}
                className="p-5 bg-white rounded-xl border border-[#EBE4DD] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex">
                      {[...Array(rev.rating)].map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      ))}
                    </div>
                    <span className="text-xs font-bold text-neutral-900">{rev.title}</span>
                  </div>
                  <span className="text-[11px] text-neutral-400 font-mono">{rev.date}</span>
                </div>

                <p className="text-xs text-neutral-700 leading-relaxed font-light">{rev.comment}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F3ECE7] text-[11px] text-neutral-500">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-neutral-900">{rev.userName}</span>
                    <span>·</span>
                    <span>{rev.userCity}</span>
                    {rev.verifiedPurchase && (
                      <>
                        <span>·</span>
                        <span className="text-emerald-700 font-medium flex items-center gap-0.5">
                          <Check className="w-3 h-3" /> Verified Buyer
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleMarkHelpful(rev.id)}
                    className={`text-[11px] cursor-pointer transition-colors ${
                      helpfulVotedIds.includes(rev.id)
                        ? 'font-semibold text-[#5B112B]'
                        : 'hover:text-neutral-900'
                    }`}
                  >
                    Helpful ({rev.helpfulCount})
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Similar / Related Category Carousel (Multi-Slide) */}
        {relatedProducts.length > 0 && (
          <CinematicReveal className="pt-4 space-y-6">
            <CinematicAmbientDivider />
            <ProductCarousel
              eyebrow={`More in ${catShortLabel}`}
              title={`Recommended ${catShortLabel} Creations`}
              subtitle={`Explore more handpicked creations exclusively from our ${catShortLabel} collection.`}
              products={relatedProducts}
              onViewAll={() => openCategoryPage(product.category, null)}
              viewAllLabel={`View All ${catShortLabel}`}
              compactHeader
              density="dense"
              bgVariant="ivory"
            />
          </CinematicReveal>
        )}

        {/* Recently Viewed Carousel */}
        {recentlyViewedProducts.length > 0 && (
          <CinematicReveal className="pt-4 space-y-6">
            <CinematicAmbientDivider />
            <ProductCarousel
              eyebrow="Your Journey"
              title="Recently Viewed Masterpieces"
              products={recentlyViewedProducts}
              compactHeader
              density="dense"
              bgVariant="card"
            />
          </CinematicReveal>
        )}
      </div>

      {/* Compact Sticky Mobile Purchase Bar */}
      <div className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5D9CE] px-2.5 sm:px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(34,5,11,0.08)]">
        <div className="flex items-center justify-between gap-2 max-w-lg mx-auto">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-[15px] sm:text-base font-bold text-[#4A0E17] whitespace-nowrap">
                ₹{product.discountPrice.toLocaleString('en-IN')}
              </span>
              {product.originalPrice > product.discountPrice && (
                <span className="text-[10px] sm:text-[11px] text-neutral-400 line-through whitespace-nowrap">
                  ₹{product.originalPrice.toLocaleString('en-IN')}
                </span>
              )}
            </div>
            <p className="text-[10px] text-neutral-500 truncate">
              {selectedColor || product.brand}
              {selectedSize ? ` · Size ${selectedSize}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleAddToCart}
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-[#4A0E17] bg-white border border-[#5B112B] rounded-md whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer disabled:opacity-50"
            >
              {isOutOfStock ? 'Sold Out' : 'Add to Bag'}
            </button>
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleBuyNow}
              className="min-h-[40px] px-3 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-white bg-[#5B112B] rounded-md whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer disabled:opacity-50"
            >
              Buy Now
            </button>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
