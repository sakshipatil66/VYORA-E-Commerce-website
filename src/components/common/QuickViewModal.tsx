import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X, Star, ShoppingBag, ArrowRight, ShieldCheck, Minus, Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductImage, getVariantProductImage } from './ProductImage';
import { VYORA_EASE } from './CinematicMotion';
import { CinematicMaskLine } from './CinematicTypography';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';

export const QuickViewModal: React.FC = () => {
  const {
    quickViewProduct,
    setQuickViewProduct,
    addToCart,
    openProductDetail
  } = useStore();

  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [activeImg, setActiveImg] = useState<string>('');
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [quantity, setQuantity] = useState(1);
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (quickViewProduct) {
      const initialColor =
        quickViewProduct.colors && quickViewProduct.colors.length > 0
          ? quickViewProduct.colors[0].name
          : '';
      const initialSize =
        quickViewProduct.sizes && quickViewProduct.sizes.length > 0
          ? quickViewProduct.sizes[0]
          : '';
      setSelectedColor(initialColor);
      setSelectedSize(initialSize);
      setActiveImg(getVariantProductImage(quickViewProduct, initialColor));
      setQuantity(1);
    }
  }, [quickViewProduct?.id]);

  useAccessibleDialog({
    isOpen: Boolean(quickViewProduct),
    containerRef: dialogRef,
    onClose: () => setQuickViewProduct(null)
  });

  const currentSize = quickViewProduct
    ? selectedSize ||
      (quickViewProduct.sizes && quickViewProduct.sizes.length > 0 ? quickViewProduct.sizes[0] : '')
    : '';
  const currentColor = quickViewProduct
    ? selectedColor ||
      (quickViewProduct.colors && quickViewProduct.colors.length > 0
        ? quickViewProduct.colors[0].name
        : '')
    : '';
  const rawGallery = quickViewProduct
    ? currentColor && quickViewProduct.colorGalleries?.[currentColor]?.length
      ? quickViewProduct.colorGalleries[currentColor]
      : [quickViewProduct.primaryImage, ...(quickViewProduct.images || [])]
    : [];
  const galleryImages = Array.from(new Set(rawGallery.filter(Boolean)));
  const currentImg = quickViewProduct
    ? activeImg || getVariantProductImage(quickViewProduct, currentColor)
    : '';
  const maxStock = quickViewProduct ? Math.max(0, quickViewProduct.stockQuantity || 0) : 0;
  const isOutOfStock = quickViewProduct
    ? quickViewProduct.isActive === false || !quickViewProduct.inStock || maxStock <= 0
    : true;

  const activeGalleryIndex = Math.max(0, galleryImages.indexOf(currentImg));

  const stepGallery = (delta: 1 | -1) => {
    if (galleryImages.length <= 1) return;
    setSlideDir(delta);
    const nextIdx = (activeGalleryIndex + delta + galleryImages.length) % galleryImages.length;
    setActiveImg(galleryImages[nextIdx]);
  };

  const selectGalleryImage = (img: string, targetIdx: number) => {
    setSlideDir(targetIdx >= activeGalleryIndex ? 1 : -1);
    setActiveImg(img);
  };

  const handleColorChange = (name: string) => {
    if (!quickViewProduct) return;
    setSlideDir(1);
    setSelectedColor(name);
    const variantGallery = quickViewProduct.colorGalleries?.[name];
    if (variantGallery && variantGallery.length > 0) {
      setActiveImg(variantGallery[0]);
    } else {
      setActiveImg(getVariantProductImage(quickViewProduct, name));
    }
  };

  const handleAddToCart = () => {
    if (!quickViewProduct || isOutOfStock) return;
    const safeQty = Math.min(Math.max(1, quantity), maxStock || 1);
    addToCart(quickViewProduct, safeQty, currentSize, currentColor);
    setQuickViewProduct(null);
  };

  const handleGoToPDP = () => {
    if (!quickViewProduct) return;
    const prodId = quickViewProduct.id;
    setQuickViewProduct(null);
    openProductDetail(prodId);
  };

  return (
    <AnimatePresence>
      {quickViewProduct && (
        <motion.div
          ref={dialogRef}
          tabIndex={-1}
          key="vyora-quick-view-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Quick view: ${quickViewProduct.name}`}
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.22, ease: VYORA_EASE }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickViewProduct(null);
          }}
          onKeyDown={(e) => {
            if (galleryImages.length <= 1) return;
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              stepGallery(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              stepGallery(-1);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs focus:outline-none"
        >
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 22, scale: 0.955, clipPath: 'inset(4% 2% 4% 2% round 16px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, clipPath: 'inset(0% 0% 0% 0% round 16px)' }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.97, clipPath: 'inset(2% 1% 2% 1% round 16px)' }}
            transition={{ duration: reduceMotion ? 0 : 0.36, ease: VYORA_EASE }}
            className="relative w-full max-w-3xl bg-white rounded-2xl border border-[#D4AF37]/35 overflow-y-auto overflow-x-hidden md:overflow-hidden shadow-[0_28px_80px_rgba(24,4,9,0.38)] flex flex-col md:flex-row max-h-[90dvh]"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-[#C9A24B]/80" />
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setQuickViewProduct(null)}
              aria-label="Close quick view"
              className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-white/85 hover:bg-white text-neutral-600 hover:text-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Gallery Preview Left (5 cols) */}
            <div className="md:w-1/2 bg-[#FAF7F5] p-4 sm:p-6 flex flex-col justify-between gap-3">
              <div className="rounded-xl border border-[#EBE4DD] bg-[#FCFBF9] overflow-hidden flex flex-col">
                {(quickViewProduct.badge || galleryImages.length > 1) && (
                  <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5 bg-[#FCFBF9]">
                    <div>
                      {quickViewProduct.badge && (
                        <span className="inline-block bg-[#5B112B] text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-2xs">
                          {quickViewProduct.badge}
                        </span>
                      )}
                    </div>
                    {galleryImages.length > 1 && (
                      <span className="bg-[#24050B]/88 text-[#F3D77D] border border-[#D4AF37]/35 font-mono tabular-nums text-[10px] font-semibold px-2 py-0.5 rounded">
                        {String(activeGalleryIndex + 1).padStart(2, '0')} / {String(galleryImages.length).padStart(2, '0')}
                      </span>
                    )}
                  </div>
                )}
                <div
                  onTouchStart={(e) => {
                    if (galleryImages.length <= 1) return;
                    touchStartXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    if (galleryImages.length <= 1 || touchStartXRef.current === null) return;
                    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                    const delta = endX - touchStartXRef.current;
                    touchStartXRef.current = null;
                    if (Math.abs(delta) >= 40) {
                      stepGallery(delta < 0 ? 1 : -1);
                    }
                  }}
                  className="relative aspect-[3/4] md:aspect-4/5 bg-[#FCFBF9] overflow-hidden touch-pan-y"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={currentImg}
                      initial={
                        reduceMotion
                          ? { opacity: 1 }
                          : {
                              opacity: 0.35,
                              scale: 1,
                              clipPath:
                                slideDir === 1
                                  ? 'inset(0% 0% 0% 12%)'
                                  : 'inset(0% 12% 0% 0%)'
                            }
                      }
                      animate={{ opacity: 1, scale: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
                      exit={
                        reduceMotion
                          ? { opacity: 0 }
                          : {
                              opacity: 0,
                              clipPath:
                                slideDir === 1
                                  ? 'inset(0% 12% 0% 0%)'
                                  : 'inset(0% 0% 0% 12%)'
                            }
                      }
                      transition={{ duration: reduceMotion ? 0 : 0.34, ease: VYORA_EASE }}
                      className="w-full h-full"
                    >
                      <ProductImage
                        src={currentImg}
                        alt={currentColor ? `${quickViewProduct.name} (${currentColor})` : quickViewProduct.name}
                        category={quickViewProduct.category}
                        label={quickViewProduct.brand}
                        className="w-full h-full object-contain object-center p-3 sm:p-4 bg-[#FCFBF9]"
                      />
                    </motion.div>
                  </AnimatePresence>
                  {galleryImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => stepGallery(-1)}
                        aria-label="Previous product angle"
                        className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/95 hover:bg-[#5B112B] text-[#380811] hover:text-white border border-[#D4AF37]/40 flex items-center justify-center shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepGallery(1)}
                        aria-label="Next product angle"
                        className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/95 hover:bg-[#5B112B] text-[#380811] hover:text-white border border-[#D4AF37]/40 flex items-center justify-center shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

          {/* Multi-angle thumbnails */}
          {galleryImages.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {galleryImages.map((img, idx) => (
                <button
                  key={`${currentColor}-${idx}`}
                  type="button"
                  aria-label={`View image ${idx + 1} of ${quickViewProduct.name}`}
                  aria-pressed={currentImg === img}
                  onClick={() => selectGalleryImage(img, idx)}
                  className={`w-12 h-14 rounded-md overflow-hidden border-2 shrink-0 transition-[border-color,transform] bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                    currentImg === img
                      ? 'border-[#7A1438] shadow-xs'
                      : 'border-[#EBE4DD] hover:border-neutral-400'
                  }`}
                >
                  <ProductImage
                    src={img}
                    alt={`${quickViewProduct.name} view ${idx + 1}`}
                    category={quickViewProduct.category}
                    compact
                    className="w-full h-full object-contain object-center p-0.5 bg-[#FCFBF9]"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Color Switch Buttons */}
          {quickViewProduct.colors && quickViewProduct.colors.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-neutral-500 font-medium">Color:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickViewProduct.colors.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    aria-pressed={currentColor === c.name}
                    onClick={() => handleColorChange(c.name)}
                    className={`flex items-center gap-1.5 py-1 px-2.5 rounded-md text-xs border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                      currentColor === c.name
                        ? 'border-[#7A1438] bg-rose-50 font-semibold text-[#4A0E17]'
                        : 'border-[#EBE4DD] bg-white text-neutral-700'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full border" style={{ backgroundColor: c.hex }} />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Content Right (5 cols) */}
        <motion.div
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.34, delay: reduceMotion ? 0 : 0.06, ease: VYORA_EASE }}
          className="md:w-1/2 p-4 sm:p-6 md:overflow-y-auto space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div>
              <p className="text-[11px] text-[#8C7A70] uppercase tracking-wider font-semibold">
                {quickViewProduct.brand} · {quickViewProduct.subCategory}
              </p>
              <CinematicMaskLine immediate key={quickViewProduct.id} duration={0.36} delay={0.04} direction="up">
                <h2 className="font-serif text-xl font-bold text-neutral-900 mt-1">
                  {quickViewProduct.name}
                </h2>
              </CinematicMaskLine>
              <div className="flex items-center gap-2 mt-1.5 text-xs font-mono tabular-nums">
                <span className="flex items-center gap-1 bg-[#F5EFEA] px-2 py-0.5 rounded font-bold text-neutral-800">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {quickViewProduct.rating}
                </span>
                <span className="text-neutral-400">({quickViewProduct.reviewCount} reviews)</span>
              </div>
            </div>

            {/* Price */}
            <div className="flex items-baseline gap-2 font-mono tabular-nums pt-1">
              <span className="text-2xl font-bold text-[#4A0E17]">
                ₹{quickViewProduct.discountPrice.toLocaleString('en-IN')}
              </span>
              {quickViewProduct.originalPrice > quickViewProduct.discountPrice && (
                <>
                  <span className="text-sm text-neutral-400 line-through">
                    ₹{quickViewProduct.originalPrice.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700 font-sans">
                    {quickViewProduct.discountPercent}% off
                  </span>
                </>
              )}
            </div>

            <CinematicMaskLine immediate key={`${quickViewProduct.id}-desc`} duration={0.4} delay={0.1} direction="up">
              <p className="text-xs text-neutral-600 line-clamp-3 leading-relaxed font-light">
                {quickViewProduct.description}
              </p>
            </CinematicMaskLine>

            {/* Sizes */}
            {quickViewProduct.sizes && quickViewProduct.sizes.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-neutral-800 block">Select Size:</span>
                <div className="flex flex-wrap gap-1.5">
                  {quickViewProduct.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={currentSize === s}
                      onClick={() => setSelectedSize(s)}
                      className={`py-1.5 px-3 text-xs font-semibold rounded border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                        currentSize === s
                          ? 'bg-[#5B112B] text-white border-[#5B112B]'
                          : 'bg-white text-neutral-800 border-[#EBE4DD] hover:border-neutral-400'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity & Availability */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-medium">
                {isOutOfStock ? (
                  <span className="text-rose-700 font-semibold">Currently Out of Stock</span>
                ) : quickViewProduct.stockQuantity < 15 ? (
                  <span className="text-amber-700">Only {quickViewProduct.stockQuantity} left</span>
                ) : (
                  <span className="text-emerald-700">In Stock</span>
                )}
              </span>

              {!isOutOfStock && (
                <div className="inline-flex items-center border border-[#EBE4DD] rounded-md bg-white overflow-hidden">
                  <button
                    type="button"
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-1.5 text-neutral-700 hover:text-[#5B112B] hover:bg-[#FAF7F5] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C9A24B] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <motion.span
                    key={quantity}
                    initial={reduceMotion ? false : { opacity: 0.4, y: -3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: VYORA_EASE }}
                    className="w-7 text-center text-xs font-mono tabular-nums font-bold text-neutral-900"
                  >
                    {quantity}
                  </motion.span>
                  <button
                    type="button"
                    disabled={quantity >= Math.max(1, maxStock)}
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))}
                    className="p-1.5 text-neutral-700 hover:text-[#5B112B] hover:bg-[#FAF7F5] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C9A24B] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-[#F3ECE7] space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAddToCart}
                className="vyora-btn-press py-2.5 px-4 text-xs font-bold text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{isOutOfStock ? 'Out of Stock' : 'Add to Bag'}</span>
              </button>
              <button
                type="button"
                onClick={handleGoToPDP}
                className="py-2.5 px-4 text-xs font-semibold text-neutral-800 bg-[#FAF7F5] hover:bg-[#F3ECE7] border border-[#EBE4DD] rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Full Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-1.5 text-[10px] text-neutral-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Complimentary Pan-India Delivery & 7-Day Returns</span>
            </div>
          </div>
        </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
