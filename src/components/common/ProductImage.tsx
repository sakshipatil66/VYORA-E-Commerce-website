import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Sparkles,
  Gem,
  Droplets,
  Headphones,
  Lamp,
  Footprints,
  ShoppingBag,
  Puzzle,
  BookOpen,
  Activity,
  Leaf,
  Gift
} from 'lucide-react';
import { CategoryId, Product } from '../../types';

const CATEGORY_ICONS: Record<string, React.ElementType> = {
  fashion: Sparkles,
  jewellery: Gem,
  beauty: Droplets,
  electronics: Headphones,
  home: Lamp,
  footwear: Footprints,
  bags: ShoppingBag,
  toys: Puzzle,
  stationery: BookOpen,
  fitness: Activity,
  essentials: Leaf,
  gifting: Gift
};

export function getVariantProductImage(product: Product, selectedColor?: string): string {
  if (selectedColor && product.colorImages && product.colorImages[selectedColor]) {
    return product.colorImages[selectedColor];
  }
  return product.primaryImage;
}

/**
 * Apparel & model-driven categories use full-bleed portrait framing on compact cards;
 * all studio/object categories use object-contain so product edges and labels stay uncropped.
 */
export function isEditorialPortraitCategory(category?: CategoryId | string): boolean {
  return category === 'fashion';
}

export function getProductImageFitClass(
  category?: CategoryId | string,
  options?: { compact?: boolean; paddingClass?: string }
): string {
  if (isEditorialPortraitCategory(category)) {
    const padding = options?.paddingClass ?? (options?.compact ? 'pt-2.5 px-2 pb-1.5' : 'p-2.5 sm:p-3');
    return `object-contain object-center ${padding}`;
  }
  const padding = options?.paddingClass ?? (options?.compact ? 'p-2' : 'p-2.5 sm:p-3');
  return `object-contain object-center ${padding}`;
}

export function getProductImageSurfaceClass(category?: CategoryId | string): string {
  return isEditorialPortraitCategory(category) ? 'bg-[#FAF5EF]' : 'bg-[#FCFBF9]';
}

export function getProductPdpFitClass(options?: { paddingClass?: string }): string {
  const padding = options?.paddingClass ?? 'p-2 sm:p-3';
  return `object-contain object-center ${padding}`;
}

interface ProductImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  category?: CategoryId | string;
  label?: string;
  compact?: boolean;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  category,
  label,
  compact = false,
  className = '',
  onError,
  onLoad,
  ...rest
}) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  useLayoutEffect(() => {
    const node = imgRef.current;
    if (node && node.complete && node.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  if (!src || failed) {
    const Icon = (category && CATEGORY_ICONS[category]) || Sparkles;
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center text-center bg-gradient-to-b from-[#F5EFEA] to-[#EAE0D7] text-[#5B112B] select-none ${
          compact ? 'p-1.5' : 'p-4'
        } ${className}`}
      >
        <div
          className={`${
            compact ? 'w-6 h-6' : 'w-11 h-11 mb-2'
          } rounded-full bg-[#5B112B]/10 flex items-center justify-center shrink-0`}
        >
          <Icon className={compact ? 'w-3.5 h-3.5 text-[#7A1438]' : 'w-5 h-5 text-[#7A1438]'} />
        </div>
        {!compact ? (
          <>
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7A1438] mb-0.5">
              Image Pending
            </span>
            {label && (
              <span className="text-[10px] font-medium uppercase tracking-wider text-[#8C7567] line-clamp-1">
                {label}
              </span>
            )}
            <span className="text-xs font-medium text-neutral-700 line-clamp-2 mt-0.5">
              {alt}
            </span>
          </>
        ) : (
          <span className="text-[10px] font-semibold text-[#7A1438] leading-tight mt-1">
            Image Pending
          </span>
        )}
      </div>
    );
  }

  const hasCustomTransition = /\btransition-(?!none\b)/.test(className);
  const resolvedClassName = className.includes('transition-transform')
    ? className.replace(/\btransition-transform\b/g, 'transition-[transform,opacity]')
    : className;
  const fadeTransitionClass = hasCustomTransition ? '' : 'transition-opacity duration-300 ease-out';

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onLoad={(e) => {
        setLoaded(true);
        onLoad?.(e);
      }}
      onError={(e) => {
        setFailed(true);
        onError?.(e);
      }}
      className={`${resolvedClassName} ${fadeTransitionClass} motion-reduce:transition-none motion-reduce:opacity-100 ${
        loaded ? 'opacity-100' : 'opacity-0'
      }`}
      {...rest}
    />
  );
};
