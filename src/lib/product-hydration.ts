import { CATEGORY_METADATA, ORDERED_CATEGORIES } from '../data/categories';
import { INITIAL_PRODUCTS } from '../data/products';
import { CartItem, Order, Product } from '../types';

export const INITIAL_PRODUCT_MAP = new Map<string, Product>(
  INITIAL_PRODUCTS.map((product) => [product.id, product])
);

export const LEGACY_SHARED_BANNER_URLS = new Set<string>(
  ORDERED_CATEGORIES.map((category) => category.bannerImage)
);

export const LEGACY_SEEDED_CATEGORY_LABELS: Record<string, string> = {
  fashion: 'Couture & Fashion',
  jewellery: 'Fine Jewellery',
  beauty: 'Ayurveda & Beauty',
  electronics: 'Electronics & Audio',
  home: 'Living & Decor',
  footwear: 'Artisan Footwear',
  bags: 'Bags & Luggage',
  toys: 'Toys & Games',
  stationery: 'Books & Stationery',
  fitness: 'Sports & Fitness',
  essentials: 'Gourmet Pantry',
  gifting: 'Gifts & Hampers'
};

const humanizeCategoryId = (id: string): string =>
  id.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export function resolveCanonicalCategoryLabel(id: string, storedLabel?: string | null): string {
  const trimmed = typeof storedLabel === 'string' ? storedLabel.trim() : '';
  const canonical = CATEGORY_METADATA[id]?.label;
  if (!trimmed) {
    return canonical || LEGACY_SEEDED_CATEGORY_LABELS[id] || humanizeCategoryId(id);
  }
  if (canonical && trimmed === LEGACY_SEEDED_CATEGORY_LABELS[id]) {
    return canonical;
  }
  return trimmed;
}

export function resolveCategoryBannerFallback(id: string, storedImage?: string | null): string {
  const trimmed = typeof storedImage === 'string' ? storedImage.trim() : '';
  return trimmed || CATEGORY_METADATA[id]?.bannerImage || '';
}

export function enrichProductImages(serverProduct: Product): Product {
  const baseline = INITIAL_PRODUCT_MAP.get(serverProduct.id);
  const currentPrimary = typeof serverProduct.primaryImage === 'string' ? serverProduct.primaryImage.trim() : '';
  const currentImages = Array.isArray(serverProduct.images)
    ? serverProduct.images.filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
    : [];

  if (!baseline) {
    const primaryImage = currentPrimary || currentImages[0] || '';
    const images = currentImages.length > 0 ? currentImages : primaryImage ? [primaryImage] : [];
    const secondaryImage =
      (typeof serverProduct.secondaryImage === 'string' && serverProduct.secondaryImage.trim()) ||
      images[1] ||
      undefined;
    return {
      ...serverProduct,
      primaryImage,
      secondaryImage,
      images
    };
  }

  const isLegacySingleBanner =
    currentImages.length <= 1 &&
    !serverProduct.secondaryImage &&
    (!currentPrimary || LEGACY_SHARED_BANNER_URLS.has(currentPrimary));

  const enrichedColors = serverProduct.colors?.map((color) => {
    const matched = baseline.colors?.find((bc) => bc.name === color.name);
    return matched?.image && !color.image ? { ...color, image: matched.image } : color;
  });

  if (!isLegacySingleBanner && currentPrimary) {
    const images = currentImages.length > 0 ? currentImages : baseline.images;
    return {
      ...serverProduct,
      images,
      primaryImage: currentPrimary,
      secondaryImage: serverProduct.secondaryImage || images[1] || baseline.secondaryImage,
      colorImages: serverProduct.colorImages ?? baseline.colorImages,
      colorHoverImages: serverProduct.colorHoverImages ?? baseline.colorHoverImages,
      colorGalleries: serverProduct.colorGalleries ?? baseline.colorGalleries,
      colors: enrichedColors ?? serverProduct.colors
    };
  }

  return {
    ...serverProduct,
    images: baseline.images,
    primaryImage: baseline.primaryImage,
    secondaryImage: baseline.secondaryImage,
    colorImages: baseline.colorImages ?? serverProduct.colorImages,
    colorHoverImages: baseline.colorHoverImages ?? serverProduct.colorHoverImages,
    colorGalleries: baseline.colorGalleries ?? serverProduct.colorGalleries,
    colors: enrichedColors ?? serverProduct.colors
  };
}

export function enrichCartItems(items: CartItem[]): CartItem[] {
  return items.map((item) => ({
    ...item,
    product: enrichProductImages(item.product)
  }));
}

export function resolveOrderItemImage(
  item: { productId: string; image?: string; color?: string },
  productById?: ReadonlyMap<string, Product>
): string {
  const existing = typeof item.image === 'string' ? item.image.trim() : '';
  if (existing && !LEGACY_SHARED_BANNER_URLS.has(existing)) {
    return existing;
  }
  const catalogProduct = productById?.get(item.productId) ?? INITIAL_PRODUCT_MAP.get(item.productId);
  if (catalogProduct) {
    const hydrated = enrichProductImages(catalogProduct);
    if (item.color && hydrated.colorImages?.[item.color]) {
      return hydrated.colorImages[item.color];
    }
    return hydrated.primaryImage || hydrated.images?.[0] || existing;
  }
  return existing;
}

export function enrichOrderItemImages(order: Order, productById?: ReadonlyMap<string, Product>): Order {
  if (!Array.isArray(order.items) || order.items.length === 0) return order;
  return {
    ...order,
    items: order.items.map((item) => {
      const resolvedImage = resolveOrderItemImage(item, productById);
      return resolvedImage && resolvedImage !== item.image
        ? { ...item, image: resolvedImage }
        : item;
    })
  };
}
