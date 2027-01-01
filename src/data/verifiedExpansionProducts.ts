import type { Product } from '../types';

/**
 * Six additive, verified expansion products backed by genuine local product photography
 * bundled from /public/assets/products/ (source originals preserved in src/assets/images/).
 * Kept separate from INITIAL_PRODUCTS so historical 112-record sync invariants remain intact.
 */
export const VERIFIED_EXPANSION_PRODUCTS: Product[] = [
  {
    id: 'vyo-exp-men-025',
    sku: 'VY-EXP-MEN-025',
    name: 'Heavyweight Plum-Wine Cotton Fleece Pullover Hoodie',
    brand: 'Vyora Contemporary',
    category: 'fashion',
    subCategory: "Men's Casual Wear",
    tagline: '400GSM brushed cotton fleece engineered for structured everyday drape',
    description:
      'Minimalist heavyweight pullover hoodie tailored in a rich plum-wine garment-dyed cotton fleece. Built with a double-lined hood, tonal braided drawcords, brushed warmth inside, and reinforced ribbed cuffs and hem.',
    originalPrice: 2899,
    discountPrice: 1899,
    discountPercent: 34,
    rating: 4.8,
    reviewCount: 31,
    images: ['/assets/products/exp_men_casual_hoodie_1798777498289.jpg'],
    primaryImage: '/assets/products/exp_men_casual_hoodie_1798777498289.jpg',
    badge: 'New Season',
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: [
      { name: 'Plum Wine', hex: '#3B232B' }
    ],
    inStock: true,
    stockQuantity: 24,
    isActive: true,
    lowStockThreshold: 6,
    artisanOrigin: 'Tiruppur Apparel Cluster, Tamil Nadu',
    fabricDetails: '100% Combed 400GSM Brushed Cotton Fleece',
    careInstructions: [
      'Machine wash cold inside out',
      'Dry flat in shade to preserve color depth',
      'Do not bleach or iron directly on drawcords'
    ],
    highlights: [
      'Heavyweight 400GSM brushed cotton fleece',
      'Double-lined hood with tonal drawcords',
      'Ribbed cuffs and waistband resist stretching',
      'Pre-shrunk enzyme-washed matte finish'
    ],
    featured: true,
    isNewArrival: true,
    isTrending: true,
    returnPolicy: '7-Day Doorstep Reverse Pickup & Easy Size Exchange'
  },
  {
    id: 'vyo-exp-kids-005',
    sku: 'VY-EXP-KIDS-005',
    name: "Girls Block-Printed Festive Cotton Dress — Rose & Gold Gota",
    brand: 'Chhote Nawab',
    category: 'fashion',
    subCategory: "Kids' Wear",
    tagline: 'Handblock floral cotton dress trimmed with antique gold gota lace',
    description:
      'Breathable sleeveless festive dress crafted for little celebrations. Features delicate rose-and-ivory floral block prints, geometric chevron yoke framing, soft cotton lining, and intricate gold gota trim along the neckline, waist, and flared hem.',
    originalPrice: 1899,
    discountPrice: 1199,
    discountPercent: 37,
    rating: 4.9,
    reviewCount: 27,
    images: ['/assets/products/exp_kids_ethnic_dress_1798777497841.jpg'],
    primaryImage: '/assets/products/exp_kids_ethnic_dress_1798777497841.jpg',
    badge: 'Festive Edit',
    sizes: ['2-3Y', '3-4Y', '4-5Y', '5-6Y', '7-8Y'],
    colors: [
      { name: 'Rose & Ivory Gold', hex: '#B9787A' }
    ],
    inStock: true,
    stockQuantity: 18,
    isActive: true,
    lowStockThreshold: 5,
    artisanOrigin: 'Jaipur Handblock Guild, Rajasthan',
    fabricDetails: '100% Breathable Handblock Cotton with Soft Mulmul Lining',
    careInstructions: [
      'Gentle cold hand wash separately',
      'Do not wring gold gota trims',
      'Dry in shade and steam lightly on reverse'
    ],
    highlights: [
      'Authentic rose & ivory floral handblock print',
      'Antique gold gota edging on yoke, waist & hem',
      'Soft breathable cotton lining for sensitive skin',
      'Concealed back button fastening for easy dressing'
    ],
    featured: true,
    isNewArrival: true,
    isTrending: true,
    returnPolicy: '7-Day Doorstep Reverse Pickup & Free Size Exchange'
  },
  {
    id: 'vyo-exp-women-014',
    sku: 'VY-EXP-WOM-014',
    name: 'Burgundy Linen-Cotton Midi Wrap Dress',
    brand: 'Vyora Contemporary',
    category: 'fashion',
    subCategory: "Women's Ethnic Wear",
    tagline: 'Tailored A-line wrap silhouette with tortoise-shell side buttons',
    description:
      'Refined burgundy midi wrap dress cut from an airy linen-cotton weave. Designed with softly cuffed short sleeves, a flattering V-neckline, structured waist band, and tortoiseshell-tone button closure along a gently flared pleated skirt.',
    originalPrice: 2799,
    discountPrice: 1899,
    discountPercent: 32,
    rating: 4.8,
    reviewCount: 42,
    images: ['/assets/products/exp_women_western_dress_1798777497869.jpg'],
    primaryImage: '/assets/products/exp_women_western_dress_1798777497869.jpg',
    badge: 'New Season',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    colors: [
      { name: 'Burgundy Wine', hex: '#5B1928' }
    ],
    inStock: true,
    stockQuantity: 20,
    isActive: true,
    lowStockThreshold: 5,
    artisanOrigin: 'Mumbai Design Atelier, Maharashtra',
    fabricDetails: 'Breathable Washed Linen-Cotton Blend',
    careInstructions: [
      'Gentle cold wash with mild detergent',
      'Line dry in shade on a wide hanger',
      'Warm iron on reverse side'
    ],
    highlights: [
      'Flattering structured wrap waist & pleated drape',
      'Tortoiseshell-tone side button detailing',
      'Cuffed short sleeves for effortless versatility',
      'Breathable linen-cotton suited to Indian weather'
    ],
    featured: true,
    isNewArrival: true,
    returnPolicy: '7-Day Doorstep Reverse Pickup & Free Size Exchange'
  },
  {
    id: 'vyo-exp-beauty-001',
    sku: 'VY-EXP-BTY-001',
    name: '20% Vitamin C & Kashmiri Saffron Glow Serum — 30ml',
    brand: 'Sadhev Botanicals',
    category: 'beauty',
    subCategory: 'Serums & Elixirs',
    tagline: 'Brightening botanical dropper elixir in UV-shielding frosted amber glass',
    description:
      'Small-batch brightening facial serum pairing stabilized Vitamin C with authentic Pampore saffron infusion. Housed in matte amber frosted glass with a brushed brass collar dropper to protect antioxidant potency.',
    originalPrice: 1399,
    discountPrice: 899,
    discountPercent: 36,
    rating: 4.9,
    reviewCount: 54,
    images: ['/assets/products/exp_beauty_vitamin_c_serum_1798777498482.jpg'],
    primaryImage: '/assets/products/exp_beauty_vitamin_c_serum_1798777498482.jpg',
    badge: 'Ayurvedic Glow',
    sizes: ['30ml'],
    colors: [
      { name: 'Amber Glass', hex: '#9A5B1F' }
    ],
    inStock: true,
    stockQuantity: 32,
    isActive: true,
    lowStockThreshold: 8,
    artisanOrigin: 'Kannauj & Pampore Botanical Collective',
    fabricDetails: 'Stabilized Vitamin C, Saffron Infusion & Hyaluronic Complex',
    careInstructions: [
      'Store upright away from direct sunlight',
      'Apply 3–4 drops to cleansed damp skin',
      'Follow with broad-spectrum sunscreen during daytime'
    ],
    highlights: [
      'UV-shielding frosted amber bottle with brass collar',
      'Infused with Grade-A1 Kashmiri saffron strands',
      'Lightweight fast-absorbing non-sticky finish',
      'Free from parabens, silicones & mineral oil'
    ],
    isNewArrival: true,
    returnPolicy: '7-Day Sealed Replacement Guarantee'
  },
  {
    id: 'vyo-exp-home-001',
    sku: 'VY-EXP-HOM-001',
    name: 'Hand-Hammered Brass Tin-Lined Cooking Handi (2.2L)',
    brand: 'Moradabad Craft Guild',
    category: 'home',
    subCategory: 'Brass & Tableware',
    tagline: 'Heavy-gauge solid brass handi with traditional food-safe kalai tin lining',
    description:
      'Heirloom slow-cooking vessel hand-hammered by Moradabad metalsmiths. Features riveted side handles, a fitted dimpled brass lid with turned knob, and traditional hand-applied kalai tin interior lining for even heat distribution.',
    originalPrice: 4199,
    discountPrice: 2899,
    discountPercent: 31,
    rating: 4.9,
    reviewCount: 38,
    images: ['/assets/products/exp_kitchen_brass_cookware_1798777498996.jpg'],
    primaryImage: '/assets/products/exp_kitchen_brass_cookware_1798777498996.jpg',
    badge: 'Artisan Heritage',
    sizes: ['2.2 Litre with Lid'],
    colors: [
      { name: 'Burnished Brass', hex: '#B9923B' }
    ],
    inStock: true,
    stockQuantity: 12,
    isActive: true,
    lowStockThreshold: 4,
    artisanOrigin: 'Moradabad Brass Guild, Uttar Pradesh',
    fabricDetails: 'Heavy-Gauge Solid Brass with Food-Safe Kalai Tin Interior',
    careInstructions: [
      'Hand wash with mild soap and soft sponge',
      'Avoid dry-heating empty vessel on high flame',
      'Re-tin periodically with traditional kalai for lifetime use'
    ],
    highlights: [
      'Authentic hand-hammered dimpled exterior finish',
      'Food-safe kalai tin lining preserves flavors',
      'Riveted dual handles & fitted serving lid',
      'Ideal for slow-cooked biryanis, dals & table service'
    ],
    isNewArrival: true,
    returnPolicy: '7-Day Doorstep Reverse Pickup & Transit Protection'
  },
  {
    id: 'vyo-exp-fit-001',
    sku: 'VY-EXP-FIT-001',
    name: 'Woven Fabric Non-Slip Resistance Band Set (3 Levels)',
    brand: 'Prana Movement',
    category: 'fitness',
    subCategory: 'Yoga & Mobility',
    tagline: 'Trio of non-rolling woven loop bands in an organic cotton drawstring pouch',
    description:
      'Elevated strength and mobility set comprising three graduated woven elastic fabric bands (Light, Medium, Heavy) in VYORA’s muted wine, sand, and charcoal tones. Stays flat without rolling or pinching, packed inside an unbleached cotton carry bag.',
    originalPrice: 1299,
    discountPrice: 799,
    discountPercent: 38,
    rating: 4.8,
    reviewCount: 46,
    images: ['/assets/products/exp_fitness_resistance_set_1798777498804.jpg'],
    primaryImage: '/assets/products/exp_fitness_resistance_set_1798777498804.jpg',
    badge: 'Studio Essential',
    sizes: ['3-Band Set + Pouch'],
    colors: [
      { name: 'Wine, Sand & Charcoal', hex: '#5B112B' }
    ],
    inStock: true,
    stockQuantity: 28,
    isActive: true,
    lowStockThreshold: 6,
    artisanOrigin: 'Coimbatore Textile Studio, Tamil Nadu',
    fabricDetails: 'Woven Cotton-Latex Non-Slip Elastic with Cotton Pouch',
    careInstructions: [
      'Hand wash gently in cool water',
      'Air dry flat away from direct heat',
      'Store rolled inside the drawstring pouch'
    ],
    highlights: [
      'Three graduated tension strengths in one set',
      'Wide woven construction resists rolling or snapping',
      'Skin-friendly breathable fabric grip',
      'Includes unbleached cotton travel drawstring pouch'
    ],
    isNewArrival: true,
    returnPolicy: '7-Day Doorstep Reverse Pickup & Easy Replacement'
  }
];
