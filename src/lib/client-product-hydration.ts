import { CATEGORY_METADATA, ORDERED_CATEGORIES } from '../data/categories';
import { CartItem, Product } from '../types';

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

let cachedInitialProductMap: Map<string, Product> | null = null;
let initialProductMapPromise: Promise<Map<string, Product>> | null = null;

/**
 * Lazily loads INITIAL_PRODUCTS once on demand using a shared singleton promise.
 * Resets the in-flight promise only on rejection so transient failures can retry.
 */
export function loadInitialProductMap(): Promise<Map<string, Product>> {
  if (cachedInitialProductMap) {
    return Promise.resolve(cachedInitialProductMap);
  }
  if (!initialProductMapPromise) {
    initialProductMapPromise = import('../data/products')
      .then(({ INITIAL_PRODUCTS }) => {
        const map = new Map<string, Product>(
          INITIAL_PRODUCTS.map((product) => [product.id, product])
        );
        cachedInitialProductMap = map;
        return map;
      })
      .catch((error) => {
        initialProductMapPromise = null;
        throw error;
      });
  }
  return initialProductMapPromise;
}

function readCleanImageFields(serverProduct: Product) {
  const currentPrimary =
    typeof serverProduct.primaryImage === 'string' ? serverProduct.primaryImage.trim() : '';
  const currentImages = Array.isArray(serverProduct.images)
    ? serverProduct.images.filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
    : [];
  return { currentPrimary, currentImages };
}

export function needsBaselineEnrichment(serverProduct: Product): boolean {
  const { currentPrimary, currentImages } = readCleanImageFields(serverProduct);
  return (
    currentImages.length <= 1 &&
    !serverProduct.secondaryImage &&
    (!currentPrimary || LEGACY_SHARED_BANNER_URLS.has(currentPrimary))
  );
}

export function normalizeProductImages(serverProduct: Product): Product {
  const { currentPrimary, currentImages } = readCleanImageFields(serverProduct);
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

function enrichProductWithBaseline(serverProduct: Product, baseline?: Product): Product {
  const { currentPrimary, currentImages } = readCleanImageFields(serverProduct);
  if (!baseline) {
    return normalizeProductImages(serverProduct);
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

export function normalizeCartItems(items: CartItem[]): CartItem[] {
  return items.map((item) => ({
    ...item,
    product: normalizeProductImages(item.product)
  }));
}

export async function enrichProductsWithLazyBaseline(serverProducts: Product[]): Promise<Product[]> {
  if (serverProducts.length === 0) return [];
  if (cachedInitialProductMap) {
    return serverProducts.map((product) =>
      enrichProductWithBaseline(product, cachedInitialProductMap!.get(product.id))
    );
  }
  if (!serverProducts.some(needsBaselineEnrichment)) {
    return serverProducts.map(normalizeProductImages);
  }
  try {
    const baselineMap = await loadInitialProductMap();
    return serverProducts.map((product) =>
      enrichProductWithBaseline(product, baselineMap.get(product.id))
    );
  } catch {
    return serverProducts.map(normalizeProductImages);
  }
}

export async function enrichCartItemsWithLazyBaseline(items: CartItem[]): Promise<CartItem[]> {
  if (items.length === 0) return [];
  if (cachedInitialProductMap) {
    return items.map((item) => ({
      ...item,
      product: enrichProductWithBaseline(item.product, cachedInitialProductMap!.get(item.product.id))
    }));
  }
  if (!items.some((item) => needsBaselineEnrichment(item.product))) {
    return normalizeCartItems(items);
  }
  try {
    const baselineMap = await loadInitialProductMap();
    return items.map((item) => ({
      ...item,
      product: enrichProductWithBaseline(item.product, baselineMap.get(item.product.id))
    }));
  } catch {
    return normalizeCartItems(items);
  }
}
