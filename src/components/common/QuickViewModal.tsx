import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X, Star, ShoppingBag, ArrowRight, ShieldCheck, Minus, Plus } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductImage, getVariantProductImage } from './ProductImage';
import { VYORA_EASE } from './CinematicMotion';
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
  const [quantity, setQuantity] = useState(1);
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);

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

  const handleColorChange = (name: string) => {
    if (!quickViewProduct) return;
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
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs focus:outline-none"
        >
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 22, scale: 0.955, clipPath: 'inset(4% 2% 4% 2% round 16px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, clipPath: 'inset(0% 0% 0% 0% round 16px)' }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.97, clipPath: 'inset(2% 1% 2% 1% round 16px)' }}
            transition={{ duration: reduceMotion ? 0 : 0.36, ease: VYORA_EASE }}
            className="relative w-full max-w-3xl bg-white rounded-2xl border border-[#D4AF37]/35 overflow-y-auto overflow-x-hidden md:overflow-hidden shadow-[0_28px_80px_rgba(24,4,9,0.38)] flex flex-col md:flex-row max-h-[90dvh]"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setQuickViewProduct(null)}
              aria-label="Close quick view"
              className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-white/85 hover:bg-white text-neutral-600 hover:text-black transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Gallery Preview Left (5 cols) */}
            <div className="md:w-1/2 bg-[#FAF7F5] p-4 sm:p-6 flex flex-col justify-between gap-3">
              <div className="relative aspect-square md:aspect-4/5 rounded-xl overflow-hidden border border-[#EBE4DD] bg-white">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={currentImg}
                    initial={reduceMotion ? { opacity: 1 } : { opacity: 0.3, scale: 1.05, clipPath: 'inset(0% 0% 0% 10%)' }}
                    animate={{ opacity: 1, scale: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, clipPath: 'inset(0% 10% 0% 0%)' }}
                    transition={{ duration: reduceMotion ? 0 : 0.34, ease: VYORA_EASE }}
                    className="w-full h-full"
                  >
                    <ProductImage
                      src={currentImg}
                      alt={currentColor ? `${quickViewProduct.name} (${currentColor})` : quickViewProduct.name}
                      category={quickViewProduct.category}
                      label={quickViewProduct.brand}
                      className="w-full h-full object-cover object-top"
                    />
                  </motion.div>
                </AnimatePresence>
                <div aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-lg border border-[#D4AF37]/25" />
                {quickViewProduct.badge && (
                  <span className="absolute top-3 left-3 bg-[#5B112B] text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-xs">
                    {quickViewProduct.badge}
                  </span>
                )}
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
                  onClick={() => setActiveImg(img)}
                  className={`w-12 h-14 rounded-md overflow-hidden border-2 shrink-0 transition-all bg-white cursor-pointer ${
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
                    className="w-full h-full object-cover"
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
                    className={`flex items-center gap-1.5 py-1 px-2.5 rounded-md text-xs border transition-all cursor-pointer ${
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
              <h2 className="font-serif text-xl font-bold text-neutral-900 mt-1">
                {quickViewProduct.name}
              </h2>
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

            <p className="text-xs text-neutral-600 line-clamp-3 leading-relaxed font-light">
              {quickViewProduct.description}
            </p>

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
                      className={`py-1.5 px-3 text-xs font-semibold rounded border transition-colors cursor-pointer ${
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
                <div className="inline-flex items-center border border-[#EBE4DD] rounded-md bg-white">
                  <button
                    type="button"
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-1 text-neutral-700 hover:text-[#5B112B] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-7 text-center text-xs font-mono font-bold text-neutral-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= Math.max(1, maxStock)}
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))}
                    className="p-1 text-neutral-700 hover:text-[#5B112B] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
