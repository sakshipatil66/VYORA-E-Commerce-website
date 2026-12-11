import { Product } from '../types';

export const INITIAL_PRODUCTS: Product[] = [
  // 1. FASHION (Women's & Men's)
  {
    id: 'vyo-fash-01',
    name: 'Kanjivaram Zari Crimson Bridal Saree',
    brand: 'Kashi Looms Atelier',
    category: 'fashion',
    subCategory: 'Banarasi & Silk Sarees',
    tagline: 'Pure mulberry Katan silk handwoven with real tested zari korvai borders',
    description:
      'Woven over 18 days by master Kanjivaram and Varanasi artisans, this bridal crimson saree pairs deep sindoor mulberry silk with intricate antique gold temple borders and an unstitched matching silk blouse piece.',
    originalPrice: 28900,
    discountPrice: 18499,
    discountPercent: 36,
    rating: 4.9,
    reviewCount: 312,
    images: [
      'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree18.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree20.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree18.jpg?width=1200',
    colorImages: {
      'Crimson Sindoor':
        'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200',
      'Royal Emerald':
        'https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200'
    },
    colorHoverImages: {
      'Crimson Sindoor':
        'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree18.jpg?width=1200',
      'Royal Emerald':
        'https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2257.jpg?width=1200'
    },
    colorGalleries: {
      'Crimson Sindoor': [
        'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree18.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree20.jpg?width=1200'
      ],
      'Royal Emerald': [
        'https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2257.jpg?width=1200'
      ]
    },
    badge: 'Silk Mark',
    sizes: ['Free Size (6.3m)'],
    colors: [
      {
        name: 'Crimson Sindoor',
        hex: '#7A1438',
        image:
          'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200'
      },
      {
        name: 'Royal Emerald',
        hex: '#115E59',
        image:
          'https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 18,
    artisanOrigin: 'Varanasi & Kanchipuram Guild',
    fabricDetails: '100% Pure Mulberry Katan Silk with Tested Gold Zari',
    careInstructions: ['Dry clean only', 'Store wrapped in pure muslin cloth away from direct light'],
    highlights: [
      'Official Silk Mark India holographic tag included',
      '6.3m length including 0.85m unstitched woven blouse piece',
      'Hand-knotted silk tassels along the pallu'
    ],
    warranty: 'Authenticity & Loom Provenance Guarantee',
    returnPolicy: '7-Day Doorstep Return with Unbroken Silk Mark Tag',
    featured: true,
    isBestseller: true,
    isTrending: true,
    isNewArrival: false
  },
  {
    id: 'vyo-fash-07',
    name: 'Kashi Pure Katan Silk Banarasi Saree',
    brand: 'Varanasi Heritage Weaves',
    category: 'fashion',
    subCategory: 'Banarasi & Silk Sarees',
    tagline: 'Handcrafted kadhua floral jaal weave with heirloom zari pallu',
    description:
      'An heirloom Banarasi Katan silk drape featuring painstaking hand-interlocked kadhua motifs in antique gold zari across a rich wine-burgundy body.',
    originalPrice: 24500,
    discountPrice: 15999,
    discountPercent: 35,
    rating: 4.9,
    reviewCount: 248,
    images: [
      'https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree69.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree16.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200',
    badge: 'Bestseller',
    sizes: ['Free Size (6.2m)'],
    colors: [{ name: 'Burgundy Wine', hex: '#5B112B' }],
    inStock: true,
    stockQuantity: 14,
    artisanOrigin: 'Madanpura, Varanasi',
    fabricDetails: 'Pure Katan Mulberry Silk',
    careInstructions: ['Dry clean only', 'Refold every 3 months to preserve zari sheen'],
    highlights: [
      'Handwoven kadhua motif without loose threads on reverse',
      'Silk Mark certified pure mulberry silk',
      'Presented in archival cotton saree bag'
    ],
    featured: true,
    isBestseller: true,
    isTrending: true,
    isNewArrival: true
  },
  {
    id: 'vyo-fash-02',
    name: 'Chanderi Tissue Gold-Border Kurta Set',
    brand: 'Malwa Loom Collective',
    category: 'fashion',
    subCategory: 'Chanderi Kurtis',
    tagline: 'Handspun Chanderi silk-cotton kurta with organza scalloped dupatta',
    description:
      'Lightweight luminous Chanderi silk-cotton three-piece ensemble finished with delicate gota patti edging and breathable mulmul lining.',
    originalPrice: 8990,
    discountPrice: 5499,
    discountPercent: 39,
    rating: 4.8,
    reviewCount: 164,
    images: [
      'https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200',
    colorImages: {
      'Ivory Champagne':
        'https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200',
      Rosewood:
        'https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200'
    },
    colorHoverImages: {
      'Ivory Champagne':
        'https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200',
      Rosewood:
        'https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200'
    },
    colorGalleries: {
      'Ivory Champagne': [
        'https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200'
      ],
      Rosewood: [
        'https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200'
      ]
    },
    badge: 'Flash Vault',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    colors: [
      {
        name: 'Ivory Champagne',
        hex: '#E8DCC8',
        image:
          'https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200'
      },
      {
        name: 'Rosewood',
        hex: '#7A1438',
        image:
          'https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 26,
    artisanOrigin: 'Chanderi, Madhya Pradesh',
    fabricDetails: 'Chanderi Silk-Cotton with 100% Cotton Mulmul Lining',
    careInstructions: ['Dry clean recommended', 'Steam iron on low setting'],
    highlights: [
      'Includes kurta, tapered trousers, and scalloped organza dupatta',
      'Breathable all-day festive comfort',
      'Hand-finished zari sleeve cuffs'
    ],
    isFlashSale: true,
    isNewArrival: true,
    isTrending: true
  },
  {
    id: 'vyo-fash-03',
    name: 'Jaipur Zardozi Organza Bridal Lehenga',
    brand: 'Rajputana Trousseau',
    category: 'fashion',
    subCategory: 'Bridal Lehengas',
    tagline: 'Hand-embroidered silk organza lehenga with double festive dupatta',
    description:
      'Crafted in Jaipur with resham, dori, and antique sequin zardozi work across 16 kalis for effortless movement and regal volume.',
    originalPrice: 44000,
    discountPrice: 31999,
    discountPercent: 27,
    rating: 4.9,
    reviewCount: 92,
    images: [
      'https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/2542/7564/files/1_9b5cd805-7417-4f6d-9115-15a2b7c520fb.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/2542/7564/files/4_7858e465-e095-4859-a374-f521b65bee59.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200',
    badge: 'Couture',
    sizes: ['S', 'M', 'L', 'Custom Fit'],
    colors: [{ name: 'Garnet Red', hex: '#7F1D1D' }],
    inStock: true,
    stockQuantity: 9,
    artisanOrigin: 'Jaipur, Rajasthan',
    fabricDetails: 'Pure Silk Organza with Satin Cancan Underskirt',
    careInstructions: ['Specialist bridal dry clean only'],
    highlights: [
      '16-kali flare with structured bridal drape',
      'Includes embroidered blouse piece & double dupatta',
      'Ships in rigid bridal keepsake garment box'
    ],
    featured: true,
    isNewArrival: true
  },
  {
    id: 'vyo-men-01',
    name: 'Rajputana Raw Silk Hand-Embroidered Sherwani',
    brand: 'Jodhpur Royal Tailors',
    category: 'fashion',
    subCategory: 'Men Sherwanis',
    tagline: 'Ivory raw silk achkan sherwani with antique brass buttons & stole',
    description:
      'Tailored in Jodhpur from slubbed tussar-raw silk with subtle tonal resham embroidery at the mandarin collar and cuffs, paired with churidar trousers.',
    originalPrice: 26500,
    discountPrice: 17999,
    discountPercent: 32,
    rating: 4.9,
    reviewCount: 118,
    images: [
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_2.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_4.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_2.jpg?width=1200',
    colorImages: {
      'Royal Ivory':
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200',
      'Midnight Wine':
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200'
    },
    colorHoverImages: {
      'Royal Ivory':
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_2.jpg?width=1200',
      'Midnight Wine':
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200'
    },
    colorGalleries: {
      'Royal Ivory': [
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_2.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_4.jpg?width=1200'
      ],
      'Midnight Wine': [
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200'
      ]
    },
    badge: 'Mens Couture',
    sizes: ['38 (S)', '40 (M)', '42 (L)', '44 (XL)'],
    colors: [
      {
        name: 'Royal Ivory',
        hex: '#F3ECE1',
        image:
          'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200'
      },
      {
        name: 'Midnight Wine',
        hex: '#380811',
        image:
          'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 15,
    artisanOrigin: 'Jodhpur, Rajasthan',
    fabricDetails: '100% Raw Silk Outer with Bemberg Cupro Lining',
    careInstructions: ['Dry clean only'],
    highlights: [
      'Handcrafted antique gold-plated crest buttons',
      'Includes tailored churidar trouser & velvet pocket square',
      'Structured shoulder silhouette with breathable lining'
    ],
    featured: true,
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-men-02',
    name: 'Jodhpur Bandhgala Jacquard Nehru Jacket',
    brand: 'Jodhpur Royal Tailors',
    category: 'fashion',
    subCategory: 'Men Bandhgalas',
    tagline: 'Brocade silk-wool bandhgala waistcoat with horn buttons',
    description:
      'A sharp, ceremonial Jodhpur Nehru jacket woven in subtle geometric jacquard, engineered to layer effortlessly over kurtas or crisp linen shirts.',
    originalPrice: 11500,
    discountPrice: 7499,
    discountPercent: 35,
    rating: 4.8,
    reviewCount: 141,
    images: [
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200',
    colorImages: {
      'Deep Maroon':
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200',
      'Obsidian Black':
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200'
    },
    colorHoverImages: {
      'Deep Maroon':
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200',
      'Obsidian Black':
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-02.jpg?width=1200'
    },
    colorGalleries: {
      'Deep Maroon': [
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200'
      ],
      'Obsidian Black': [
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-02.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-03.jpg?width=1200'
      ]
    },
    badge: 'Tailored',
    sizes: ['38 (S)', '40 (M)', '42 (L)', '44 (XL)'],
    colors: [
      {
        name: 'Deep Maroon',
        hex: '#4A0E17',
        image:
          'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200'
      },
      {
        name: 'Obsidian Black',
        hex: '#1C1917',
        image:
          'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 22,
    artisanOrigin: 'Jodhpur, Rajasthan',
    fabricDetails: 'Silk-Wool Jacquard Blend',
    careInstructions: ['Dry clean only'],
    highlights: [
      'Double-welt chest pocket with silk pocket square',
      'Breathable jacquard weave suitable across seasons',
      'Hand-finished mandarin collar'
    ],
    isBestseller: true,
    isNewArrival: true
  },
  {
    id: 'vyo-men-03',
    name: 'Lucknowi Chikankari Mulberry Silk Kurta Set',
    brand: 'Awadh Thread Guild',
    category: 'fashion',
    subCategory: 'Men Festive Kurtas',
    tagline: 'Fine hand-embroidered shadow-work silk kurta with cotton pyjama',
    description:
      'Hand-embroidered over 72 hours by Awadhi Chikankari artisans on lustrous mulberry silk-cotton, balanced for festive mornings and evening receptions.',
    originalPrice: 8200,
    discountPrice: 5299,
    discountPercent: 35,
    rating: 4.7,
    reviewCount: 89,
    images: [
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-02.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-03.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200',
    badge: 'Handloom',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [{ name: 'Pearl Sand', hex: '#EAE0D0' }],
    inStock: true,
    stockQuantity: 24,
    artisanOrigin: 'Lucknow, Uttar Pradesh',
    fabricDetails: 'Mulberry Silk-Cotton Blend',
    careInstructions: ['Dry clean or gentle cold hand wash'],
    highlights: [
      'Authentic Awadhi bakhiya & phanda needlework',
      'Mother-of-pearl placket buttons',
      'Includes matching drawstring trouser'
    ],
    isTrending: true
  },

  // 2. JEWELLERY
  {
    id: 'vyo-jewel-01',
    name: 'Maharani Uncut Polki Emerald Choker',
    brand: 'Johari Bazaar Atelier',
    category: 'jewellery',
    subCategory: 'Polki Chokers',
    tagline: '22K gold vermeil over BIS 925 silver with uncut Polki & emerald drops',
    description:
      'Set in traditional jadau style by Jaipur kundan-polki karigars, this bridal choker features glass-filled uncut polki stones, hand-strung baroque pearls, and Zambian emerald beads.',
    originalPrice: 24999,
    discountPrice: 15999,
    discountPercent: 36,
    rating: 4.9,
    reviewCount: 287,
    images: [
      'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_df354b1d-b2cb-439b-b61e-c8b02ff29457.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_2.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200',
    colorImages: {
      'Emerald & Gold':
        'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200',
      'Ruby & Pearl':
        'https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200'
    },
    colorHoverImages: {
      'Emerald & Gold':
        'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200',
      'Ruby & Pearl':
        'https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC.jpg?width=1200'
    },
    colorGalleries: {
      'Emerald & Gold': [
        'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_df354b1d-b2cb-439b-b61e-c8b02ff29457.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_2.jpg?width=1200'
      ],
      'Ruby & Pearl': [
        'https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC.jpg?width=1200'
      ]
    },
    badge: 'BIS 925',
    sizes: ['Adjustable Silk Dori'],
    colors: [
      {
        name: 'Emerald & Gold',
        hex: '#065F46',
        image:
          'https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200'
      },
      {
        name: 'Ruby & Pearl',
        hex: '#9F1239',
        image:
          'https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 16,
    artisanOrigin: 'Johari Bazaar, Jaipur',
    fabricDetails: 'BIS 925 Sterling Silver with 22K Micron Gold Plating',
    careInstructions: ['Store in provided anti-tarnish zip pouch', 'Apply perfume before wearing'],
    highlights: [
      'Includes matching Polki stud-drop earrings',
      'Nickel-free hypoallergenic 925 sterling silver base',
      'Lifetime gold re-plating privilege at VYORA'
    ],
    warranty: 'Lifetime Plating Care & 925 Purity Certificate',
    featured: true,
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-jewel-02',
    name: 'Hyderabadi Nizami Baroque Pearl Jhumkas',
    brand: 'Deccan Gem Guild',
    category: 'jewellery',
    subCategory: 'Earrings & Jhumkas',
    tagline: 'Handcrafted temple gold-vermeil jhumkas with Basra-style pearl drops',
    description:
      'Intricately cast in 925 sterling silver and finished with antique temple patina, crowned with delicate freshwater pearl clusters.',
    originalPrice: 6800,
    discountPrice: 3999,
    discountPercent: 41,
    rating: 4.8,
    reviewCount: 194,
    images: [
      'https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9679copycopy.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200',
    badge: 'Flash Vault',
    sizes: ['Standard (14g pair)'],
    colors: [{ name: 'Antique Gold', hex: '#C59B27' }],
    inStock: true,
    stockQuantity: 32,
    artisanOrigin: 'Hyderabad, Telangana',
    highlights: [
      'Featherweight hollow-dome comfort for all-evening wear',
      'Push-back sterling silver post with supportive ear-lobe pad',
      'Velvet presentation box included'
    ],
    isFlashSale: true,
    isBestseller: true,
    isNewArrival: true
  },
  {
    id: 'vyo-jewel-03',
    name: 'Navratna 925 Silver Royal Kada',
    brand: 'Johari Bazaar Atelier',
    category: 'jewellery',
    subCategory: 'Bracelets & Kadas',
    tagline: 'Nine sacred gemstones set in hinged antique silver-gold bangle',
    description:
      'Inspired by Mughal court jewellery, this hinged oval kada houses nine hand-cut natural gemstones encircled by meenakari enamel work on the inner band.',
    originalPrice: 12900,
    discountPrice: 8999,
    discountPercent: 30,
    rating: 4.9,
    reviewCount: 132,
    images: [
      'https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066121.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066122.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200',
    badge: 'Meenakari',
    sizes: ['2.4', '2.6', '2.8'],
    colors: [{ name: 'Navratna Gold', hex: '#D4AF37' }],
    inStock: true,
    stockQuantity: 19,
    artisanOrigin: 'Jaipur, Rajasthan',
    highlights: [
      'Concealed screw-hinge clasp for effortless wrist fit',
      'Reversible hand-painted Jaipur meenakari interior',
      'Hallmarked 925 silver purity stamp'
    ],
    featured: true,
    isTrending: true
  },

  // 3. BEAUTY & AYURVEDA
  {
    id: 'vyo-beauty-01',
    name: '24K Swarna Kumkumadi Night Elixir',
    brand: 'Kottakkal Vaidya House',
    category: 'beauty',
    subCategory: 'Facial Serums & Oils',
    tagline: 'Cold-pressed 26-herb Kashmiri Mongra saffron & lotus radiance tailam',
    description:
      'Prepared in traditional bronze uruli vessels over 21 days using Pampore saffron, red sandalwood, vetiver, and pure sesame oil to visibly brighten and nourish overnight.',
    originalPrice: 3600,
    discountPrice: 2499,
    discountPercent: 31,
    rating: 4.9,
    reviewCount: 418,
    images: [
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_KumKumadi_Tailam_Oil_3.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_KumKumadi_Tailam_Oil_4.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200',
    badge: 'Ayush GMP',
    sizes: ['30ml Dropper', '50ml Atelier Reserve'],
    inStock: true,
    stockQuantity: 48,
    artisanOrigin: 'Kottakkal, Kerala',
    highlights: [
      '100% mineral-oil free, paraben-free, synthetic-fragrance free',
      'Infused with GI-certified Pampore saffron strands',
      'UV-shielded violet glass apothecary bottle'
    ],
    featured: true,
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-beauty-02',
    name: 'Kannauj Aged Assam Oudh Extrait de Parfum',
    brand: 'Noor-e-Kannauj',
    category: 'beauty',
    subCategory: 'Attars & Perfumes',
    tagline: 'Deg-bhapka copper-distilled agarwood & wild Bulgarian rose extrait',
    description:
      'Matured for 18 months in camel-skin kuppis before bottling, blending smoky Assam agarwood with Mysore sandalwood and Kannauj Damask rose.',
    originalPrice: 5400,
    discountPrice: 3899,
    discountPercent: 28,
    rating: 4.8,
    reviewCount: 176,
    images: [
      'https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200',
      'https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200',
      'https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-02.webp?width=1200',
      'https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-03.webp?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200',
    badge: 'Deg-Bhapka',
    sizes: ['15ml Attar', '50ml EDP'],
    inStock: true,
    stockQuantity: 34,
    artisanOrigin: 'Kannauj, Uttar Pradesh',
    highlights: [
      '32% pure parfum oil concentration for 12+ hour longevity',
      'Zero synthetic phthalates or harsh fixatives',
      'Hand-engraved brass travel cap'
    ],
    isNewArrival: true,
    isTrending: true
  },
  {
    id: 'vyo-beauty-03',
    name: 'Pushkar Damask Rose & Vetiver Facial Mist',
    brand: 'Kottakkal Vaidya House',
    category: 'beauty',
    subCategory: 'Hydrosols & Toners',
    tagline: 'Single-distillation steam hydrosol from dawn-picked Pushkar roses',
    description:
      'Pure first-run copper-still hydrosol harvested at sunrise in Pushkar, balancing skin pH and refreshing complexion throughout humid days.',
    originalPrice: 1450,
    discountPrice: 999,
    discountPercent: 31,
    rating: 4.8,
    reviewCount: 229,
    images: [
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_Rosewater_listing_image.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_Rosewater_listing_image.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200',
    badge: 'Budget Buy',
    sizes: ['100ml Mist', '200ml Mist'],
    inStock: true,
    stockQuantity: 64,
    artisanOrigin: 'Pushkar, Rajasthan',
    highlights: [
      'Single-ingredient pure steam-distilled Rosa damascena',
      'Alcohol-free fine micro-atomizer spray',
      'Soothes post-sun sensitivity'
    ],
    isBudgetFriendly: true,
    isBestseller: true
  },

  // 4. ELECTRONICS & AUDIO
  {
    id: 'vyo-elec-01',
    name: 'Malhar Teak & Brass Bluetooth Speaker',
    brand: 'Swar Acoustic Studio',
    category: 'electronics',
    subCategory: 'Wireless Speakers',
    tagline: '60W warm acoustic walnut & solid brass wireless studio speaker',
    description:
      'Acoustic-grade Malabar teak enclosure paired with spun-brass rotary volume dials, dual 30W neodymium drivers, Bluetooth 5.3 aptX HD, and 18-hour USB-C battery life.',
    originalPrice: 16999,
    discountPrice: 11499,
    discountPercent: 32,
    rating: 4.9,
    reviewCount: 263,
    images: [
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200',
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/side__67159__35146__22586.png?width=1200',
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/top__23930__60873__11486.png?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200',
    colorImages: {
      'Warm Teak & Brass':
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200',
      'Ebony Walnut':
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200'
    },
    colorHoverImages: {
      'Warm Teak & Brass':
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200',
      'Ebony Walnut':
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-CE_HR_Product_01.png?width=1200'
    },
    colorGalleries: {
      'Warm Teak & Brass': [
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200',
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/side__67159__35146__22586.png?width=1200',
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/top__23930__60873__11486.png?width=1200'
      ],
      'Ebony Walnut': [
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200',
        'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-CE_HR_Product_01.png?width=1200'
      ]
    },
    badge: 'Flagship Audio',
    sizes: ['Studio 60W'],
    colors: [
      {
        name: 'Warm Teak & Brass',
        hex: '#8B5A2B',
        image:
          'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200'
      },
      {
        name: 'Ebony Walnut',
        hex: '#292524',
        image:
          'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 21,
    artisanOrigin: 'Bengaluru Acoustic Lab',
    dimensions: '34 cm × 16 cm × 18 cm',
    weight: '2.8 kg',
    highlights: [
      'Bluetooth 5.3 + 3.5mm Aux + USB-C DAC lossless playback',
      'Hand-oiled solid teak cabinet for natural bass resonance',
      '18-hour rechargeable battery with fast PD charging'
    ],
    warranty: '1-Year VYORA Direct Replacement Warranty',
    featured: true,
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-elec-02',
    name: 'ChronoHeritage AMOLED Leather Smartwatch',
    brand: 'Swar Acoustic Studio',
    category: 'electronics',
    subCategory: 'Smart Wearables',
    tagline: '1.43" sapphire-glass AMOLED display with full-grain Jaipur leather strap',
    description:
      'Combines timeless mechanical watch proportions with a crisp 1000-nit AMOLED dial, Bluetooth calling, SpO2 & heart-rate telemetry, and 10-day battery endurance.',
    originalPrice: 12999,
    discountPrice: 7799,
    discountPercent: 40,
    rating: 4.8,
    reviewCount: 185,
    images: [
      'https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200',
      'https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200',
      'https://cdn.shopify.com/s/files/1/0997/6284/files/9_02f3fd44-6a5e-4246-bbf1-791cb50fd528.png?width=1200',
      'https://cdn.shopify.com/s/files/1/0997/6284/files/5_161dacbc-44af-468f-b38b-1881199d7ec2.png?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200',
    colorImages: {
      'Cognac & Gold':
        'https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200',
      'Graphite Steel':
        'https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200'
    },
    colorHoverImages: {
      'Cognac & Gold':
        'https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200',
      'Graphite Steel':
        'https://cdn.shopify.com/s/files/1/0997/6284/files/5_3264364b-72e3-48f2-b8b0-1b110c38c646.png?width=1200'
    },
    colorGalleries: {
      'Cognac & Gold': [
        'https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200',
        'https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200',
        'https://cdn.shopify.com/s/files/1/0997/6284/files/9_02f3fd44-6a5e-4246-bbf1-791cb50fd528.png?width=1200',
        'https://cdn.shopify.com/s/files/1/0997/6284/files/5_161dacbc-44af-468f-b38b-1881199d7ec2.png?width=1200'
      ],
      'Graphite Steel': [
        'https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200',
        'https://cdn.shopify.com/s/files/1/0997/6284/files/5_3264364b-72e3-48f2-b8b0-1b110c38c646.png?width=1200'
      ]
    },
    badge: 'Flash Vault',
    sizes: ['44mm Dial'],
    colors: [
      {
        name: 'Cognac & Gold',
        hex: '#92400E',
        image:
          'https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200'
      },
      {
        name: 'Graphite Steel',
        hex: '#374151',
        image:
          'https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 29,
    artisanOrigin: 'Bengaluru & Jaipur',
    highlights: [
      'IP68 water resistance & sapphire-coated crystal glass',
      'Dual strap pack: vegetable-tanned leather + fluoroelastomer sport',
      '10-day battery life with magnetic fast dock'
    ],
    warranty: '1-Year Indian Service Warranty',
    isFlashSale: true,
    isNewArrival: true
  },
  {
    id: 'vyo-elec-03',
    name: 'Raaga Hybrid ANC Over-Ear Headphones',
    brand: 'Swar Acoustic Studio',
    category: 'electronics',
    subCategory: 'Headphones',
    tagline: '42dB adaptive noise cancellation with lambskin memory earcups',
    description:
      'Tuned for rich vocals and classical acoustics with 40mm beryllium-coated drivers, multipoint Bluetooth 5.3, and 45 hours of playback.',
    originalPrice: 10999,
    discountPrice: 6999,
    discountPercent: 36,
    rating: 4.7,
    reviewCount: 142,
    images: [
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200',
    sizes: ['One Size'],
    colors: [{ name: 'Burgundy & Brushed Brass', hex: '#5B112B' }],
    inStock: true,
    stockQuantity: 25,
    highlights: [
      'Up to 42dB hybrid ANC with transparency mode',
      '45-hour battery + 10-min USB-C quick charge for 5 hours',
      'Hardcanvas linen travel case included'
    ],
    isTrending: true
  },

  // 5. HOME & LIVING
  {
    id: 'vyo-home-01',
    name: 'Moradabad Hand-Hammered Brass Urli',
    brand: 'Peetal Craft Guild',
    category: 'home',
    subCategory: 'Brassware & Decor',
    tagline: 'Heavy-gauge solid peetal lotus urli bowl for floating florals',
    description:
      'Cast and hand-planished in Moradabad by fourth-generation brass artisans, featuring a scalloped lotus rim and gleaming satin-gold finish ideal for foyers and courtyards.',
    originalPrice: 6499,
    discountPrice: 4199,
    discountPercent: 35,
    rating: 4.9,
    reviewCount: 274,
    images: [
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200',
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200',
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_C_result.webp?width=1200',
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_D_result.webp?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200',
    badge: 'Solid Peetal',
    sizes: ['12-Inch Diameter', '16-Inch Grand'],
    colors: [{ name: 'Antique Brass', hex: '#B8860B' }],
    inStock: true,
    stockQuantity: 28,
    artisanOrigin: 'Moradabad, Uttar Pradesh',
    dimensions: '30.5 cm × 30.5 cm × 11 cm',
    weight: '1.9 kg',
    careInstructions: ['Wipe dry after floral use', 'Polish gently with tamarind or brass care cloth'],
    highlights: [
      '100% solid virgin brass — zero zinc-alloy fillers',
      'Lacquer-sealed rim for lasting lustre',
      'Perfect for festive diyas and rose petals'
    ],
    featured: true,
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-home-02',
    name: 'Sanganer Block-Printed Mulmul Cotton Dohar',
    brand: 'Jaipur Block House',
    category: 'home',
    subCategory: 'Bedding & Dohars',
    tagline: '3-layer breathable hand-block printed Jaipur summer quilt',
    description:
      'Hand-stamped with carved teak blocks using natural indigo and madder dyes over three featherlight layers of 100% pure cotton mulmul.',
    originalPrice: 4800,
    discountPrice: 2999,
    discountPercent: 38,
    rating: 4.8,
    reviewCount: 203,
    images: [
      'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_2_8abefed8-7b59-460c-ba1c-ffdb023884f9.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_3_b62336a6-20bf-40a9-8440-dbe7dcaad1ac.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200',
    colorImages: {
      'Madder Rose & Ivory':
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200',
      'Indigo Botanical':
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200'
    },
    colorHoverImages: {
      'Madder Rose & Ivory':
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200',
      'Indigo Botanical':
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2533-771617_l.jpg?width=1200'
    },
    colorGalleries: {
      'Madder Rose & Ivory': [
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_2_8abefed8-7b59-460c-ba1c-ffdb023884f9.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_3_b62336a6-20bf-40a9-8440-dbe7dcaad1ac.jpg?width=1200'
      ],
      'Indigo Botanical': [
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2533-771617_l.jpg?width=1200'
      ]
    },
    badge: 'Flash Vault',
    sizes: ['Single (150×225cm)', 'King (230×250cm)'],
    colors: [
      {
        name: 'Madder Rose & Ivory',
        hex: '#9F1239',
        image:
          'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200'
      },
      {
        name: 'Indigo Botanical',
        hex: '#1E3A8A',
        image:
          'https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 35,
    artisanOrigin: 'Sanganer, Jaipur',
    highlights: [
      'Ultra-soft 3-ply pure combed cotton mulmul',
      'Reversible hand-block floral motifs',
      'Machine washable on gentle cycle'
    ],
    isFlashSale: true,
    isNewArrival: true
  },
  {
    id: 'vyo-home-03',
    name: 'Saharanpur Carved Sheesham Ambient Lamp',
    brand: 'Peetal Craft Guild',
    category: 'home',
    subCategory: 'Lighting & Lamps',
    tagline: 'Hand-lattice rosewood table lamp with warm linen drum shade',
    description:
      'Carved from seasoned North Indian Sheesham wood with geometric jaali lattice panels that cast warm amber patterns across bedside tables and study corners.',
    originalPrice: 5900,
    discountPrice: 3799,
    discountPercent: 36,
    rating: 4.8,
    reviewCount: 117,
    images: [
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200',
    sizes: ['38 cm Height'],
    colors: [{ name: 'Natural Rosewood', hex: '#5C3A21' }],
    inStock: true,
    stockQuantity: 19,
    artisanOrigin: 'Saharanpur, Uttar Pradesh',
    highlights: [
      'Includes warm-white E27 LED bulb & braided fabric cord',
      'Hand-carved solid Sheesham hardwood base',
      'BIS-certified inline switch and Indian 2-pin plug'
    ],
    isTrending: true
  },

  // 6. FOOTWEAR
  {
    id: 'vyo-foot-01',
    name: 'Zardozi Crimson Bridal Velvet Juttis',
    brand: 'Patiala Heritage Footwear',
    category: 'footwear',
    subCategory: 'Bridal Juttis',
    tagline: 'Hand-embroidered silk velvet juttis with double-cushioned sole',
    description:
      'Crafted in Patiala with metallic dabka, pearl, and nakshi zardozi over plush crimson velvet, lined with supple vegetable-tanned leather and memory-foam cushioning.',
    originalPrice: 4499,
    discountPrice: 2899,
    discountPercent: 36,
    rating: 4.9,
    reviewCount: 342,
    images: [
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/5_f445e32d-fad4-460b-a411-4f07f38e6f77.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_a7c8429b-9e8b-48e4-b40e-d0f0b7a955e3.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200',
    colorImages: {
      'Crimson Velvet':
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200',
      'Antique Gold':
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200'
    },
    colorHoverImages: {
      'Crimson Velvet':
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200',
      'Antique Gold':
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1bcb27ea-ea2e-4917-8388-39b6a979cc5d.jpg?width=1200'
    },
    colorGalleries: {
      'Crimson Velvet': [
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/5_f445e32d-fad4-460b-a411-4f07f38e6f77.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_a7c8429b-9e8b-48e4-b40e-d0f0b7a955e3.jpg?width=1200'
      ],
      'Antique Gold': [
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1bcb27ea-ea2e-4917-8388-39b6a979cc5d.jpg?width=1200'
      ]
    },
    badge: 'Bestseller',
    sizes: ['EU 36 / UK 3', 'EU 37 / UK 4', 'EU 38 / UK 5', 'EU 39 / UK 6', 'EU 40 / UK 7'],
    colors: [
      {
        name: 'Crimson Velvet',
        hex: '#7A1438',
        image:
          'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200'
      },
      {
        name: 'Antique Gold',
        hex: '#C59B27',
        image:
          'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 40,
    artisanOrigin: 'Patiala, Punjab',
    highlights: [
      'Anti-bite heel collar with memory foam footbed',
      'Non-slip textured natural leather outsole',
      'Includes satin dust bag for storage'
    ],
    featured: true,
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-foot-02',
    name: 'Jodhpur Hand-Sewn Tan Leather Mojaris',
    brand: 'Marwar Leather Craft',
    category: 'footwear',
    subCategory: 'Men Mojaris',
    tagline: 'Burnished chestnut buffalo leather mojaris for sherwanis & kurtas',
    description:
      'Hand-stitched in Jodhpur with waxed cotton thread and natural cushioned arch insoles that mold to your stride.',
    originalPrice: 4999,
    discountPrice: 3299,
    discountPercent: 34,
    rating: 4.8,
    reviewCount: 158,
    images: [
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9705.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG6886-a-a.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200',
    sizes: ['UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'],
    colors: [{ name: 'Burnished Chestnut', hex: '#78350F' }],
    inStock: true,
    stockQuantity: 28,
    artisanOrigin: 'Jodhpur, Rajasthan',
    highlights: [
      'Full-grain hand-burnished leather upper',
      'Breathable leather lining prevents moisture buildup',
      'Reinforced heel counter for festive longevity'
    ],
    isNewArrival: true
  },
  {
    id: 'vyo-foot-03',
    name: 'Zari Champagne Metallic Block Heels',
    brand: 'Patiala Heritage Footwear',
    category: 'footwear',
    subCategory: 'Festive Heels',
    tagline: '2.5-inch cushioned block-heel mules woven with antique zari',
    description:
      'Designed for effortless outdoor sangeet & reception comfort with a broad balanced block heel and hand-braided metallic straps.',
    originalPrice: 5200,
    discountPrice: 3499,
    discountPercent: 33,
    rating: 4.7,
    reviewCount: 121,
    images: [
      'https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200',
    sizes: ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40'],
    colors: [{ name: 'Champagne Gold', hex: '#D4AF37' }],
    inStock: true,
    stockQuantity: 22,
    highlights: [
      '2.5-inch lawn-friendly wide block heel',
      'Memory-gel forefoot padding',
      'Vegan metallic zari upper'
    ],
    isTrending: true
  },

  // 7. BAGS & LUGGAGE
  {
    id: 'vyo-bags-01',
    name: 'Royal Bengal Leather Duffle Bag',
    brand: 'Shantiniketan Saddlery',
    category: 'bags',
    subCategory: 'Travel Duffles',
    tagline: 'Full-grain vegetable-tanned cabin weekender with solid brass hardware',
    description:
      'Hand-crafted from oiled full-grain buffalo leather that develops a rich cognac patina over decades, sized for domestic and international cabin overhead compartments.',
    originalPrice: 14500,
    discountPrice: 9499,
    discountPercent: 34,
    rating: 4.9,
    reviewCount: 211,
    images: [
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5014.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5015.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200',
    colorImages: {
      'Heritage Cognac':
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200',
      'Espresso Brown':
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200'
    },
    colorHoverImages: {
      'Heritage Cognac':
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200',
      'Espresso Brown':
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3918.jpg?width=1200'
    },
    colorGalleries: {
      'Heritage Cognac': [
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5014.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5015.jpg?width=1200'
      ],
      'Espresso Brown': [
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3918.jpg?width=1200'
      ]
    },
    badge: 'Full-Grain',
    sizes: ['45L Cabin Weekender'],
    colors: [
      {
        name: 'Heritage Cognac',
        hex: '#7C2D12',
        image:
          'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200'
      },
      {
        name: 'Espresso Brown',
        hex: '#3F271E',
        image:
          'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 18,
    artisanOrigin: 'Kolkata Leather Atelier',
    dimensions: '52 cm × 26 cm × 28 cm',
    highlights: [
      'Heavy-gauge YKK brass zippers & detachable shoulder strap',
      'Padded 16-inch laptop compartment + dedicated shoe pocket',
      'Cotton-canvas herringbone lining'
    ],
    featured: true,
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-bags-02',
    name: 'Begum Zardozi Velvet Bridal Potli',
    brand: 'Delhi Trousseau Co.',
    category: 'bags',
    subCategory: 'Potlis & Clutches',
    tagline: 'Hand-beaded pearl drawstring potli with braided gold sling',
    description:
      'Sumptuous raw-silk velvet pouch adorned with glass pearls, zardozi floral medallions, and tassel-tipped satin drawstrings.',
    originalPrice: 3800,
    discountPrice: 2499,
    discountPercent: 34,
    rating: 4.8,
    reviewCount: 184,
    images: [
      'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE3.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE4.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200',
    colorImages: {
      'Wine Maroon':
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200',
      'Champagne Ivory':
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200'
    },
    colorHoverImages: {
      'Wine Maroon':
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200',
      'Champagne Ivory':
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE2-1.jpg?width=1200'
    },
    colorGalleries: {
      'Wine Maroon': [
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE3.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE4.jpg?width=1200'
      ],
      'Champagne Ivory': [
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE2-1.jpg?width=1200'
      ]
    },
    sizes: ['Fits 6.7" Phone + Essentials'],
    colors: [
      {
        name: 'Wine Maroon',
        hex: '#5B112B',
        image:
          'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200'
      },
      {
        name: 'Champagne Ivory',
        hex: '#E6D7C3',
        image:
          'https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 36,
    highlights: [
      'Spacious gusseted base fits smartphone, keys, and lip colour',
      'Detachable braided gold pearl wrist handle',
      'Satin interior pocket'
    ],
    isNewArrival: true
  },
  {
    id: 'vyo-bags-03',
    name: 'Jaipur Canvas & Saddle Leather Work Tote',
    brand: 'Shantiniketan Saddlery',
    category: 'bags',
    subCategory: 'Work Totes',
    tagline: 'Waxed 18oz cotton canvas structured tote with 15" laptop sleeve',
    description:
      'Everyday urban work tote combining water-resistant waxed Jaipur canvas with full-grain bridle leather handles and solid brass rivets.',
    originalPrice: 6900,
    discountPrice: 4499,
    discountPercent: 35,
    rating: 4.8,
    reviewCount: 97,
    images: [
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200',
    sizes: ['15-Inch Laptop'],
    colors: [{ name: 'Sand & Tan', hex: '#A8896C' }],
    inStock: true,
    stockQuantity: 24,
    highlights: [
      'Water-repellent 18oz waxed heritage canvas',
      'Fits 15-inch MacBook / ultrabook securely',
      'Key leash and twin bottle pockets inside'
    ],
    isTrending: true
  },

  // 8. TOYS & GAMES
  {
    id: 'vyo-toys-01',
    name: 'Channapatna Vegetable-Dyed Rainbow Stacker',
    brand: 'Kaveri Woodcraft',
    category: 'toys',
    subCategory: 'Wooden Toys',
    tagline: 'GI-tagged ivory-wood Montessori stacking rings with natural lac dye',
    description:
      'Turned on traditional lathes in Channapatna using Wrightia tinctoria wood and glazed exclusively with organic vegetable pigments and beeswax.',
    originalPrice: 1899,
    discountPrice: 1299,
    discountPercent: 32,
    rating: 4.9,
    reviewCount: 154,
    images: [
      'https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200',
    badge: 'GI Tagged',
    sizes: ['9-Piece Set'],
    inStock: true,
    stockQuantity: 42,
    artisanOrigin: 'Channapatna, Karnataka',
    highlights: [
      '100% food-grade vegetable dyes — zero lead or synthetic lacquer',
      'Smooth rounded child-safe edges',
      'Unbleached cotton storage pouch included'
    ],
    isBestseller: true,
    isBudgetFriendly: true
  },
  {
    id: 'vyo-toys-02',
    name: 'Amritsar Weighted Sheesham & Boxwood Chess Set',
    brand: 'Kaveri Woodcraft',
    category: 'toys',
    subCategory: 'Board Games',
    tagline: '17-inch inlaid folding rosewood chessboard with Staunton pieces',
    description:
      'Tournament-proportioned Staunton chessmen hand-carved from golden boxwood and dark Sheesham with green felt bases and magnetic storage tray.',
    originalPrice: 6499,
    discountPrice: 4399,
    discountPercent: 32,
    rating: 4.9,
    reviewCount: 109,
    images: [
      'https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200',
    badge: 'Heirloom',
    sizes: ['17-Inch Board (3.75" King)'],
    inStock: true,
    stockQuantity: 17,
    artisanOrigin: 'Amritsar, Punjab',
    highlights: [
      'Double-weighted pieces with cushioned billiard-felt bases',
      'Includes 2 extra queens & velvet-lined storage slots',
      'Hand-rubbed beeswax satin sheen'
    ],
    featured: true,
    isNewArrival: true
  },

  // 9. BOOKS & STATIONERY
  {
    id: 'vyo-stat-01',
    name: 'Sanganer Hand-Bound Khadi Cotton Journal',
    brand: 'Kagzi Paper Guild',
    category: 'stationery',
    subCategory: 'Journals & Notebooks',
    tagline: '200gsm deckle-edge recycled cotton rag paper with brass clasp',
    description:
      'Hand-sewn in Sanganer using traditional Coptic stitch binding over acid-free 100% cotton khadi paper that handles fountain pen inks and watercolour washes without bleed.',
    originalPrice: 1499,
    discountPrice: 949,
    discountPercent: 37,
    rating: 4.8,
    reviewCount: 205,
    images: [
      'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200',
    colorImages: {
      'Royal Indigo':
        'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200',
      'Burgundy Wine':
        'https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200'
    },
    colorHoverImages: {
      'Royal Indigo':
        'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200',
      'Burgundy Wine':
        'https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200'
    },
    colorGalleries: {
      'Royal Indigo': [
        'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200'
      ],
      'Burgundy Wine': [
        'https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200',
        'https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200'
      ]
    },
    badge: 'Cotton Rag',
    sizes: ['A5 (160 Pages)'],
    colors: [
      {
        name: 'Royal Indigo',
        hex: '#1E3A8A',
        image:
          'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200'
      },
      {
        name: 'Burgundy Wine',
        hex: '#5B112B',
        image:
          'https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200'
      }
    ],
    inStock: true,
    stockQuantity: 55,
    artisanOrigin: 'Sanganer, Jaipur',
    highlights: [
      'Tree-free 200gsm archival cotton rag sheets',
      'Lays completely flat 180° for sketching and writing',
      'Hand-cast solid brass lock clasp'
    ],
    isBestseller: true,
    isBudgetFriendly: true
  },
  {
    id: 'vyo-stat-02',
    name: 'Solid Brass Atelier Fountain Pen & Ink Set',
    brand: 'Kagzi Paper Guild',
    category: 'stationery',
    subCategory: 'Writing Instruments',
    tagline: 'Precision-machined unlacquered brass pen with German iridium nib',
    description:
      'Balanced hexagonal solid brass barrel engineered to develop a personal patina, paired with a smooth Fine-point iridium nib and 30ml walnut-brown bottled ink.',
    originalPrice: 3900,
    discountPrice: 2699,
    discountPercent: 31,
    rating: 4.9,
    reviewCount: 88,
    images: [
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200',
    sizes: ['Fine Nib (0.5mm)'],
    inStock: true,
    stockQuantity: 30,
    artisanOrigin: 'Pune, Maharashtra',
    highlights: [
      'Includes brass converter + 2 international ink cartridges',
      '30ml botanical sepia fountain pen ink bottle',
      'Presented in cedarwood desk tray'
    ],
    isNewArrival: true
  },

  // 10. SPORTS & FITNESS
  {
    id: 'vyo-fit-01',
    name: 'Rishikesh Organic Cork & Natural Rubber Yoga Mat',
    brand: 'Prana Earth Atelier',
    category: 'fitness',
    subCategory: 'Yoga Mats',
    tagline: '5mm extra-grip antimicrobial cork surface with laser alignment lines',
    description:
      'Crafted from sustainably harvested high-density cork bonded to biodegradable natural tree rubber—delivering superior wet grip as your practice warms up.',
    originalPrice: 4500,
    discountPrice: 2999,
    discountPercent: 33,
    rating: 4.9,
    reviewCount: 173,
    images: [
      'https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200',
    badge: 'PVC Free',
    sizes: ['183cm × 66cm (5mm)'],
    inStock: true,
    stockQuantity: 34,
    artisanOrigin: 'Rishikesh & Kochi',
    highlights: [
      'Zero PVC, TPE, or synthetic chemical adhesives',
      'Includes woven organic cotton carry strap',
      'Naturally antimicrobial & odour-resistant surface'
    ],
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-fit-02',
    name: 'Hammered Pure Tamba Copper Hydration Flask (1L)',
    brand: 'Prana Earth Atelier',
    category: 'fitness',
    subCategory: 'Hydration & Copperware',
    tagline: '99.7% pure food-grade copper Ayurvedic vessel with leakproof seal',
    description:
      'Hand-hammered single-sheet pure copper water bottle with food-grade silicone washer cap for spill-free studio and travel hydration.',
    originalPrice: 1999,
    discountPrice: 1299,
    discountPercent: 35,
    rating: 4.8,
    reviewCount: 267,
    images: [
      'https://cdn.shopify.com/s/files/1/0615/5606/4462/files/1_cf434c31-3d40-4fee-9d35-f12d9f5257e8.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0615/5606/4462/files/1_cf434c31-3d40-4fee-9d35-f12d9f5257e8.jpg?width=1200',
    badge: 'Pure Tamba',
    sizes: ['1000 ml'],
    inStock: true,
    stockQuantity: 52,
    artisanOrigin: 'Moradabad, Uttar Pradesh',
    highlights: [
      'Joint-free spun pure copper body',
      'Natural Ayurvedic Tamra Jal trace mineral infusion',
      'Recyclable kraft gift cylinder'
    ],
    isBudgetFriendly: true,
    isNewArrival: true
  },

  // 11. GOURMET PANTRY (ESSENTIALS)
  {
    id: 'vyo-ess-01',
    name: 'A2 Gir Cow Bilona Ashwagandha Cultured Ghee',
    brand: 'Vedic Harvest Reserve',
    category: 'essentials',
    subCategory: 'A2 Ghee & Elixirs',
    tagline: 'Slow-churned wooden bilona cultured ghee infused with Nagori ashwagandha',
    description:
      'Prepared in small batches from grass-fed Gir cow curd hand-churned in clay pots before sunrise, gently infused with restorative root botanicals.',
    originalPrice: 2299,
    discountPrice: 1599,
    discountPercent: 30,
    rating: 4.9,
    reviewCount: 319,
    images: [
      'https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeFOP.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeFOP.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200',
    badge: 'Bilona Method',
    sizes: ['500ml Glass Jar'],
    inStock: true,
    stockQuantity: 44,
    artisanOrigin: 'Satara, Maharashtra',
    highlights: [
      'Traditional curd-churned bilona process (not cream-separated)',
      'Lab-tested A2 beta-casein purity',
      'Amber UV-protected glass jar'
    ],
    featured: true,
    isBestseller: true
  },
  {
    id: 'vyo-ess-02',
    name: 'Pampore GI-Tagged Grade-A1 Mongra Saffron',
    brand: 'Vedic Harvest Reserve',
    category: 'essentials',
    subCategory: 'Spices & Saffron',
    tagline: 'Pure crimson stigma strands from the autumn harvest in Pampore, Kashmir',
    description:
      'Hand-picked Grade-A1 Mongra kesar containing only deep-red stigma tips for rich colour, floral aroma, and potent crocin concentration.',
    originalPrice: 1850,
    discountPrice: 1299,
    discountPercent: 30,
    rating: 4.9,
    reviewCount: 254,
    images: [
      'https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200',
    badge: 'GI Certified',
    sizes: ['2g Keepsake Tin', '5g Reserve Tin'],
    inStock: true,
    stockQuantity: 60,
    artisanOrigin: 'Pampore, Kashmir',
    highlights: [
      'ISO 3632 Category-I certified crocin > 240',
      'Zero yellow styles or artificial dye',
      'Airtight brass-finish apothecary tin'
    ],
    isBudgetFriendly: true,
    isTrending: true
  },

  // 12. GIFTS & HAMPERS
  {
    id: 'vyo-gift-01',
    name: 'The Royal Heritage Festive Keepsake Trunk',
    brand: 'VYORA Atelier Gifting',
    category: 'gifting',
    subCategory: 'Festive Trunks',
    tagline: 'Handcrafted velvet trunk with brass diya, Assam oudh candle & Darjeeling tea',
    description:
      'An opulent gifting chest curated for weddings, Diwali, and housewarmings—housing twin Moradabad brass diyas, a hand-poured sandalwood-oudh soy candle, 100g Darjeeling first flush tea, and roasted Kashmiri almonds.',
    originalPrice: 6999,
    discountPrice: 4499,
    discountPercent: 36,
    rating: 4.9,
    reviewCount: 198,
    images: [
      'https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200',
    badge: 'Luxury Trunk',
    sizes: ['4-Piece Curated Trunk'],
    inStock: true,
    stockQuantity: 27,
    artisanOrigin: 'Pune & Pan-India Guilds',
    highlights: [
      'Reusable heirloom velvet & brass-clasped keepsake trunk',
      'Includes personalized wax-sealed gold foil note card',
      'Direct insured delivery across India'
    ],
    featured: true,
    isBestseller: true,
    isTrending: true
  },
  {
    id: 'vyo-gift-02',
    name: 'Serene Sanctuary Spa & Botanical Gift Box',
    brand: 'VYORA Atelier Gifting',
    category: 'gifting',
    subCategory: 'Wellness Hampers',
    tagline: 'Kumkumadi trial elixir, Pushkar rose mist & handwoven khadi towel',
    description:
      'Thoughtfully composed wellness box bringing together Kottakkal botanical skincare and a handloom organic cotton facial towel in a rigid gold-embossed box.',
    originalPrice: 3999,
    discountPrice: 2599,
    discountPercent: 35,
    rating: 4.8,
    reviewCount: 136,
    images: [
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200',
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200'
    ],
    primaryImage:
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200',
    secondaryImage:
      'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200',
    sizes: ['3-Piece Wellness Box'],
    inStock: true,
    stockQuantity: 31,
    artisanOrigin: 'Pune, Maharashtra',
    highlights: [
      'Travel-friendly apothecary glass bottles',
      '100% pure unbleached khadi cotton waffle towel',
      'Ready-to-gift satin ribbon packaging'
    ],
    isNewArrival: true
  }
];
