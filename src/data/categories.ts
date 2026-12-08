import { CategoryId, Product, StoreCategory } from '../types';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  eyebrow: string;
  description: string;
  bannerImage: string;
  assuranceBadge: string;
}

export const WOMENS_FASHION_SUBCATEGORIES: string[] = [
  'Banarasi & Silk Sarees',
  'Patola & Heritage Weaves',
  'Bridal Lehengas',
  'Chanderi Kurtis',
  'Anarkali Suits',
  'Zari Co-ord Sets'
];

export const ORDERED_CATEGORIES: CategoryMeta[] = [
  {
    id: 'fashion',
    label: 'Couture & Fashion',
    shortLabel: 'Fashion',
    eyebrow: 'Handloom Sarees · Sherwanis · Lehengas',
    description:
      'Pure Katan silk Banarasi sarees, raw silk sherwanis, bridal lehengas, Chanderi kurtis, and tailored Jodhpur bandhgalas.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200',
    assuranceBadge: 'Silk Mark India Certified & Handloom Verified'
  },
  {
    id: 'jewellery',
    label: 'Fine Jewellery',
    shortLabel: 'Jewellery',
    eyebrow: 'Polki · Kadas · 925 Sterling Silver',
    description:
      'Uncut Jaipur Polki chokers, BIS 925 hallmarked silver kadas, baroque pearl jhumkas, and temple heritage sets.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0971/4060/5203/files/DSCF0577.webp?width=1200',
    assuranceBadge: 'BIS 925 Hallmarked & Lifetime Plating Care'
  },
  {
    id: 'beauty',
    label: 'Ayurveda & Beauty',
    shortLabel: 'Beauty',
    eyebrow: 'Kumkumadi Elixirs · Kannauj Oudh',
    description:
      'Cold-pressed 26-herb Kumkumadi facial oils, Damask rose hydrosols, saffron glow serums, and aged Assam oudh extraits.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1SADHEV_Aloe_Vera_and_Saffron_Gel_with_Kumkumadi_Tailam1.jpg?width=1200',
    assuranceBadge: 'Ayush GMP Certified Botanical Formulations'
  },
  {
    id: 'electronics',
    label: 'Electronics & Audio',
    shortLabel: 'Electronics',
    eyebrow: 'Teak Acoustics · AMOLED Chronographs',
    description:
      'Handcrafted walnut & brass Bluetooth speakers, hybrid ANC headphones, AMOLED smartwatches, and MagSafe desk docks.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200',
    assuranceBadge: '1-Year Indian Atelier Warranty & BIS Certified'
  },
  {
    id: 'home',
    label: 'Living & Decor',
    shortLabel: 'Home Decor',
    eyebrow: 'Moradabad Brass · Sanganer Mulmul',
    description:
      'Hand-hammered solid brass urlis, carved Sheesham lamps, block-printed cotton dohars, and architectural table accents.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-194_B.jpg?width=1200',
    assuranceBadge: 'Solid Peetal & Artisanal Handblock Provenance'
  },
  {
    id: 'footwear',
    label: 'Artisan Footwear',
    shortLabel: 'Footwear',
    eyebrow: 'Zardozi Juttis · Jodhpur Mojaris',
    description:
      'Cushioned velvet bridal juttis, hand-sewn Jodhpur leather mojaris, and metallic-embroidered block heels.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200',
    assuranceBadge: 'Memory-Foam Arch Support & Hand-Lasted Leather'
  },
  {
    id: 'bags',
    label: 'Bags & Luggage',
    shortLabel: 'Bags',
    eyebrow: 'Full-Grain Duffles · Zari Potlis',
    description:
      'Vegetable-tanned leather cabin duffles, hand-beaded bridal potlis, brass-buckled work totes, and laptop sleeves.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC0035.jpg?width=1200',
    assuranceBadge: 'Full-Grain Vegetable-Tanned Leather & Solid Brass'
  },
  {
    id: 'toys',
    label: 'Toys & Games',
    shortLabel: 'Toys & Games',
    eyebrow: 'Channapatna Wood · Sheesham Chess',
    description:
      'Vegetable-dyed Channapatna lacquerware stacking toys, weighted Sheesham & boxwood chess sets, and heirloom board games.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0276/7139/6412/files/snugglestacking7.png?width=1200',
    assuranceBadge: 'Non-Toxic Vegetable Dyes & Child-Safe Finishes'
  },
  {
    id: 'stationery',
    label: 'Books & Stationery',
    shortLabel: 'Stationery',
    eyebrow: 'Khadi Paper · Brass Fountain Pens',
    description:
      'Hand-bound cotton rag khadi journals, solid brass calligraphy pens, block-printed desk folios, and archival stationery.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Navy-Blue-front.jpg?width=1200',
    assuranceBadge: 'Acid-Free Cotton Rag & Hand-Stitched Binding'
  },
  {
    id: 'fitness',
    label: 'Sports & Fitness',
    shortLabel: 'Fitness',
    eyebrow: 'Organic Cork · Copper Hydration',
    description:
      'Natural Portuguese-Indian cork alignment yoga mats, hammered pure copper hydration bottles, and organic cotton bolsters.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0615/5606/4462/files/1_cf434c31-3d40-4fee-9d35-f12d9f5257e8.jpg?width=1200',
    assuranceBadge: 'Eco-Certified Natural Rubber & Pure Tamba Copper'
  },
  {
    id: 'essentials',
    label: 'Gourmet Pantry',
    shortLabel: 'Pantry',
    eyebrow: 'Pampore Saffron · Bilona A2 Ghee',
    description:
      'GI-tagged Kashmiri Mongra saffron, A2 Gir cow bilona ghee, single-estate Darjeeling first flush teas, and raw forest honey.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeFOP.jpg?width=1200',
    assuranceBadge: 'FSSAI Certified Single-Origin Small-Batch Harvest'
  },
  {
    id: 'gifting',
    label: 'Gifts & Hampers',
    shortLabel: 'Gifting',
    eyebrow: 'Royal Keepsake Trunks · Festive Boxes',
    description:
      'Curated velvet and brass keepsake hampers pairing artisanal teas, brass diyas, attar vials, and handloom stoles.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/0017/0639/3644/files/Pro-CaptureOne0129copy2.webp?width=1200',
    assuranceBadge: 'Complimentary Wax-Sealed Gift Notes & Luxury Boxing'
  }
];

export const CATEGORY_METADATA: Record<string, CategoryMeta> = {
  all: {
    id: 'all',
    label: 'Complete VYORA Marketplace',
    shortLabel: 'All Products',
    eyebrow: '12 Curated Pavilions · Direct from Indian Ateliers',
    description:
      'Explore VYORA’s complete collection spanning handloom couture, Polki jewellery, Ayurvedic skincare, teakwood audio, footwear, and living.',
    bannerImage:
      'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200',
    assuranceBadge: 'Insured Express Dispatch · 7-Day Doorstep Returns'
  },
  ...Object.fromEntries(ORDERED_CATEGORIES.map((category) => [category.id, category]))
};

export function resolveCategoryMeta(
  categoryId: CategoryId | string,
  categories: StoreCategory[] = []
): CategoryMeta {
  const base = CATEGORY_METADATA[categoryId];
  const dynamic = categories.find((cat) => cat.id === categoryId);
  if (base && dynamic) {
    return {
      ...base,
      label: dynamic.label || base.label,
      description: dynamic.description || base.description,
      bannerImage: dynamic.image || base.bannerImage
    };
  }
  if (base) return base;
  if (dynamic) {
    return {
      id: dynamic.id,
      label: dynamic.label || dynamic.id,
      shortLabel: dynamic.label || dynamic.id,
      eyebrow: 'VYORA Curated Department',
      description: dynamic.description || 'Explore curated creations from verified Indian ateliers.',
      bannerImage:
        dynamic.image ||
        'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200',
      assuranceBadge: 'Certified Authenticity & Insured Dispatch'
    };
  }
  return CATEGORY_METADATA.all;
}

const MENS_KEYWORDS = /\b(men|mens|men's|sherwani|bandhgala|nehru|kurta\s+pajama|kurta\s+set\s+for\s+men|achkan)\b/i;

export function isMensProduct(product: Product): boolean {
  if (product.category !== 'fashion') return false;
  if (product.id.startsWith('vyo-men-')) return true;
  return (
    MENS_KEYWORDS.test(product.name) ||
    MENS_KEYWORDS.test(product.subCategory) ||
    MENS_KEYWORDS.test(product.tagline)
  );
}

export function isWomensProduct(product: Product): boolean {
  if (product.category !== 'fashion') return false;
  return !isMensProduct(product);
}

export function searchProducts(products: Product[], rawQuery: string): Product[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return products;

  const tokens = query.split(/\s+/).filter(Boolean);
  const scored: { product: Product; score: number }[] = [];

  for (const product of products) {
    const idLower = product.id.toLowerCase();
    const nameLower = product.name.toLowerCase();
    const brandLower = product.brand.toLowerCase();
    const categoryLower = product.category.toLowerCase();
    const subLower = (product.subCategory || '').toLowerCase();
    const taglineLower = (product.tagline || '').toLowerCase();
    const descLower = (product.description || '').toLowerCase();
    const badgeLower = (product.badge || '').toLowerCase();
    const highlightsLower = (product.highlights || []).join(' ').toLowerCase();
    const categoryLabelLower = (CATEGORY_METADATA[product.category]?.label || '').toLowerCase();

    const fullHaystack = [
      idLower,
      nameLower,
      brandLower,
      categoryLower,
      categoryLabelLower,
      subLower,
      taglineLower,
      descLower,
      badgeLower,
      highlightsLower
    ].join(' ');

    if (!tokens.every((token) => fullHaystack.includes(token))) {
      continue;
    }

    let score = 0;
    if (idLower === query) score += 120;
    else if (idLower.includes(query)) score += 60;
    if (nameLower === query) score += 100;
    else if (nameLower.startsWith(query)) score += 65;
    else if (nameLower.includes(query)) score += 45;
    if (brandLower.includes(query)) score += 30;
    if (subLower.includes(query) || categoryLabelLower.includes(query)) score += 25;
    if (taglineLower.includes(query)) score += 15;
    if (product.isBestseller) score += 4;
    if (product.isTrending) score += 2;

    scored.push({ product, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || b.product.rating - a.product.rating)
    .map((entry) => entry.product);
}
