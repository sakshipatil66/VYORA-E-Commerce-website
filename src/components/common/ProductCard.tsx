import React, { useState, useEffect, useRef } from 'react';
import { Heart, ShoppingBag, Star, Check, Eye, Scale } from 'lucide-react';
import { Product } from '../../types';
import { useStore } from '../../context/StoreContext';
import {
  ProductImage,
  getVariantProductImage,
  getProductImageFitClass,
  getProductImageSurfaceClass
} from './ProductImage';
import { CinematicTiltSurface } from './CinematicMotion';

interface ProductCardProps {
  product: Product;
  priority?: boolean;
  compact?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = React.memo(({
  product,
  priority = false,
  compact = false
}) => {
  const {
    openProductDetail,
    addToCart,
    toggleWishlist,
    isInWishlist,
    setQuickViewProduct,
    toggleCompare,
    isInCompare
  } = useStore();

  const defaultColor = product.colors && product.colors.length > 0 ? product.colors[0].name : '';
  const [selectedColorName, setSelectedColorName] = useState<string>(defaultColor);
  const [activeImg, setActiveImg] = useState<string>(() =>
    getVariantProductImage(product, defaultColor)
  );
  const [isAddedAnim, setIsAddedAnim] = useState(false);
  const [heartPopKey, setHeartPopKey] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [hoverImgFailed, setHoverImgFailed] = useState(false);
  const lastTouchTimeRef = useRef(0);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const nextColor = product.colors && product.colors.length > 0 ? product.colors[0].name : '';
    setSelectedColorName(nextColor);
    setActiveImg(getVariantProductImage(product, nextColor));
    setIsHovered(false);
  }, [product.id, product.primaryImage, product.secondaryImage, product.colorImages]);

  const isWishlisted = isInWishlist(product.id);
  const isCompared = isInCompare(product.id);
  const isOutOfStock = product.isActive === false || !product.inStock || product.stockQuantity <= 0;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    const defaultSize = product.sizes && product.sizes.length > 0 ? product.sizes[0] : undefined;
    addToCart(product, 1, defaultSize, selectedColorName);
    setIsAddedAnim(true);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => {
      setIsAddedAnim(false);
      addedTimerRef.current = null;
    }, 1200);
  };

  const handleWishlistToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setHeartPopKey((k) => k + 1);
    toggleWishlist(product.id);
  };

  const handleQuickView = (e: React.MouseEvent) => {
    e.stopPropagation();
    setQuickViewProduct(product);
  };

  const handleCompareToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleCompare(product.id);
  };

  const handleColorSwatchClick = (e: React.MouseEvent, colorName: string) => {
    e.stopPropagation();
    setSelectedColorName(colorName);
    setActiveImg(getVariantProductImage(product, colorName));
  };

  // Resolve primary studio angle and matching second angle of the EXACT SAME product & color
  const baseImage = activeImg || getVariantProductImage(product, selectedColorName);
  const colorSpecificHover =
    (selectedColorName && product.colorHoverImages?.[selectedColorName]) ||
    (selectedColorName &&
      product.colorGalleries?.[selectedColorName]?.find((img) => Boolean(img) && img !== baseImage)) ||
    undefined;
  const fallbackProductHover =
    baseImage === product.primaryImage
      ? product.secondaryImage ||
        product.images?.find((img) => Boolean(img) && img !== baseImage)
      : undefined;
  const rawHoverImage = colorSpecificHover || fallbackProductHover;
  const hoverImage = rawHoverImage && rawHoverImage !== baseImage ? rawHoverImage : undefined;

  useEffect(() => {
    setHoverImgFailed(false);
  }, [hoverImage]);

  const canShowHoverSwap = Boolean(hoverImage && !hoverImgFailed);
  const showHoverImage = isHovered && canShowHoverSwap;

  // Single disciplined badge tag (no badge spam)
  const primaryTag = product.badge || (product.isNewArrival ? 'New Season' : undefined);

  return (
    <CinematicTiltSurface
      maxTilt={5}
      liftY={6}
      className="rounded-xl"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button, a')) return;
        openProductDetail(product.id);
      }}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'touch' && Date.now() - lastTouchTimeRef.current > 600) {
          setIsHovered(true);
        }
      }}
      onPointerLeave={() => setIsHovered(false)}
      onMouseEnter={() => {
        if (Date.now() - lastTouchTimeRef.current > 600) {
          setIsHovered(true);
        }
      }}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={() => {
        lastTouchTimeRef.current = Date.now();
        setIsHovered(false);
      }}
    >
      <article className="vyora-luxury-card group relative flex flex-col h-full bg-white rounded-xl border border-[#E8DDD3] hover:border-[#D4AF37]/80 overflow-hidden cursor-pointer shadow-2xs">
      {/* 4:5 Studio Image Container with Smooth Dual-Angle Crossfade & Category-Safe Framing */}
      <div className={`relative aspect-4/5 w-full overflow-hidden ${getProductImageSurfaceClass(product.category)}`}>
        {/* Primary Angle */}
        <ProductImage
          key={baseImage}
          src={baseImage}
          alt={selectedColorName ? `${product.name} (${selectedColorName})` : product.name}
          category={product.category}
          label={product.brand}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          className={`w-full h-full ${getProductImageFitClass(product.category, { compact })} transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            canShowHoverSwap
              ? showHoverImage
                ? 'opacity-0 scale-104 -translate-x-1.5'
                : 'opacity-100 scale-100 translate-x-0 group-active:scale-103'
              : 'group-hover:scale-104 group-active:scale-103'
          }`}
        />

        {/* Secondary Angle of the Exact Same Product (Directional Curtain Reveal on Desktop Hover) */}
        {canShowHoverSwap && hoverImage && (
          <div
            style={{
              clipPath: showHoverImage ? 'inset(0% 0% 0% 0%)' : 'inset(0% 0% 0% 100%)',
              transition: 'clip-path 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
            className={`absolute inset-0 pointer-events-none will-change-[clip-path,opacity] ${getProductImageSurfaceClass(product.category)} ${
              showHoverImage ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <ProductImage
              src={hoverImage}
              alt={
                selectedColorName
                  ? `${product.name} (${selectedColorName}) — Alternate View`
                  : `${product.name} — Alternate View`
              }
              category={product.category}
              label={product.brand}
              loading={isHovered ? 'eager' : 'lazy'}
              decoding="async"
              onError={() => setHoverImgFailed(true)}
              className={`w-full h-full ${getProductImageFitClass(product.category, { compact })} transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                showHoverImage ? 'scale-100 translate-x-0' : 'scale-104 translate-x-2'
              }`}
            />
          </div>
        )}

        {/* Single Subtle Craft Tag (Top Left) */}
        {primaryTag && (
          <div className={`absolute z-10 ${compact ? 'top-2 left-2' : 'top-3 left-3'}`}>
            <span className={`inline-block bg-[#380811]/90 backdrop-blur-xs text-[#FAF6F2] font-medium tracking-wider uppercase rounded-sm border border-[#D4AF37]/30 ${compact ? 'text-[10px] px-2 py-0.5' : 'text-[10px] px-2.5 py-1'}`}>
              {primaryTag}
            </span>
          </div>
        )}

        {/* Genuine Dual-Angle Indicator (shown only when a real alternate photo exists) */}
        {canShowHoverSwap && (
          <div
            aria-hidden="true"
            className={`hidden sm:flex items-center gap-1 absolute left-3 z-10 pointer-events-none transition-opacity duration-300 ${
              compact ? 'bottom-12 opacity-0 group-hover:opacity-100' : 'bottom-14 opacity-70 group-hover:opacity-100'
            }`}
          >
            <span
              className={`h-1 w-4 origin-left rounded-full transition-[transform,background-color,opacity] duration-300 ${
                showHoverImage ? 'scale-x-40 bg-white/60 opacity-75' : 'scale-x-100 bg-[#D4AF37] opacity-100'
              }`}
            />
            <span
              className={`h-1 w-4 origin-left rounded-full transition-[transform,background-color,opacity] duration-300 ${
                showHoverImage ? 'scale-x-100 bg-[#D4AF37] opacity-100' : 'scale-x-40 bg-white/60 opacity-75'
              }`}
            />
          </div>
        )}

        {/* Top-Right Action Stack */}
        <div className={`absolute flex flex-col gap-1 z-10 ${compact ? 'top-2 right-2' : 'top-3 right-3 sm:gap-1.5'}`}>
          <button
            type="button"
            onClick={handleWishlistToggle}
            aria-pressed={isWishlisted}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className="w-8 h-8 rounded-full bg-white/92 backdrop-blur-xs flex items-center justify-center text-neutral-600 hover:text-[#BE185D] hover:scale-110 active:scale-92 transition-[transform,color,background-color] duration-200 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
          >
            <Heart
              key={heartPopKey}
              className={`transition-colors duration-200 ${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${
                isWishlisted ? 'fill-[#BE185D] text-[#BE185D]' : 'text-neutral-600'
              } ${heartPopKey > 0 ? (isWishlisted ? 'vyora-heart-pop' : 'vyora-heart-settle') : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={handleQuickView}
            title="Quick View"
            aria-label={`Quick view ${product.name}`}
            className="w-8 h-8 rounded-full bg-white/92 backdrop-blur-xs flex items-center justify-center text-neutral-600 hover:text-[#7A1438] hover:scale-110 active:scale-92 transition-[transform,opacity,color] shadow-xs opacity-100 sm:opacity-0 sm:translate-x-1 sm:group-hover:opacity-100 sm:group-hover:translate-x-0 sm:group-focus-within:opacity-100 sm:group-focus-within:translate-x-0 duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>

          {!compact && (
            <button
              type="button"
              onClick={handleCompareToggle}
              aria-pressed={isCompared}
              title={isCompared ? 'Remove from comparison' : 'Compare creation'}
              aria-label={isCompared ? `Remove ${product.name} from comparison` : `Compare ${product.name}`}
              className={`w-8 h-8 rounded-full backdrop-blur-xs flex items-center justify-center hover:scale-110 active:scale-92 transition-[transform,opacity,background-color,color] shadow-xs duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                isCompared
                  ? 'bg-[#5B112B] text-white opacity-100 translate-x-0'
                  : 'bg-white/92 text-neutral-600 hover:text-[#7A1438] opacity-100 sm:opacity-0 sm:translate-x-1 sm:group-hover:opacity-100 sm:group-hover:translate-x-0 sm:group-focus-within:opacity-100 sm:group-focus-within:translate-x-0'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Slide-Up Quick Add Bar */}
        <div className={`absolute inset-x-2 bottom-2 sm:opacity-0 sm:translate-y-2 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 sm:group-focus-within:opacity-100 sm:group-focus-within:translate-y-0 transition-[opacity,transform] duration-300 ease-out z-10 ${compact ? 'hidden sm:block' : 'opacity-95'}`}>
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleQuickAdd}
            className={`vyora-btn-press w-full ${compact ? 'py-2 px-2.5 text-[11px]' : 'py-2.5 px-3 typo-btn-sm'} rounded-lg flex items-center justify-center gap-1.5 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] ${
              isOutOfStock
                ? 'bg-neutral-800/90 text-neutral-300 border border-neutral-600 cursor-not-allowed'
                : isAddedAnim
                  ? 'bg-emerald-700 text-white cursor-pointer'
                  : 'bg-[#380811]/95 hover:bg-[#5B112B] text-[#FAF7F5] border border-[#D4AF37]/30 backdrop-blur-xs cursor-pointer'
            }`}
          >
            {isOutOfStock ? (
              <span>Out of Stock</span>
            ) : isAddedAnim ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Added</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{compact ? 'Add to Bag' : 'Quick Add to Bag'}</span>
              </>
            )}
          </button>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-gradient-to-r from-[#C9A24B] via-[#E5CE94] to-[#C9A24B] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
      </div>

      {/* Clean Product Metadata Module */}
      <div className={`flex flex-col flex-1 justify-between ${compact ? 'p-2.5 sm:p-3 gap-1.5' : 'p-4 gap-2'}`}>
        <div>
          {/* Unboxed Brand · Subcategory */}
          <div className={`flex items-center gap-1 text-[#8C7567] uppercase tracking-wider font-medium truncate ${compact ? 'text-[10px]' : 'text-[11px] gap-1.5'}`}>
            <span className="truncate">{product.brand}</span>
            {!compact && product.subCategory && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{product.subCategory}</span>
              </>
            )}
          </div>

          {/* Product Name */}
          <h3 className={`font-semibold text-neutral-900 group-hover:text-[#7A1438] transition-colors mt-0.5 ${compact ? 'text-xs sm:text-[13px] leading-snug line-clamp-2 min-h-[2.75em]' : 'text-[15px] line-clamp-1 mt-1'}`}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openProductDetail(product.id);
              }}
              className="w-full text-left hover:text-[#7A1438] focus-visible:outline-none focus-visible:underline cursor-pointer"
            >
              {product.name}
            </button>
          </h3>

          {/* Craft Tagline */}
          {!compact && (
            <p className="text-xs text-neutral-500 line-clamp-1 mt-0.5">
              {product.tagline}
            </p>
          )}

          {/* Interactive Color Variant Swatches */}
          {!compact && product.colors && product.colors.length > 1 && (
            <div className="flex items-center gap-1.5 mt-2.5">
              {product.colors.slice(0, 4).map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={(e) => handleColorSwatchClick(e, c.name)}
                  title={c.name}
                  aria-pressed={selectedColorName === c.name}
                  aria-label={`Select color ${c.name}`}
                  className={`w-3.5 h-3.5 rounded-full border transition-[transform,box-shadow,border-color] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus-visible:ring-offset-1 ${
                    selectedColorName === c.name
                      ? 'ring-2 ring-[#7A1438] ring-offset-1 scale-110 border-white'
                      : 'border-black/20 hover:scale-110'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
              <span className="text-[10px] text-neutral-400 ml-1 truncate">
                {selectedColorName}
              </span>
            </div>
          )}
        </div>

        {/* Aligned Tabular Price & Rating Baseline */}
        <div className={`border-t border-[#F3ECE7] flex items-baseline justify-between mt-auto ${compact ? 'pt-2 flex-wrap gap-x-1 gap-y-0.5' : 'pt-2.5 gap-2'}`}>
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 tabular-nums min-w-0">
            <span className={`font-bold text-[#4A0E17] ${compact ? 'text-[13px] sm:text-sm' : 'text-[15px] sm:text-base'}`}>
              ₹{product.discountPrice.toLocaleString('en-IN')}
            </span>
            {product.originalPrice > product.discountPrice && (
              <>
                <span className={`text-neutral-400 line-through ${compact ? 'text-[10px]' : 'text-xs'}`}>
                  ₹{product.originalPrice.toLocaleString('en-IN')}
                </span>
                {product.discountPercent > 0 && (
                  <span className={`font-semibold text-emerald-700 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
                    {product.discountPercent}% off
                  </span>
                )}
              </>
            )}
          </div>

          {product.rating > 0 && product.reviewCount > 0 && (
            <div className={`flex items-center gap-0.5 text-neutral-700 font-medium tabular-nums shrink-0 ${compact ? 'text-[10px]' : 'text-[11px] gap-1'}`}>
              <Star className={`fill-[#D4AF37] text-[#D4AF37] ${compact ? 'w-2.5 h-2.5' : 'w-3 h-3'}`} />
              <span>{product.rating}</span>
              {!compact && <span className="text-neutral-400">({product.reviewCount})</span>}
            </div>
          )}
        </div>
        </div>
      </article>
    </CinematicTiltSurface>
  );
});

ProductCard.displayName = 'ProductCard';
