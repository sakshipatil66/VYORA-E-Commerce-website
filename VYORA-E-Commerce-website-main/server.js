// ../server.ts
import dotenv from "dotenv";
import express from "express";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash, createHmac, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

// ../src/data/products.ts
var INITIAL_PRODUCTS = [
  {
    "id": "vyo-fash-01",
    "name": "Varanasi Raw Silk Zari Embroidered Sherwani Set",
    "brand": "Vyora Heritage Couture",
    "category": "fashion",
    "subCategory": "Men's Ethnic Wear",
    "tagline": "Hand-loomed Mulberry silk adorned with antique dabka and zardozi work",
    "description": "An ode to imperial Mughal artistry, this deep burgundy raw silk sherwani features intricate hand-embroidered dabka work along the mandarin collar, placket, and cuffs. Comes tailored with churidar trousers and a tissue stole with resham borders.",
    "originalPrice": 28999,
    "discountPrice": 19999,
    "discountPercent": 31,
    "rating": 4.9,
    "reviewCount": 84,
    "images": [
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_12e3a674-85bb-4560-b97d-e9b229286209.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_65e3689e-e20e-417c-abd4-767781159e89.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200",
    "colorImages": {
      "Wine Burgundy": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200",
      "Royal Ivory": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200",
      "Midnight Navy": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200"
    },
    "badge": "Heritage Handloom",
    "sizes": [
      "38 (S)",
      "40 (M)",
      "42 (L)",
      "44 (XL)",
      "46 (XXL)"
    ],
    "colors": [
      {
        "name": "Wine Burgundy",
        "hex": "#5B112B",
        "image": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200"
      },
      {
        "name": "Royal Ivory",
        "hex": "#FDFBF7",
        "image": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200"
      },
      {
        "name": "Midnight Navy",
        "hex": "#1E293B",
        "image": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 14,
    "artisanOrigin": "Varanasi Weavers Guild, Uttar Pradesh",
    "fabricDetails": "100% Pure Katan Raw Silk with metallic copper zari thread",
    "dimensions": "Sherwani Length: 44 inches \xB7 Churidar Length: 42 inches",
    "weight": "1.4 kg (Set)",
    "careInstructions": [
      "Strictly Dry Clean Only",
      "Store in muslin cloth wrapper",
      "Iron with low heat steam"
    ],
    "highlights": [
      "Pure handloom silk certified by Silk Mark India",
      "Includes matching pleated tissue dupatta",
      "Handcrafted brass buttons with mother of pearl inlay",
      "Tailored fit with comfort satin lining"
    ],
    "warranty": "Lifetime Handloom Zari Authenticity Guarantee",
    "returnPolicy": "7-Day Doorstep Reverse Pickup & Free Replacement",
    "qaList": [
      {
        "id": "qa-1",
        "question": "Does the sherwani set include pants and stole?",
        "answer": "Yes, it is a complete 3-piece set comprising the tailored raw silk sherwani, cotton-silk churidar pants, and coordinating embroidered tissue stole.",
        "askedBy": "Devendra P.",
        "date": "18 Oct 2026"
      }
    ],
    "frequentlyBoughtTogetherIds": [
      "vyo-foot-01",
      "vyo-jewel-01"
    ],
    "featured": true,
    "isBestseller": true,
    "colorHoverImages": {
      "Wine Burgundy": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200",
      "Royal Ivory": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_2_51e0f5c8-e49f-4b9e-8c2b-0534489f282f.jpg?width=1200",
      "Midnight Navy": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-02.jpg?width=1200"
    },
    "colorGalleries": {
      "Wine Burgundy": [
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_12e3a674-85bb-4560-b97d-e9b229286209.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_65e3689e-e20e-417c-abd4-767781159e89.jpg?width=1200"
      ],
      "Royal Ivory": [
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_2_51e0f5c8-e49f-4b9e-8c2b-0534489f282f.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_4.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_5.jpg?width=1200"
      ],
      "Midnight Navy": [
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-02.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-03.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-04.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-fash-07",
    "name": "Kashi Pure Katan Silk Zari Shikaargah Banarasi Saree",
    "brand": "Vyora Heritage Looms",
    "category": "fashion",
    "subCategory": "Sarees & Weaves",
    "tagline": "GI-tagged Varanasi kadhua weave in pure mulberry katan silk with antique gold zari",
    "description": "Woven over 21 days on traditional Varanasi pit-looms, this heirloom Katan silk Banarasi saree showcases intricate kadhua floral jaal and royal pallu borders. Accompanied by an unstitched pure silk zari-bordered blouse piece and Silk Mark certificate.",
    "originalPrice": 34500,
    "discountPrice": 23999,
    "discountPercent": 30,
    "rating": 4.97,
    "reviewCount": 128,
    "images": [
      "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree69.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree16.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200",
    "colorImages": {
      "Sindoor Crimson": "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200",
      "Panna Emerald": "https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200"
    },
    "colorHoverImages": {
      "Sindoor Crimson": "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200",
      "Panna Emerald": "https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2257.jpg?width=1200"
    },
    "colorGalleries": {
      "Sindoor Crimson": [
        "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree69.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree16.jpg?width=1200"
      ],
      "Panna Emerald": [
        "https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2257.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2271.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2255.jpg?width=1200"
      ]
    },
    "badge": "Silk Mark Certified",
    "sizes": [
      "5.5m Saree + 0.9m Unstitched Blouse"
    ],
    "colors": [
      {
        "name": "Sindoor Crimson",
        "hex": "#991B1B",
        "image": "https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200"
      },
      {
        "name": "Panna Emerald",
        "hex": "#065F46",
        "image": "https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 9,
    "artisanOrigin": "Madanpura Loom Cluster, Varanasi",
    "fabricDetails": "100% Pure Mulberry Katan Silk with Tested Zari",
    "dimensions": "Length: 6.4 meters (including blouse piece) \xB7 Width: 45 inches",
    "weight": "780 g",
    "careInstructions": [
      "Dry Clean Only",
      "Refold every 3 months in pure cotton mulmul cloth"
    ],
    "highlights": [
      "Authentic Kadhua technique with zero float threads on reverse",
      "Includes official Silk Mark India hologram tag",
      "Rich zari pallu with traditional Banarasi tassels",
      "Passed 3-stage loom master inspection"
    ],
    "warranty": "Lifetime Silk Purity & Zari Authenticity Certificate",
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "frequentlyBoughtTogetherIds": [
      "vyo-jewel-01",
      "vyo-bags-02"
    ],
    "featured": true,
    "isBestseller": true,
    "isTrending": true
  },
  {
    "id": "vyo-fash-02",
    "name": "Gulabi Rose Petal Banarasi Organza Lehenga",
    "brand": "Vyora Bridal Atelier",
    "category": "fashion",
    "subCategory": "Women's Ethnic Wear",
    "tagline": "Tissue organza woven with real silver meenakari booti and gota patti borders",
    "description": "Evoking the blooming rose gardens of Udaipur, this lightweight organza lehenga is detailed with intricate badla wirework, resham floral jaal, and an artisan-crafted scalloped blouse.",
    "originalPrice": 42e3,
    "discountPrice": 29500,
    "discountPercent": 30,
    "rating": 4.95,
    "reviewCount": 112,
    "images": [
      "https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/1_9b5cd805-7417-4f6d-9115-15a2b7c520fb.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/4_7858e465-e095-4859-a374-f521b65bee59.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200",
    "colorImages": {
      "Rose Quartz": "https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200",
      "Blush Champagne": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_8ea4c18b-2f29-4698-9d03-b06868541ed1.jpg?width=1200"
    },
    "badge": "Exclusive Couture",
    "sizes": [
      "XS (32)",
      "S (34)",
      "M (36)",
      "L (38)",
      "Custom Fit"
    ],
    "colors": [
      {
        "name": "Rose Quartz",
        "hex": "#E11D48",
        "image": "https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200"
      },
      {
        "name": "Blush Champagne",
        "hex": "#F3ECE7",
        "image": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_8ea4c18b-2f29-4698-9d03-b06868541ed1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 8,
    "artisanOrigin": "Kotwara & Varanasi Artisans",
    "fabricDetails": "Pure Pure Kora Organza & Chanderi Tissue with Silk Lining",
    "dimensions": "Lehenga Gher: 6.5 meters \xB7 Blouse fabric: 1 meter",
    "weight": "1.8 kg",
    "careInstructions": [
      "Dry Clean Only",
      "Air dry in shade",
      "Do not perfume directly"
    ],
    "highlights": [
      "Handcrafted Gota Patti borders from Jaipur",
      "Lightweight construction for effortless movement",
      "Includes unstitched blouse piece with designer neckline template",
      "Double layered can-can volume flare"
    ],
    "warranty": "Certificate of Authentic Silk Mark included",
    "returnPolicy": "7-Day Return with free concierge pickup",
    "frequentlyBoughtTogetherIds": [
      "vyo-jewel-01",
      "vyo-foot-02"
    ],
    "featured": true,
    "isBestseller": true,
    "colorHoverImages": {
      "Rose Quartz": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200",
      "Blush Champagne": "https://cdn.shopify.com/s/files/1/2542/7564/files/3_a46fbe5a-0a3e-438d-931d-20f1bec19723.jpg?width=1200"
    },
    "colorGalleries": {
      "Rose Quartz": [
        "https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/1_9b5cd805-7417-4f6d-9115-15a2b7c520fb.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/4_7858e465-e095-4859-a374-f521b65bee59.jpg?width=1200"
      ],
      "Blush Champagne": [
        "https://cdn.shopify.com/s/files/1/2542/7564/files/2_8ea4c18b-2f29-4698-9d03-b06868541ed1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/3_a46fbe5a-0a3e-438d-931d-20f1bec19723.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/5_0dbdb523-8f78-4ede-b8e4-b43fc333002c.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/6_6025d49e-8956-4066-b847-384565f7450b.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-fash-03",
    "name": "Chanderi Silk Flared Anarkali with Zari Yoke",
    "brand": "Rangrez Studio",
    "category": "fashion",
    "subCategory": "Kurtis & Suits",
    "tagline": "Handspun Chanderi gossamer fabric with antique copper foil work",
    "description": "A breathable festive silhouette engineered for day-long celebrations. Crafted from lightweight Chanderi silk with hand-tucked kalis, paired with straight cotton silk pants and a woven zari pallu dupatta.",
    "originalPrice": 8999,
    "discountPrice": 4999,
    "discountPercent": 44,
    "rating": 4.8,
    "reviewCount": 67,
    "images": [
      "https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/3_aaa38235-b37f-48f4-8d3e-ea732179d0ae.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/4_f6e8e9e6-95d6-4318-93b7-9feb0ee3f82d.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200",
    "colorImages": {
      "Plum Wine": "https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200",
      "Ochre Mustard": "https://cdn.shopify.com/s/files/1/2542/7564/files/1_104dcc08-6b49-4fe4-aa9f-ab23d406175f.jpg?width=1200",
      "Sage Mint": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_232aaea5-8fec-45dc-897c-73bc436c4130.jpg?width=1200"
    },
    "badge": "Festive Must-Have",
    "sizes": [
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      {
        "name": "Plum Wine",
        "hex": "#4A0E17",
        "image": "https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200"
      },
      {
        "name": "Ochre Mustard",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/2542/7564/files/1_104dcc08-6b49-4fe4-aa9f-ab23d406175f.jpg?width=1200"
      },
      {
        "name": "Sage Mint",
        "hex": "#059669",
        "image": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_232aaea5-8fec-45dc-897c-73bc436c4130.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 28,
    "artisanOrigin": "Chanderi, Madhya Pradesh",
    "fabricDetails": "Handloom Chanderi Cotton-Silk blend with micro-modal lining",
    "dimensions": "Kurta Length: 48 inches \xB7 Pant Length: 38 inches",
    "weight": "650 g",
    "careInstructions": [
      "Gentle dry clean or cold hand wash with mild detergent"
    ],
    "highlights": [
      "32-kali flared cut giving royal swirl",
      "Deep side pockets on both sides of pants",
      "Hand block printed organza border",
      "Concealed nursing/comfort zipper"
    ],
    "isFlashSale": true,
    "isTrending": true,
    "colorHoverImages": {
      "Plum Wine": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200",
      "Ochre Mustard": "https://cdn.shopify.com/s/files/1/2542/7564/files/2_220d4bed-1e2a-4b69-b350-1cafbfab48e6.jpg?width=1200",
      "Sage Mint": "https://cdn.shopify.com/s/files/1/2542/7564/files/1_132dc69e-c63e-4bac-b574-c22232ebd2e6.jpg?width=1200"
    },
    "colorGalleries": {
      "Plum Wine": [
        "https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/3_aaa38235-b37f-48f4-8d3e-ea732179d0ae.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/4_f6e8e9e6-95d6-4318-93b7-9feb0ee3f82d.jpg?width=1200"
      ],
      "Ochre Mustard": [
        "https://cdn.shopify.com/s/files/1/2542/7564/files/1_104dcc08-6b49-4fe4-aa9f-ab23d406175f.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/2_220d4bed-1e2a-4b69-b350-1cafbfab48e6.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/3_6e173967-e642-4b77-ab77-b0bc0bcae2bf.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/4_083af45a-d96f-45b1-9dc5-4423f448cd7b.jpg?width=1200"
      ],
      "Sage Mint": [
        "https://cdn.shopify.com/s/files/1/2542/7564/files/2_232aaea5-8fec-45dc-897c-73bc436c4130.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/1_132dc69e-c63e-4bac-b574-c22232ebd2e6.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/3_32bf537f-d09c-4055-a578-81068a2994d0.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/4_19f860d3-71f0-45e3-b60c-96c8615a6faa.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-fash-04",
    "name": "Lucknowi Chikankari Hand-Embroidered Georgette Kurta Set",
    "brand": "Awadh Wefts",
    "category": "fashion",
    "subCategory": "Kurtis & Suits",
    "tagline": "Authentic 32-stitch needlework with delicate pearl mukaish highlights",
    "description": "Bask in ethereal Nawabi grace. Detailed with shadow work, bakhiya, and phanda stitches by generational women artisans in Kakori, Lucknow. Paired with a modal slip and wide palazzo pants.",
    "originalPrice": 6500,
    "discountPrice": 3899,
    "discountPercent": 40,
    "rating": 4.88,
    "reviewCount": 95,
    "images": [
      "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03151_85b70094-0198-4ec6-90be-367f12f72e78.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03156_a0667a10-5768-45c0-97f4-5b1fda35a2e2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03142_851ae3a7-548e-4327-9152-7a75ce10287a.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03151_85b70094-0198-4ec6-90be-367f12f72e78.jpg?width=1200",
    "badge": "GI Tagged Craft",
    "sizes": [
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      {
        "name": "Lavender Blush",
        "hex": "#E9D5FF",
        "image": "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200"
      },
      {
        "name": "Ivory Pearl",
        "hex": "#FAF7F5",
        "image": "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/1_1_acabd9c6-7cc3-40ca-a564-768d9a141e92.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 32,
    "artisanOrigin": "Lucknow, Uttar Pradesh",
    "fabricDetails": "Breathable Viscose Georgette with Pure Cotton Threadwork",
    "dimensions": "Kurta: 46 in \xB7 Palazzo: 39 in",
    "weight": "450 g",
    "careInstructions": [
      "Hand wash cold inside out with liquid detergent"
    ],
    "highlights": [
      "Includes detachable dyed-to-match inner slip",
      "Authentic GI tagged Lucknow Chikankari"
    ],
    "isBudgetFriendly": true,
    "isNewArrival": true,
    "colorImages": {
      "Lavender Blush": "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200",
      "Ivory Pearl": "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/1_1_acabd9c6-7cc3-40ca-a564-768d9a141e92.jpg?width=1200"
    },
    "colorHoverImages": {
      "Lavender Blush": "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03151_85b70094-0198-4ec6-90be-367f12f72e78.jpg?width=1200",
      "Ivory Pearl": "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/2_1_883b03a6-a5a2-4c85-8875-5f264fedcb9a.jpg?width=1200"
    },
    "colorGalleries": {
      "Lavender Blush": [
        "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03151_85b70094-0198-4ec6-90be-367f12f72e78.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03156_a0667a10-5768-45c0-97f4-5b1fda35a2e2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03142_851ae3a7-548e-4327-9152-7a75ce10287a.jpg?width=1200"
      ],
      "Ivory Pearl": [
        "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/1_1_acabd9c6-7cc3-40ca-a564-768d9a141e92.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/2_1_883b03a6-a5a2-4c85-8875-5f264fedcb9a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/3_1_099c3dc8-c1e7-43f4-9745-ff95d4486d55.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0561/7926/1589/files/4_1_9f2e225a-35e6-412e-ad7b-2c2b35a034ec.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-fash-05",
    "name": "Pure Handspun Khadi Men's Festive Kurta Set",
    "brand": "Gramodyog Heritage",
    "category": "fashion",
    "subCategory": "Men's Ethnic Wear",
    "tagline": "Breathable organic hand-reeled Khadi with wooden button accents",
    "description": "Eco-conscious refinement tailored for tropical ceremonies. Spun on traditional amber charkhas, featuring side pockets, mandarin neck, and paired with elasticated drawstring pajama bottoms.",
    "originalPrice": 4200,
    "discountPrice": 2499,
    "discountPercent": 40,
    "rating": 4.84,
    "reviewCount": 62,
    "images": [
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-02.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-03.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200",
    "sizes": [
      "38",
      "40",
      "42",
      "44"
    ],
    "colors": [
      {
        "name": "Raw Honey Beige",
        "hex": "#D7CCC8",
        "image": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200"
      },
      {
        "name": "Terracotta Rust",
        "hex": "#B7410E",
        "image": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 22,
    "artisanOrigin": "Wardha Khadi Ashram, Maharashtra",
    "fabricDetails": "100% Organic Handspun & Handwoven Khadi Cotton",
    "dimensions": "Kurta Length: 42 in",
    "weight": "380 g",
    "careInstructions": [
      "Gentle machine wash with gentle spin",
      "Dry in shade"
    ],
    "highlights": [
      "Naturally cooling in summer heat",
      "Certified Khadi Mark India"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200",
    "colorImages": {
      "Raw Honey Beige": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200",
      "Terracotta Rust": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Raw Honey Beige": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200",
      "Terracotta Rust": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-4.jpg?width=1200"
    },
    "colorGalleries": {
      "Raw Honey Beige": [
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-02.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-03.jpg?width=1200"
      ],
      "Terracotta Rust": [
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-4.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-7.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-fash-06",
    "name": "Kids' Hand-Block Printed Angrakha Dhoti Set",
    "brand": "Chhote Nawab",
    "category": "fashion",
    "subCategory": "Kids' Wear",
    "tagline": "Featherlight 100% mulmul cotton gentle on young sensitive skin",
    "description": "Dress your little prince or princess in playful festive joy. Printed with non-toxic natural plant colors in Bagru, featuring side angrakha tie strings and elasticated pre-stitched dhoti pants.",
    "originalPrice": 2800,
    "discountPrice": 1699,
    "discountPercent": 39,
    "rating": 4.92,
    "reviewCount": 48,
    "images": [
      "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_Sizechart.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_2.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200",
    "sizes": [
      "1-2 Yrs",
      "3-4 Yrs",
      "5-6 Yrs",
      "7-8 Yrs"
    ],
    "colors": [
      {
        "name": "Turmeric Yellow",
        "hex": "#F59E0B",
        "image": "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200"
      },
      {
        "name": "Peacock Indigo",
        "hex": "#1E40AF",
        "image": "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/17_53d7d165-9750-4107-a25b-4c132bba5005.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 30,
    "artisanOrigin": "Sanganer, Rajasthan",
    "fabricDetails": "100% Combed Mulmul Cotton",
    "careInstructions": [
      "Gentle cycle wash cold"
    ],
    "highlights": [
      "Zero scratchy seams or tags",
      "Pre-washed and hypoallergenic"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_1.jpg?width=1200",
    "colorImages": {
      "Turmeric Yellow": "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200",
      "Peacock Indigo": "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/17_53d7d165-9750-4107-a25b-4c132bba5005.png?width=1200"
    },
    "colorHoverImages": {
      "Turmeric Yellow": "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_1.jpg?width=1200",
      "Peacock Indigo": "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/model_images_GULZAR_3.0_8.png?width=1200"
    },
    "colorGalleries": {
      "Turmeric Yellow": [
        "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_Sizechart.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_2.jpg?width=1200"
      ],
      "Peacock Indigo": [
        "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/17_53d7d165-9750-4107-a25b-4c132bba5005.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/model_images_GULZAR_3.0_8.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TTS25012_2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TTS25012_3.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-jewel-01",
    "name": "Padmavati Royal Polki & Zambian Emerald Choker Set",
    "brand": "Vyora Royal Jewels",
    "category": "jewellery",
    "subCategory": "Necklace Sets",
    "tagline": "22K Gold Vermeil with uncut synthetic Polki diamonds and natural emerald drops",
    "description": "Drawing inspiration from Rajputana royalty, this architectural choker is handset with sparkling uncut Polki stones in 22-karat gold dipped brass, finished with clusters of emerald green quartz drops and matching chandbali earrings.",
    "originalPrice": 18500,
    "discountPrice": 11999,
    "discountPercent": 35,
    "rating": 4.92,
    "reviewCount": 94,
    "images": [
      "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_df354b1d-b2cb-439b-b61e-c8b02ff29457.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_2.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200",
    "colorImages": {
      "Emerald & Antique Gold": "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200",
      "Ruby Wine & Gold": "https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200"
    },
    "badge": "Crafted in Jaipur",
    "sizes": [
      "Adjustable Silk Dori (Universal)"
    ],
    "colors": [
      {
        "name": "Emerald & Antique Gold",
        "hex": "#059669",
        "image": "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200"
      },
      {
        "name": "Ruby Wine & Gold",
        "hex": "#991B1B",
        "image": "https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 12,
    "artisanOrigin": "Johari Bazaar, Jaipur, Rajasthan",
    "fabricDetails": "92.5 Sterling Silver Base with 2.5 Micron 22K Gold Plating",
    "dimensions": "Choker Width: 4.5 cm \xB7 Earring Drop: 6.8 cm",
    "weight": "124 g (Choker + Earrings)",
    "careInstructions": [
      "Keep away from perfumes, hairsprays, and moisture",
      "Wipe with soft chamois cloth"
    ],
    "highlights": [
      "Hallmarked 925 silver base with authenticity card",
      "Includes matching earrings & maang tikka",
      "Adjustable hand-braided golden silk dori thread",
      "Lifetime plating warranty from Vyora"
    ],
    "warranty": "Lifetime Plating & Stone Retightening Guarantee",
    "returnPolicy": "7-Day Return with Tamper Seal Intact",
    "frequentlyBoughtTogetherIds": [
      "vyo-jewel-02",
      "vyo-fash-02"
    ],
    "featured": true,
    "isBestseller": true,
    "colorHoverImages": {
      "Emerald & Antique Gold": "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200",
      "Ruby Wine & Gold": "https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC.jpg?width=1200"
    },
    "colorGalleries": {
      "Emerald & Antique Gold": [
        "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_df354b1d-b2cb-439b-b61e-c8b02ff29457.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_2.jpg?width=1200"
      ],
      "Ruby Wine & Gold": [
        "https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_2_671db4c9-47b6-4cc7-a1ad-9efc9c0475db.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-jewel-02",
    "name": "Temple Arch Lakshmi Navratna Kadas (Pair)",
    "brand": "Dakshin Heritage",
    "category": "jewellery",
    "subCategory": "Bangles & Bracelets",
    "tagline": "Nakshi hand-carved motifs featuring Goddess Lakshmi seated on a lotus",
    "description": "Solid brass bangles handcrafted using ancient lost-wax casting technique, etched with the 9 auspicious planetary gemstones (Navratna) and intricate South Indian temple engravings.",
    "originalPrice": 7200,
    "discountPrice": 4299,
    "discountPercent": 40,
    "rating": 4.88,
    "reviewCount": 46,
    "images": [
      "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066121.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066122.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200",
    "badge": "Temple Jewellery",
    "sizes": [
      "2.4 (Small)",
      "2.6 (Medium)",
      "2.8 (Large)"
    ],
    "colors": [
      {
        "name": "Matte Antique Gold",
        "hex": "#C59B27",
        "image": "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Madurai & Thrissur Silversmiths",
    "fabricDetails": "Copper-Brass Alloy with Matte Antique 24K Micro-Gold Electroplate",
    "weight": "82 g (Pair)",
    "careInstructions": [
      "Store in zip lock velvet pouch provided"
    ],
    "highlights": [
      "Screw-lock hinge opening for easy wearing",
      "Hypoallergenic lead and nickel free",
      "Hand-chiseled lotus floral engravings"
    ],
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200",
    "colorImages": {
      "Matte Antique Gold": "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200"
    },
    "colorHoverImages": {
      "Matte Antique Gold": "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200"
    },
    "colorGalleries": {
      "Matte Antique Gold": [
        "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066121.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066122.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-jewel-03",
    "name": "Nizam Jhumka Earrings with Baroque Pearl Drops",
    "brand": "Vyora Royal Jewels",
    "category": "jewellery",
    "subCategory": "Earrings",
    "tagline": "Layered filigree domes dripping with freshwater seed pearls",
    "description": "Inspired by the historic Hyderabadi jewel vaults, these double-tier jhumkas combine floral kundan studs with filigree bell domes and clusters of lustrous natural freshwater pearls.",
    "originalPrice": 5500,
    "discountPrice": 3199,
    "discountPercent": 42,
    "rating": 4.9,
    "reviewCount": 78,
    "images": [
      "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9679copycopy.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200",
    "badge": "Bestseller",
    "sizes": [
      "One Size (7.5 cm drop)"
    ],
    "colors": [
      {
        "name": "Pearl & Champagne Gold",
        "hex": "#FAF6F2",
        "image": "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 34,
    "artisanOrigin": "Charminar Pearl Artisans, Hyderabad",
    "fabricDetails": "Cultured Freshwater Pearls & Gold-Toned Alloy",
    "weight": "22 g (Pair)",
    "careInstructions": [
      "Do not expose to alcohol-based perfumes"
    ],
    "highlights": [
      "Comfort push-back closure with silicone grip",
      "Natural AAA grade seed pearls"
    ],
    "isFlashSale": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200",
    "colorImages": {
      "Pearl & Champagne Gold": "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200"
    },
    "colorHoverImages": {
      "Pearl & Champagne Gold": "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200"
    },
    "colorGalleries": {
      "Pearl & Champagne Gold": [
        "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9679copycopy.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-jewel-04",
    "name": "Solitaire Rose Gold Moissanite Cocktail Ring",
    "brand": "Vyora Fine Atelier",
    "category": "jewellery",
    "subCategory": "Rings",
    "tagline": "2.5 Carat VVS1 Moissanite set in 925 Sterling Silver dipped in 18K Rose Gold",
    "description": "Maximum brilliance and fire surpassing earth-mined diamonds. Features a micro-pave split shank and custom 4-prong basket designed to catch ambient light at every angle.",
    "originalPrice": 9800,
    "discountPrice": 5499,
    "discountPercent": 44,
    "rating": 4.96,
    "reviewCount": 54,
    "images": [
      "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2_49d74d46-c107-4955-9d3e-9a68d82f4cac.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200",
    "badge": "GRA Certified",
    "sizes": [
      "Size 12",
      "Size 14",
      "Size 16",
      "Size 18",
      "Adjustable Free Size"
    ],
    "colors": [
      {
        "name": "18K Rose Gold",
        "hex": "#FB7185",
        "image": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200"
      },
      {
        "name": "Platinum Rhodium",
        "hex": "#E2E8F0",
        "image": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097_3_8490da09-c87f-4018-a457-56881a5eb8de.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 15,
    "artisanOrigin": "Surat Diamond District, Gujarat",
    "fabricDetails": "925 Sterling Silver with 18K Rose Gold electroplate & GRA Moissanite",
    "weight": "4.8 g",
    "careInstructions": [
      "Clean with warm soapy water and soft brush"
    ],
    "highlights": [
      "Passes diamond tester pen with flying colors",
      "Includes GRA certificate & warranty card"
    ],
    "isNewArrival": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-2.jpg?width=1200",
    "colorImages": {
      "18K Rose Gold": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200",
      "Platinum Rhodium": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097_3_8490da09-c87f-4018-a457-56881a5eb8de.jpg?width=1200"
    },
    "colorHoverImages": {
      "18K Rose Gold": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-2.jpg?width=1200",
      "Platinum Rhodium": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097.png?width=1200"
    },
    "colorGalleries": {
      "18K Rose Gold": [
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2_49d74d46-c107-4955-9d3e-9a68d82f4cac.jpg?width=1200"
      ],
      "Platinum Rhodium": [
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097_3_8490da09-c87f-4018-a457-56881a5eb8de.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097-2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097_6.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-beauty-01",
    "name": "Kumkumadi Tailam Miraculous Saffron Glow Elixir (30ml)",
    "brand": "Vaidya Pure Ayurveda",
    "category": "beauty",
    "subCategory": "Skincare",
    "tagline": "Authentic 26-herb Ayurvedic formulation infused with Kashmiri Mogra Saffron",
    "description": "Cold-pressed goat milk and sesame oil infused with Grade-1 Kashmiri saffron, lotus stamen, sandalwood, and licorice. Clinical trials reveal 94% improved radiance and reduction in dark spots within 14 nights.",
    "originalPrice": 3200,
    "discountPrice": 2299,
    "discountPercent": 28,
    "rating": 4.93,
    "reviewCount": 310,
    "images": [
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_KumKumadi_Tailam_Oil_3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_KumKumadi_Tailam_Oil_4.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200",
    "badge": "100% Ayurvedic Certified",
    "sizes": [
      "30ml Dropper Bottle",
      "50ml Luxury Flacon"
    ],
    "colors": [
      {
        "name": "Golden Saffron",
        "hex": "#EAB308",
        "image": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 45,
    "artisanOrigin": "Vaidyashala, Kottakkal, Kerala",
    "fabricDetails": "100% Natural cold pressed oils & medicinal botanicals",
    "weight": "30 ml / 1.0 fl oz",
    "careInstructions": [
      "Store in cool dark place away from direct sunlight"
    ],
    "highlights": [
      "Ayush Ministry GMP Certified",
      "Zero mineral oils, parabens, or synthetic fragrance",
      "Rich in antioxidants for overnight cellular regeneration"
    ],
    "frequentlyBoughtTogetherIds": [
      "vyo-beauty-02",
      "vyo-beauty-03"
    ],
    "featured": true,
    "isBestseller": true,
    "colorImages": {
      "Golden Saffron": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Golden Saffron": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200"
    },
    "colorGalleries": {
      "Golden Saffron": [
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_KumKumadi_Tailam_Oil_3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_KumKumadi_Tailam_Oil_4.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-beauty-02",
    "name": "Kannauj Rose Water & Sandalwood Mist (200ml)",
    "brand": "Sugandhi Kannauj",
    "category": "beauty",
    "subCategory": "Body & Fragrance",
    "tagline": "Steam-distilled in traditional copper deg-bapka stills from Indian Damask roses",
    "description": "Pure Kannauj hydrosol harvested at dawn when rose oil content peaks. Uplifts skin hydration, tightens pores, and envelops the senses in nostalgic natural luxury.",
    "originalPrice": 1499,
    "discountPrice": 899,
    "discountPercent": 40,
    "rating": 4.86,
    "reviewCount": 182,
    "images": [
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_Rosewater_listing_image.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_Rosewater_listing_image.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200",
    "badge": "Artisanal Distillation",
    "sizes": [
      "200ml Amber Glass Spray"
    ],
    "colors": [
      {
        "name": "Rose Petal",
        "hex": "#FB7185",
        "image": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 60,
    "artisanOrigin": "Kannauj Perfumers, Uttar Pradesh",
    "weight": "200 ml",
    "careInstructions": [
      "Refrigerate for an invigorating cool spritz"
    ],
    "highlights": [
      "Free from chemical preservatives and alcohols",
      "Balances skin pH instantly after cleansing"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200",
    "colorImages": {
      "Rose Petal": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Rose Petal": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200"
    },
    "colorGalleries": {
      "Rose Petal": [
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_Rosewater_listing_image.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_Rosewater_listing_image.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-beauty-03",
    "name": "Royal Oudh & Amber Extrait de Parfum (50ml)",
    "brand": "Nawab Attar Khana",
    "category": "beauty",
    "subCategory": "Luxury Fragrance",
    "tagline": "Assam aged agarwood, spicy cardamom, and velvety Bulgarian rose",
    "description": "A magnetic, long-lasting oriental fragrance formulated with 35% pure fragrance oil concentration. Opens with saffron and pepper, giving way to a heart of Damascus rose and deep smoky Assam oud.",
    "originalPrice": 5800,
    "discountPrice": 3890,
    "discountPercent": 33,
    "rating": 4.96,
    "reviewCount": 74,
    "images": [
      "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-02.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-03.webp?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200",
    "badge": "Niche Extrait",
    "sizes": [
      "50ml Bottle"
    ],
    "colors": [
      {
        "name": "Smoky Amber",
        "hex": "#78350F",
        "image": "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 15,
    "artisanOrigin": "Hojai Distillers, Assam",
    "weight": "50 ml / 1.7 oz",
    "careInstructions": [
      "Spray on pulse points"
    ],
    "highlights": [
      "14+ hours of projection and intoxicating sillage",
      "Magnetic heavy metal flacon with gold emblem"
    ],
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200",
    "colorImages": {
      "Smoky Amber": "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200"
    },
    "colorHoverImages": {
      "Smoky Amber": "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200"
    },
    "colorGalleries": {
      "Smoky Amber": [
        "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-02.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-03.webp?width=1200"
      ]
    }
  },
  {
    "id": "vyo-beauty-04",
    "name": "Silk Velvet Ayurvedic Matte Lipstick (Gulabi Wine)",
    "brand": "Vaidya Pure Beauty",
    "category": "beauty",
    "subCategory": "Makeup",
    "tagline": "Infused with organic ghee, almond oil, and natural botanical mineral pigments",
    "description": "A creamy, ultra-comfortable matte lipstick that delivers opaque one-swipe pigment without parching your lips. Enriched with Ayurvedic sweet almond oil, lotus flower extract, and beeswax.",
    "originalPrice": 1299,
    "discountPrice": 799,
    "discountPercent": 38,
    "rating": 4.89,
    "reviewCount": 142,
    "images": [
      "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-02-Rusty-Rouge_54d80859-6827-4546-b275-88e19bfc5f13.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-03-Haute-Maroon_c64e6cfc-498f-4c05-af0c-11deaab6de9b.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200",
    "badge": "Lead-Free Ayurvedic",
    "sizes": [
      "4.2g Bullet"
    ],
    "colors": [
      {
        "name": "Gulabi Wine",
        "hex": "#831843",
        "image": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200"
      },
      {
        "name": "Kashmir Berry",
        "hex": "#9F1239",
        "image": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_b6e35f66-dec9-40a4-8f32-6be43a9c7c9f.webp?width=1200"
      },
      {
        "name": "Saffron Nude",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-05-Lush-Grape_2c8d4647-7073-4ff2-a1d9-0bd026ef4f27.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 50,
    "artisanOrigin": "Himalayan Herbal Labs, Dehradun",
    "weight": "4.2 g",
    "careInstructions": [
      "Keep cap tightly closed away from direct heat"
    ],
    "highlights": [
      "10-hour non-drying wear",
      "100% vegetarian & cruelty free"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-02-Rusty-Rouge_54d80859-6827-4546-b275-88e19bfc5f13.jpg?width=1200",
    "colorImages": {
      "Gulabi Wine": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200",
      "Kashmir Berry": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_b6e35f66-dec9-40a4-8f32-6be43a9c7c9f.webp?width=1200",
      "Saffron Nude": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-05-Lush-Grape_2c8d4647-7073-4ff2-a1d9-0bd026ef4f27.jpg?width=1200"
    },
    "colorHoverImages": {
      "Gulabi Wine": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-02-Rusty-Rouge_54d80859-6827-4546-b275-88e19bfc5f13.jpg?width=1200",
      "Kashmir Berry": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_93cfe658-8e42-4b55-b688-e517380621fd.webp?width=1200",
      "Saffron Nude": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-06-Coral-Candy_80ebc9bc-ea66-460a-b096-1f1ad514f13e.jpg?width=1200"
    },
    "colorGalleries": {
      "Gulabi Wine": [
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-02-Rusty-Rouge_54d80859-6827-4546-b275-88e19bfc5f13.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-03-Haute-Maroon_c64e6cfc-498f-4c05-af0c-11deaab6de9b.jpg?width=1200"
      ],
      "Kashmir Berry": [
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_b6e35f66-dec9-40a4-8f32-6be43a9c7c9f.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_93cfe658-8e42-4b55-b688-e517380621fd.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_6bbe0d54-7bfe-42cc-90a8-b01c35f70469.webp?width=1200"
      ],
      "Saffron Nude": [
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-05-Lush-Grape_2c8d4647-7073-4ff2-a1d9-0bd026ef4f27.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-06-Coral-Candy_80ebc9bc-ea66-460a-b096-1f1ad514f13e.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-07-Cocoa-Couture_1b4a78ac-6cde-4df4-b23f-77d9d8bb7e80.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-elec-01",
    "name": "Acoustic Soul Teak Wood Retro Bluetooth Speaker",
    "brand": "Vyora Sound Atelier",
    "category": "electronics",
    "subCategory": "Audio & Speakers",
    "tagline": "Vintage spun-brass horn paired with 40W Neodymium high-fidelity drivers",
    "description": "A mesmerizing visual centerpiece combining 1920s royal sound aesthetics with modern Bluetooth 5.3, lossless FLAC playback, 12-hour rechargeable lithium battery, and analog brass rotary knobs.",
    "originalPrice": 14999,
    "discountPrice": 9999,
    "discountPercent": 33,
    "rating": 4.96,
    "reviewCount": 104,
    "images": [
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/side__67159__35146__22586.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/top__23930__60873__11486.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200",
    "badge": "Masterpiece Audio",
    "sizes": [
      "40W Standard Edition",
      "60W Pro Subwoofer Edition"
    ],
    "colors": [
      {
        "name": "Walnut & Spun Brass",
        "hex": "#451A03",
        "image": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200"
      },
      {
        "name": "Ebony Black & Gold",
        "hex": "#18181B",
        "image": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 11,
    "artisanOrigin": "Acoustic Labs, Bengaluru, Karnataka",
    "fabricDetails": "Solid Teak Cabinet with Hand-Spun Brass Acoustic Horn",
    "dimensions": "12 x 10 x 18 inches",
    "weight": "3.4 kg",
    "careInstructions": [
      "Dust with microfiber cloth",
      "Keep away from direct water splashes"
    ],
    "highlights": [
      "Rich warm analog acoustic resonance with bass reflex port",
      "Hands-free microphone for crystal clear conference calls",
      "Aux 3.5mm, USB-C fast charging, and micro-SD card slot"
    ],
    "warranty": "2-Year Manufacturer Replacement Warranty",
    "returnPolicy": "7-Day Hassle-free Returns",
    "frequentlyBoughtTogetherIds": [
      "vyo-elec-02",
      "vyo-home-03"
    ],
    "featured": true,
    "isBestseller": true,
    "colorImages": {
      "Walnut & Spun Brass": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200",
      "Ebony Black & Gold": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200"
    },
    "colorHoverImages": {
      "Walnut & Spun Brass": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200",
      "Ebony Black & Gold": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-CE_HR_Product_01.png?width=1200"
    },
    "colorGalleries": {
      "Walnut & Spun Brass": [
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/side__67159__35146__22586.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/top__23930__60873__11486.png?width=1200"
      ],
      "Ebony Black & Gold": [
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-CE_HR_Product_01.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_02.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-CE_HR_Product_02.png?width=1200"
      ]
    }
  },
  {
    "id": "vyo-elec-02",
    "name": "Kashmiri Walnut Wood Wireless MagSafe Charging Pad",
    "brand": "Vyora Gear",
    "category": "electronics",
    "subCategory": "Chargers & Accessories",
    "tagline": "15W Fast Qi-certified wireless charging pad carved from walnut burl",
    "description": "Elevate your workspace with sustainable natural walnut wood charging pad. Features precision magnetic alignment for iPhone, Apple Watch, and AirPods with overheat and foreign-object protection.",
    "originalPrice": 3800,
    "discountPrice": 2490,
    "discountPercent": 34,
    "rating": 4.83,
    "reviewCount": 76,
    "images": [
      "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/FreistellerBaukasten20.Junie.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/VorschaubilderLeer.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MultibaseProHELLMONEY.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MobilKompatibel_f905d902-9fc8-42e2-82a7-6142d5f73222.gif?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/FreistellerBaukasten20.Junie.webp?width=1200",
    "badge": "Minimal Tech",
    "sizes": [
      "3-in-1 Station",
      "Single Stand"
    ],
    "colors": [
      {
        "name": "Deep Walnut",
        "hex": "#3E2723",
        "image": "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/FreistellerBaukasten20.Junie.webp?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 27,
    "artisanOrigin": "Srinagar & Bengaluru",
    "dimensions": "8 x 4 x 0.6 inches",
    "weight": "240 g",
    "highlights": [
      "Charges Phone + Earbuds + Smartwatch simultaneously",
      "15W peak Qi fast charge delivery"
    ],
    "warranty": "1-Year Warranty",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/VorschaubilderLeer.png?width=1200",
    "colorImages": {
      "Deep Walnut": "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/FreistellerBaukasten20.Junie.webp?width=1200"
    },
    "colorHoverImages": {
      "Deep Walnut": "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/VorschaubilderLeer.png?width=1200"
    },
    "colorGalleries": {
      "Deep Walnut": [
        "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/FreistellerBaukasten20.Junie.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/VorschaubilderLeer.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MultibaseProHELLMONEY.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MobilKompatibel_f905d902-9fc8-42e2-82a7-6142d5f73222.gif?width=1200"
      ]
    }
  },
  {
    "id": "vyo-elec-03",
    "name": "ZenVibe Active Noise Cancelling Wireless Earbuds",
    "brand": "Vyora Sound",
    "category": "electronics",
    "subCategory": "Earbuds & Headphones",
    "tagline": "42dB Hybrid ANC with custom Indian classical tuning and 36-hour playback",
    "description": "Engineered for immersive listening in bustling Indian commutes. Features 11mm beryllium composite drivers, environmental noise cancellation (ENC) quad mics for calling, and IPX5 sweat resistance.",
    "originalPrice": 4999,
    "discountPrice": 2999,
    "discountPercent": 40,
    "rating": 4.87,
    "reviewCount": 168,
    "images": [
      "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame11_e10abf55-9bf1-44d5-b1a8-b163469b2757.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame13_2c977384-8a98-47c6-8501-46252d82fb64.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame14_87230c4c-ed26-4a13-8b17-14b0a32b0cbe.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200",
    "badge": "Top Rated Audio",
    "sizes": [
      "Universal In-Ear with 3 Ear-tip sizes"
    ],
    "colors": [
      {
        "name": "Matte Obsidian",
        "hex": "#18181B",
        "image": "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200"
      },
      {
        "name": "Silk Ivory",
        "hex": "#FAF7F5",
        "image": "https://cdn.shopify.com/s/files/1/0997/6284/products/2.2_93617aec-0f7e-43b5-aa22-41d67a0701c7.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 44,
    "artisanOrigin": "Tech Innovation Hub, Bengaluru",
    "weight": "48 g (with case)",
    "highlights": [
      "42dB Active Noise Cancellation",
      "Fast 10-min charge gives 4 hours play",
      "IPX5 water & sweat proof"
    ],
    "isTrending": true,
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame11_e10abf55-9bf1-44d5-b1a8-b163469b2757.png?width=1200",
    "colorImages": {
      "Matte Obsidian": "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200",
      "Silk Ivory": "https://cdn.shopify.com/s/files/1/0997/6284/products/2.2_93617aec-0f7e-43b5-aa22-41d67a0701c7.png?width=1200"
    },
    "colorHoverImages": {
      "Matte Obsidian": "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame11_e10abf55-9bf1-44d5-b1a8-b163469b2757.png?width=1200",
      "Silk Ivory": "https://cdn.shopify.com/s/files/1/0997/6284/products/2.5_1e7b51fe-fca2-4f12-a633-2dce0d12130b.png?width=1200"
    },
    "colorGalleries": {
      "Matte Obsidian": [
        "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame11_e10abf55-9bf1-44d5-b1a8-b163469b2757.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame13_2c977384-8a98-47c6-8501-46252d82fb64.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/products/Frame14_87230c4c-ed26-4a13-8b17-14b0a32b0cbe.png?width=1200"
      ],
      "Silk Ivory": [
        "https://cdn.shopify.com/s/files/1/0997/6284/products/2.2_93617aec-0f7e-43b5-aa22-41d67a0701c7.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/products/2.5_1e7b51fe-fca2-4f12-a633-2dce0d12130b.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/products/2.1_f0ac90dd-46d6-4102-aaba-007db3558ceb.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/products/2.3_de81a42a-1112-46b7-84f9-c6a7b66bd156.png?width=1200"
      ]
    }
  },
  {
    "id": "vyo-elec-04",
    "name": "Vyora Chrono AMOLED Smartwatch with Leather Strap",
    "brand": "Vyora Tech Luxe",
    "category": "electronics",
    "subCategory": "Smartwatches",
    "tagline": "1.43-inch Retina AMOLED with Bluetooth Calling and SpO2 Health Suite",
    "description": "A handsome dress watch with cutting-edge health tracking. Features 60Hz fluid display, aerospace grade zinc alloy case, Italian leather strap, 100+ sports modes, and 7-day battery life.",
    "originalPrice": 7999,
    "discountPrice": 4499,
    "discountPercent": 44,
    "rating": 4.88,
    "reviewCount": 92,
    "images": [
      "https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/9_02f3fd44-6a5e-4246-bbf1-791cb50fd528.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/5_161dacbc-44af-468f-b38b-1881199d7ec2.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200",
    "badge": "Flagship Wearable",
    "sizes": [
      "46mm Dial"
    ],
    "colors": [
      {
        "name": "Cognac Leather & Rose Gold",
        "hex": "#9A3412",
        "image": "https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200"
      },
      {
        "name": "Charcoal Black Leather",
        "hex": "#27272A",
        "image": "https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 20,
    "artisanOrigin": "Bengaluru Tech Park",
    "dimensions": "46 x 46 x 11 mm",
    "weight": "52 g",
    "highlights": [
      "Always-On AMOLED Display",
      "HD Bluetooth calling with dial pad",
      "IP68 water resistant"
    ],
    "warranty": "1-Year Complete Warranty",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200",
    "colorImages": {
      "Cognac Leather & Rose Gold": "https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200",
      "Charcoal Black Leather": "https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200"
    },
    "colorHoverImages": {
      "Cognac Leather & Rose Gold": "https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200",
      "Charcoal Black Leather": "https://cdn.shopify.com/s/files/1/0997/6284/files/5_3264364b-72e3-48f2-b8b0-1b110c38c646.png?width=1200"
    },
    "colorGalleries": {
      "Cognac Leather & Rose Gold": [
        "https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/9_02f3fd44-6a5e-4246-bbf1-791cb50fd528.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/5_161dacbc-44af-468f-b38b-1881199d7ec2.png?width=1200"
      ],
      "Charcoal Black Leather": [
        "https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/5_3264364b-72e3-48f2-b8b0-1b110c38c646.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/3_71c02d68-aae0-4126-9e0e-929ead465f63.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/4_228600ab-ab79-4247-8e95-63b3bf456875.png?width=1200"
      ]
    }
  },
  {
    "id": "vyo-home-01",
    "name": "Moradabad Hand-Hammered Brass Urli with Floral Engravings",
    "brand": "Hastakala Guild",
    "category": "home",
    "subCategory": "Home Decor & Accents",
    "tagline": "14-inch heavy brass floating bowl with peacock pedestal base",
    "description": "Handcrafted by generational brass-smiths of the Peetal Nagri (Moradabad). Ideal as a welcoming centerpiece for water with floating marigolds and lit candles at the entryway.",
    "originalPrice": 5500,
    "discountPrice": 3499,
    "discountPercent": 36,
    "rating": 4.94,
    "reviewCount": 168,
    "images": [
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_C_result.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_D_result.webp?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200",
    "badge": "100% Solid Brass",
    "sizes": [
      "12 Inch (2.2kg)",
      "14 Inch (3.5kg)",
      "18 Inch Grand (5.8kg)"
    ],
    "colors": [
      {
        "name": "Gleaming Peetal Brass",
        "hex": "#D4AF37",
        "image": "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 21,
    "artisanOrigin": "Moradabad, Uttar Pradesh",
    "fabricDetails": "Pure Cast Brass with Clear Lacquer Tarnish-Resistant Coating",
    "dimensions": "14 x 14 x 5.5 inches",
    "weight": "3.5 kg",
    "careInstructions": [
      "Clean with soft dry cloth; avoid abrasive scrubbers"
    ],
    "highlights": [
      "Weighs over 3.5 kilograms of virgin solid brass",
      "Lacquered finish prevents blackening"
    ],
    "frequentlyBoughtTogetherIds": [
      "vyo-home-03",
      "vyo-beauty-02"
    ],
    "featured": true,
    "colorImages": {
      "Gleaming Peetal Brass": "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200"
    },
    "colorHoverImages": {
      "Gleaming Peetal Brass": "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200"
    },
    "colorGalleries": {
      "Gleaming Peetal Brass": [
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_C_result.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_D_result.webp?width=1200"
      ]
    }
  },
  {
    "id": "vyo-home-02",
    "name": "Jaipuri Hand-Block Printed Cotton Mulmul Dohar Set",
    "brand": "Sanganer Weaves",
    "category": "home",
    "subCategory": "Bedsheets & Blankets",
    "tagline": "Triple-layer summer quilt made from 100% organic combed Indian cotton",
    "description": "Printed using natural vegetable dyes and hand-carved teak wood blocks. Featherlight, cloud-soft, and climate-adaptive for pleasant air-conditioned sleep year-round.",
    "originalPrice": 3600,
    "discountPrice": 2199,
    "discountPercent": 39,
    "rating": 4.91,
    "reviewCount": 220,
    "images": [
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_2_8abefed8-7b59-460c-ba1c-ffdb023884f9.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_3_b62336a6-20bf-40a9-8440-dbe7dcaad1ac.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200",
    "badge": "Organic Cotton",
    "sizes": [
      "Single (60 x 90 in)",
      "King (90 x 108 in)"
    ],
    "colors": [
      {
        "name": "Indigo & Madder Red",
        "hex": "#1E3A8A",
        "image": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200"
      },
      {
        "name": "Rose & Olive Flora",
        "hex": "#E11D48",
        "image": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 33,
    "artisanOrigin": "Bagru & Sanganer, Rajasthan",
    "fabricDetails": "100% Organic Mulmul Cotton with brushed flannel inner layer",
    "weight": "1.1 kg",
    "careInstructions": [
      "Machine wash gentle cycle cold with like colors"
    ],
    "highlights": [
      "Reversible print design with contrast border piping",
      "Gets softer with every single wash"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200",
    "colorImages": {
      "Indigo & Madder Red": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200",
      "Rose & Olive Flora": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200"
    },
    "colorHoverImages": {
      "Indigo & Madder Red": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200",
      "Rose & Olive Flora": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2533-771617_l.jpg?width=1200"
    },
    "colorGalleries": {
      "Indigo & Madder Red": [
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_2_8abefed8-7b59-460c-ba1c-ffdb023884f9.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_3_b62336a6-20bf-40a9-8440-dbe7dcaad1ac.jpg?width=1200"
      ],
      "Rose & Olive Flora": [
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2533-771617_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2532-199758_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh253-351622_l.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-home-03",
    "name": "Sheesham Wood Jali-Carved Aromatherapy Diffuser Lamp",
    "brand": "Saharanpur Craft",
    "category": "home",
    "subCategory": "Lamps & Lighting",
    "tagline": "Warm amber glow casting sacred geometric floral shadows across your room",
    "description": "Carved from single-source reclaimed Indian Rosewood (Sheesham) with a brass oil receptacle. Simply place natural camphor or essential oils for immediate therapeutic tranquility.",
    "originalPrice": 2800,
    "discountPrice": 1750,
    "discountPercent": 38,
    "rating": 4.85,
    "reviewCount": 88,
    "images": [
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_C.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_D.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200",
    "badge": "Sustainable Wood",
    "sizes": [
      "Medium (8 Inch Height)"
    ],
    "colors": [
      {
        "name": "Natural Honey Rosewood",
        "hex": "#78350F",
        "image": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 40,
    "artisanOrigin": "Saharanpur Woodworking Guild",
    "dimensions": "5 x 5 x 8 inches",
    "weight": "850 g",
    "highlights": [
      "Includes brass oil bowl and 2 sample artisanal fragrance blends",
      "Warm 2700K Edison amber light source"
    ],
    "isFlashSale": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200",
    "colorImages": {
      "Natural Honey Rosewood": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200"
    },
    "colorHoverImages": {
      "Natural Honey Rosewood": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200"
    },
    "colorGalleries": {
      "Natural Honey Rosewood": [
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_C.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_D.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-home-04",
    "name": "Banarasi Brocade Silk Cushion Covers (Set of 5)",
    "brand": "Vyora Living",
    "category": "home",
    "subCategory": "Curtains & Cushions",
    "tagline": "Handwoven zari booti and floral borders with concealed concealed zip closure",
    "description": "Transform your living room sofa into an imperial darbar. Each 16x16 inch cover features a distinct heritage weave pattern woven on Varanasi looms with dupion silk back.",
    "originalPrice": 3200,
    "discountPrice": 1899,
    "discountPercent": 40,
    "rating": 4.9,
    "reviewCount": 114,
    "images": [
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/58.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/59.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/60.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200",
    "badge": "Value Set",
    "sizes": [
      "16 x 16 inches (Set of 5)",
      "18 x 18 inches (Set of 5)"
    ],
    "colors": [
      {
        "name": "Wine & Gold Assorted",
        "hex": "#7A1438",
        "image": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200"
      },
      {
        "name": "Peacock Emerald Assorted",
        "hex": "#065F46",
        "image": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc234-808413_l.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 35,
    "artisanOrigin": "Varanasi Weavers, UP",
    "dimensions": "16 x 16 inches each",
    "weight": "450 g",
    "highlights": [
      "Set of 5 complementary heritage designs",
      "High tensile hidden zippers"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/58.jpg?width=1200",
    "colorImages": {
      "Wine & Gold Assorted": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200",
      "Peacock Emerald Assorted": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc234-808413_l.jpg?width=1200"
    },
    "colorHoverImages": {
      "Wine & Gold Assorted": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/58.jpg?width=1200",
      "Peacock Emerald Assorted": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc2342-105981_l.jpg?width=1200"
    },
    "colorGalleries": {
      "Wine & Gold Assorted": [
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/58.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/59.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/60.jpg?width=1200"
      ],
      "Peacock Emerald Assorted": [
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc234-808413_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc2342-105981_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc2343-893703_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc2341-268011_l.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-foot-01",
    "name": "Jharokha Zardozi Handcrafted Leather Mojaris",
    "brand": "Mojari Karigar",
    "category": "footwear",
    "subCategory": "Men's Footwear",
    "tagline": "Genuine vegetable-tanned leather lined with memory foam arch padding",
    "description": "Hand-sewn by master mochis of Jodhpur, these slip-on mojaris feature dense golden metallic threadwork, dabka wires, and beaded motifs. Soft genuine leather molds to the foot after just one day of wear.",
    "originalPrice": 3999,
    "discountPrice": 2499,
    "discountPercent": 38,
    "rating": 4.87,
    "reviewCount": 145,
    "images": [
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9705.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG6886-a-a.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200",
    "badge": "Artisan Hand-stitched",
    "sizes": [
      "UK 6",
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10",
      "UK 11"
    ],
    "colors": [
      {
        "name": "Sandstone Gold",
        "hex": "#C59B27",
        "image": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200"
      },
      {
        "name": "Burgundy Velvet",
        "hex": "#5B112B",
        "image": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_2348229a-96fa-41fb-90f6-349cc966d4bd.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 24,
    "artisanOrigin": "Jodhpur Cobbler Guild, Rajasthan",
    "fabricDetails": "Vegetable Tanned Buffalo Leather sole with Velvet Embroidered Upper",
    "weight": "620 g",
    "careInstructions": [
      "Do not wash with water",
      "Wipe with damp cloth and shoe cream"
    ],
    "highlights": [
      "Double cushioned insole for zero bite",
      "Anti-skid ribbed leather sole"
    ],
    "frequentlyBoughtTogetherIds": [
      "vyo-fash-01"
    ],
    "featured": true,
    "isBestseller": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200",
    "colorImages": {
      "Sandstone Gold": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200",
      "Burgundy Velvet": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_2348229a-96fa-41fb-90f6-349cc966d4bd.jpg?width=1200"
    },
    "colorHoverImages": {
      "Sandstone Gold": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200",
      "Burgundy Velvet": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/6_a90c11fc-449d-496c-a493-b394404a9526.jpg?width=1200"
    },
    "colorGalleries": {
      "Sandstone Gold": [
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9705.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG6886-a-a.jpg?width=1200"
      ],
      "Burgundy Velvet": [
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_2348229a-96fa-41fb-90f6-349cc966d4bd.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/6_a90c11fc-449d-496c-a493-b394404a9526.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/8_860a2dfa-1124-4555-8792-59bb4c386440.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_93a94659-a553-45c4-acb2-34966fcbd720.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-foot-02",
    "name": "Kolhapuri Braided Strappy Block Heel Sandals",
    "brand": "Vyora Contemporary",
    "category": "footwear",
    "subCategory": "Women's Footwear",
    "tagline": "Traditional Maharashtra braided thong straps on a modern 2.5-inch block heel",
    "description": "A fusion of authentic Kolhapuri braided leather craftsmanship and contemporary ergonomic heels. Perfect pairing for silk sarees, linen trousers, or evening festive lehengas.",
    "originalPrice": 4500,
    "discountPrice": 2899,
    "discountPercent": 36,
    "rating": 4.82,
    "reviewCount": 91,
    "images": [
      "https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-031_copy.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-005.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-003_copy.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200",
    "badge": "Design Innovation",
    "sizes": [
      "Euro 36 (UK 3)",
      "Euro 37 (UK 4)",
      "Euro 38 (UK 5)",
      "Euro 39 (UK 6)",
      "Euro 40 (UK 7)"
    ],
    "colors": [
      {
        "name": "Caramel Tan",
        "hex": "#92400E",
        "image": "https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200"
      },
      {
        "name": "Rose Metallic",
        "hex": "#BE185D",
        "image": "https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomesticcover_11zon.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 19,
    "artisanOrigin": "Kolhapur & Agra Craftsmen",
    "fabricDetails": "Full-Grain Lambskin Leather with wooden block heel core",
    "dimensions": "Heel Height: 2.5 inches",
    "weight": "480 g",
    "highlights": [
      "Comfort flared block heel ensures stable walking on grass and marble",
      "Hand-twisted leather tassel cords"
    ],
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-031_copy.jpg?width=1200",
    "colorImages": {
      "Caramel Tan": "https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200",
      "Rose Metallic": "https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomesticcover_11zon.jpg?width=1200"
    },
    "colorHoverImages": {
      "Caramel Tan": "https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-031_copy.jpg?width=1200",
      "Rose Metallic": "https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomestic-4_11zon.jpg?width=1200"
    },
    "colorGalleries": {
      "Caramel Tan": [
        "https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-031_copy.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-005.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-003_copy.jpg?width=1200"
      ],
      "Rose Metallic": [
        "https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomesticcover_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomestic-4_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomestic-2_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomestic-3_11zon.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-foot-03",
    "name": "Mirza Royal Embroidered Velvet Juttis for Women",
    "brand": "Amritsar Jutti Ghar",
    "category": "footwear",
    "subCategory": "Women's Footwear",
    "tagline": "Pure silk velvet with antique salma sitara work and pinch-free shoe bite guard",
    "description": "Every bride\u2019s dream pair. Crafted with 100% genuine buffalo leather sole and high-density memory foam inner cushioning so you can dance throughout sangeet night with zero fatigue.",
    "originalPrice": 3200,
    "discountPrice": 1999,
    "discountPercent": 37,
    "rating": 4.93,
    "reviewCount": 156,
    "images": [
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/5_f445e32d-fad4-460b-a411-4f07f38e6f77.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_a7c8429b-9e8b-48e4-b40e-d0f0b7a955e3.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200",
    "badge": "Wedding Essential",
    "sizes": [
      "UK 3",
      "UK 4",
      "UK 5",
      "UK 6",
      "UK 7",
      "UK 8"
    ],
    "colors": [
      {
        "name": "Deep Crimson Red",
        "hex": "#991B1B",
        "image": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200"
      },
      {
        "name": "Emerald Velvet",
        "hex": "#065F46",
        "image": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 28,
    "artisanOrigin": "Amritsar, Punjab",
    "weight": "400 g",
    "highlights": [
      "Double layered cushion insole",
      "Salma Sitara hand embroidery"
    ],
    "isBudgetFriendly": true,
    "isTrending": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200",
    "colorImages": {
      "Deep Crimson Red": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200",
      "Emerald Velvet": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200"
    },
    "colorHoverImages": {
      "Deep Crimson Red": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200",
      "Emerald Velvet": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1bcb27ea-ea2e-4917-8388-39b6a979cc5d.jpg?width=1200"
    },
    "colorGalleries": {
      "Deep Crimson Red": [
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/5_f445e32d-fad4-460b-a411-4f07f38e6f77.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_a7c8429b-9e8b-48e4-b40e-d0f0b7a955e3.jpg?width=1200"
      ],
      "Emerald Velvet": [
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1bcb27ea-ea2e-4917-8388-39b6a979cc5d.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/5_f8e8be9d-ee66-4f0e-8c28-d228581866ee.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/3_10f342be-1b26-45af-bc5d-075f643f559f.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-bags-01",
    "name": "Royal Bengal Hand-Burnished Leather Duffle Bag",
    "brand": "Kolkata Tannery Heritage",
    "category": "bags",
    "subCategory": "Travel & Duffles",
    "tagline": "Top-grain vegetable tanned buffalo leather with solid brass YKK zippers",
    "description": "An heirloom weekender bag built for decades of globetrotting. Features separate shoe compartment with waterproof lining, padded laptop sleeve, and detachable canvas shoulder strap.",
    "originalPrice": 12500,
    "discountPrice": 7999,
    "discountPercent": 36,
    "rating": 4.95,
    "reviewCount": 68,
    "images": [
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5014.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5015.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200",
    "badge": "Full Grain Leather",
    "sizes": [
      "45 Litre Cabin Size (20 x 11 x 11 in)"
    ],
    "colors": [
      {
        "name": "Vintage Cognac",
        "hex": "#78350F",
        "image": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200"
      },
      {
        "name": "Espresso Brown",
        "hex": "#292524",
        "image": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 16,
    "artisanOrigin": "Kolkata, West Bengal",
    "dimensions": "20 x 11 x 11 inches (Flight Cabin approved)",
    "weight": "1.9 kg",
    "careInstructions": [
      "Condition with leather wax every 6 months"
    ],
    "highlights": [
      "Separate ventilated shoe compartment",
      "Solid forged antique brass hardware",
      "Fits in airplane overhead bins"
    ],
    "warranty": "5-Year Stitching & Hardware Warranty",
    "featured": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200",
    "colorImages": {
      "Vintage Cognac": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200",
      "Espresso Brown": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200"
    },
    "colorHoverImages": {
      "Vintage Cognac": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200",
      "Espresso Brown": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3918.jpg?width=1200"
    },
    "colorGalleries": {
      "Vintage Cognac": [
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5014.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5015.jpg?width=1200"
      ],
      "Espresso Brown": [
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3918.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3919.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3920.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-bags-02",
    "name": "Handcrafted Zari & Pearl Bridal Potli Bag",
    "brand": "Vyora Accessories",
    "category": "bags",
    "subCategory": "Handbags & Clutches",
    "tagline": "Silk velvet pouch dripping with seed pearls and heavy braided golden tassel",
    "description": "The crowning touch to your festive outfit. Easily accommodates smartphone, lipstick, keys, and cards with high security drawstring closure and pearl-beaded wrist handle.",
    "originalPrice": 2800,
    "discountPrice": 1599,
    "discountPercent": 42,
    "rating": 4.88,
    "reviewCount": 89,
    "images": [
      "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE4.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200",
    "badge": "Festive Accessory",
    "sizes": [
      "8.5 x 8.5 inches"
    ],
    "colors": [
      {
        "name": "Rose Gold Shimmer",
        "hex": "#FB7185",
        "image": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200"
      },
      {
        "name": "Antique Gold",
        "hex": "#D4AF37",
        "image": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 38,
    "artisanOrigin": "Old Delhi Zari Artisans",
    "weight": "280 g",
    "highlights": [
      "Fits large modern smartphones easily",
      "Handcrafted pearl handle"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200",
    "colorImages": {
      "Rose Gold Shimmer": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200",
      "Antique Gold": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Rose Gold Shimmer": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200",
      "Antique Gold": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE2-1.jpg?width=1200"
    },
    "colorGalleries": {
      "Rose Gold Shimmer": [
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE4.jpg?width=1200"
      ],
      "Antique Gold": [
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE2-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE3-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE4-1.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-toys-01",
    "name": "Channapatna Non-Toxic Lacquered Wooden Stacking Toy Set",
    "brand": "Karnataka Toy Guild",
    "category": "toys",
    "subCategory": "Educational & Wooden Toys",
    "tagline": "Hand-lathed Wrightia tinctoria wood dyed with organic turmeric and indigo",
    "description": "Safe for teething toddlers, 100% natural, and certified GI tagged craft of Channapatna (the Gombegala Ooru). Fosters spatial reasoning, tactile dexterity, and motor coordination.",
    "originalPrice": 1800,
    "discountPrice": 1199,
    "discountPercent": 33,
    "rating": 4.96,
    "reviewCount": 94,
    "images": [
      "https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/2_d3a60a9d-b73b-4f17-a22a-caae0b86c1b7.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/3_8b74ae79-3ba9-485d-9810-6826147a5da5.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200",
    "badge": "GI Tagged Toy",
    "sizes": [
      "7-Piece Pyramid Ring Tower"
    ],
    "colors": [
      {
        "name": "Rainbow Natural Vegetable Dye",
        "hex": "#F59E0B",
        "image": "https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 40,
    "artisanOrigin": "Channapatna, Karnataka",
    "weight": "480 g",
    "careInstructions": [
      "Wipe clean with dry cloth"
    ],
    "highlights": [
      "Zero toxic chemicals, lead, or phthalates",
      "Silky smooth curved edges safe for infants"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200",
    "colorImages": {
      "Rainbow Natural Vegetable Dye": "https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200"
    },
    "colorHoverImages": {
      "Rainbow Natural Vegetable Dye": "https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200"
    },
    "colorGalleries": {
      "Rainbow Natural Vegetable Dye": [
        "https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/2_d3a60a9d-b73b-4f17-a22a-caae0b86c1b7.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/3_8b74ae79-3ba9-485d-9810-6826147a5da5.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-toys-02",
    "name": "Hand-Carved Solid Sheesham & Boxwood Heritage Chess Set",
    "brand": "Hastakala Gaming",
    "category": "toys",
    "subCategory": "Board Games",
    "tagline": "14-inch folding wooden chess board with magnetic pieces and velvet interior",
    "description": "An intellectual luxury heirloom. Each Staunton piece is hand-turned from weighted Indian Rosewood and Boxwood, featuring green felt bottoms and carved drawer compartments.",
    "originalPrice": 4500,
    "discountPrice": 2899,
    "discountPercent": 35,
    "rating": 4.94,
    "reviewCount": 52,
    "images": [
      "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magnetichess2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchessset233.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200",
    "badge": "Artisan Woodwork",
    "sizes": [
      "14 x 14 Inch Board (3 Inch King)"
    ],
    "colors": [
      {
        "name": "Golden Sheesham & Natural Boxwood",
        "hex": "#78350F",
        "image": "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Amritsar & Saharanpur",
    "weight": "1.4 kg",
    "highlights": [
      "Magnetic locking pieces for zero slipping during travel",
      "Individual velvet slots for all 32 pieces"
    ],
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200",
    "colorImages": {
      "Golden Sheesham & Natural Boxwood": "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200"
    },
    "colorHoverImages": {
      "Golden Sheesham & Natural Boxwood": "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200"
    },
    "colorGalleries": {
      "Golden Sheesham & Natural Boxwood": [
        "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magnetichess2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchessset233.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-stat-01",
    "name": "Hand-Bound Leather Grimoire Journal with Deckle Edge Khadi Paper",
    "brand": "Kagzi Handmades",
    "category": "stationery",
    "subCategory": "Journals & Diaries",
    "tagline": "200 unlined pages made from recycled cotton rag and leather wraparound tie",
    "description": "Treasured by artists, poets, and calligraphers. Crafted by Sanganer Kagzi families who once made royal paper for Rajput maharajas. Bleed-resistant for fountain pen and watercolor wash.",
    "originalPrice": 1999,
    "discountPrice": 1299,
    "discountPercent": 35,
    "rating": 4.92,
    "reviewCount": 78,
    "images": [
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-4.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200",
    "badge": "100% Cotton Rag Paper",
    "sizes": [
      "A5 Size (8 x 6 inches)"
    ],
    "colors": [
      {
        "name": "Antique Distressed Tan",
        "hex": "#78350F",
        "image": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 35,
    "artisanOrigin": "Sanganer Kagzi Mohalla, Rajasthan",
    "dimensions": "8 x 6 x 1.5 inches",
    "weight": "550 g",
    "highlights": [
      "Zero wood pulp: made from 100% recycled cotton rags",
      "Antiqued brass latch lock"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200",
    "colorImages": {
      "Antique Distressed Tan": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Antique Distressed Tan": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200"
    },
    "colorGalleries": {
      "Antique Distressed Tan": [
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-4.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-fit-01",
    "name": "Sacred Alignment Organic Cork & Natural Rubber Yoga Mat",
    "brand": "Yogashala Craft",
    "category": "fitness",
    "subCategory": "Yoga & Pilates",
    "tagline": "6mm extra thick slip-resistant mat laser-etched with sacred geometry lines",
    "description": "Sweat-activated grip made from antimicrobial Mediterranean cork bark layered over sustainable natural tree rubber. Superior joint cushioning for asana flows, meditation, and sound baths.",
    "originalPrice": 4200,
    "discountPrice": 2699,
    "discountPercent": 35,
    "rating": 4.95,
    "reviewCount": 65,
    "images": [
      "https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-ALIGNMENT-CORK-YOGA-MAT-TORONTO-CANADA-CORK-NATURAL-YOGA-MAT-NON-TOXIC-SUSTAINABLE-YOGA-MAT.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/IMG_8136.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200",
    "badge": "Eco-Friendly & Non-Toxic",
    "sizes": [
      "Extra Long (72 x 26 in \xB7 6mm Thick)"
    ],
    "colors": [
      {
        "name": "Natural Cork Amber",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 24,
    "artisanOrigin": "Kottayam & Rishikesh",
    "weight": "2.6 kg",
    "careInstructions": [
      "Wipe with damp cloth and gentle essential oil spray"
    ],
    "highlights": [
      "Body alignment laser guidelines for proper posture",
      "Naturally self-cleaning and antibacterial"
    ],
    "isTrending": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200",
    "colorImages": {
      "Natural Cork Amber": "https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200"
    },
    "colorHoverImages": {
      "Natural Cork Amber": "https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200"
    },
    "colorGalleries": {
      "Natural Cork Amber": [
        "https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-ALIGNMENT-CORK-YOGA-MAT-TORONTO-CANADA-CORK-NATURAL-YOGA-MAT-NON-TOXIC-SUSTAINABLE-YOGA-MAT.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/IMG_8136.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-essen-01",
    "name": "Royal Kashmiri Mongra Saffron Grade-A1 (5 Grams)",
    "brand": "Pampore Royal Crops",
    "category": "essentials",
    "subCategory": "Ayurvedic Pantry & Spices",
    "tagline": "Highest crocin count (240+) dark crimson stigma filaments",
    "description": "Cultivated in the misty saffron plateau of Pampore, Kashmir. Harvested strictly at sunrise by hand. Imparts an intoxicating floral aroma, deep golden yellow hue, and potent antioxidant mood elevation.",
    "originalPrice": 3800,
    "discountPrice": 2650,
    "discountPercent": 30,
    "rating": 4.98,
    "reviewCount": 178,
    "images": [
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_34_c6ec0e00-e058-4e9a-b08e-ab6a76e01b2c.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_23_61082809-b5c8-4431-b62d-aeed54ddef58.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200",
    "badge": "GI Tagged Kashmiri Saffron",
    "sizes": [
      "2 Grams Box",
      "5 Grams Gold Ingot Box"
    ],
    "colors": [
      {
        "name": "Crimson Mongra",
        "hex": "#991B1B",
        "image": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 50,
    "artisanOrigin": "Pampore, Jammu & Kashmir",
    "weight": "5 g Pure Filaments",
    "careInstructions": [
      "Store in airtight container in cool, dark place"
    ],
    "highlights": [
      "Lab tested ISO 3632 Category-1 certified",
      "100% pure unbroken stigma strands with zero yellow style waste"
    ],
    "featured": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200",
    "colorImages": {
      "Crimson Mongra": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200"
    },
    "colorHoverImages": {
      "Crimson Mongra": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200"
    },
    "colorGalleries": {
      "Crimson Mongra": [
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_34_c6ec0e00-e058-4e9a-b08e-ab6a76e01b2c.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_23_61082809-b5c8-4431-b62d-aeed54ddef58.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-essen-02",
    "name": "Organic Vedic A2 Bilona Cow Ghee (500ml Glass Jar)",
    "brand": "Gir Gaushala Organics",
    "category": "essentials",
    "subCategory": "Ayurvedic Pantry & Spices",
    "tagline": "Slow-cooked churned curd ghee from grass-fed indigenous Gir cows",
    "description": "Prepared strictly according to ancient Vedic Bilona method: whole A2 milk is made into curd, hand-churned in wooden valona bi-directionally, and clarified over slow cow-dung fire. Golden, aromatic, and granular.",
    "originalPrice": 1600,
    "discountPrice": 1199,
    "discountPercent": 25,
    "rating": 4.95,
    "reviewCount": 210,
    "images": [
      "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Cultured_Ghee_Listing-02_dcce5037-31a0-4af1-b1ae-5f8e0f1402c4.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeListing-06.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeListing-04.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200",
    "badge": "Vedic Bilona Certified",
    "sizes": [
      "500 ml Glass Jar",
      "1000 ml Glass Jar"
    ],
    "colors": [
      {
        "name": "Golden Granular Ghee",
        "hex": "#EAB308",
        "image": "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 65,
    "artisanOrigin": "Junagadh Gir Hills, Gujarat",
    "weight": "500 ml",
    "highlights": [
      "Zero hormones, adulteration, or machine heating",
      "Naturally rich in Omega 3, 6, 9 and Vitamin K2"
    ],
    "isBudgetFriendly": true,
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/Cultured_Ghee_Listing-02_dcce5037-31a0-4af1-b1ae-5f8e0f1402c4.jpg?width=1200",
    "colorImages": {
      "Golden Granular Ghee": "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200"
    },
    "colorHoverImages": {
      "Golden Granular Ghee": "https://cdn.shopify.com/s/files/1/2598/1404/files/Cultured_Ghee_Listing-02_dcce5037-31a0-4af1-b1ae-5f8e0f1402c4.jpg?width=1200"
    },
    "colorGalleries": {
      "Golden Granular Ghee": [
        "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Cultured_Ghee_Listing-02_dcce5037-31a0-4af1-b1ae-5f8e0f1402c4.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeListing-06.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeListing-04.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-gift-01",
    "name": "The Royal Shahi Festive Gift Box with Brass Keepsake Trunk",
    "brand": "Vyora Royal Gifting",
    "category": "gifting",
    "subCategory": "Festive & Wedding Hampers",
    "tagline": "Includes Moradabad brass diya, Kashmiri saffron, organic attar, and dry fruit jars",
    "description": "The epitome of regal hospitality. Encased in a handcrafted velvet-lined brass trunk with personalized gold-foil calligraphy greeting card. Perfect for Diwali, corporate gifting, and luxury wedding welcome favors.",
    "originalPrice": 6500,
    "discountPrice": 4499,
    "discountPercent": 30,
    "rating": 4.97,
    "reviewCount": 88,
    "images": [
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7581.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7626.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200",
    "badge": "Luxury Hamper",
    "sizes": [
      "Standard Royal Hamper (4 Items)",
      "Imperial Grand Trunk (8 Items)"
    ],
    "colors": [
      {
        "name": "Royal Burgundy Velvet & Brass",
        "hex": "#5B112B",
        "image": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 25,
    "artisanOrigin": "Moradabad & Kannauj",
    "dimensions": "14 x 10 x 6 inches Trunk",
    "weight": "2.8 kg",
    "highlights": [
      "Reusable heirloom brass keepsake chest",
      "Includes personalized handwritten gold calligraphy card"
    ],
    "featured": true,
    "colorImages": {
      "Royal Burgundy Velvet & Brass": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200"
    },
    "colorHoverImages": {
      "Royal Burgundy Velvet & Brass": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200"
    },
    "colorGalleries": {
      "Royal Burgundy Velvet & Brass": [
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7581.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7626.jpg?width=1200"
      ]
    }
  },
  {
    "id": "vyo-fash-08",
    "name": "Swarna Tissue Gold Kadhua Banarasi Handloom Saree",
    "brand": "Vyora Heritage Looms",
    "category": "fashion",
    "subCategory": "Sarees & Weaves",
    "tagline": "Luminous pure silk-zari tissue drape handwoven on Varanasi pit looms",
    "description": "Liquid champagne-gold tissue silk woven with delicate floral meenakari bootis and a regal antique zari border. Featherlight drape crafted for wedding receptions and festive evenings.",
    "originalPrice": 38e3,
    "discountPrice": 26999,
    "discountPercent": 29,
    "rating": 4.96,
    "reviewCount": 74,
    "images": [
      "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1606.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1614.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1621.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1606.jpg?width=1200",
    "colorImages": {
      "Champagne Zari Gold": "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200"
    },
    "colorHoverImages": {
      "Champagne Zari Gold": "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1606.jpg?width=1200"
    },
    "colorGalleries": {
      "Champagne Zari Gold": [
        "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1606.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1614.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1621.jpg?width=1200"
      ]
    },
    "badge": "Silk Mark Certified",
    "sizes": [
      "5.5m Saree + 0.9m Blouse Piece"
    ],
    "colors": [
      {
        "name": "Champagne Zari Gold",
        "hex": "#D4AF37",
        "image": "https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Varanasi Loom Guild, Uttar Pradesh",
    "fabricDetails": "Pure Mulberry Silk & Tested Gold Zari Tissue",
    "highlights": [
      "Official Silk Mark India certified",
      "Hand-twisted pallu tassels",
      "Includes pure tissue blouse fabric"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false,
    "featured": true
  },
  {
    "id": "vyo-fash-09",
    "name": "Pavitra Jaipuri Bandhani Chanderi Silk Suit Set",
    "brand": "Rangrez Studio",
    "category": "fashion",
    "subCategory": "Kurtis & Suits",
    "tagline": "Hand-tied Marwar bandhej dots with gota patti neckline and organza dupatta",
    "description": "Vibrant festive mustard-yellow Chanderi silk kurta adorned with authentic hand-knotted Bandhani tie-dye, silver gota lace, tailored trousers, and a scalloped dupatta.",
    "originalPrice": 9500,
    "discountPrice": 5799,
    "discountPercent": 39,
    "rating": 4.89,
    "reviewCount": 108,
    "images": [
      "https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/1_72d02721-4df7-4127-8c91-8dbce749b7fd.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2542/7564/files/2_65ef9d7f-7a5a-4410-a608-c28a338d8857.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200",
    "colorImages": {
      "Haldi Marigold Yellow": "https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200"
    },
    "colorHoverImages": {
      "Haldi Marigold Yellow": "https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200"
    },
    "colorGalleries": {
      "Haldi Marigold Yellow": [
        "https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/1_72d02721-4df7-4127-8c91-8dbce749b7fd.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2542/7564/files/2_65ef9d7f-7a5a-4410-a608-c28a338d8857.jpg?width=1200"
      ]
    },
    "badge": "Hand-Tied Bandhej",
    "sizes": [
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      {
        "name": "Haldi Marigold Yellow",
        "hex": "#EAB308",
        "image": "https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Jaipur & Sikar, Rajasthan",
    "fabricDetails": "Pure Chanderi Silk-Cotton with Breathable Mulmul Lining",
    "highlights": [
      "3-piece festive suit set with dupatta",
      "Authentic artisan Bandhani tie-and-dye",
      "Side pockets in trousers"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-fash-10",
    "name": "Mulmul Hand-Block Floral Cotton Co-Ord Set",
    "brand": "Sanganer Weaves",
    "category": "fashion",
    "subCategory": "Women's Ethnic Wear",
    "tagline": "Breezy contemporary tunic and wide-leg trousers in organic botanical print",
    "description": "Designed for effortless daytime elegance in warm Indian weather. Hand-block printed using natural vegetable pigments on pre-shrunk 100% combed mulmul cotton.",
    "originalPrice": 4600,
    "discountPrice": 2799,
    "discountPercent": 39,
    "rating": 4.85,
    "reviewCount": 93,
    "images": [
      "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2987.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2980.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2972.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2987.jpg?width=1200",
    "colorImages": {
      "Botanical Ivory & Sage": "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200"
    },
    "colorHoverImages": {
      "Botanical Ivory & Sage": "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2987.jpg?width=1200"
    },
    "colorGalleries": {
      "Botanical Ivory & Sage": [
        "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2987.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2980.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2972.jpg?width=1200"
      ]
    },
    "badge": "New Season",
    "sizes": [
      "XS",
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      {
        "name": "Botanical Ivory & Sage",
        "hex": "#84CC16",
        "image": "https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Bagru, Rajasthan",
    "fabricDetails": "100% Organic Combed Cotton",
    "highlights": [
      "Relaxed resort-ready silhouette",
      "Natural azo-free dyes",
      "Concealed deep trouser pockets"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-fash-11",
    "name": "Kadhua Maroon Silk-Wool Banarasi Ceremonial Dupatta",
    "brand": "Vyora Heritage Looms",
    "category": "fashion",
    "subCategory": "Women's Ethnic Wear",
    "tagline": "Heirloom bridal odhani woven with intricate shikargah and floral jaal",
    "description": "Drape royal warmth over ivory kurtas, lehengas, or silk suits. Handwoven in a sumptuous silk-by-merino-wool blend with antique gold zari borders.",
    "originalPrice": 14500,
    "discountPrice": 9499,
    "discountPercent": 34,
    "rating": 4.94,
    "reviewCount": 59,
    "images": [
      "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-3.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-2.jpg?width=1200",
    "colorImages": {
      "Deep Sindoor Maroon": "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Deep Sindoor Maroon": "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-2.jpg?width=1200"
    },
    "colorGalleries": {
      "Deep Sindoor Maroon": [
        "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-3.jpg?width=1200"
      ]
    },
    "badge": "Heirloom Weave",
    "sizes": [
      "2.5m x 1.05m Full Drape"
    ],
    "colors": [
      {
        "name": "Deep Sindoor Maroon",
        "hex": "#7A1438",
        "image": "https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Varanasi, Uttar Pradesh",
    "fabricDetails": "Pure Mulberry Silk Warp & Fine Wool Weft",
    "highlights": [
      "Kadhua brocade border",
      "Generous 2.5-meter ceremonial length"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-fash-12",
    "name": "Nawab Banarasi Jacquard Nehru Bundi Jacket & Kurta Set",
    "brand": "Vyora Heritage Couture",
    "category": "fashion",
    "subCategory": "Men's Ethnic Wear",
    "tagline": "3-piece tailored festive ensemble with woven brocade bundi waistcoat",
    "description": "Command effortless sophistication at sangeets and Diwali soir\xE9es. Includes a structured Banarasi jacquard Nehru jacket with antique metal buttons, mid-length kurta, and tailored trousers.",
    "originalPrice": 11999,
    "discountPrice": 6999,
    "discountPercent": 42,
    "rating": 4.91,
    "reviewCount": 118,
    "images": [
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_e8be86d7-4801-4d3c-b532-3212f8037273.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_feef58a4-9abf-4239-b068-a75c56c0dc67.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200",
    "colorImages": {
      "Obsidian Black & Gold": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200"
    },
    "colorHoverImages": {
      "Obsidian Black & Gold": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200"
    },
    "colorGalleries": {
      "Obsidian Black & Gold": [
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_e8be86d7-4801-4d3c-b532-3212f8037273.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_feef58a4-9abf-4239-b068-a75c56c0dc67.jpg?width=1200"
      ]
    },
    "badge": "Festive Bestseller",
    "sizes": [
      "38 (S)",
      "40 (M)",
      "42 (L)",
      "44 (XL)",
      "46 (XXL)"
    ],
    "colors": [
      {
        "name": "Obsidian Black & Gold",
        "hex": "#18181B",
        "image": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Varanasi & Mumbai Tailoring Guild",
    "fabricDetails": "Silk-Blend Jacquard Jacket with Pure Cotton-Silk Kurta",
    "highlights": [
      "Complete 3-piece Bundi jacket set",
      "Welt pocket with built-in silk pocket square"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-fash-13",
    "name": "Midnight Resham Threadwork Men\u2019s Festive Kurta Set",
    "brand": "Awadh Wefts",
    "category": "fashion",
    "subCategory": "Men's Ethnic Wear",
    "tagline": "Tone-on-tone geometric resham embroidery with tapered churidar trousers",
    "description": "Understated evening luxury for modern men. Crafted in breathable textured cotton-silk with tonal black threadwork across the chest and cuffs.",
    "originalPrice": 6499,
    "discountPrice": 3799,
    "discountPercent": 42,
    "rating": 4.86,
    "reviewCount": 64,
    "images": [
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-4.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-2.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-4.jpg?width=1200",
    "colorImages": {
      "Noir Charcoal": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Noir Charcoal": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-4.jpg?width=1200"
    },
    "colorGalleries": {
      "Noir Charcoal": [
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-4.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-2.jpg?width=1200"
      ]
    },
    "sizes": [
      "38 (S)",
      "40 (M)",
      "42 (L)",
      "44 (XL)"
    ],
    "colors": [
      {
        "name": "Noir Charcoal",
        "hex": "#27272A",
        "image": "https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Lucknow, Uttar Pradesh",
    "fabricDetails": "Textured Cotton-Silk Blend",
    "highlights": [
      "Breathable all-evening comfort",
      "Includes matching tailored trousers"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-jewel-05",
    "name": "Lakshita Antique Gold Kundan & Pearl Chandbali Earrings",
    "brand": "Vyora Royal Jewels",
    "category": "jewellery",
    "subCategory": "Earrings",
    "tagline": "Crescent moon chandbalis set with kundan stones and ruby-emerald accents",
    "description": "Sculpted crescent chandbalis inspired by royal Deccan silhouettes. Hand-set with uncut kundan stones and fringed with lustrous freshwater pearl clusters.",
    "originalPrice": 6200,
    "discountPrice": 3699,
    "discountPercent": 40,
    "rating": 4.93,
    "reviewCount": 114,
    "images": [
      "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_1.jpg?width=1200",
    "colorImages": {
      "Antique Gold & Ruby": "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200"
    },
    "colorHoverImages": {
      "Antique Gold & Ruby": "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_1.jpg?width=1200"
    },
    "colorGalleries": {
      "Antique Gold & Ruby": [
        "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY.jpg?width=1200"
      ]
    },
    "badge": "Artisan Handset",
    "sizes": [
      "One Size (6.8 cm Drop)"
    ],
    "colors": [
      {
        "name": "Antique Gold & Ruby",
        "hex": "#B45309",
        "image": "https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Jaipur, Rajasthan",
    "fabricDetails": "Brass Alloy with 22K Micron Antique Gold Plating",
    "highlights": [
      "Featherweight ear-support chain included",
      "Hypoallergenic nickel-free post"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-jewel-06",
    "name": "Ahalya Hallmarked 925 Silver Temple Motif Necklace",
    "brand": "Dakshin Heritage",
    "category": "jewellery",
    "subCategory": "Necklace Sets",
    "tagline": "Pure 92.5 sterling silver handcrafted collar with spinal tourmaline beads",
    "description": "Hallmarked 925 sterling silver necklace finished in warm antique gold polish, showcasing finely embossed floral medallions and semi-precious gemstone droplets.",
    "originalPrice": 14800,
    "discountPrice": 9899,
    "discountPercent": 33,
    "rating": 4.95,
    "reviewCount": 61,
    "images": [
      "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623737.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-rodium-92-5-silver-necklace-183127-1194623736.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623735.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623737.jpg?width=1200",
    "colorImages": {
      "22K Vermeil Silver": "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200"
    },
    "colorHoverImages": {
      "22K Vermeil Silver": "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623737.jpg?width=1200"
    },
    "colorGalleries": {
      "22K Vermeil Silver": [
        "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623737.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-rodium-92-5-silver-necklace-183127-1194623736.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623735.jpg?width=1200"
      ]
    },
    "badge": "BIS 925 Hallmarked",
    "sizes": [
      "Adjustable Chain Link"
    ],
    "colors": [
      {
        "name": "22K Vermeil Silver",
        "hex": "#D4AF37",
        "image": "https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Coimbatore & Bengaluru",
    "fabricDetails": "92.5% Pure Sterling Silver",
    "highlights": [
      "Official 925 purity stamp",
      "Tarnish-resistant protective coat"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-jewel-07",
    "name": "Riptika Bridal Kundan & Seed Pearl Maang Tikka",
    "brand": "Vyora Royal Jewels",
    "category": "jewellery",
    "subCategory": "Bridal Headpieces",
    "tagline": "Regal forehead ornament with floral kundan pendant and pearl strings",
    "description": "Complete your bridal or festive ensemble with this finely balanced maang tikka, crafted with secure hair-hook clasp and shimmering uncut foil-backed stones.",
    "originalPrice": 3400,
    "discountPrice": 1999,
    "discountPercent": 41,
    "rating": 4.87,
    "reviewCount": 52,
    "images": [
      "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_98d06bda-3b6f-4424-af62-d1ca081ee0f7.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_995af08f-c115-47be-8cbc-954d563d49d6.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_98d06bda-3b6f-4424-af62-d1ca081ee0f7.jpg?width=1200",
    "colorImages": {
      "Champagne Gold & Pearl": "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200"
    },
    "colorHoverImages": {
      "Champagne Gold & Pearl": "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_98d06bda-3b6f-4424-af62-d1ca081ee0f7.jpg?width=1200"
    },
    "colorGalleries": {
      "Champagne Gold & Pearl": [
        "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_98d06bda-3b6f-4424-af62-d1ca081ee0f7.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_995af08f-c115-47be-8cbc-954d563d49d6.jpg?width=1200"
      ]
    },
    "sizes": [
      "Universal Fit (14 cm)"
    ],
    "colors": [
      {
        "name": "Champagne Gold & Pearl",
        "hex": "#FDE68A",
        "image": "https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Jaipur, Rajasthan",
    "fabricDetails": "22K Gold Plated Jeweller Brass & Cultured Pearls",
    "highlights": [
      "Non-slip secure hook",
      "Lightweight 18-gram comfort build"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-jewel-08",
    "name": "Celeste 925 Sterling Silver Solitaire Tennis Bracelet",
    "brand": "Vyora Fine Atelier",
    "category": "jewellery",
    "subCategory": "Bangles & Bracelets",
    "tagline": "Rhodium-plated 925 silver wrist bracelet with AAA cubic zirconia brilliance",
    "description": "Sleek everyday luxury engineered for boardrooms and cocktail evenings alike. Features a smooth box-clasp safety latch and high-refraction solitaire link stones.",
    "originalPrice": 6800,
    "discountPrice": 4199,
    "discountPercent": 38,
    "rating": 4.91,
    "reviewCount": 83,
    "images": [
      "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_1_fcf8a8b0-7eda-4f04-8557-4934a8fc289a.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_IG.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/LifetimeWarranty1.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_1_fcf8a8b0-7eda-4f04-8557-4934a8fc289a.jpg?width=1200",
    "colorImages": {
      "Platinum Silver": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200"
    },
    "colorHoverImages": {
      "Platinum Silver": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_1_fcf8a8b0-7eda-4f04-8557-4934a8fc289a.jpg?width=1200"
    },
    "colorGalleries": {
      "Platinum Silver": [
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_1_fcf8a8b0-7eda-4f04-8557-4934a8fc289a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_IG.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/LifetimeWarranty1.jpg?width=1200"
      ]
    },
    "badge": "925 Pure Silver",
    "sizes": [
      "6.5 Inch + 1 Inch Extender"
    ],
    "colors": [
      {
        "name": "Platinum Silver",
        "hex": "#E2E8F0",
        "image": "https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Surat & Mumbai",
    "fabricDetails": "925 Sterling Silver with Platinum Rhodium Finish",
    "highlights": [
      "Includes authenticity certificate",
      "Water & sweat tarnish shield"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-jewel-09",
    "name": "Vijaya Nakshi Kemp Temple Long Haram Necklace Set",
    "brand": "Dakshin Heritage",
    "category": "jewellery",
    "subCategory": "Necklace Sets",
    "tagline": "Heirloom South Indian bridal haram with matching jhumka earrings",
    "description": "A breathtaking temple heirloom deeply sculpted with peacock and lotus iconography, accented with cabochon kemp rubies and emeralds for Kanjeevaram and Banarasi sarees.",
    "originalPrice": 16500,
    "discountPrice": 10499,
    "discountPercent": 36,
    "rating": 4.97,
    "reviewCount": 79,
    "images": [
      "https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/UntitledSession8206.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/ANL1585X.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9437copycopy.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0232/5737/files/UntitledSession8206.jpg?width=1200",
    "colorImages": {
      "Matte Temple Gold & Kemp Ruby": "https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200"
    },
    "colorHoverImages": {
      "Matte Temple Gold & Kemp Ruby": "https://cdn.shopify.com/s/files/1/0232/5737/files/UntitledSession8206.jpg?width=1200"
    },
    "colorGalleries": {
      "Matte Temple Gold & Kemp Ruby": [
        "https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/UntitledSession8206.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/ANL1585X.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9437copycopy.jpg?width=1200"
      ]
    },
    "badge": "Bridal Heirloom",
    "sizes": [
      "24-Inch Long Haram + Jhumkas"
    ],
    "colors": [
      {
        "name": "Matte Temple Gold & Kemp Ruby",
        "hex": "#991B1B",
        "image": "https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Thanjavur & Madurai",
    "fabricDetails": "Hand-Chiseled Copper-Brass with 24K Matte Gold Dip",
    "highlights": [
      "Includes matching temple jhumkas",
      "Velvet heirloom storage box"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": false,
    "featured": true
  },
  {
    "id": "vyo-beauty-05",
    "name": "Aloe Vera & Kashmiri Saffron Hydrating Gel with Kumkumadi (100g)",
    "brand": "Vaidya Pure Ayurveda",
    "category": "beauty",
    "subCategory": "Skincare",
    "tagline": "Weightless soothing gel creme for glass-skin hydration and sun recovery",
    "description": "Blends freshly Cold-pressed Aloe Barbadensis pulp with pure Kashmiri saffron and Kumkumadi oil drops for non-greasy daytime radiance in humid Indian climates.",
    "originalPrice": 1850,
    "discountPrice": 1299,
    "discountPercent": 30,
    "rating": 4.92,
    "reviewCount": 214,
    "images": [
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_hyaluronic_acid_100g.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_SaffronGelwithHyalAcid50g.3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/aloe_with_hyaluronic_acid_50gm.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_hyaluronic_acid_100g.jpg?width=1200",
    "colorImages": {
      "Saffron Gold Gel": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200"
    },
    "colorHoverImages": {
      "Saffron Gold Gel": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_hyaluronic_acid_100g.jpg?width=1200"
    },
    "colorGalleries": {
      "Saffron Gold Gel": [
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_hyaluronic_acid_100g.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_SaffronGelwithHyalAcid50g.3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/aloe_with_hyaluronic_acid_50gm.jpg?width=1200"
      ]
    },
    "badge": "Ayush Certified",
    "sizes": [
      "100g Frosted Glass Jar"
    ],
    "colors": [
      {
        "name": "Saffron Gold Gel",
        "hex": "#F59E0B",
        "image": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Palakkad, Kerala",
    "highlights": [
      "100% paraben & silicone free",
      "Doubles as sleeping mask & primer"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-beauty-06",
    "name": "Nalpamaradi Four-Ficus Bridal Skin Brightening Tailam (200ml)",
    "brand": "Vaidya Pure Ayurveda",
    "category": "beauty",
    "subCategory": "Skincare",
    "tagline": "Classical Ayurvedic pre-bath detanning and glow oil with vetiver & turmeric",
    "description": "Steeped with wild turmeric, vetiver roots, Indian gooseberry, and four sacred ficus barks in virgin sesame oil to visibly even skin tone and restore velvet softness.",
    "originalPrice": 2400,
    "discountPrice": 1699,
    "discountPercent": 29,
    "rating": 4.88,
    "reviewCount": 136,
    "images": [
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_107d9a87-6acf-4bab-a97c-5dd655c23a07.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/nalpamaradi_tailam_75ml.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Nalpamaradi_Tailam_2_6037737e-8fbd-486a-b2ff-c8fef7b0bca5.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_107d9a87-6acf-4bab-a97c-5dd655c23a07.jpg?width=1200",
    "colorImages": {
      "Botanical Amber": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200"
    },
    "colorHoverImages": {
      "Botanical Amber": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_107d9a87-6acf-4bab-a97c-5dd655c23a07.jpg?width=1200"
    },
    "colorGalleries": {
      "Botanical Amber": [
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_107d9a87-6acf-4bab-a97c-5dd655c23a07.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/nalpamaradi_tailam_75ml.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Nalpamaradi_Tailam_2_6037737e-8fbd-486a-b2ff-c8fef7b0bca5.jpg?width=1200"
      ]
    },
    "sizes": [
      "200ml Bottle"
    ],
    "colors": [
      {
        "name": "Botanical Amber",
        "hex": "#B45309",
        "image": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kottakkal, Kerala",
    "highlights": [
      "Traditional bridal haldi glow ritual",
      "100% vegan botanical cold infusion"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-beauty-07",
    "name": "Pure A2 Ghee & 24K Gold Leaf Deep Nourishing Body Butter (200g)",
    "brand": "Vaidya Pure Beauty",
    "category": "beauty",
    "subCategory": "Body & Fragrance",
    "tagline": "Whipped shea, kokum butter, and 100-times-washed Shata Dhauta Ghrita",
    "description": "Delivers 48-hour plush moisture barrier repair scented with delicate Mysore sandalwood and neroli blossoms.",
    "originalPrice": 2199,
    "discountPrice": 1499,
    "discountPercent": 32,
    "rating": 4.9,
    "reviewCount": 98,
    "images": [
      "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/2_f80bb94b-b6aa-42b4-99df-0739b468ff9d.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/3_efa1a39c-33e0-45c4-ab17-badd43d98d40.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/4_81698db2-14b4-4a71-b309-81a838c6b9ad.webp?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/2_f80bb94b-b6aa-42b4-99df-0739b468ff9d.webp?width=1200",
    "colorImages": {
      "Ivory Gold": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200"
    },
    "colorHoverImages": {
      "Ivory Gold": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/2_f80bb94b-b6aa-42b4-99df-0739b468ff9d.webp?width=1200"
    },
    "colorGalleries": {
      "Ivory Gold": [
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/2_f80bb94b-b6aa-42b4-99df-0739b468ff9d.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/3_efa1a39c-33e0-45c4-ab17-badd43d98d40.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/4_81698db2-14b4-4a71-b309-81a838c6b9ad.webp?width=1200"
      ]
    },
    "badge": "24K Gold Leaf",
    "sizes": [
      "200g Jar"
    ],
    "colors": [
      {
        "name": "Ivory Gold",
        "hex": "#FEF3C7",
        "image": "https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Dehradun, Uttarakhand",
    "highlights": [
      "Non-sticky fast absorption",
      "Enriched with Kokum & Almond butter"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-beauty-08",
    "name": "Bhringraj, Amla & Hibiscus Intensive Hair Vitality Tailam (200ml)",
    "brand": "Vaidya Pure Ayurveda",
    "category": "beauty",
    "subCategory": "Haircare",
    "tagline": "Slow-cooked in brass vessels over 18 hours to fortify roots and lustre",
    "description": "Formulated with fresh organic Bhringraj leaves, cold-pressed Virgin Coconut oil, Brahmi, and Red Hibiscus petals to reduce hairfall and nourish dry scalps.",
    "originalPrice": 1750,
    "discountPrice": 1199,
    "discountPercent": 31,
    "rating": 4.91,
    "reviewCount": 189,
    "images": [
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_150ml.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_jpg_6406e228-02ca-45d6-aae0-cccf639bc9a4.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_75ml.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_150ml.jpg?width=1200",
    "colorImages": {
      "Herbal Emerald": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200"
    },
    "colorHoverImages": {
      "Herbal Emerald": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_150ml.jpg?width=1200"
    },
    "colorGalleries": {
      "Herbal Emerald": [
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_150ml.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_jpg_6406e228-02ca-45d6-aae0-cccf639bc9a4.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_75ml.jpg?width=1200"
      ]
    },
    "sizes": [
      "200ml Apothecary Bottle"
    ],
    "colors": [
      {
        "name": "Herbal Emerald",
        "hex": "#065F46",
        "image": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Thrissur, Kerala",
    "highlights": [
      "Zero mineral oil or synthetic dye",
      "Includes precision root applicator"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-beauty-09",
    "name": "Mitti First Rain & Baked Earth Artisanal Kannauj Attar (15ml)",
    "brand": "Sugandhi Kannauj",
    "category": "beauty",
    "subCategory": "Luxury Fragrance",
    "tagline": "Alcohol-free botanical perfume capturing petrichor monsoon rain on parched earth",
    "description": "Hydro-distilled from sun-baked Ganges clay discs into pure Mysore sandalwood oil base\u2014an iconic 400-year-old GI-recognized fragrance craft of Kannauj.",
    "originalPrice": 3600,
    "discountPrice": 2450,
    "discountPercent": 32,
    "rating": 4.97,
    "reviewCount": 164,
    "images": [
      "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681553.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681554.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681562.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681553.webp?width=1200",
    "colorImages": {
      "Petrichor Gold": "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200"
    },
    "colorHoverImages": {
      "Petrichor Gold": "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681553.webp?width=1200"
    },
    "colorGalleries": {
      "Petrichor Gold": [
        "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681553.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681554.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681562.png?width=1200"
      ]
    },
    "badge": "Kannauj Heritage",
    "sizes": [
      "15ml Crystal Roll-On & Dipstick"
    ],
    "colors": [
      {
        "name": "Petrichor Gold",
        "hex": "#92400E",
        "image": "https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kannauj, Uttar Pradesh",
    "highlights": [
      "0% alcohol pure oil concentration",
      "Unisex skin-warming petrichor notes"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-elec-05",
    "name": "Uplift Crafted Bamboo & Aluminium Bookshelf Stereo Speakers",
    "brand": "Vyora Sound Atelier",
    "category": "electronics",
    "subCategory": "Audio & Speakers",
    "tagline": "Matched stereo pair with solid bamboo baffles and Bluetooth 5.3 optical input",
    "description": "Studio-grade stereo separation engineered in sustainable FSC-certified bamboo cabinets with woven acoustic grille cloth and dedicated bass/treble analog dials.",
    "originalPrice": 24999,
    "discountPrice": 17999,
    "discountPercent": 28,
    "rating": 4.94,
    "reviewCount": 58,
    "images": [
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_02.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_03.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/aqx3suiwh2ajg11wb18wgkm9lu40qhvh__03399.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_02.png?width=1200",
    "colorImages": {
      "Natural Bamboo & Charcoal": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200"
    },
    "colorHoverImages": {
      "Natural Bamboo & Charcoal": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_02.png?width=1200"
    },
    "colorGalleries": {
      "Natural Bamboo & Charcoal": [
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_02.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_03.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/aqx3suiwh2ajg11wb18wgkm9lu40qhvh__03399.jpg?width=1200"
      ]
    },
    "badge": "Audiophile Stereo",
    "sizes": [
      "60W Stereo Bookshelf Pair"
    ],
    "colors": [
      {
        "name": "Natural Bamboo & Charcoal",
        "hex": "#27272A",
        "image": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Acoustic Labs, Bengaluru",
    "highlights": [
      "Bluetooth 5.3 + RCA + Aux inputs",
      "Warm audiophile wooden cabinet resonance"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-elec-06",
    "name": "Rebel Over-Ear Hybrid ANC Wireless Studio Headphones",
    "brand": "Vyora Sound",
    "category": "electronics",
    "subCategory": "Earbuds & Headphones",
    "tagline": "40mm Hi-Res drivers, plush memory-foam earcups, and 50-hour ANC battery",
    "description": "Immerse in concert-hall clarity whether flying across cities or working from quiet studies. Features wood-accented earcups, multipoint dual-device pairing, and USB-C rapid charge.",
    "originalPrice": 11999,
    "discountPrice": 7499,
    "discountPercent": 38,
    "rating": 4.9,
    "reviewCount": 132,
    "images": [
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_03_9741653a-d0e9-451b-984a-cd0f9505e907.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_04_4fce4043-d447-421d-9e0a-b1037f5eeeda.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200",
    "colorImages": {
      "Obsidian & Walnut Trim": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200"
    },
    "colorHoverImages": {
      "Obsidian & Walnut Trim": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200"
    },
    "colorGalleries": {
      "Obsidian & Walnut Trim": [
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_03_9741653a-d0e9-451b-984a-cd0f9505e907.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_04_4fce4043-d447-421d-9e0a-b1037f5eeeda.jpg?width=1200"
      ]
    },
    "badge": "50H Battery ANC",
    "sizes": [
      "Adjustable Over-Ear + Travel Case"
    ],
    "colors": [
      {
        "name": "Obsidian & Walnut Trim",
        "hex": "#1C1917",
        "image": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Bengaluru Design Studio",
    "highlights": [
      "Hybrid Active Noise Cancellation + Transparency mode",
      "Foldable metal headband"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-elec-07",
    "name": "Stir-It-Up Solid Bamboo Belt-Drive Bluetooth Vinyl Turntable",
    "brand": "Vyora Sound Atelier",
    "category": "electronics",
    "subCategory": "Audio & Speakers",
    "tagline": "Audio-Technica replaceable stylus, solid alloy platter, and wireless streaming",
    "description": "Rediscover classic vinyl warmth on a sculpted solid bamboo plinth. Pairs wirelessly with any Bluetooth speaker or connects directly to hi-fi amplifiers via built-in pre-amp.",
    "originalPrice": 29999,
    "discountPrice": 21999,
    "discountPercent": 27,
    "rating": 4.97,
    "reviewCount": 47,
    "images": [
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_1__52694__21963__02148.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Stir-It-Up-Wireless---Social-__88642__09354__78202.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Stir-It-Up-Wireless--Get-Together-2XL__42270__31484__40207.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_1__52694__21963__02148.jpg?width=1200",
    "colorImages": {
      "Honey Bamboo & Gunmetal": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200"
    },
    "colorHoverImages": {
      "Honey Bamboo & Gunmetal": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_1__52694__21963__02148.jpg?width=1200"
    },
    "colorGalleries": {
      "Honey Bamboo & Gunmetal": [
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_1__52694__21963__02148.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Stir-It-Up-Wireless---Social-__88642__09354__78202.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Stir-It-Up-Wireless--Get-Together-2XL__42270__31484__40207.jpg?width=1200"
      ]
    },
    "badge": "Collector Edition",
    "sizes": [
      "33/45 RPM Belt-Drive"
    ],
    "colors": [
      {
        "name": "Honey Bamboo & Gunmetal",
        "hex": "#B45309",
        "image": "https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Acoustic Labs, Bengaluru",
    "highlights": [
      "Genuine Audio-Technica MM cartridge",
      "Built-in switchable phono pre-amp"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": false,
    "featured": true
  },
  {
    "id": "vyo-elec-08",
    "name": "PowerVault Qi2 10000mAh Magnetic Wireless MagSafe Powerbank",
    "brand": "Vyora Gear",
    "category": "electronics",
    "subCategory": "Chargers & Accessories",
    "tagline": "Pocket-slim 15W Qi2 magnetic snap charger with integrated aluminum kickstand",
    "description": "Effortless cable-free power for travel and long festive celebrations. Snaps magnetically onto MagSafe phones while supporting 22.5W bi-directional USB-C PD fast charging.",
    "originalPrice": 4499,
    "discountPrice": 2699,
    "discountPercent": 40,
    "rating": 4.86,
    "reviewCount": 149,
    "images": [
      "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_928-removebg-preview.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/Frame_163_result.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/Frame_162_result.webp?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_928-removebg-preview.png?width=1200",
    "colorImages": {
      "champagne Titanium": "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200"
    },
    "colorHoverImages": {
      "champagne Titanium": "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_928-removebg-preview.png?width=1200"
    },
    "colorGalleries": {
      "champagne Titanium": [
        "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_928-removebg-preview.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/Frame_163_result.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/Frame_162_result.webp?width=1200"
      ]
    },
    "badge": "Qi2 Certified",
    "sizes": [
      "10,000 mAh Flight-Safe"
    ],
    "colors": [
      {
        "name": "champagne Titanium",
        "hex": "#A8A29E",
        "image": "https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Pune & Bengaluru Tech Hub",
    "highlights": [
      "Built-in fold-out viewing stand",
      "Digital LED battery percentage indicator"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-elec-09",
    "name": "Endeavour Pro Rugged Titanium-Bezel AMOLED GPS Smartwatch",
    "brand": "Vyora Tech Luxe",
    "category": "electronics",
    "subCategory": "Smartwatches",
    "tagline": "Dual-band GPS, compass altimeter, 5ATM water resistance, and 14-day battery",
    "description": "Built for Sahyadri treks and executive boardrooms alike. High-brightness 1000-nit AMOLED sapphire-coated glass with comprehensive heart-rate, HRV, and sleep analytics.",
    "originalPrice": 9999,
    "discountPrice": 5999,
    "discountPercent": 40,
    "rating": 4.91,
    "reviewCount": 86,
    "images": [
      "https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_result_2.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_1_2_result_1.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_2_result_1.webp?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_result_2.webp?width=1200",
    "colorImages": {
      "Graphite Slate": "https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200"
    },
    "colorHoverImages": {
      "Graphite Slate": "https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_result_2.webp?width=1200"
    },
    "colorGalleries": {
      "Graphite Slate": [
        "https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_result_2.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_1_2_result_1.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_2_result_1.webp?width=1200"
      ]
    },
    "badge": "Built-In GPS",
    "sizes": [
      "47mm Titanium Alloy Case"
    ],
    "colors": [
      {
        "name": "Graphite Slate",
        "hex": "#334155",
        "image": "https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Bengaluru Tech Park",
    "highlights": [
      "5ATM swimproof engineering",
      "Bluetooth calling + SOS beacon"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-home-05",
    "name": "Shankh 5-Wick Hand-Etched Solid Brass Aarti & Festive Diya",
    "brand": "Hastakala Guild",
    "category": "home",
    "subCategory": "Home Decor & Accents",
    "tagline": "755-gram heirloom solid peetal oil lamp carved with auspicious conch motif",
    "description": "Sand-cast and hand-chiseled by master brass artisans of Moradabad. Casts a radiant five-flame golden glow across puja altars and festive living spaces.",
    "originalPrice": 3400,
    "discountPrice": 2150,
    "discountPercent": 37,
    "rating": 4.95,
    "reviewCount": 141,
    "images": [
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_E.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_C.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_D.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_E.jpg?width=1200",
    "colorImages": {
      "Antique Brass": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200"
    },
    "colorHoverImages": {
      "Antique Brass": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_E.jpg?width=1200"
    },
    "colorGalleries": {
      "Antique Brass": [
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_E.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_C.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_D.jpg?width=1200"
      ]
    },
    "badge": "Pure Solid Brass",
    "sizes": [
      "9.5 Inch Height (755g)"
    ],
    "colors": [
      {
        "name": "Antique Brass",
        "hex": "#D4AF37",
        "image": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Moradabad, Uttar Pradesh",
    "highlights": [
      "Heavyweight 755g solid virgin brass",
      "Heat-insulated sculpted pedestal"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-home-06",
    "name": "Warli Hand-Painted Terracotta Chai Kulhads & Sheesham Tray Set",
    "brand": "Saharanpur Craft",
    "category": "home",
    "subCategory": "Tableware & Dining",
    "tagline": "Set of 4 glazed earthen kulhad cups with folk Warli art",
    "description": "Elevate your evening masala chai ritual with kiln-fired terracotta kulhads hand-painted by Maharashtra tribal Warli artists. Food-safe lead-free inner glaze.",
    "originalPrice": 2200,
    "discountPrice": 1399,
    "discountPercent": 36,
    "rating": 4.88,
    "reviewCount": 97,
    "images": [
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_B_5ef40b09-5493-48a3-8173-ab1b3bbf7c1b.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_C_cbec348e-a469-47f9-a3bb-aba604ce9ad0.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_D_63868b7a-ae3f-45aa-b3a8-ada4d5104ac1.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_B_5ef40b09-5493-48a3-8173-ab1b3bbf7c1b.jpg?width=1200",
    "colorImages": {
      "Earthen Terracotta": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200"
    },
    "colorHoverImages": {
      "Earthen Terracotta": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_B_5ef40b09-5493-48a3-8173-ab1b3bbf7c1b.jpg?width=1200"
    },
    "colorGalleries": {
      "Earthen Terracotta": [
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_B_5ef40b09-5493-48a3-8173-ab1b3bbf7c1b.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_C_cbec348e-a469-47f9-a3bb-aba604ce9ad0.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_D_63868b7a-ae3f-45aa-b3a8-ada4d5104ac1.jpg?width=1200"
      ]
    },
    "badge": "Maharashtra Craft",
    "sizes": [
      "Set of 4 Cups (180ml each)"
    ],
    "colors": [
      {
        "name": "Earthen Terracotta",
        "hex": "#C2410C",
        "image": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Palghar, Maharashtra & Khurja",
    "highlights": [
      "Authentic Warli tribal brushwork",
      "Lead-free food-safe interior glaze"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-home-07",
    "name": "Sanganeri Indigo Block-Print 300TC King Cotton Bedsheet Set",
    "brand": "Sanganer Weaves",
    "category": "home",
    "subCategory": "Bedsheets & Blankets",
    "tagline": "108 x 108 inch super-king pure cotton bedsheet with 2 quilted pillow covers",
    "description": "Generously sized to tuck effortlessly under thick luxury mattresses. Hand-stamped in soothing botanical indigo motifs that stay vibrant wash after wash.",
    "originalPrice": 3999,
    "discountPrice": 2399,
    "discountPercent": 40,
    "rating": 4.92,
    "reviewCount": 176,
    "images": [
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11113-3428616820511770_l.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11115-3428616987516406_l.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11114-3428616633572450_l.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11113-3428616820511770_l.jpg?width=1200",
    "colorImages": {
      "Dabu Indigo Blue": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200"
    },
    "colorHoverImages": {
      "Dabu Indigo Blue": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11113-3428616820511770_l.jpg?width=1200"
    },
    "colorGalleries": {
      "Dabu Indigo Blue": [
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11113-3428616820511770_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11115-3428616987516406_l.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11114-3428616633572450_l.jpg?width=1200"
      ]
    },
    "badge": "300 Thread Count",
    "sizes": [
      "King (108 x 108 in) + 2 Pillow Covers"
    ],
    "colors": [
      {
        "name": "Dabu Indigo Blue",
        "hex": "#1E3A8A",
        "image": "https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Sanganer, Jaipur",
    "highlights": [
      "100% breathable long-staple cotton",
      "Colorfast natural indigo pigment"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-home-08",
    "name": "Artisanal Mouth-Blown Glass & Brass Bedside Water Carafe Set",
    "brand": "Vyora Living",
    "category": "home",
    "subCategory": "Tableware & Dining",
    "tagline": "Ribbed crystal-clear carafe with matching tumbler lid for bedside & study",
    "description": "Minimalist Indian modern design where the matching drinking tumbler nests seamlessly atop the carafe neck to keep water pure overnight.",
    "originalPrice": 2600,
    "discountPrice": 1699,
    "discountPercent": 35,
    "rating": 4.87,
    "reviewCount": 63,
    "images": [
      "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_01_c664524d-56ac-4ecd-9834-4db0b65f67e5.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_02_981a377d-b264-4b61-aa48-20ef969d73fa.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_03.webp?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_01_c664524d-56ac-4ecd-9834-4db0b65f67e5.webp?width=1200",
    "colorImages": {
      "Smoky Amber Clear": "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200"
    },
    "colorHoverImages": {
      "Smoky Amber Clear": "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_01_c664524d-56ac-4ecd-9834-4db0b65f67e5.webp?width=1200"
    },
    "colorGalleries": {
      "Smoky Amber Clear": [
        "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_01_c664524d-56ac-4ecd-9834-4db0b65f67e5.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_02_981a377d-b264-4b61-aa48-20ef969d73fa.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_03.webp?width=1200"
      ]
    },
    "sizes": [
      "950 ml Carafe + 250 ml Tumbler"
    ],
    "colors": [
      {
        "name": "Smoky Amber Clear",
        "hex": "#D6D3D1",
        "image": "https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Firozabad Glass Studio",
    "highlights": [
      "Lead-free borosilicate glass",
      "Space-saving interlocking tumbler lid"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-home-09",
    "name": "Handwoven Cotton Cord & Wrought Iron Hanging Pendant Lantern",
    "brand": "Saharanpur Craft",
    "category": "home",
    "subCategory": "Lamps & Lighting",
    "tagline": "Conical architectural pendant lamp casting warm woven light patterns",
    "description": "Hand-knotted natural unbleached cotton rope wrapped around a powder-coated iron frame\u2014ideal above dining tables, reading nooks, and covered Pune balconies.",
    "originalPrice": 4800,
    "discountPrice": 2999,
    "discountPercent": 38,
    "rating": 4.9,
    "reviewCount": 54,
    "images": [
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_B.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_C.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_D.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_B.jpg?width=1200",
    "colorImages": {
      "Raw Ecru & Matte Brass": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Raw Ecru & Matte Brass": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_B.jpg?width=1200"
    },
    "colorGalleries": {
      "Raw Ecru & Matte Brass": [
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_B.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_C.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_D.jpg?width=1200"
      ]
    },
    "badge": "Architectural Decor",
    "sizes": [
      "14-Inch Shade + Ceiling Canopy"
    ],
    "colors": [
      {
        "name": "Raw Ecru & Matte Brass",
        "hex": "#E7E5E4",
        "image": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Moradabad & Jaipur",
    "highlights": [
      "Fits standard E27 warm LED bulbs",
      "Includes 1m adjustable ceiling cord"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-foot-04",
    "name": "Florene Hand-Embroidered Pearl & Cutdana Ivory Bridal Juttis",
    "brand": "Amritsar Jutti Ghar",
    "category": "footwear",
    "subCategory": "Women's Footwear",
    "tagline": "Raw silk ivory upper encrusted with freshwater pearls and plush pillow footbed",
    "description": "Versatile heirloom juttis that pair effortlessly with pastel lehengas, Banarasi sarees, and tailored trousers. Built with double-layer ortho memory cushioning.",
    "originalPrice": 3800,
    "discountPrice": 2599,
    "discountPercent": 32,
    "rating": 4.94,
    "reviewCount": 129,
    "images": [
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0418-a.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0187-1-a.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0393-a.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0418-a.jpg?width=1200",
    "colorImages": {
      "Pearl Ivory": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200"
    },
    "colorHoverImages": {
      "Pearl Ivory": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0418-a.jpg?width=1200"
    },
    "colorGalleries": {
      "Pearl Ivory": [
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0418-a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0187-1-a.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0393-a.jpg?width=1200"
      ]
    },
    "badge": "Bridal Bestseller",
    "sizes": [
      "UK 3",
      "UK 4",
      "UK 5",
      "UK 6",
      "UK 7",
      "UK 8"
    ],
    "colors": [
      {
        "name": "Pearl Ivory",
        "hex": "#FAF7F5",
        "image": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Amritsar & Patiala",
    "highlights": [
      "Zero shoe-bite padded heel collar",
      "100% genuine leather outsole"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-foot-05",
    "name": "Nawab Hand-Woven Peshawari Espresso Leather Men\u2019s Loafers",
    "brand": "Mojari Karigar",
    "category": "footwear",
    "subCategory": "Men's Footwear",
    "tagline": "Basket-woven full-grain calfskin slip-ons for kurtas, bandhgalas & linen suits",
    "description": "Artisanal lattice-woven leather loafers hand-lasted over 48 hours for supple flexibility, breathable comfort, and timeless Indo-western sophistication.",
    "originalPrice": 5400,
    "discountPrice": 3699,
    "discountPercent": 32,
    "rating": 4.91,
    "reviewCount": 77,
    "images": [
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1b6cd9e7-693c-4962-96c9-c80fa83a1fd1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/6_96da2ce2-f136-4721-97d0-11026c27aae6.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_cdad5f17-2881-4958-8c8d-819bccbe45b4.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1b6cd9e7-693c-4962-96c9-c80fa83a1fd1.jpg?width=1200",
    "colorImages": {
      "Burnished Tan": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200"
    },
    "colorHoverImages": {
      "Burnished Tan": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1b6cd9e7-693c-4962-96c9-c80fa83a1fd1.jpg?width=1200"
    },
    "colorGalleries": {
      "Burnished Tan": [
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1b6cd9e7-693c-4962-96c9-c80fa83a1fd1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/6_96da2ce2-f136-4721-97d0-11026c27aae6.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_cdad5f17-2881-4958-8c8d-819bccbe45b4.jpg?width=1200"
      ]
    },
    "badge": "Hand-Woven Leather",
    "sizes": [
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10",
      "UK 11"
    ],
    "colors": [
      {
        "name": "Burnished Tan",
        "hex": "#9A3412",
        "image": "https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Agra & Jodhpur",
    "highlights": [
      "Anti-slip TPR grip insert on leather sole",
      "Breathable calfskin lining"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-foot-06",
    "name": "Athena Zari & Mirror-Work Festive Block Tower Heels",
    "brand": "Vyora Contemporary",
    "category": "footwear",
    "subCategory": "Women's Footwear",
    "tagline": "3-inch sculpted block heel with cushioned arch support and hand embroidery",
    "description": "Dance from mehendi afternoon to reception midnight without heel fatigue. Engineered with wide stability base and intricate golden resham mirror work.",
    "originalPrice": 5200,
    "discountPrice": 3499,
    "discountPercent": 33,
    "rating": 4.88,
    "reviewCount": 84,
    "images": [
      "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-2_11zon.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-3_11zon.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200",
    "colorImages": {
      "Champagne Gold": "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200"
    },
    "colorHoverImages": {
      "Champagne Gold": "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200"
    },
    "colorGalleries": {
      "Champagne Gold": [
        "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-2_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-3_11zon.jpg?width=1200"
      ]
    },
    "badge": "Comfort Heels",
    "sizes": [
      "Euro 36",
      "Euro 37",
      "Euro 38",
      "Euro 39",
      "Euro 40"
    ],
    "colors": [
      {
        "name": "Champagne Gold",
        "hex": "#D4AF37",
        "image": "https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Mumbai Footwear Studio",
    "highlights": [
      "3-inch balanced ergonomic block heel",
      "Latex arch pillow footbed"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-foot-07",
    "name": "Tangerine Resham & Raffia Handcrafted Resort Sliders",
    "brand": "Vyora Contemporary",
    "category": "footwear",
    "subCategory": "Women's Footwear",
    "tagline": "Wide embroidered upper strap on featherlight contoured footbed",
    "description": "Vibrant artisanal slip-on sliders crafted for brunch outings, resort getaways, and festive errands.",
    "originalPrice": 3400,
    "discountPrice": 2199,
    "discountPercent": 35,
    "rating": 4.85,
    "reviewCount": 68,
    "images": [
      "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_cover_11zon.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/KareenaLuckyOrangedomesticcover.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_-_1_11zon.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_cover_11zon.jpg?width=1200",
    "colorImages": {
      "Marigold Tangerine": "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200"
    },
    "colorHoverImages": {
      "Marigold Tangerine": "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_cover_11zon.jpg?width=1200"
    },
    "colorGalleries": {
      "Marigold Tangerine": [
        "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_cover_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/KareenaLuckyOrangedomesticcover.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_-_1_11zon.jpg?width=1200"
      ]
    },
    "sizes": [
      "Euro 36",
      "Euro 37",
      "Euro 38",
      "Euro 39",
      "Euro 40"
    ],
    "colors": [
      {
        "name": "Marigold Tangerine",
        "hex": "#EA580C",
        "image": "https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Noida & Jaipur",
    "highlights": [
      "Slip-resistant textured sole",
      "Soft vegan suede inner strap"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-foot-08",
    "name": "Indigo & Suede Artisanal Hand-Detailed Everyday Sneakers",
    "brand": "Vyora Contemporary",
    "category": "footwear",
    "subCategory": "Artisan Sneakers",
    "tagline": "Soft suede panels with subtle Indian craft embroidery and cloud EVA cupsole",
    "description": "Contemporary street-luxury sneakers marrying subtle Indian textile detailing with ultra-cushioned all-day walking ergonomics.",
    "originalPrice": 5800,
    "discountPrice": 3999,
    "discountPercent": 31,
    "rating": 4.9,
    "reviewCount": 61,
    "images": [
      "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/Yellow_Logo_domestic_-_1_11zon.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomestic-2_11zon.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomestic-3_11zon.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0215/3436/files/Yellow_Logo_domestic_-_1_11zon.jpg?width=1200",
    "colorImages": {
      "Sandstone Suede": "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200"
    },
    "colorHoverImages": {
      "Sandstone Suede": "https://cdn.shopify.com/s/files/1/0215/3436/files/Yellow_Logo_domestic_-_1_11zon.jpg?width=1200"
    },
    "colorGalleries": {
      "Sandstone Suede": [
        "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/Yellow_Logo_domestic_-_1_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomestic-2_11zon.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomestic-3_11zon.jpg?width=1200"
      ]
    },
    "badge": "Contemporary Craft",
    "sizes": [
      "Euro 36",
      "Euro 37",
      "Euro 38",
      "Euro 39",
      "Euro 40",
      "Euro 41"
    ],
    "colors": [
      {
        "name": "Sandstone Suede",
        "hex": "#D6D3D1",
        "image": "https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Mumbai Design Atelier",
    "highlights": [
      "Removable high-rebound memory insole",
      "Extra pair of waxed cotton laces"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-bags-03",
    "name": "Twilight Hand-Weave Full-Grain Leather Crossbody Bag",
    "brand": "Kolkata Tannery Heritage",
    "category": "bags",
    "subCategory": "Handbags & Clutches",
    "tagline": "Intricately hand-interlaced vegetable-tanned leather with antique brass clasp",
    "description": "Signature basket-weave leather craftsmanship with three organized interior zip compartments and adjustable crossbody shoulder strap.",
    "originalPrice": 7800,
    "discountPrice": 4999,
    "discountPercent": 36,
    "rating": 4.92,
    "reviewCount": 73,
    "images": [
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4102_6d008265-91fd-4e38-a5f9-6cd78ac79249.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4103_01e28725-ec1f-4c70-a15d-89e1e8b1c760.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4104_c8b896d1-37af-4e1d-a39a-a5c7950a3d93.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4102_6d008265-91fd-4e38-a5f9-6cd78ac79249.jpg?width=1200",
    "colorImages": {
      "Burnished Cognac": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200"
    },
    "colorHoverImages": {
      "Burnished Cognac": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4102_6d008265-91fd-4e38-a5f9-6cd78ac79249.jpg?width=1200"
    },
    "colorGalleries": {
      "Burnished Cognac": [
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4102_6d008265-91fd-4e38-a5f9-6cd78ac79249.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4103_01e28725-ec1f-4c70-a15d-89e1e8b1c760.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4104_c8b896d1-37af-4e1d-a39a-a5c7950a3d93.jpg?width=1200"
      ]
    },
    "badge": "Hand-Woven Leather",
    "sizes": [
      "10 x 7.5 x 3 inches"
    ],
    "colors": [
      {
        "name": "Burnished Cognac",
        "hex": "#92400E",
        "image": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kolkata, West Bengal",
    "highlights": [
      "100% genuine vegetable-tanned leather",
      "RFID-shielded card pocket"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-bags-04",
    "name": "Amara Ruby & Emerald Beaded Crescent Bridal Clutch",
    "brand": "Vyora Accessories",
    "category": "bags",
    "subCategory": "Handbags & Clutches",
    "tagline": "Sculptural minaudi\xE8re clutch hand-embellished with glass beads and chain strap",
    "description": "Hand-embroidered over 36 hours by Old Delhi karigars, featuring jewel-toned beadwork and a detachable gold-link shoulder chain.",
    "originalPrice": 5900,
    "discountPrice": 3799,
    "discountPercent": 36,
    "rating": 4.94,
    "reviewCount": 51,
    "images": [
      "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.29_PM_6b971a2d-6959-48c6-8c3d-53ca014f97b4.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.18_PM_527ae143-d3fd-4830-a9a1-c9cdea94fb07.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.33_PM_93001a47-5660-4bc0-9bc6-d0e7337d4961.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.29_PM_6b971a2d-6959-48c6-8c3d-53ca014f97b4.png?width=1200",
    "colorImages": {
      "Ruby & Emerald Jewel": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200"
    },
    "colorHoverImages": {
      "Ruby & Emerald Jewel": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.29_PM_6b971a2d-6959-48c6-8c3d-53ca014f97b4.png?width=1200"
    },
    "colorGalleries": {
      "Ruby & Emerald Jewel": [
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.29_PM_6b971a2d-6959-48c6-8c3d-53ca014f97b4.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.18_PM_527ae143-d3fd-4830-a9a1-c9cdea94fb07.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.33_PM_93001a47-5660-4bc0-9bc6-d0e7337d4961.png?width=1200"
      ]
    },
    "badge": "Bridal Couture",
    "sizes": [
      "8.5 x 5.5 inches"
    ],
    "colors": [
      {
        "name": "Ruby & Emerald Jewel",
        "hex": "#991B1B",
        "image": "https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Shahjahanabad, Delhi",
    "highlights": [
      "Detachable brass link chain",
      "Satin-lined interior fits Pro Max phones"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-bags-05",
    "name": "Hain Vintage Distressed Leather 16-Inch Laptop Backpack",
    "brand": "Kolkata Tannery Heritage",
    "category": "bags",
    "subCategory": "Travel & Duffles",
    "tagline": "Executive commuter & travel backpack with trolley sleeve and padded tech vault",
    "description": "Built for discerning professionals in Pune, Mumbai, and Bengaluru. Crafted from supple distressed buffalo leather that develops a rich patina over years of use.",
    "originalPrice": 11500,
    "discountPrice": 7499,
    "discountPercent": 35,
    "rating": 4.93,
    "reviewCount": 64,
    "images": [
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_4.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_2.jpg?width=1200",
    "colorImages": {
      "Saddle Brown": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Saddle Brown": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_2.jpg?width=1200"
    },
    "colorGalleries": {
      "Saddle Brown": [
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_4.jpg?width=1200"
      ]
    },
    "badge": "Executive Leather",
    "sizes": [
      "Fits up to 16-inch MacBook"
    ],
    "colors": [
      {
        "name": "Saddle Brown",
        "hex": "#78350F",
        "image": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kolkata, West Bengal",
    "highlights": [
      "Luggage pass-through strap",
      "Dedicated cushioned laptop sleeve"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-bags-06",
    "name": "Mirage Artisanal Studded Leather Everyday Sling Bag",
    "brand": "Kolkata Tannery Heritage",
    "category": "bags",
    "subCategory": "Handbags & Clutches",
    "tagline": "Compact travel-friendly leather sling with hand-antiqued brass rivets",
    "description": "Lightweight hands-free luxury for gallery visits, shopping strolls, and caf\xE9 afternoons.",
    "originalPrice": 4600,
    "discountPrice": 2899,
    "discountPercent": 37,
    "rating": 4.87,
    "reviewCount": 45,
    "images": [
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/2_02f6e0ef-984c-4b89-aaed-a49010b827c0.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/3_891b3a6e-6d9b-4c05-911d-86cc6e6a3727.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/4_365a4788-d92f-4d81-8ccc-33619f2f94f9.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/2_02f6e0ef-984c-4b89-aaed-a49010b827c0.jpg?width=1200",
    "colorImages": {
      "Olive Tan": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200"
    },
    "colorHoverImages": {
      "Olive Tan": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/2_02f6e0ef-984c-4b89-aaed-a49010b827c0.jpg?width=1200"
    },
    "colorGalleries": {
      "Olive Tan": [
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/2_02f6e0ef-984c-4b89-aaed-a49010b827c0.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/3_891b3a6e-6d9b-4c05-911d-86cc6e6a3727.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/4_365a4788-d92f-4d81-8ccc-33619f2f94f9.jpg?width=1200"
      ]
    },
    "sizes": [
      "8 x 6 x 2.5 inches"
    ],
    "colors": [
      {
        "name": "Olive Tan",
        "hex": "#57534E",
        "image": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kolkata, West Bengal",
    "highlights": [
      "YKK solid brass zippers",
      "Adjustable leather strap"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-toys-03",
    "name": "Montessori Natural Birchwood Foldable Rainbow Climber Triangle",
    "brand": "Karnataka Toy Guild",
    "category": "toys",
    "subCategory": "Educational & Wooden Toys",
    "tagline": "Organic water-based rainbow rungs fostering gross motor balance indoors",
    "description": "Sanded to satin smoothness with child-safe non-toxic dyes. Folds flat in seconds for effortless urban apartment storage.",
    "originalPrice": 8999,
    "discountPrice": 5999,
    "discountPercent": 33,
    "rating": 4.95,
    "reviewCount": 42,
    "images": [
      "https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/Piklerandslider.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/piklerslider.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/1_1f6f1c10-1f42-41e7-bcc0-6fc563d704f6.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/Piklerandslider.jpg?width=1200",
    "colorImages": {
      "Natural Birch & Rainbow": "https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200"
    },
    "colorHoverImages": {
      "Natural Birch & Rainbow": "https://cdn.shopify.com/s/files/1/0696/9637/files/Piklerandslider.jpg?width=1200"
    },
    "colorGalleries": {
      "Natural Birch & Rainbow": [
        "https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/Piklerandslider.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/piklerslider.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/1_1f6f1c10-1f42-41e7-bcc0-6fc563d704f6.jpg?width=1200"
      ]
    },
    "badge": "Montessori Certified",
    "sizes": [
      "Foldable Indoor Frame (1\u20135 Yrs)"
    ],
    "colors": [
      {
        "name": "Natural Birch & Rainbow",
        "hex": "#F59E0B",
        "image": "https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Bengaluru & Channapatna",
    "highlights": [
      "ASTM & BIS child-safety compliant",
      "Supports up to 50 kg"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-toys-04",
    "name": "Artisan Solid Wood Tumbling & Balancing Blocks Family Game",
    "brand": "Karnataka Toy Guild",
    "category": "toys",
    "subCategory": "Board Games",
    "tagline": "54 precision-milled hardwood blocks colored with non-toxic botanical stains",
    "description": "Gather three generations for screen-free laughter and steady-hand excitement with smooth natural wooden blocks.",
    "originalPrice": 1999,
    "discountPrice": 1299,
    "discountPercent": 35,
    "rating": 4.89,
    "reviewCount": 71,
    "images": [
      "https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/products/PeppaBalancingGame.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/George-balancing_6e05d39f-9ca4-41c5-b24b-43c45e3edd23.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/6_small_dad5001a-d5e5-47e4-bbd1-649553ea23c3.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/products/PeppaBalancingGame.jpg?width=1200",
    "colorImages": {
      "Multi-Pastel Wood": "https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200"
    },
    "colorHoverImages": {
      "Multi-Pastel Wood": "https://cdn.shopify.com/s/files/1/0696/9637/products/PeppaBalancingGame.jpg?width=1200"
    },
    "colorGalleries": {
      "Multi-Pastel Wood": [
        "https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/products/PeppaBalancingGame.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/George-balancing_6e05d39f-9ca4-41c5-b24b-43c45e3edd23.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/6_small_dad5001a-d5e5-47e4-bbd1-649553ea23c3.jpg?width=1200"
      ]
    },
    "sizes": [
      "54 Hardwood Pieces + Cotton Bag"
    ],
    "colors": [
      {
        "name": "Multi-Pastel Wood",
        "hex": "#10B981",
        "image": "https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Channapatna, Karnataka",
    "highlights": [
      "Zero plastic components",
      "Includes drawstring storage bag"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-toys-05",
    "name": "3D Natural Wood Soma Spatial Logic Puzzle Cube",
    "brand": "Hastakala Gaming",
    "category": "toys",
    "subCategory": "Educational & Wooden Toys",
    "tagline": "9 interlocking geometric hardwood blocks for spatial IQ & desk mindfulness",
    "description": "Equally delightful for curious children and executive study desks\u2014over 240 possible 3D cube solutions crafted in seasoned Indian hardwood.",
    "originalPrice": 1499,
    "discountPrice": 949,
    "discountPercent": 37,
    "rating": 4.91,
    "reviewCount": 58,
    "images": [
      "https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/Wooden_puzzlesandgames_ColorfulWoodenPuzzleCubefeaturing9L-ShapedBlocks_4years_shumee5.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/Puzzle.Cube-02.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/Puzzle.Cube-03.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/Wooden_puzzlesandgames_ColorfulWoodenPuzzleCubefeaturing9L-ShapedBlocks_4years_shumee5.jpg?width=1200",
    "colorImages": {
      "Organic Vegetable Hues": "https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200"
    },
    "colorHoverImages": {
      "Organic Vegetable Hues": "https://cdn.shopify.com/s/files/1/0696/9637/files/Wooden_puzzlesandgames_ColorfulWoodenPuzzleCubefeaturing9L-ShapedBlocks_4years_shumee5.jpg?width=1200"
    },
    "colorGalleries": {
      "Organic Vegetable Hues": [
        "https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/Wooden_puzzlesandgames_ColorfulWoodenPuzzleCubefeaturing9L-ShapedBlocks_4years_shumee5.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/Puzzle.Cube-02.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/Puzzle.Cube-03.jpg?width=1200"
      ]
    },
    "badge": "STEM Brain Teaser",
    "sizes": [
      "4 x 4 x 4 Inch Cube"
    ],
    "colors": [
      {
        "name": "Organic Vegetable Hues",
        "hex": "#EF4444",
        "image": "https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Mysuru, Karnataka",
    "highlights": [
      "Develops 3D geometry & patience",
      "Organic beeswax polish"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-stat-02",
    "name": "Saddle-Stitched Tan Leather Pocket Field Journal (Set of 2)",
    "brand": "Kagzi Handmades",
    "category": "stationery",
    "subCategory": "Journals & Diaries",
    "tagline": "Refillable full-grain leather sleeve with 100 GSM fountain-pen friendly paper",
    "description": "Slip into jacket pockets or handbags to capture fleeting sketches, travel notes, and architectural inspirations.",
    "originalPrice": 2200,
    "discountPrice": 1499,
    "discountPercent": 32,
    "rating": 4.93,
    "reviewCount": 66,
    "images": [
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Coffee-front.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Olive-front.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-1.jpg?width=1200",
    "colorImages": {
      "Cognac Tan": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200"
    },
    "colorHoverImages": {
      "Cognac Tan": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-1.jpg?width=1200"
    },
    "colorGalleries": {
      "Cognac Tan": [
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Coffee-front.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Olive-front.jpg?width=1200"
      ]
    },
    "badge": "Refillable Leather",
    "sizes": [
      "Pocket (5.5 x 3.5 in)"
    ],
    "colors": [
      {
        "name": "Cognac Tan",
        "hex": "#92400E",
        "image": "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "New Delhi & Jaipur",
    "highlights": [
      "Includes 2 acid-free paper inserts",
      "Elastic brass-ferrule closure"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-stat-03",
    "name": "Linen-Bound A5 Hardcover Dot-Grid Connoisseur Notebook",
    "brand": "Kagzi Handmades",
    "category": "stationery",
    "subCategory": "Journals & Diaries",
    "tagline": "Lay-flat Smyth-sewn binding with 120 GSM ivory archival pages",
    "description": "Engineered to open 180\xB0 flat on your desk with zero ink ghosting, complete with dual silk ribbon bookmarks and expandable back pocket.",
    "originalPrice": 1599,
    "discountPrice": 999,
    "discountPercent": 38,
    "rating": 4.9,
    "reviewCount": 84,
    "images": [
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/2_bbbd7f09-f304-42f0-83c5-bb6fa7716f94.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/3_15767ac5-2ac5-4840-8f2d-8d5f4b8f7c22.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/4_50a97173-5a25-4f49-b493-e7de802dc04f.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/2_bbbd7f09-f304-42f0-83c5-bb6fa7716f94.jpg?width=1200",
    "colorImages": {
      "Oatmeal Linen": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200"
    },
    "colorHoverImages": {
      "Oatmeal Linen": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/2_bbbd7f09-f304-42f0-83c5-bb6fa7716f94.jpg?width=1200"
    },
    "colorGalleries": {
      "Oatmeal Linen": [
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/2_bbbd7f09-f304-42f0-83c5-bb6fa7716f94.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/3_15767ac5-2ac5-4840-8f2d-8d5f4b8f7c22.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/4_50a97173-5a25-4f49-b493-e7de802dc04f.jpg?width=1200"
      ]
    },
    "sizes": [
      "A5 (8.3 x 5.8 in \xB7 192 Pages)"
    ],
    "colors": [
      {
        "name": "Oatmeal Linen",
        "hex": "#D6D3D1",
        "image": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Pune & Mumbai Press",
    "highlights": [
      "120 GSM fountain-pen safe ivory stock",
      "180-degree lay-flat binding"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-stat-04",
    "name": "Hand-Painted Folk Art Wrought-Iron & Wood Desk Organizer",
    "brand": "Saharanpur Craft",
    "category": "stationery",
    "subCategory": "Desk Accessories",
    "tagline": "Artisanal study caddy for fountain pens, letter openers, and spectacles",
    "description": "Brings joyful Indian artistry and tidy organization to home offices and creative studios.",
    "originalPrice": 1850,
    "discountPrice": 1199,
    "discountPercent": 35,
    "rating": 4.86,
    "reviewCount": 39,
    "images": [
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_C.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_D.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200",
    "colorImages": {
      "Hand-Painted Ochre": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200"
    },
    "colorHoverImages": {
      "Hand-Painted Ochre": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200"
    },
    "colorGalleries": {
      "Hand-Painted Ochre": [
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_C.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_D.jpg?width=1200"
      ]
    },
    "sizes": [
      "9 x 4 x 5 inches"
    ],
    "colors": [
      {
        "name": "Hand-Painted Ochre",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Jodhpur, Rajasthan",
    "highlights": [
      "Scratch-free felt base pads",
      "Hand-painted sealed lacquer finish"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-stat-05",
    "name": "Executive Multifunction Leather Folio & Ruled Journal",
    "brand": "Kagzi Handmades",
    "category": "stationery",
    "subCategory": "Journals & Diaries",
    "tagline": "Integrated card slots, pen loop, and replaceable ruled notebook",
    "description": "Crafted from harness leather and heavy cotton canvas for founders, architects, and writers on the move.",
    "originalPrice": 3600,
    "discountPrice": 2499,
    "discountPercent": 31,
    "rating": 4.94,
    "reviewCount": 49,
    "images": [
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-ruled-1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multifunction-bonded-tan4.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200",
    "colorImages": {
      "Charcoal & Saddle": "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200"
    },
    "colorHoverImages": {
      "Charcoal & Saddle": "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200"
    },
    "colorGalleries": {
      "Charcoal & Saddle": [
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-ruled-1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multifunction-bonded-tan4.jpg?width=1200"
      ]
    },
    "badge": "Executive Gift",
    "sizes": [
      "A5 Folio"
    ],
    "colors": [
      {
        "name": "Charcoal & Saddle",
        "hex": "#44403C",
        "image": "https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Gurugram & Jaipur",
    "highlights": [
      "Refillable A5 ruled notebook included",
      "Built-in fountain pen loop"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-fit-02",
    "name": "Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat",
    "brand": "Yogashala Craft",
    "category": "fitness",
    "subCategory": "Yoga & Pilates",
    "tagline": "Lush botanical artwork printed with water-based ink on antimicrobial cork",
    "description": "Extra-plush 6mm tree-rubber & cork cushioning engineered for sensitive knees during Surya Namaskar and yin restorative postures.",
    "originalPrice": 5200,
    "discountPrice": 3499,
    "discountPercent": 33,
    "rating": 4.96,
    "reviewCount": 72,
    "images": [
      "https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_04488b31-3f5a-4de2-8682-a8d8bb45ad74.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/products/BOTANICALS-COLOR-COLOURFUL-FLOWERS-TORONTO-CANADA-CORK-NATURAL-YOGA-MAT-NON-TOXIC-SUSTAINABLE-YOGA-MAT_554f43bc-4cb7-447a-bba3-b82e3dafc1a8.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/products/Screen_Shot_2019-06-05_at_6.23.25_PM_24c14058-29e6-4a48-8797-15b17259971e.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_04488b31-3f5a-4de2-8682-a8d8bb45ad74.jpg?width=1200",
    "colorImages": {
      "Botanical Cork": "https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200"
    },
    "colorHoverImages": {
      "Botanical Cork": "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_04488b31-3f5a-4de2-8682-a8d8bb45ad74.jpg?width=1200"
    },
    "colorGalleries": {
      "Botanical Cork": [
        "https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_04488b31-3f5a-4de2-8682-a8d8bb45ad74.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/products/BOTANICALS-COLOR-COLOURFUL-FLOWERS-TORONTO-CANADA-CORK-NATURAL-YOGA-MAT-NON-TOXIC-SUSTAINABLE-YOGA-MAT_554f43bc-4cb7-447a-bba3-b82e3dafc1a8.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/products/Screen_Shot_2019-06-05_at_6.23.25_PM_24c14058-29e6-4a48-8797-15b17259971e.png?width=1200"
      ]
    },
    "badge": "6mm Plush Cushion",
    "sizes": [
      "72 x 24 in \xB7 6mm Thick"
    ],
    "colors": [
      {
        "name": "Botanical Cork",
        "hex": "#B45309",
        "image": "https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Rishikesh & Kottayam",
    "highlights": [
      "Includes cotton carry sling strap",
      "Grip increases with perspiration"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-fit-03",
    "name": "Minimalist Bare 6mm Pure Cork & Tree Rubber Asana Mat",
    "brand": "Yogashala Craft",
    "category": "fitness",
    "subCategory": "Yoga & Pilates",
    "tagline": "Unprinted serene raw cork surface for distraction-free dhyana & vinyasa",
    "description": "100% biodegradable natural cork harvested sustainably without felling oak trees, bonded without toxic PVC or glues.",
    "originalPrice": 4800,
    "discountPrice": 3199,
    "discountPercent": 33,
    "rating": 4.92,
    "reviewCount": 54,
    "images": [
      "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-plain-no-logo-mat_ef6b3ec1-26e1-4607-947f-030ec1a40e3c.png?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-thicknesses.png?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/products/Screen_Shot_2019-07-07_at_2.39.35_PM_07eb2900-a0c9-4709-9abe-5aa86ea51be3.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-plain-no-logo-mat_ef6b3ec1-26e1-4607-947f-030ec1a40e3c.png?width=1200",
    "colorImages": {
      "Raw Sand Cork": "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200"
    },
    "colorHoverImages": {
      "Raw Sand Cork": "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-plain-no-logo-mat_ef6b3ec1-26e1-4607-947f-030ec1a40e3c.png?width=1200"
    },
    "colorGalleries": {
      "Raw Sand Cork": [
        "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-plain-no-logo-mat_ef6b3ec1-26e1-4607-947f-030ec1a40e3c.png?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-thicknesses.png?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/products/Screen_Shot_2019-07-07_at_2.39.35_PM_07eb2900-a0c9-4709-9abe-5aa86ea51be3.png?width=1200"
      ]
    },
    "sizes": [
      "72 x 24 in \xB7 6mm Thick"
    ],
    "colors": [
      {
        "name": "Raw Sand Cork",
        "hex": "#D6D3D1",
        "image": "https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kottayam, Kerala",
    "highlights": [
      "Zero PVC, TPE, or synthetic odor",
      "Lays flat instantly on unrolling"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-fit-04",
    "name": "High-Density Beveled Natural Cork Yoga Brick (Pair)",
    "brand": "Yogashala Craft",
    "category": "fitness",
    "subCategory": "Yoga Props",
    "tagline": "Solid slip-proof cork stability blocks with ergonomic rounded edges",
    "description": "Unlike flimsy foam blocks that compress under weight, solid cork bricks offer unwavering wrist and hip support in Trikonasana and inversions.",
    "originalPrice": 2400,
    "discountPrice": 1599,
    "discountPercent": 33,
    "rating": 4.94,
    "reviewCount": 63,
    "images": [
      "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim4YogaBlocksCorkNaturalYogaPropsandGearSustainable.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim5YogaBlocksCorkNaturalYogaPropsandGearSustainable_40eda3a5-5479-463a-8340-6a84661a3ddc.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim3YogaBlocksCorkNaturalYogaPropsandGearSustainable_f3a1ed3a-18dc-4725-9a71-10b966b906ae.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim4YogaBlocksCorkNaturalYogaPropsandGearSustainable.jpg?width=1200",
    "colorImages": {
      "Natural Cork": "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200"
    },
    "colorHoverImages": {
      "Natural Cork": "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim4YogaBlocksCorkNaturalYogaPropsandGearSustainable.jpg?width=1200"
    },
    "colorGalleries": {
      "Natural Cork": [
        "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim4YogaBlocksCorkNaturalYogaPropsandGearSustainable.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim5YogaBlocksCorkNaturalYogaPropsandGearSustainable_40eda3a5-5479-463a-8340-6a84661a3ddc.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim3YogaBlocksCorkNaturalYogaPropsandGearSustainable_f3a1ed3a-18dc-4725-9a71-10b966b906ae.jpg?width=1200"
      ]
    },
    "badge": "Solid Cork Pair",
    "sizes": [
      "Set of 2 Blocks (8.5 x 4.5 x 3 in)"
    ],
    "colors": [
      {
        "name": "Natural Cork",
        "hex": "#C2410C",
        "image": "https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Rishikesh Yoga Guild",
    "highlights": [
      "Rounded comfort palm bevels",
      "Naturally sweat-proof & odor-free"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-fit-05",
    "name": "Lotus Sacred Geometry Pro-Grip Cork Yoga & Meditation Mat",
    "brand": "Yogashala Craft",
    "category": "fitness",
    "subCategory": "Yoga & Pilates",
    "tagline": "Precision center-line lotus etching for symmetrical ashtanga alignment",
    "description": "Designed with senior Pune and Mysuru yoga acharyas to guide hand-foot symmetry effortlessly without looking down.",
    "originalPrice": 4600,
    "discountPrice": 2999,
    "discountPercent": 35,
    "rating": 4.93,
    "reviewCount": 48,
    "images": [
      "https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_1200x_b0f4181c-9fe1-4a04-943e-becb0ea69fd6.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/MatSizes_3_1_d552b8f2-7248-44a3-9891-535d74b490fa.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_1200x_b0f4181c-9fe1-4a04-943e-becb0ea69fd6.jpg?width=1200",
    "colorImages": {
      "Golden Honey Cork": "https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200"
    },
    "colorHoverImages": {
      "Golden Honey Cork": "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_1200x_b0f4181c-9fe1-4a04-943e-becb0ea69fd6.jpg?width=1200"
    },
    "colorGalleries": {
      "Golden Honey Cork": [
        "https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_1200x_b0f4181c-9fe1-4a04-943e-becb0ea69fd6.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/MatSizes_3_1_d552b8f2-7248-44a3-9891-535d74b490fa.png?width=1200"
      ]
    },
    "sizes": [
      "72 x 26 in Wide \xB7 4.5mm"
    ],
    "colors": [
      {
        "name": "Golden Honey Cork",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Mysuru & Rishikesh",
    "highlights": [
      "Extra-wide 26-inch practice deck",
      "Includes canvas yoga carry strap"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-essen-03",
    "name": "Pampore Saffron & Cinnamon Royal Kashmiri Kehwa Infusion",
    "brand": "Pampore Royal Crops",
    "category": "essentials",
    "subCategory": "Teas & Infusions",
    "tagline": "Whole green tea leaves blended with Mongra saffron, green cardamom & rose petals",
    "description": "Brew a golden cup of Himalayan warmth in 3 minutes. Digestive, immunity-supporting, and naturally rich in catechins and aromatic spices.",
    "originalPrice": 1850,
    "discountPrice": 1299,
    "discountPercent": 30,
    "rating": 4.95,
    "reviewCount": 143,
    "images": [
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/IMG_5483.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/products/kb0034_2_8f4ddd50-a007-48d3-851e-66e6ee3f510c.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/products/Kehwa3.webp?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/IMG_5483.jpg?width=1200",
    "colorImages": {
      "Saffron Amber": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200"
    },
    "colorHoverImages": {
      "Saffron Amber": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/IMG_5483.jpg?width=1200"
    },
    "colorGalleries": {
      "Saffron Amber": [
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/IMG_5483.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/products/kb0034_2_8f4ddd50-a007-48d3-851e-66e6ee3f510c.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/products/Kehwa3.webp?width=1200"
      ]
    },
    "badge": "Kashmir Estate",
    "sizes": [
      "150g Tin + 1g Pure Saffron"
    ],
    "colors": [
      {
        "name": "Saffron Amber",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Pampore & Srinagar, J&K",
    "highlights": [
      "Zero artificial flavoring",
      "Makes 75+ fragrant cups"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-essen-04",
    "name": "Ashwagandha-Infused Vedic Cultured A2 Gir Cow Ghee (250g)",
    "brand": "Gir Gaushala Organics",
    "category": "essentials",
    "subCategory": "Ayurvedic Pantry & Spices",
    "tagline": "Adaptogenic Nagori Ashwagandha roots slow-infused into Bilona A2 cow ghee",
    "description": "Formulated for restful sleep, stamina, and ojas vitality. Take one warm teaspoon at bedtime or drizzle over khichdi and rotis.",
    "originalPrice": 1950,
    "discountPrice": 1450,
    "discountPercent": 26,
    "rating": 4.94,
    "reviewCount": 89,
    "images": [
      "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-02.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeBOP1.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200",
    "colorImages": {
      "Golden Herb Ghee": "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200"
    },
    "colorHoverImages": {
      "Golden Herb Ghee": "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200"
    },
    "colorGalleries": {
      "Golden Herb Ghee": [
        "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-02.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeBOP1.jpg?width=1200"
      ]
    },
    "badge": "Small-Batch Vedic",
    "sizes": [
      "250g Apothecary Glass Jar"
    ],
    "colors": [
      {
        "name": "Golden Herb Ghee",
        "hex": "#CA8A04",
        "image": "https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Bhagyashree Farm, Maharashtra",
    "highlights": [
      "Lab-tested zero heavy metals or antibiotics",
      "Wood-pressed & slow-simmered"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-essen-05",
    "name": "Unprocessed Wild Forest Multiflora Raw Honey (500g)",
    "brand": "Gir Gaushala Organics",
    "category": "essentials",
    "subCategory": "Ayurvedic Pantry & Spices",
    "tagline": "Single-harvest raw nectar collected ethically from Sahyadri & Western Ghats",
    "description": "Never heated or micro-filtered\u2014retaining 100% of live wildflower pollen, natural enzymes, and complex floral depth.",
    "originalPrice": 1150,
    "discountPrice": 799,
    "discountPercent": 31,
    "rating": 4.92,
    "reviewCount": 162,
    "images": [
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-04_4602ac68-f194-44a2-87fa-927d7ffc7719.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-01.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-02.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-04_4602ac68-f194-44a2-87fa-927d7ffc7719.jpg?width=1200",
    "colorImages": {
      "Wildflower Amber": "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200"
    },
    "colorHoverImages": {
      "Wildflower Amber": "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-04_4602ac68-f194-44a2-87fa-927d7ffc7719.jpg?width=1200"
    },
    "colorGalleries": {
      "Wildflower Amber": [
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-04_4602ac68-f194-44a2-87fa-927d7ffc7719.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-01.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-02.jpg?width=1200"
      ]
    },
    "badge": "NMR Purity Tested",
    "sizes": [
      "500g Glass Jar"
    ],
    "colors": [
      {
        "name": "Wildflower Amber",
        "hex": "#92400E",
        "image": "https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Sahyadri Hills, Maharashtra",
    "highlights": [
      "Zero added sugar or C4 syrup",
      "Rich in natural bee pollen & antioxidants"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-gift-02",
    "name": "Sukoon Brass Filter-Coffee Dabara & Artisanal Dry Fruit Hamper",
    "brand": "Vyora Royal Gifting",
    "category": "gifting",
    "subCategory": "Festive & Wedding Hampers",
    "tagline": "Includes Kumbakonam brass dabara set, Chikmagalur roast, and spiced nuts",
    "description": "Curated in a gold-foiled keepsake rigid box for housewarmings, corporate appreciation, and festive celebrations.",
    "originalPrice": 4800,
    "discountPrice": 3299,
    "discountPercent": 31,
    "rating": 4.95,
    "reviewCount": 74,
    "images": [
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8444.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8444.jpg?width=1200",
    "colorImages": {
      "Festive Ochre & Brass": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200"
    },
    "colorHoverImages": {
      "Festive Ochre & Brass": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8444.jpg?width=1200"
    },
    "colorGalleries": {
      "Festive Ochre & Brass": [
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8444.jpg?width=1200"
      ]
    },
    "badge": "Corporate Favorite",
    "sizes": [
      "6-Piece Curated Gift Box"
    ],
    "colors": [
      {
        "name": "Festive Ochre & Brass",
        "hex": "#D4AF37",
        "image": "https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kumbakonam & Bengaluru",
    "highlights": [
      "Includes custom message calligraphy card",
      "Ready-to-gift luxury box"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-gift-03",
    "name": "Arva Maya Luxury Ayurvedic Self-Care & Glow Coffret",
    "brand": "Vyora Royal Gifting",
    "category": "gifting",
    "subCategory": "Wellness & Beauty Boxes",
    "tagline": "4 signature Ayurvedic skincare & hydrosol treasures in an illustrated box",
    "description": "An indulgent bridal shower, anniversary, or festive self-care gift featuring Kumkumadi elixir, Kannauj rose mist, saffron gel, and handmade botanical soap.",
    "originalPrice": 5400,
    "discountPrice": 3799,
    "discountPercent": 30,
    "rating": 4.96,
    "reviewCount": 62,
    "images": [
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.4-scaled.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva_Maya_-_The_Magical_Gift_Box.2_8f0389e1-9444-4f04-9c41-53fb942b7d23.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200",
    "colorImages": {
      "Emerald Botanical Gold": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200"
    },
    "colorHoverImages": {
      "Emerald Botanical Gold": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200"
    },
    "colorGalleries": {
      "Emerald Botanical Gold": [
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.4-scaled.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva_Maya_-_The_Magical_Gift_Box.2_8f0389e1-9444-4f04-9c41-53fb942b7d23.jpg?width=1200"
      ]
    },
    "badge": "Bridal Trousseau Gift",
    "sizes": [
      "4-Piece Luxury Ritual Box"
    ],
    "colors": [
      {
        "name": "Emerald Botanical Gold",
        "hex": "#065F46",
        "image": "https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kerala & Uttar Pradesh",
    "highlights": [
      "100% natural Ayurvedic formulations",
      "Reusable rigid keepsake box"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": false
  },
  {
    "id": "vyo-gift-04",
    "name": "Nawab Heritage Attar & Extrait Perfume Discovery Coffret",
    "brand": "Nawab Attar Khana",
    "category": "gifting",
    "subCategory": "Wellness & Beauty Boxes",
    "tagline": "Set of 5 handcrafted fragrances spanning Oudh, Mitti, Mogra, Rose & Vetiver",
    "description": "A sensory journey through five centuries of Kannauj perfumery\u2014ideal for gifting fragrance connoisseurs across India.",
    "originalPrice": 3400,
    "discountPrice": 2299,
    "discountPercent": 32,
    "rating": 4.93,
    "reviewCount": 91,
    "images": [
      "https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/2_5.png?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/1_5.png?width=1200",
      "https://cdn.shopify.com/s/files/1/1036/0119/files/3_6.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1036/0119/files/2_5.png?width=1200",
    "colorImages": {
      "Royal Burgundy & Gold": "https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200"
    },
    "colorHoverImages": {
      "Royal Burgundy & Gold": "https://cdn.shopify.com/s/files/1/1036/0119/files/2_5.png?width=1200"
    },
    "colorGalleries": {
      "Royal Burgundy & Gold": [
        "https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/2_5.png?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/1_5.png?width=1200",
        "https://cdn.shopify.com/s/files/1/1036/0119/files/3_6.png?width=1200"
      ]
    },
    "badge": "5-Scent Coffret",
    "sizes": [
      "5 x 8ml Travel Flacons"
    ],
    "colors": [
      {
        "name": "Royal Burgundy & Gold",
        "hex": "#5B112B",
        "image": "https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Kannauj, Uttar Pradesh",
    "highlights": [
      "Unisex artisanal scent wardrobe",
      "Flight cabin friendly sizes"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-gift-05",
    "name": "Hand-Carved Kashmiri Walnut Wood Chinar Keepsake Jewellery Box",
    "brand": "Vyora Royal Gifting",
    "category": "gifting",
    "subCategory": "Heirloom Keepsakes",
    "tagline": "Velvet-lined seasoned walnut wood chest hand-chiseled with Chinar foliage",
    "description": "Carved over 10 days by master woodworkers of Srinagar using traditional naqashi chisels\u2014an unforgettable wedding or milestone gift.",
    "originalPrice": 5800,
    "discountPrice": 3999,
    "discountPercent": 31,
    "rating": 4.98,
    "reviewCount": 46,
    "images": [
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_2.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_4.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_2.jpg?width=1200",
    "colorImages": {
      "Seasoned Kashmiri Walnut": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200"
    },
    "colorHoverImages": {
      "Seasoned Kashmiri Walnut": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_2.jpg?width=1200"
    },
    "colorGalleries": {
      "Seasoned Kashmiri Walnut": [
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_2.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_4.jpg?width=1200"
      ]
    },
    "badge": "GI Tagged Kashmiri Wood",
    "sizes": [
      "8 x 8 x 3.5 Inches"
    ],
    "colors": [
      {
        "name": "Seasoned Kashmiri Walnut",
        "hex": "#451A03",
        "image": "https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 18,
    "artisanOrigin": "Srinagar, Jammu & Kashmir",
    "highlights": [
      "Royal crimson velvet ring & necklace dividers",
      "GI-recognized Kashmiri walnut wood carving"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": false,
    "featured": true
  },
  {
    "id": "vyo-bags-07",
    "name": "Calcutta Saddle Leather Cushioned 15-Inch Laptop Folio Sleeve",
    "brand": "Kolkata Tannery Heritage",
    "category": "bags",
    "subCategory": "Travel & Work Bags",
    "tagline": "Vegetable-tanned pull-up leather sleeve with antique brass YKK zip and suede lining",
    "description": "Hand-cut from full-grain pull-up saddle leather that develops a rich burnished patina over years of studio and boardroom travel. Padded micro-suede interior safeguards 14-inch and 15-inch laptops with a front slip pocket for chargers and notebooks.",
    "originalPrice": 5499,
    "discountPrice": 3699,
    "discountPercent": 33,
    "rating": 4.92,
    "reviewCount": 64,
    "images": [
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2537.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2538.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2540.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2537.jpg?width=1200",
    "colorImages": {
      "Burnished Cognac": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200"
    },
    "colorHoverImages": {
      "Burnished Cognac": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2537.jpg?width=1200"
    },
    "colorGalleries": {
      "Burnished Cognac": [
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2537.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2538.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2540.jpg?width=1200"
      ]
    },
    "badge": "Executive Leather",
    "sizes": [
      'Fits 14" \u2013 15.6" Laptops'
    ],
    "colors": [
      {
        "name": "Burnished Cognac",
        "hex": "#854D0E",
        "image": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 16,
    "artisanOrigin": "Kolkata Leather Guild, West Bengal",
    "highlights": [
      "Full-grain vegetable-tanned leather",
      "Shock-absorbent fleece laptop compartment"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "featured": true
  },
  {
    "id": "vyo-bags-08",
    "name": "Heritage Weave Full-Grain Leather Architect Messenger Satchel",
    "brand": "Kolkata Tannery Heritage",
    "category": "bags",
    "subCategory": "Travel & Work Bags",
    "tagline": "Hand-woven leather front flap messenger with brass buckles and shoulder pad",
    "description": "Designed for daily commutes and cabin travel, this structured leather messenger satchel pairs hand-interlaced basketweave leather panels with dual gusset compartments, organizer slots, and a detachable padded crossbody strap.",
    "originalPrice": 8999,
    "discountPrice": 6299,
    "discountPercent": 30,
    "rating": 4.94,
    "reviewCount": 53,
    "images": [
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1903.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1905.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200",
    "colorImages": {
      "Vintage Espresso": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200"
    },
    "colorHoverImages": {
      "Vintage Espresso": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200"
    },
    "colorGalleries": {
      "Vintage Espresso": [
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1903.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1905.jpg?width=1200"
      ]
    },
    "badge": "Hand-Woven Flap",
    "sizes": [
      "15.5 x 11.5 x 4 inches"
    ],
    "colors": [
      {
        "name": "Vintage Espresso",
        "hex": "#451A03",
        "image": "https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 14,
    "artisanOrigin": "Kolkata Leather Guild, West Bengal",
    "highlights": [
      "Hand-woven leather basketweave front flap",
      "Solid antique brass buckles & trolley strap"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isTrending": true
  },
  {
    "id": "vyo-toys-06",
    "name": "Channapatna Wooden Rotate & Turn Community Helpers Puzzle Duo",
    "brand": "Karnataka Toy Guild",
    "category": "toys",
    "subCategory": "Educational & Wooden Toys",
    "tagline": "Tactile rotating beechwood character blocks finished with organic botanical dyes",
    "description": "Crafted for curious toddlers to twist, match, and discover everyday professions while strengthening fine motor coordination and storytelling vocabulary.",
    "originalPrice": 1699,
    "discountPrice": 1149,
    "discountPercent": 32,
    "rating": 4.92,
    "reviewCount": 63,
    "images": [
      "https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/2Professionsflippingblockswebsiteimages.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/3Professionsflippingblockswebsiteimages.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/4Professionsflippingblockswebsiteimages.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/2Professionsflippingblockswebsiteimages.jpg?width=1200",
    "colorImages": {
      "Natural Wood & Botanicals": "https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200"
    },
    "colorHoverImages": {
      "Natural Wood & Botanicals": "https://cdn.shopify.com/s/files/1/0696/9637/files/2Professionsflippingblockswebsiteimages.jpg?width=1200"
    },
    "colorGalleries": {
      "Natural Wood & Botanicals": [
        "https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/2Professionsflippingblockswebsiteimages.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/3Professionsflippingblockswebsiteimages.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/4Professionsflippingblockswebsiteimages.jpg?width=1200"
      ]
    },
    "badge": "Toddler Favorite",
    "sizes": [
      "Set of 2 Rotating Towers (1+ Yrs)"
    ],
    "colors": [
      {
        "name": "Natural Wood & Botanicals",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 22,
    "artisanOrigin": "Channapatna, Karnataka",
    "highlights": [
      "100% splinter-free rounded hardwood",
      "Non-toxic child-safe water lacquer"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isTrending": true
  },
  {
    "id": "vyo-toys-07",
    "name": "Modular Solid Birchwood Indoor Swedish Wall Play Gym",
    "brand": "Karnataka Toy Guild",
    "category": "toys",
    "subCategory": "Educational & Wooden Toys",
    "tagline": "Heirloom wall-mounted wooden climbing ladder and gymnastic bar for active playrooms",
    "description": "Transforms compact children's bedrooms into an inspiring gross-motor adventure zone. Precision-crafted from kiln-dried birch and beechwood with smooth natural oil finish.",
    "originalPrice": 14999,
    "discountPrice": 10999,
    "discountPercent": 27,
    "rating": 4.96,
    "reviewCount": 34,
    "images": [
      "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages1_dfce961c-e121-413d-a689-3141049a3485.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages2_e761fbf6-06ca-4065-9d26-68b126f05ead.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/jungle_gym_dimesnions_images.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages1_dfce961c-e121-413d-a689-3141049a3485.png?width=1200",
    "colorImages": {
      "Blonde Birchwood": "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200"
    },
    "colorHoverImages": {
      "Blonde Birchwood": "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages1_dfce961c-e121-413d-a689-3141049a3485.png?width=1200"
    },
    "colorGalleries": {
      "Blonde Birchwood": [
        "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages1_dfce961c-e121-413d-a689-3141049a3485.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages2_e761fbf6-06ca-4065-9d26-68b126f05ead.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/jungle_gym_dimesnions_images.jpg?width=1200"
      ]
    },
    "badge": "Playroom Heirloom",
    "sizes": [
      "Wall-Mounted Frame (3+ Yrs)"
    ],
    "colors": [
      {
        "name": "Blonde Birchwood",
        "hex": "#E7E5E4",
        "image": "https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 9,
    "artisanOrigin": "Bengaluru Craft Studio, Karnataka",
    "highlights": [
      "Load tested to 60 kg capacity",
      "Includes complete wall-anchoring hardware"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "featured": true,
    "isNewArrival": true
  },
  {
    "id": "vyo-toys-08",
    "name": "Prehistoric Valley 48-Piece Illustrated Jumbo Floor Puzzle",
    "brand": "Hastakala Gaming",
    "category": "toys",
    "subCategory": "Board Games",
    "tagline": "Extra-thick recycled greyboard floor puzzle with soy-ink illustrations",
    "description": "Hand-illustrated dinosaur habitat puzzle engineered with chunky easy-grip pieces that build visual memory, patience, and collaborative play.",
    "originalPrice": 1299,
    "discountPrice": 849,
    "discountPercent": 35,
    "rating": 4.9,
    "reviewCount": 79,
    "images": [
      "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages5.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages2.png?width=1200",
      "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages3.png?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages5.png?width=1200",
    "colorImages": {
      "Forest Terracotta": "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200"
    },
    "colorHoverImages": {
      "Forest Terracotta": "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages5.png?width=1200"
    },
    "colorGalleries": {
      "Forest Terracotta": [
        "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages5.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages2.png?width=1200",
        "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages3.png?width=1200"
      ]
    },
    "badge": "Soy-Ink Printed",
    "sizes": [
      "48 Jumbo Pieces (24 x 18 in)"
    ],
    "colors": [
      {
        "name": "Forest Terracotta",
        "hex": "#B45309",
        "image": "https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 25,
    "artisanOrigin": "Bengaluru, Karnataka",
    "highlights": [
      "100% recycled high-density board",
      "Matte anti-glare soy-based inks"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-stat-06",
    "name": "Bloom Botanical Gold-Foiled Hardcover Ruled Journal",
    "brand": "Kagzi Handmades",
    "category": "stationery",
    "subCategory": "Journals & Diaries",
    "tagline": "100 GSM natural shade archival paper with matte botanical cover and gold foil",
    "description": "Designed for daily reflections, poetry, and studio notes, bound in a durable matte laminated hardcover with rounded corners and satin bookmark.",
    "originalPrice": 1199,
    "discountPrice": 799,
    "discountPercent": 33,
    "rating": 4.91,
    "reviewCount": 77,
    "images": [
      "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/7_79a20540-0080-4f06-929e-185a6d7050e1.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/34.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/45.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/7_79a20540-0080-4f06-929e-185a6d7050e1.jpg?width=1200",
    "colorImages": {
      "Blush Botanical": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200"
    },
    "colorHoverImages": {
      "Blush Botanical": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/7_79a20540-0080-4f06-929e-185a6d7050e1.jpg?width=1200"
    },
    "colorGalleries": {
      "Blush Botanical": [
        "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/7_79a20540-0080-4f06-929e-185a6d7050e1.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/34.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/45.jpg?width=1200"
      ]
    },
    "badge": "Gold Foil Edition",
    "sizes": [
      "A5 Hardcover \xB7 192 Ruled Pages"
    ],
    "colors": [
      {
        "name": "Blush Botanical",
        "hex": "#FDA4AF",
        "image": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 24,
    "artisanOrigin": "Bengaluru & Jaipur Press",
    "highlights": [
      "100 GSM bleed-resistant ivory stock",
      "Gold-foiled hardbound spine"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "featured": true
  },
  {
    "id": "vyo-stat-07",
    "name": "Serene Sage Mindful Gratitude & Daily Planner Notebook",
    "brand": "Kagzi Handmades",
    "category": "stationery",
    "subCategory": "Journals & Diaries",
    "tagline": "Undated daily mindfulness & Ruled studio notebook with lay-flat binding",
    "description": "Combines structured morning intention layouts with generous ruled pages on acid-free paper sourced from FSC-certified mills.",
    "originalPrice": 1299,
    "discountPrice": 849,
    "discountPercent": 35,
    "rating": 4.89,
    "reviewCount": 52,
    "images": [
      "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/1_6eec5e51-4a13-48e0-be3f-d9fc5b385887.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/42.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/43.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/1_6eec5e51-4a13-48e0-be3f-d9fc5b385887.jpg?width=1200",
    "colorImages": {
      "Serene Sage": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200"
    },
    "colorHoverImages": {
      "Serene Sage": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/1_6eec5e51-4a13-48e0-be3f-d9fc5b385887.jpg?width=1200"
    },
    "colorGalleries": {
      "Serene Sage": [
        "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/1_6eec5e51-4a13-48e0-be3f-d9fc5b385887.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/42.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/43.jpg?width=1200"
      ]
    },
    "badge": "Mindful Desk",
    "sizes": [
      "A5 Hardcover \xB7 192 Pages"
    ],
    "colors": [
      {
        "name": "Serene Sage",
        "hex": "#6EE7B7",
        "image": "https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 20,
    "artisanOrigin": "Pune & Mumbai Press",
    "highlights": [
      "Thread-sewn lay-flat spine",
      "Expandable inner keepsake pocket"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-stat-08",
    "name": "Wanderlust Illustrated Linen-Spine Travelogue & Sketchbook",
    "brand": "Kagzi Handmades",
    "category": "stationery",
    "subCategory": "Journals & Diaries",
    "tagline": "Heavyweight 120 GSM cartridge-grade pages for travel memoirs and watercolors",
    "description": "Capture train journeys, heritage architecture sketches, and culinary discoveries in an heirloom linen-spine travelogue.",
    "originalPrice": 1499,
    "discountPrice": 999,
    "discountPercent": 33,
    "rating": 4.94,
    "reviewCount": 61,
    "images": [
      "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/2-lpb_20da7f27-0b1f-425c-bee0-eb6c55889128.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/3-lpb_2b66a31e-8051-4894-bd3a-bb13d94dd72a.webp?width=1200",
      "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/4-lpb_e808bc75-505e-4af0-8ee3-76590cafcf3b.webp?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/2-lpb_20da7f27-0b1f-425c-bee0-eb6c55889128.webp?width=1200",
    "colorImages": {
      "Terracotta Postcard": "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200"
    },
    "colorHoverImages": {
      "Terracotta Postcard": "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/2-lpb_20da7f27-0b1f-425c-bee0-eb6c55889128.webp?width=1200"
    },
    "colorGalleries": {
      "Terracotta Postcard": [
        "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/2-lpb_20da7f27-0b1f-425c-bee0-eb6c55889128.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/3-lpb_2b66a31e-8051-4894-bd3a-bb13d94dd72a.webp?width=1200",
        "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/4-lpb_e808bc75-505e-4af0-8ee3-76590cafcf3b.webp?width=1200"
      ]
    },
    "badge": "Travel Collector",
    "sizes": [
      "B5 Travelogue \xB7 160 Pages"
    ],
    "colors": [
      {
        "name": "Terracotta Postcard",
        "hex": "#C2410C",
        "image": "https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 19,
    "artisanOrigin": "New Delhi Studio",
    "highlights": [
      "120 GSM archival sketching & writing pages",
      "Satin ribbon marker & ticket pouch"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true
  },
  {
    "id": "vyo-fit-06",
    "name": "Handwoven Organic GOTS Cotton Restorative Savasana Yoga Blanket",
    "brand": "Yogashala Craft",
    "category": "fitness",
    "subCategory": "Yoga Props",
    "tagline": "Heavyweight breathable organic cotton weave for Iyengar shoulder-stand & savasana warmth",
    "description": "Tightly woven on traditional looms from GOTS-certified unbleached organic cotton\u2014folds into firm, supportive bolsters for Pranayama and restorative yoga.",
    "originalPrice": 3499,
    "discountPrice": 2399,
    "discountPercent": 31,
    "rating": 4.95,
    "reviewCount": 59,
    "images": [
      "https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/organic-yoga-blanket-Scoria-Yoga-Blanket-Restorative_21f92483-5ea9-4bb1-adf8-43335a4f4601.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/5_4221642e-97a0-4d84-bd46-89795dbb2139.png?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/Thick-Cotton-Yoga-Blanket-6-WEB-SCORIA-Yoga-Organic-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/organic-yoga-blanket-Scoria-Yoga-Blanket-Restorative_21f92483-5ea9-4bb1-adf8-43335a4f4601.jpg?width=1200",
    "colorImages": {
      "Unbleached Kora Cotton": "https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200"
    },
    "colorHoverImages": {
      "Unbleached Kora Cotton": "https://cdn.shopify.com/s/files/1/1371/3197/files/organic-yoga-blanket-Scoria-Yoga-Blanket-Restorative_21f92483-5ea9-4bb1-adf8-43335a4f4601.jpg?width=1200"
    },
    "colorGalleries": {
      "Unbleached Kora Cotton": [
        "https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/organic-yoga-blanket-Scoria-Yoga-Blanket-Restorative_21f92483-5ea9-4bb1-adf8-43335a4f4601.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/5_4221642e-97a0-4d84-bd46-89795dbb2139.png?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/Thick-Cotton-Yoga-Blanket-6-WEB-SCORIA-Yoga-Organic-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
      ]
    },
    "badge": "GOTS Organic Cotton",
    "sizes": [
      "80 x 60 Inches \xB7 1.6 kg"
    ],
    "colors": [
      {
        "name": "Unbleached Kora Cotton",
        "hex": "#E7E5E4",
        "image": "https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 17,
    "artisanOrigin": "Pune Iyengar Prop Makers & Karur",
    "highlights": [
      "Firm fold holds shape under body weight",
      "Machine-washable pre-shrunk organic cotton"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "featured": true,
    "isTrending": true
  },
  {
    "id": "vyo-fit-07",
    "name": "Crescent Pleated Buckwheat-Hull Zafu Dhyana Meditation Cushion",
    "brand": "Yogashala Craft",
    "category": "fitness",
    "subCategory": "Yoga Props",
    "tagline": "Ergonomic pelvic-tilt crescent cushion filled with organic buckwheat hulls",
    "description": "Elevates hips naturally in Sukhasana and Padmasana to keep the lumbar spine effortlessly upright during extended meditation sessions.",
    "originalPrice": 3999,
    "discountPrice": 2699,
    "discountPercent": 33,
    "rating": 4.97,
    "reviewCount": 82,
    "images": [
      "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-2-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/Sage-Green-Web-8-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear_1a2b70a2-2bad-44f3-a9fd-53ab7ee185f4.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/Sage-Green-Web-2-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear_ee30d829-d22e-42ec-b881-b0ad8fc4e544.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-2-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
    "colorImages": {
      "Forest Sage": "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
    },
    "colorHoverImages": {
      "Forest Sage": "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-2-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
    },
    "colorGalleries": {
      "Forest Sage": [
        "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-2-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/Sage-Green-Web-8-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear_1a2b70a2-2bad-44f3-a9fd-53ab7ee185f4.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/Sage-Green-Web-2-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear_ee30d829-d22e-42ec-b881-b0ad8fc4e544.jpg?width=1200"
      ]
    },
    "badge": "Dhyana Ergonomic",
    "sizes": [
      "16 x 12 x 5.5 Inches"
    ],
    "colors": [
      {
        "name": "Forest Sage",
        "hex": "#4D7C0F",
        "image": "https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 15,
    "artisanOrigin": "Pune & Rishikesh",
    "highlights": [
      "Removable washable organic cotton outer cover",
      "Built-in carry handle & adjustable loft zipper"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBestseller": true,
    "featured": true
  },
  {
    "id": "vyo-fit-08",
    "name": "Raw Flax Linen Rectangular Pranayama & Restorative Yoga Bolster",
    "brand": "Yogashala Craft",
    "category": "fitness",
    "subCategory": "Yoga Props",
    "tagline": "Firm spine-opening rectangular bolster for Supta Baddha Konasana & chest expansion",
    "description": "Stuffed with clean organic cotton batting for balanced medium-firm thoracic support during deep breathwork and restorative evening flows.",
    "originalPrice": 4499,
    "discountPrice": 2999,
    "discountPercent": 33,
    "rating": 4.94,
    "reviewCount": 47,
    "images": [
      "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-2-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/Compact-Linen-Small-Bolster-1-WEB-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/1371/3197/files/Compact-Linen-Small-Bolster-6-WEB-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-2-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
    "colorImages": {
      "Raw Flax Linen": "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
    },
    "colorHoverImages": {
      "Raw Flax Linen": "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-2-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
    },
    "colorGalleries": {
      "Raw Flax Linen": [
        "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-2-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/Compact-Linen-Small-Bolster-1-WEB-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/1371/3197/files/Compact-Linen-Small-Bolster-6-WEB-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
      ]
    },
    "badge": "Pranayama Prop",
    "sizes": [
      "24 x 11 x 6 Inches"
    ],
    "colors": [
      {
        "name": "Raw Flax Linen",
        "hex": "#D6D3D1",
        "image": "https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 14,
    "artisanOrigin": "Pune Wellness Guild, Maharashtra",
    "highlights": [
      "Breathable raw linen removable zip cover",
      "Reinforced end-strap carry handles"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true
  },
  {
    "id": "vyo-essen-06",
    "name": "Stone-Ground Heirloom Khapli Emmer Wheat Wholegrain Flour (2 kg)",
    "brand": "Gir Gaushala Organics",
    "category": "essentials",
    "subCategory": "Ayurvedic Pantry & Spices",
    "tagline": "Ancient low-gluten Maharashtra Khapli wheat slow-milled on low-RPM chakkis",
    "description": "Cultivated on regenerative family farms in Maharashtra without chemical pesticides and stone-ground fresh in small batches for soft, nutty, high-fiber phulkas.",
    "originalPrice": 899,
    "discountPrice": 649,
    "discountPercent": 28,
    "rating": 4.94,
    "reviewCount": 184,
    "images": [
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Listing-08.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/KhapliAttaListing-05.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/KhapliAttaListing-03.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Listing-08.jpg?width=1200",
    "colorImages": {
      "Wholegrain Harvest": "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200"
    },
    "colorHoverImages": {
      "Wholegrain Harvest": "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Listing-08.jpg?width=1200"
    },
    "colorGalleries": {
      "Wholegrain Harvest": [
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Listing-08.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/KhapliAttaListing-05.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/KhapliAttaListing-03.jpg?width=1200"
      ]
    },
    "badge": "Ancient Grain",
    "sizes": [
      "2 kg Vacuum-Sealed Pack"
    ],
    "colors": [
      {
        "name": "Wholegrain Harvest",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 32,
    "artisanOrigin": "Solapur & Pune Belt, Maharashtra",
    "highlights": [
      "Naturally low glycemic index ancient emmer wheat",
      "Cold-milled on traditional stone chakki"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBestseller": true
  },
  {
    "id": "vyo-essen-07",
    "name": "Wood-Pressed Lakdi-Ghani Black Mustard Kachi Ghani Oil (1 Litre)",
    "brand": "Gir Gaushala Organics",
    "category": "essentials",
    "subCategory": "Ayurvedic Pantry & Spices",
    "tagline": "Single-press heirloom Rajasthan black mustard oil in protective amber glass",
    "description": "Extracted below 40\xB0C on babul-wood kolhus without chemical solvents or refining\u2014preserving pungent allyl isothiocyanate aroma and heart-healthy monounsaturated fats.",
    "originalPrice": 750,
    "discountPrice": 549,
    "discountPercent": 27,
    "rating": 4.91,
    "reviewCount": 96,
    "images": [
      "https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_d82e0a34-b617-4a1c-9269-a1d7de127c17.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_8.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_4.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_d82e0a34-b617-4a1c-9269-a1d7de127c17.jpg?width=1200",
    "colorImages": {
      "Cold-Pressed Gold": "https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200"
    },
    "colorHoverImages": {
      "Cold-Pressed Gold": "https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_d82e0a34-b617-4a1c-9269-a1d7de127c17.jpg?width=1200"
    },
    "colorGalleries": {
      "Cold-Pressed Gold": [
        "https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_d82e0a34-b617-4a1c-9269-a1d7de127c17.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_8.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_4.jpg?width=1200"
      ]
    },
    "badge": "Lakdi Ghani Pure",
    "sizes": [
      "1 Litre Glass Bottle"
    ],
    "colors": [
      {
        "name": "Cold-Pressed Gold",
        "hex": "#CA8A04",
        "image": "https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 26,
    "artisanOrigin": "Alwar & Pune Organic Farms",
    "highlights": [
      "100% unrefined single-origin mustard seeds",
      "Zero hexane or synthetic preservatives"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-essen-08",
    "name": "GI-Tagged Buddha's Gift Aromatic Kalanamak Heirloom Rice (2 kg)",
    "brand": "Pampore Royal Crops",
    "category": "essentials",
    "subCategory": "Ayurvedic Pantry & Spices",
    "tagline": "Ancient Terai black-husked fragrant rice rich in iron, zinc, and antioxidants",
    "description": "Revered since the Buddhist era for its intoxicating pandan-like aroma, fluffy texture, and naturally low glycemic index.",
    "originalPrice": 1099,
    "discountPrice": 799,
    "discountPercent": 27,
    "rating": 4.95,
    "reviewCount": 78,
    "images": [
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_2kg_Ingredients_a6c4038e-1784-4d28-a96d-5f3092713cc6.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing-06.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing-04.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_2kg_Ingredients_a6c4038e-1784-4d28-a96d-5f3092713cc6.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200",
    "colorImages": {
      "Ivory Grain": "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_2kg_Ingredients_a6c4038e-1784-4d28-a96d-5f3092713cc6.jpg?width=1200"
    },
    "colorHoverImages": {
      "Ivory Grain": "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200"
    },
    "colorGalleries": {
      "Ivory Grain": [
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_2kg_Ingredients_a6c4038e-1784-4d28-a96d-5f3092713cc6.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing-06.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing-04.jpg?width=1200"
      ]
    },
    "badge": "GI Heritage Rice",
    "sizes": [
      "2 kg Cotton-Pouch Pack"
    ],
    "colors": [
      {
        "name": "Ivory Grain",
        "hex": "#F5F5F4",
        "image": "https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_2kg_Ingredients_a6c4038e-1784-4d28-a96d-5f3092713cc6.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 21,
    "artisanOrigin": "Siddharthnagar, Uttar Pradesh",
    "highlights": [
      "GI-certified heirloom Kalanamak harvest",
      "Naturally rich in micronutrients & aroma"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "featured": true,
    "isNewArrival": true
  },
  {
    "id": "vyo-gift-06",
    "name": "Utsav Gold-Foiled Luxe Home Sanctuary & Diffuser Gift Trunk",
    "brand": "Vyora Royal Gifting",
    "category": "gifting",
    "subCategory": "Festive & Wedding Hampers",
    "tagline": "Curated home fragrance reed diffuser, soy candle, and botanical hand-care suite",
    "description": "Presented in an architectural gold-embossed festive keepsake box with satin ribbon\u2014crafted for Diwali gifting, weddings, and milestone housewarmings.",
    "originalPrice": 4499,
    "discountPrice": 3199,
    "discountPercent": 29,
    "rating": 4.96,
    "reviewCount": 88,
    "images": [
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-11.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-12.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-13.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-11.jpg?width=1200",
    "colorImages": {
      "Champagne & Crimson": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200"
    },
    "colorHoverImages": {
      "Champagne & Crimson": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-11.jpg?width=1200"
    },
    "colorGalleries": {
      "Champagne & Crimson": [
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-11.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-12.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-13.jpg?width=1200"
      ]
    },
    "badge": "Festive Bestseller",
    "sizes": [
      "5-Piece Luxe Keepsake Trunk"
    ],
    "colors": [
      {
        "name": "Champagne & Crimson",
        "hex": "#9F1239",
        "image": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 20,
    "artisanOrigin": "Indore & Pune Atelier",
    "highlights": [
      "100% vegan paraben-free botanical blends",
      "Includes wax-sealed personalized greeting card"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isTrending": true,
    "isBestseller": true
  },
  {
    "id": "vyo-gift-07",
    "name": "Shubh Aarambh Festive Candle & Aromatic Bath Indulgence Hamper",
    "brand": "Vyora Royal Gifting",
    "category": "gifting",
    "subCategory": "Festive & Wedding Hampers",
    "tagline": "Hand-poured botanical soy candle paired with luxury bath & body elixirs",
    "description": "Thoughtfully assembled in an ornate Indian festive gift box\u2014an effortless expression of gratitude for clients, hosts, and loved ones.",
    "originalPrice": 2999,
    "discountPrice": 2099,
    "discountPercent": 30,
    "rating": 4.92,
    "reviewCount": 67,
    "images": [
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-02.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-03.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-04.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-02.jpg?width=1200",
    "colorImages": {
      "Warm Marigold Gold": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200"
    },
    "colorHoverImages": {
      "Warm Marigold Gold": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-02.jpg?width=1200"
    },
    "colorGalleries": {
      "Warm Marigold Gold": [
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-02.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-03.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-04.jpg?width=1200"
      ]
    },
    "badge": "Ready-to-Gift",
    "sizes": [
      "4-Piece Festive Gift Set"
    ],
    "colors": [
      {
        "name": "Warm Marigold Gold",
        "hex": "#D97706",
        "image": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 28,
    "artisanOrigin": "Indore & Mumbai",
    "highlights": [
      "Hand-poured lead-free cotton wick candle",
      "Gold-foiled festive gift sleeve"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-gift-08",
    "name": "Madurai Jasmine & Sakura Blossom Home Ritual Gift Coffret",
    "brand": "Vyora Royal Gifting",
    "category": "gifting",
    "subCategory": "Wellness & Beauty Boxes",
    "tagline": "Night-blooming Indian mogra jasmine room mist, diffuser, and hand ritual set",
    "description": "Evokes moonlit temple courtyards in bloom\u2014an exquisite bridal trousseau, anniversary, or hostess gift box.",
    "originalPrice": 3799,
    "discountPrice": 2699,
    "discountPercent": 29,
    "rating": 4.95,
    "reviewCount": 54,
    "images": [
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-03.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-04.jpg?width=1200",
      "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-05.jpg?width=1200"
    ],
    "primaryImage": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200",
    "secondaryImage": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-03.jpg?width=1200",
    "colorImages": {
      "Petal Ivory & Rose": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200"
    },
    "colorHoverImages": {
      "Petal Ivory & Rose": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-03.jpg?width=1200"
    },
    "colorGalleries": {
      "Petal Ivory & Rose": [
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-03.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-04.jpg?width=1200",
        "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-05.jpg?width=1200"
      ]
    },
    "badge": "Jasmine Edition",
    "sizes": [
      "4-Piece Floral Home Box"
    ],
    "colors": [
      {
        "name": "Petal Ivory & Rose",
        "hex": "#F43F5E",
        "image": "https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200"
      }
    ],
    "inStock": true,
    "stockQuantity": 21,
    "artisanOrigin": "Madurai & Indore",
    "highlights": [
      "Infused with steam-distilled Indian jasmine",
      "Botanical rigid collector's gift box"
    ],
    "returnPolicy": "7-Day Insured Doorstep Reverse Pickup",
    "isNewArrival": true,
    "featured": true
  },
  {
    "id": "vyo-men-01",
    "name": "Everyday Heavyweight Crew-Neck Cotton T-Shirt",
    "brand": "Vyora Everyday",
    "category": "fashion",
    "subCategory": "Men's Casual Wear",
    "tagline": "A clean-cut essential in soft, substantial cotton",
    "description": "A relaxed everyday crew-neck tee cut from breathable cotton jersey, with a durable ribbed collar and an easy straight hem. Style it with denim or tailored trousers.",
    "originalPrice": 1999,
    "discountPrice": 1299,
    "discountPercent": 35,
    "rating": 4.7,
    "reviewCount": 28,
    "images": [
      "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1200&q=85"
    ],
    "primaryImage": "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1200&q=85",
    "badge": "Everyday Essential",
    "sizes": ["S", "M", "L", "XL", "XXL"],
    "colors": [{ "name": "Classic White", "hex": "#F8F8F6" }],
    "inStock": true,
    "stockQuantity": 30,
    "fabricDetails": "100% cotton jersey",
    "highlights": ["Breathable mid-weight cotton", "Ribbed crew neckline", "Easy-care everyday fit"],
    "isNewArrival": true,
    "isBudgetFriendly": true
  },
  {
    "id": "vyo-men-02",
    "name": "Heritage Fit Cotton Formal Button-Down Shirt",
    "brand": "Vyora Tailoring",
    "category": "fashion",
    "subCategory": "Men's Shirts",
    "tagline": "A crisp, versatile shirt for work and occasion dressing",
    "description": "A tailored long-sleeve cotton shirt with a neat spread collar and a smooth finish. Designed to pair easily with smart trousers for office days, dinners, and celebrations.",
    "originalPrice": 2799,
    "discountPrice": 1899,
    "discountPercent": 32,
    "rating": 4.8,
    "reviewCount": 34,
    "images": [
      "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=1200&q=85"
    ],
    "primaryImage": "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=1200&q=85",
    "badge": "Smart Casual",
    "sizes": ["S", "M", "L", "XL", "XXL"],
    "colors": [{ "name": "White", "hex": "#F8F8F6" }],
    "inStock": true,
    "stockQuantity": 24,
    "fabricDetails": "100% cotton",
    "highlights": ["Long-sleeve tailored cut", "Classic button-front closure", "Easy to dress up or down"],
    "isTrending": true
  },
  {
    "id": "vyo-men-03",
    "name": "Three-Wash Straight-Fit Denim Jeans",
    "brand": "Vyora Denim Works",
    "category": "fashion",
    "subCategory": "Men's Casual Wear",
    "tagline": "Everyday denim in timeless indigo, blue, and black washes",
    "description": "A versatile straight-fit denim staple with a classic five-pocket design. The durable cotton denim and easy leg shape make it a dependable match for tees, shirts, and knitwear.",
    "originalPrice": 4299,
    "discountPrice": 2999,
    "discountPercent": 30,
    "rating": 4.7,
    "reviewCount": 31,
    "images": [
      "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=1200&q=85"
    ],
    "primaryImage": "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=1200&q=85",
    "badge": "Denim Essential",
    "sizes": ["30", "32", "34", "36", "38"],
    "colors": [{ "name": "Classic Denim", "hex": "#344B64" }],
    "inStock": true,
    "stockQuantity": 20,
    "fabricDetails": "Cotton denim",
    "highlights": ["Straight-fit leg", "Classic five-pocket styling", "Versatile everyday denim"],
    "isBestseller": true
  },
  {
    "id": "vyo-men-04",
    "name": "Terracotta Lightweight Men's Bomber Jacket",
    "brand": "Vyora Contemporary",
    "category": "fashion",
    "subCategory": "Men's Jackets",
    "tagline": "An easy layering piece with a clean modern shape",
    "description": "A lightweight zip-front bomber with a stand collar, practical side pockets, and softly gathered cuffs and hem. Layer it over a tee or shirt for cool evenings and travel.",
    "originalPrice": 5499,
    "discountPrice": 3799,
    "discountPercent": 31,
    "rating": 4.8,
    "reviewCount": 26,
    "images": [
      "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=1200&q=85"
    ],
    "primaryImage": "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=1200&q=85",
    "badge": "New Season",
    "sizes": ["S", "M", "L", "XL", "XXL"],
    "colors": [{ "name": "Terracotta", "hex": "#B96E54" }],
    "inStock": true,
    "stockQuantity": 16,
    "fabricDetails": "Lightweight woven shell with a smooth lining",
    "highlights": ["Zip-front closure", "Functional side pockets", "Comfortable gathered cuffs and hem"],
    "isNewArrival": true
  },
  {
    "id": "vyo-men-05",
    "name": "Crimson Court Low-Top Performance Sneakers",
    "brand": "Vyora Sport",
    "category": "footwear",
    "subCategory": "Men's Footwear",
    "tagline": "A lightweight lace-up sneaker with a bold court-inspired look",
    "description": "A low-top lace-up sneaker with a cushioned sole and a clean athletic profile. Built for everyday casual wear, weekend walks, and relaxed street styling.",
    "originalPrice": 5999,
    "discountPrice": 4499,
    "discountPercent": 25,
    "rating": 4.8,
    "reviewCount": 37,
    "images": [
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1200&q=85"
    ],
    "primaryImage": "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1200&q=85",
    "badge": "Street Essential",
    "sizes": ["EU 40", "EU 41", "EU 42", "EU 43", "EU 44"],
    "colors": [{ "name": "Crimson Red", "hex": "#B91C1C" }],
    "inStock": true,
    "stockQuantity": 18,
    "highlights": ["Cushioned everyday sole", "Secure lace-up fit", "Low-top versatile profile"],
    "isNewArrival": true
  },
  {
    "id": "vyo-men-06",
    "name": "Heritage Chronograph Leather-Strap Watch",
    "brand": "Vyora Accessories",
    "category": "fashion",
    "subCategory": "Men's Accessories",
    "tagline": "A polished chronograph-inspired accent with a warm leather strap",
    "description": "A classic round-dial watch styled with a polished metal case and a warm brown leather strap. A considered finishing touch for everyday tailoring and occasion wear.",
    "originalPrice": 4999,
    "discountPrice": 3299,
    "discountPercent": 34,
    "rating": 4.7,
    "reviewCount": 22,
    "images": [
      "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=85"
    ],
    "primaryImage": "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=85",
    "badge": "Finishing Touch",
    "colors": [{ "name": "Brown Leather", "hex": "#6B3F2A" }],
    "inStock": true,
    "stockQuantity": 14,
    "highlights": ["Round chronograph-inspired dial", "Brown leather strap", "Versatile polished finish"],
    "isNewArrival": true
  },
  {
    "id": "vyo-men-07",
    "name": "Men's Tailored Slim-Fit Black Trousers",
    "brand": "Vyora Tailoring",
    "category": "fashion",
    "subCategory": "Men's Trousers",
    "tagline": "A polished, easy-to-style trouser for work and occasion wear",
    "description": "Slim-fit black trousers with a clean tailored leg and a comfortable mid-rise shape. Pair them with a crisp shirt for the office or a relaxed tee for an understated evening look.",
    "originalPrice": 3499,
    "discountPrice": 2399,
    "discountPercent": 31,
    "rating": 4.7,
    "reviewCount": 19,
    "images": [
      "https://images.unsplash.com/photo-1624835567150-0c530a20d8cc?auto=format&fit=crop&w=1200&q=85"
    ],
    "primaryImage": "https://images.unsplash.com/photo-1624835567150-0c530a20d8cc?auto=format&fit=crop&w=1200&q=85",
    "badge": "Tailored Essential",
    "sizes": ["30", "32", "34", "36", "38"],
    "colors": [{ "name": "Black", "hex": "#222222" }],
    "inStock": true,
    "stockQuantity": 18,
    "fabricDetails": "Cotton-blend suiting fabric",
    "highlights": ["Slim tailored leg", "Comfortable mid-rise fit", "Easy office-to-evening styling"],
    "isNewArrival": true
  }
];

// ../src/data/coupons.ts
var INITIAL_COUPONS = [
  {
    code: "FIRST500",
    description: "Flat \u20B9500 OFF on your first purchase above \u20B91,999",
    discountType: "fixed",
    discountValue: 500,
    minOrderValue: 1999
  },
  {
    code: "FESTIVE25",
    description: "25% OFF on Royal Weaves, Couture & Fine Jewellery (up to \u20B92,500)",
    discountType: "percentage",
    discountValue: 25,
    minOrderValue: 3999,
    maxDiscount: 2500
  },
  {
    code: "VYORA10",
    description: "10% instant discount on all categories above \u20B9999",
    discountType: "percentage",
    discountValue: 10,
    minOrderValue: 999,
    maxDiscount: 1e3
  },
  {
    code: "ROYAL1000",
    description: "Flat \u20B91,000 instant festival rebate on luxury items above \u20B97,500",
    discountType: "fixed",
    discountValue: 1e3,
    minOrderValue: 7500
  }
];

// ../src/data/locations.ts
var SELECTABLE_INDIAN_LOCATIONS = [
  {
    id: "pune-maharashtra-india",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    isPune: true,
    standardDays: 2,
    expressDays: 1,
    expressLabel: "Priority Pune Dispatch",
    codAvailable: true
  },
  {
    id: "mumbai-maharashtra-india",
    city: "Mumbai",
    state: "Maharashtra",
    country: "India",
    isPune: false,
    standardDays: 3,
    expressDays: 2,
    expressLabel: "Maharashtra Express Transit",
    codAvailable: true
  },
  {
    id: "nagpur-maharashtra-india",
    city: "Nagpur",
    state: "Maharashtra",
    country: "India",
    isPune: false,
    standardDays: 3,
    expressDays: 2,
    expressLabel: "Maharashtra Air Transit",
    codAvailable: true
  },
  {
    id: "nashik-maharashtra-india",
    city: "Nashik",
    state: "Maharashtra",
    country: "India",
    isPune: false,
    standardDays: 3,
    expressDays: 2,
    expressLabel: "Maharashtra Express Road",
    codAvailable: true
  },
  {
    id: "bengaluru-karnataka-india",
    city: "Bengaluru",
    state: "Karnataka",
    country: "India",
    isPune: false,
    standardDays: 4,
    expressDays: 2,
    expressLabel: "Metro Air Express",
    codAvailable: true
  },
  {
    id: "new-delhi-delhi-india",
    city: "New Delhi",
    state: "Delhi",
    country: "India",
    isPune: false,
    standardDays: 4,
    expressDays: 2,
    expressLabel: "Metro Air Express",
    codAvailable: true
  },
  {
    id: "hyderabad-telangana-india",
    city: "Hyderabad",
    state: "Telangana",
    country: "India",
    isPune: false,
    standardDays: 4,
    expressDays: 2,
    expressLabel: "Metro Air Express",
    codAvailable: true
  },
  {
    id: "jaipur-rajasthan-india",
    city: "Jaipur",
    state: "Rajasthan",
    country: "India",
    isPune: false,
    standardDays: 4,
    expressDays: 3,
    expressLabel: "Insured Air Transit",
    codAvailable: true
  },
  {
    id: "chennai-tamil-nadu-india",
    city: "Chennai",
    state: "Tamil Nadu",
    country: "India",
    isPune: false,
    standardDays: 4,
    expressDays: 3,
    expressLabel: "Metro Air Transit",
    codAvailable: true
  },
  {
    id: "kolkata-west-bengal-india",
    city: "Kolkata",
    state: "West Bengal",
    country: "India",
    isPune: false,
    standardDays: 5,
    expressDays: 3,
    expressLabel: "Metro Air Transit",
    codAvailable: true
  },
  {
    id: "ahmedabad-gujarat-india",
    city: "Ahmedabad",
    state: "Gujarat",
    country: "India",
    isPune: false,
    standardDays: 4,
    expressDays: 3,
    expressLabel: "Western Air Transit",
    codAvailable: true
  },
  {
    id: "kochi-kerala-india",
    city: "Kochi",
    state: "Kerala",
    country: "India",
    isPune: false,
    standardDays: 5,
    expressDays: 3,
    expressLabel: "Coastal Air Transit",
    codAvailable: true
  }
];
var DEFAULT_DELIVERY_LOCATION = SELECTABLE_INDIAN_LOCATIONS[0];
function formatLocationLabel(loc) {
  const city = loc.city?.trim() || "Pune";
  const state = loc.state?.trim() || "Maharashtra";
  const country = loc.country?.trim() || "India";
  return `${city}, ${state}, ${country}`;
}
function findLocationByCityOrState(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;
  const exactCity = SELECTABLE_INDIAN_LOCATIONS.find(
    (loc) => loc.city.toLowerCase() === q || `${loc.city}, ${loc.state}`.toLowerCase() === q || formatLocationLabel(loc).toLowerCase() === q
  );
  if (exactCity) return exactCity;
  const partial = SELECTABLE_INDIAN_LOCATIONS.find(
    (loc) => formatLocationLabel(loc).toLowerCase().includes(q) || q.includes(loc.city.toLowerCase())
  );
  return partial || null;
}

// ../server.ts
var scrypt = promisify(scryptCallback);
var app = express();
var serverDirectory = dirname(fileURLToPath(import.meta.url));
var envPath = join(serverDirectory, ".env");
var envFilePresent = existsSync(envPath);
var envResult = envFilePresent ? dotenv.config({ path: envPath }) : null;
if (envResult?.error && envResult.error.code !== "ENOENT") {
  throw envResult.error;
}
var envFileValues = envResult?.parsed || {};
var environmentValue = (name) => process.env[name]?.trim() || envFileValues[name]?.trim() || "";
var configuredKeyId = environmentValue("RAZORPAY_KEY_ID");
var configuredKeySecret = environmentValue("RAZORPAY_KEY_SECRET");
var razorpayCredentialDiagnostics = {
  envFileLoaded: Boolean(envFilePresent && !envResult?.error),
  keyIdPresent: Boolean(configuredKeyId),
  keySecretPresent: Boolean(configuredKeySecret),
  keyIdSource: process.env.RAZORPAY_KEY_ID?.trim() ? "process" : envFileValues.RAZORPAY_KEY_ID?.trim() ? "project .env" : "missing",
  keySecretSource: process.env.RAZORPAY_KEY_SECRET?.trim() ? "process" : envFileValues.RAZORPAY_KEY_SECRET?.trim() ? "project .env" : "missing"
};
console.info("[startup] API environment diagnostics", {
  serverDirectory,
  workingDirectory: process.cwd(),
  envPath,
  envFilePresent,
  envFileLoaded: razorpayCredentialDiagnostics.envFileLoaded,
  keyIdInEnvFile: Boolean(envFileValues.RAZORPAY_KEY_ID?.trim()),
  keySecretInEnvFile: Boolean(envFileValues.RAZORPAY_KEY_SECRET?.trim()),
  keyIdPresent: razorpayCredentialDiagnostics.keyIdPresent,
  keySecretPresent: razorpayCredentialDiagnostics.keySecretPresent,
  keyIdOverriddenByProcess: Boolean(
    envFileValues.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_ID?.trim() && envFileValues.RAZORPAY_KEY_ID.trim() !== process.env.RAZORPAY_KEY_ID.trim()
  ),
  keySecretOverriddenByProcess: Boolean(
    envFileValues.RAZORPAY_KEY_SECRET?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim() && envFileValues.RAZORPAY_KEY_SECRET.trim() !== process.env.RAZORPAY_KEY_SECRET.trim()
  )
});
var port = Number(process.env.PORT || process.env.API_PORT) || 3e3;
app.set("trust proxy", 1);
var sessionLifetimeMs = 30 * 24 * 60 * 60 * 1e3;
var sessionCookie = "vyora_session";
var databasePath = process.env.DATABASE_PATH || join(process.cwd(), "data", "vyora.sqlite");
mkdirSync(dirname(databasePath), { recursive: true });
var database = new DatabaseSync(databasePath);
database.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    club_tier TEXT NOT NULL DEFAULT 'Silver',
    club_points INTEGER NOT NULL DEFAULT 0,
    addresses_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    stock INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY COLLATE NOCASE,
    label TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    image TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS coupons (
    code TEXT PRIMARY KEY COLLATE NOCASE,
    data_json TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cart_items (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    product_id TEXT NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    selected_size TEXT,
    selected_color TEXT,
    PRIMARY KEY (user_id, item_id)
  );
  CREATE TABLE IF NOT EXISTS wishlists (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, product_id)
  );
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    status TEXT NOT NULL,
    data_json TEXT NOT NULL,
    idempotency_key TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS payment_intents (
    razorpay_order_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    amount_paise INTEGER NOT NULL,
    data_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    order_id TEXT,
    payment_id TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS users_phone_unique ON users(phone) WHERE phone <> '';
`);
var paymentIntentColumns = database.prepare("PRAGMA table_info(payment_intents)").all();
if (!paymentIntentColumns.some((column) => column.name === "payment_id")) {
  database.exec("ALTER TABLE payment_intents ADD COLUMN payment_id TEXT");
}
var orderColumns = database.prepare("PRAGMA table_info(orders)").all();
if (!orderColumns.some((column) => column.name === "idempotency_key")) {
  database.exec("ALTER TABLE orders ADD COLUMN idempotency_key TEXT");
}
database.exec("CREATE UNIQUE INDEX IF NOT EXISTS orders_idempotency_key_unique ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL");
database.exec(`
  CREATE TABLE IF NOT EXISTS inventory_logs (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    sku TEXT NOT NULL DEFAULT '',
    product_name TEXT NOT NULL,
    previous_quantity INTEGER NOT NULL,
    adjusted_quantity INTEGER NOT NULL,
    new_quantity INTEGER NOT NULL,
    reason TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    admin_id TEXT NOT NULL DEFAULT '',
    admin_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_inventory_logs_created_at ON inventory_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_inventory_logs_product_id ON inventory_logs(product_id);
`);
var productColumns = database.prepare("PRAGMA table_info(products)").all();
if (!productColumns.some((column) => column.name === "sku")) {
  database.exec("ALTER TABLE products ADD COLUMN sku TEXT");
}
if (!productColumns.some((column) => column.name === "is_active")) {
  database.exec("ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1");
}
if (!productColumns.some((column) => column.name === "low_stock_threshold")) {
  database.exec("ALTER TABLE products ADD COLUMN low_stock_threshold INTEGER NOT NULL DEFAULT 10");
}
if (!productColumns.some((column) => column.name === "updated_at")) {
  database.exec("ALTER TABLE products ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
}
var initialProductCount = database.prepare("SELECT COUNT(*) AS count FROM products").get();
if (initialProductCount.count === 0) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const insertProduct = database.prepare(
    "INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  for (const product of INITIAL_PRODUCTS) {
    const sku = `VY-${product.id.replace(/^vyo-/i, "").toUpperCase()}`;
    const enriched = {
      ...product,
      sku,
      isActive: true,
      lowStockThreshold: 10,
      updatedAt: nowIso
    };
    insertProduct.run(
      product.id,
      product.category,
      product.name,
      product.discountPrice,
      product.stockQuantity,
      sku,
      1,
      10,
      nowIso,
      JSON.stringify(enriched)
    );
  }
}
var insertMissingMensProduct = database.prepare(
  "INSERT OR IGNORE INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
);
for (const product of INITIAL_PRODUCTS.filter(({ id }) => id.startsWith("vyo-men-"))) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const sku = `VY-${product.id.replace(/^vyo-/i, "").toUpperCase()}`;
  const enriched = {
    ...product,
    sku,
    isActive: true,
    lowStockThreshold: 10,
    updatedAt: nowIso
  };
  insertMissingMensProduct.run(
    product.id,
    product.category,
    product.name,
    product.discountPrice,
    product.stockQuantity,
    sku,
    1,
    10,
    nowIso,
    JSON.stringify(enriched)
  );
}
(() => {
  const rows = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY rowid ASC"
  ).all();
  const usedSkus = new Set(
    rows.map((r) => (r.sku || "").trim().toUpperCase()).filter(Boolean)
  );
  const needsMigration = rows.some(
    (r) => !r.sku || !r.sku.trim() || !r.updated_at || !r.updated_at.trim()
  );
  if (needsMigration) {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const updateStmt = database.prepare(
      "UPDATE products SET sku = ?, is_active = ?, low_stock_threshold = ?, updated_at = ?, data_json = ? WHERE id = ?"
    );
    database.exec("BEGIN IMMEDIATE");
    try {
      for (const row of rows) {
        const parsed = JSON.parse(row.data_json);
        let sku = (row.sku || parsed.sku || "").trim().toUpperCase();
        if (!sku) {
          const base = `VY-${row.id.replace(/^vyo-/i, "").replace(/[^A-Za-z0-9_-]/g, "").toUpperCase() || "ITEM"}`;
          sku = base.slice(0, 36);
          let suffix = 2;
          while (usedSkus.has(sku)) {
            sku = `${base.slice(0, 32)}-${suffix}`;
            suffix += 1;
          }
          usedSkus.add(sku);
        }
        const isActive = row.is_active === null || row.is_active === void 0 ? true : row.is_active !== 0;
        const threshold = row.low_stock_threshold !== null && row.low_stock_threshold !== void 0 ? row.low_stock_threshold : 10;
        const updatedAt = row.updated_at && row.updated_at.trim() ? row.updated_at.trim() : parsed.updatedAt || nowIso;
        const nextProduct = {
          ...parsed,
          sku,
          isActive,
          lowStockThreshold: threshold,
          stockQuantity: row.stock,
          inStock: row.stock > 0,
          updatedAt
        };
        updateStmt.run(sku, isActive ? 1 : 0, threshold, updatedAt, JSON.stringify(nextProduct), row.id);
      }
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
})();
database.exec("CREATE UNIQUE INDEX IF NOT EXISTS products_sku_unique ON products(sku COLLATE NOCASE) WHERE sku IS NOT NULL AND sku <> ''");
database.exec(`
  CREATE TABLE IF NOT EXISTS coupon_usages (
    id TEXT PRIMARY KEY,
    coupon_code TEXT NOT NULL COLLATE NOCASE,
    order_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    customer_name TEXT NOT NULL DEFAULT '',
    customer_email TEXT NOT NULL DEFAULT '',
    discount_amount REAL NOT NULL DEFAULT 0,
    order_total REAL NOT NULL DEFAULT 0,
    used_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_coupon_usages_code ON coupon_usages(coupon_code COLLATE NOCASE);
  CREATE INDEX IF NOT EXISTS idx_coupon_usages_user ON coupon_usages(user_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_coupon_usages_order_code ON coupon_usages(order_id, coupon_code COLLATE NOCASE);
`);
database.exec(`
  CREATE TABLE IF NOT EXISTS return_requests (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    status TEXT NOT NULL,
    reason TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    admin_notes TEXT NOT NULL DEFAULT '',
    return_window_days INTEGER NOT NULL DEFAULT 7,
    delivered_at TEXT,
    eligible_until TEXT,
    estimated_refund_amount REAL NOT NULL DEFAULT 0,
    refunded_amount REAL NOT NULL DEFAULT 0,
    timeline_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    approved_at TEXT,
    rejected_at TEXT,
    received_at TEXT,
    inspected_at TEXT,
    refunded_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_return_requests_order ON return_requests(order_id);
  CREATE INDEX IF NOT EXISTS idx_return_requests_user ON return_requests(user_id);
  CREATE INDEX IF NOT EXISTS idx_return_requests_status ON return_requests(status);

  CREATE TABLE IF NOT EXISTS return_items (
    id TEXT PRIMARY KEY,
    return_id TEXT NOT NULL REFERENCES return_requests(id) ON DELETE CASCADE,
    order_id TEXT NOT NULL REFERENCES orders(id),
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    sku TEXT NOT NULL DEFAULT '',
    unit_price REAL NOT NULL DEFAULT 0,
    ordered_quantity INTEGER NOT NULL,
    requested_quantity INTEGER NOT NULL,
    received_quantity INTEGER NOT NULL DEFAULT 0,
    restockable_quantity INTEGER NOT NULL DEFAULT 0,
    damaged_quantity INTEGER NOT NULL DEFAULT 0,
    inspection_status TEXT NOT NULL DEFAULT 'pending_inspection',
    restocked INTEGER NOT NULL DEFAULT 0,
    restocked_at TEXT,
    inspected_by TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_return_items_return ON return_items(return_id);
  CREATE INDEX IF NOT EXISTS idx_return_items_order ON return_items(order_id);

  CREATE TABLE IF NOT EXISTS refund_records (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    return_id TEXT REFERENCES return_requests(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    method TEXT NOT NULL,
    status TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    payment_id TEXT NOT NULL DEFAULT '',
    gateway_refund_id TEXT NOT NULL DEFAULT '',
    gateway_status TEXT NOT NULL DEFAULT '',
    reference_id TEXT NOT NULL DEFAULT '',
    idempotency_key TEXT NOT NULL UNIQUE,
    notes TEXT NOT NULL DEFAULT '',
    processed_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_refund_records_order ON refund_records(order_id);
  CREATE INDEX IF NOT EXISTS idx_refund_records_return ON refund_records(return_id);
  CREATE INDEX IF NOT EXISTS idx_refund_records_status ON refund_records(status);

  CREATE TABLE IF NOT EXISTS shipment_history (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    shipment_status TEXT NOT NULL,
    courier_name TEXT NOT NULL DEFAULT '',
    tracking_number TEXT NOT NULL DEFAULT '',
    dispatch_date TEXT NOT NULL DEFAULT '',
    estimated_delivery_date TEXT NOT NULL DEFAULT '',
    actual_delivery_date TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_shipment_history_order ON shipment_history(order_id, created_at DESC);
`);
database.exec(`
  CREATE TABLE IF NOT EXISTS cms_settings (
    id TEXT PRIMARY KEY,
    content_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS home_banners (
    id TEXT PRIMARY KEY,
    position INTEGER NOT NULL DEFAULT 0,
    data_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_home_banners_position ON home_banners(position);
  CREATE TABLE IF NOT EXISTS contact_inquiries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_contact_inquiries_created ON contact_inquiries(created_at DESC);
  CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL UNIQUE,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    alt_text TEXT NOT NULL DEFAULT '',
    content BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_media_assets_created ON media_assets(created_at DESC);
`);
var userColumns = database.prepare("PRAGMA table_info(users)").all();
if (!userColumns.some((column) => column.name === "is_active")) {
  database.exec("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1");
}
if (!userColumns.some((column) => column.name === "updated_at")) {
  database.exec("ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
}
if (!userColumns.some((column) => column.name === "staff_role")) {
  database.exec("ALTER TABLE users ADD COLUMN staff_role TEXT");
}
if (!userColumns.some((column) => column.name === "permissions_json")) {
  database.exec("ALTER TABLE users ADD COLUMN permissions_json TEXT NOT NULL DEFAULT '[]'");
}
if (!userColumns.some((column) => column.name === "last_login_at")) {
  database.exec("ALTER TABLE users ADD COLUMN last_login_at TEXT");
}
database.prepare("UPDATE users SET updated_at = COALESCE(NULLIF(created_at, ''), ?) WHERE updated_at = ''").run((/* @__PURE__ */ new Date()).toISOString());
var couponColumns = database.prepare("PRAGMA table_info(coupons)").all();
if (!couponColumns.some((column) => column.name === "is_active")) {
  database.exec("ALTER TABLE coupons ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1");
}
if (!couponColumns.some((column) => column.name === "starts_at")) {
  database.exec("ALTER TABLE coupons ADD COLUMN starts_at TEXT");
}
if (!couponColumns.some((column) => column.name === "expires_at")) {
  database.exec("ALTER TABLE coupons ADD COLUMN expires_at TEXT");
}
if (!couponColumns.some((column) => column.name === "usage_limit")) {
  database.exec("ALTER TABLE coupons ADD COLUMN usage_limit INTEGER");
}
if (!couponColumns.some((column) => column.name === "per_user_limit")) {
  database.exec("ALTER TABLE coupons ADD COLUMN per_user_limit INTEGER");
}
if (!couponColumns.some((column) => column.name === "used_count")) {
  database.exec("ALTER TABLE coupons ADD COLUMN used_count INTEGER NOT NULL DEFAULT 0");
}
if (!couponColumns.some((column) => column.name === "created_at")) {
  database.exec("ALTER TABLE coupons ADD COLUMN created_at TEXT NOT NULL DEFAULT ''");
}
if (!couponColumns.some((column) => column.name === "updated_at")) {
  database.exec("ALTER TABLE coupons ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
}
var initialCouponCount = database.prepare("SELECT COUNT(*) AS count FROM coupons").get();
if (initialCouponCount.count === 0) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const insertCoupon = database.prepare(`
    INSERT INTO coupons (code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const coupon of INITIAL_COUPONS) {
    const enriched = {
      ...coupon,
      isActive: true,
      startsAt: null,
      expiresAt: null,
      usageLimit: null,
      perUserLimit: null,
      applicableCategories: [],
      usedCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    insertCoupon.run(coupon.code, JSON.stringify(enriched), 1, null, null, null, null, 0, nowIso, nowIso);
  }
} else {
  const existingCouponRows = database.prepare(
    "SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at FROM coupons"
  ).all();
  const needsCouponBackfill = existingCouponRows.some((r) => !r.created_at || !r.updated_at);
  if (needsCouponBackfill) {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const upd = database.prepare(
      "UPDATE coupons SET is_active = ?, created_at = ?, updated_at = ?, data_json = ? WHERE code = ?"
    );
    for (const r of existingCouponRows) {
      const parsed = JSON.parse(r.data_json);
      const isActive = r.is_active === null || r.is_active === void 0 ? parsed.isActive !== false : r.is_active !== 0;
      const createdAt = r.created_at || parsed.createdAt || nowIso;
      const updatedAt = r.updated_at || parsed.updatedAt || nowIso;
      const nextPayload = {
        ...parsed,
        code: r.code.toUpperCase(),
        isActive,
        startsAt: r.starts_at ?? parsed.startsAt ?? null,
        expiresAt: r.expires_at ?? parsed.expiresAt ?? null,
        usageLimit: r.usage_limit ?? parsed.usageLimit ?? null,
        perUserLimit: r.per_user_limit ?? parsed.perUserLimit ?? null,
        applicableCategories: Array.isArray(parsed.applicableCategories) ? parsed.applicableCategories : [],
        usedCount: Number(r.used_count ?? parsed.usedCount ?? 0),
        createdAt,
        updatedAt
      };
      upd.run(isActive ? 1 : 0, createdAt, updatedAt, JSON.stringify(nextPayload), r.code);
    }
  }
}
var existingCategories = database.prepare("SELECT DISTINCT category FROM products").all();
var insertCategory = database.prepare(
  "INSERT OR IGNORE INTO categories (id, label, description, image) VALUES (?, ?, ?, ?)"
);
for (const { category } of existingCategories) {
  insertCategory.run(category, "", "", "");
}
var configuredAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
if (configuredAdminEmail) {
  database.prepare("UPDATE users SET role = 'admin' WHERE email = ? COLLATE NOCASE").run(configuredAdminEmail);
}
database.prepare("UPDATE users SET staff_role='super_admin' WHERE role='admin' AND staff_role IS NULL").run();
database.exec(`
  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_entity TEXT NOT NULL,
    target_id TEXT NOT NULL DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    ip_address TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON audit_logs(created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id
  ON audit_logs(actor_id);

  CREATE TABLE IF NOT EXISTS admin_notifications (
    id TEXT PRIMARY KEY,
    event_key TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    severity TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    target_tab TEXT NOT NULL,
    entity_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS admin_notification_reads (
    notification_id TEXT NOT NULL REFERENCES admin_notifications(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (notification_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_admin_notifications_created ON admin_notifications(created_at DESC);
  CREATE TABLE IF NOT EXISTS loyalty_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    delta INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reason TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    actor_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_user ON loyalty_ledger(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS insight_snapshots (
    id TEXT PRIMARY KEY,
    granularity TEXT NOT NULL CHECK(granularity IN ('weekly','monthly')),
    metrics_json TEXT NOT NULL,
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_insight_snapshots_created ON insight_snapshots(created_at DESC);
  CREATE TABLE IF NOT EXISTS admin_notification_preferences (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    preferences_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS cms_publication_history (
    id TEXT PRIMARY KEY,
    content_key TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('draft','publish')),
    snapshot_json TEXT NOT NULL,
    actor_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_cms_publication_history_key ON cms_publication_history(content_key, created_at DESC);
`);
app.use(express.json({ limit: "1mb" }));
var fail = (status, message, expose = false) => {
  const error = new Error(message);
  error.status = status;
  error.expose = expose;
  throw error;
};
var getRazorpayCredentials = () => {
  const keyId = configuredKeyId;
  const keySecret = configuredKeySecret;
  if (!keyId && !keySecret) {
    return { credentials: null, error: "Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the project .env file using Razorpay Test Mode credentials." };
  }
  if (!keyId) {
    return { credentials: null, error: "RAZORPAY_KEY_ID is missing from the project .env file." };
  }
  if (!keySecret) {
    return { credentials: null, error: "RAZORPAY_KEY_SECRET is missing from the project .env file." };
  }
  if (!/^rzp_test_[A-Za-z0-9]+$/.test(keyId)) {
    return { credentials: null, error: "RAZORPAY_KEY_ID must be a valid Razorpay Test Mode key beginning with rzp_test_." };
  }
  return { credentials: { keyId, keySecret }, error: null };
};
var razorpayRequest = async (path, method, body) => {
  const { credentials, error } = getRazorpayCredentials();
  if (!credentials) return fail(503, error || "Razorpay Test Mode credentials are not configured.");
  const redactCredentials = (value) => value.replaceAll(credentials.keyId, "[redacted]").replaceAll(credentials.keySecret, "[redacted]");
  let response;
  try {
    response = await fetch(`https://api.razorpay.com/v1${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${credentials.keyId}:${credentials.keySecret}`).toString("base64")}`,
        ...body ? { "Content-Type": "application/json" } : {}
      },
      ...body ? { body: JSON.stringify(body) } : {}
    });
  } catch (requestError) {
    const detail = requestError instanceof Error ? requestError.message : String(requestError);
    const safeDetail = redactCredentials(detail);
    console.error("[razorpay] API request could not be completed", {
      method,
      path,
      keyIdPresent: true,
      keySecretPresent: true,
      error: safeDetail
    });
    return fail(502, `Could not connect to Razorpay: ${safeDetail}`, true);
  }
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      console.error("[razorpay] API returned a non-JSON error response", {
        status: response.status,
        method,
        path,
        keyIdPresent: true,
        keySecretPresent: true
      });
      return fail(502, `Razorpay returned HTTP ${response.status} with a non-JSON error response.`, true);
    }
    return fail(502, "Razorpay returned an unreadable success response.", true);
  }
  if (!response.ok) {
    const gatewayError = payload.error && typeof payload.error === "object" ? payload.error : {};
    const details = ["code", "description", "source", "step", "reason", "field"].flatMap((key) => typeof gatewayError[key] === "string" ? [`${key}: ${gatewayError[key]}`] : []).join("; ");
    const safeDetails = redactCredentials(details || "Razorpay did not provide an error description.");
    console.error("[razorpay] API request failed", {
      status: response.status,
      method,
      path,
      keyIdPresent: true,
      keySecretPresent: true,
      error: safeDetails
    });
    const credentialHint = response.status === 401 || response.status === 403 ? " Check that the Test Mode key ID and secret are a matching pair." : "";
    fail(502, `Razorpay API error (HTTP ${response.status}): ${safeDetails}.${credentialHint}`, true);
  }
  return payload;
};
var sqliteTimestampToIso = (ts) => {
  if (!ts) return void 0;
  const trimmed = ts.trim();
  if (!trimmed) return void 0;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed.replace(" ", "T")}Z`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? void 0 : parsed.toISOString();
};
var hydrateCouponRow = (row) => {
  const parsed = JSON.parse(row.data_json);
  const isActive = row.is_active !== null && row.is_active !== void 0 ? row.is_active !== 0 : parsed.isActive !== false;
  return {
    ...parsed,
    code: row.code.toUpperCase(),
    isActive,
    startsAt: row.starts_at ?? parsed.startsAt ?? null,
    expiresAt: row.expires_at ?? parsed.expiresAt ?? null,
    usageLimit: row.usage_limit ?? parsed.usageLimit ?? null,
    perUserLimit: row.per_user_limit ?? parsed.perUserLimit ?? null,
    applicableCategories: Array.isArray(parsed.applicableCategories) ? parsed.applicableCategories : [],
    usedCount: Number(row.used_count ?? parsed.usedCount ?? 0),
    createdAt: sqliteTimestampToIso(row.created_at) || parsed.createdAt,
    updatedAt: sqliteTimestampToIso(row.updated_at) || parsed.updatedAt
  };
};
var isCouponCurrentlyOfferValid = (coupon, nowMs = Date.now()) => {
  if (coupon.isActive === false) return false;
  if (coupon.startsAt) {
    const startMs = Date.parse(coupon.startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (coupon.expiresAt) {
    const endMs = Date.parse(coupon.expiresAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  if (coupon.usageLimit !== null && coupon.usageLimit !== void 0 && (coupon.usedCount ?? 0) >= coupon.usageLimit) {
    return false;
  }
  return true;
};
var evaluateCouponForCart = (rawCode, cartLines, userId, nowMs = Date.now()) => {
  const code = rawCode.trim().toUpperCase();
  const row = database.prepare(`
    SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
    FROM coupons WHERE code = ? COLLATE NOCASE
  `).get(code);
  if (!row) return fail(400, "This coupon code is not valid");
  const coupon = hydrateCouponRow(row);
  if (coupon.isActive === false) fail(400, "This coupon is currently inactive");
  if (coupon.startsAt) {
    const startsMs = Date.parse(coupon.startsAt);
    if (!Number.isNaN(startsMs) && nowMs < startsMs) {
      fail(400, "This coupon is not active yet");
    }
  }
  if (coupon.expiresAt) {
    const expiresMs = Date.parse(coupon.expiresAt);
    if (!Number.isNaN(expiresMs) && nowMs > expiresMs) {
      fail(400, "This coupon has expired");
    }
  }
  if (coupon.usageLimit !== null && coupon.usageLimit !== void 0 && (coupon.usedCount ?? 0) >= coupon.usageLimit) {
    fail(409, "This coupon has reached its maximum redemption limit");
  }
  if (userId && coupon.perUserLimit !== null && coupon.perUserLimit !== void 0) {
    const usedByUser = database.prepare(
      "SELECT COUNT(*) AS count FROM coupon_usages WHERE coupon_code = ? COLLATE NOCASE AND user_id = ?"
    ).get(coupon.code, userId);
    if (Number(usedByUser.count) >= coupon.perUserLimit) {
      fail(409, `You have already reached the per-customer usage limit (${coupon.perUserLimit}) for this coupon`);
    }
  }
  const allowedCats = coupon.applicableCategories || [];
  const eligibleLines = allowedCats.length > 0 ? cartLines.filter((line) => allowedCats.includes(line.category)) : cartLines;
  if (allowedCats.length > 0 && eligibleLines.length === 0) {
    fail(400, `This coupon applies only to selected categories (${allowedCats.join(", ")})`);
  }
  const eligibleSubtotal = eligibleLines.reduce((sum, line) => sum + line.lineTotal, 0);
  if (eligibleSubtotal < coupon.minOrderValue) {
    fail(400, `This coupon requires a minimum order of \u20B9${coupon.minOrderValue}`);
  }
  const rawDiscount = coupon.discountType === "percentage" ? Math.min(eligibleSubtotal * coupon.discountValue / 100, coupon.maxDiscount ?? Number.POSITIVE_INFINITY) : coupon.discountValue;
  const couponDiscount = Math.round(Math.min(rawDiscount, eligibleSubtotal) * 100) / 100;
  return { coupon, couponDiscount, eligibleSubtotal };
};
var calculateCheckoutAmountPaise = (userId, checkout) => {
  const rows = database.prepare(`
    SELECT c.quantity, p.data_json, p.stock, COALESCE(p.is_active, 1) AS is_active
    FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?
  `).all(userId);
  if (rows.length === 0) fail(400, "Your cart is empty");
  if (rows.some((row) => row.is_active === 0)) fail(409, "An item in your bag is no longer available");
  if (rows.some((row) => row.quantity > row.stock)) fail(409, "A cart item no longer has enough stock");
  const cartLines = rows.map((row) => {
    const prod = JSON.parse(row.data_json);
    return { category: prod.category, lineTotal: prod.discountPrice * row.quantity };
  });
  const subtotal = cartLines.reduce((sum, line) => sum + line.lineTotal, 0);
  const couponCode = typeof checkout.couponCode === "string" ? checkout.couponCode.trim().toUpperCase() : "";
  const couponDiscount = couponCode ? evaluateCouponForCart(couponCode, cartLines, userId).couponDiscount : 0;
  const deliveryFee = checkout.deliverySpeed === "express" ? 149 : subtotal > 999 ? 0 : 99;
  const giftWrapFee = checkout.giftWrap === true ? 99 : 0;
  return Math.round(Math.max(0, subtotal - couponDiscount + deliveryFee + giftWrapFee) * 100);
};
var hashToken = (token) => createHash("sha256").update(token).digest("hex");
var passwordHash = async (password, salt = randomBytes(16).toString("hex")) => {
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${derived.toString("hex")}`;
};
var verifyPassword = async (password, stored) => {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = await scrypt(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};
var publicUser = (row) => ({
  id: String(row.id),
  name: String(row.name),
  email: String(row.email).endsWith("@phone.vyora.invalid") ? "" : String(row.email),
  phone: String(row.phone || ""),
  role: row.role === "admin" ? "admin" : "customer",
  staffRole: row.role === "admin" ? String(row.staff_role || "super_admin") : null,
  permissions: (() => {
    try {
      const value = JSON.parse(String(row.permissions_json || "[]"));
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  })(),
  clubTier: row.club_tier === "Platinum" || row.club_tier === "Gold" ? row.club_tier : "Silver",
  clubPoints: Number(row.club_points || 0),
  addresses: JSON.parse(String(row.addresses_json || "[]")),
  isActive: row.is_active === null || row.is_active === void 0 ? true : Number(row.is_active) !== 0,
  createdAt: sqliteTimestampToIso(String(row.created_at || "")),
  updatedAt: sqliteTimestampToIso(String(row.updated_at || "")),
  lastLoginAt: sqliteTimestampToIso(String(row.last_login_at || "")) || void 0
});
var userById = (id) => database.prepare("SELECT * FROM users WHERE id = ?").get(id);
var getSessionToken = (req) => {
  const authorization = req.get("authorization") || "";
  if (/^Bearer\s+/i.test(authorization)) return authorization.replace(/^Bearer\s+/i, "").trim();
  const rawCookie = req.headers.cookie || "";
  return rawCookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${sessionCookie}=`))?.slice(sessionCookie.length + 1) || "";
};
var getSessionUser = (req) => {
  const token = getSessionToken(req);
  if (!token) return null;
  const session = database.prepare("SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?").get(hashToken(token), Date.now());
  if (!session) return null;
  const row = userById(session.user_id);
  if (!row || Number(row.is_active ?? 1) === 0) {
    database.prepare("DELETE FROM sessions WHERE user_id = ?").run(session.user_id);
    return null;
  }
  return publicUser(row);
};
var requireAuth = (req, _res, next) => {
  const user = getSessionUser(req);
  if (!user) return next(Object.assign(new Error("Please sign in to continue"), { status: 401 }));
  req.user = user;
  next();
};
var requireAdmin = (req, res, next) => {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ error: "Administrator access is required" });
  }
  next();
};
var authenticate = (handler) => [requireAuth, (req, res, next) => {
  try {
    Promise.resolve(handler(req, res)).catch(next);
  } catch (error) {
    next(error);
  }
}];
var allStaffPermissions = [
  "view_overview",
  "manage_products",
  "manage_inventory",
  "manage_categories",
  "manage_orders",
  "manage_shipping",
  "manage_returns",
  "manage_refunds",
  "manage_customers",
  "manage_coupons",
  "view_reports",
  "manage_notifications",
  "manage_staff",
  "view_audit_logs",
  "view_advanced_analytics",
  "manage_reviews",
  "manage_banners",
  "manage_seo",
  "manage_campaigns",
  "manage_cms",
  "manage_media",
  "manage_contact",
  "manage_settings"
];
var rolePermissionDefaults = {
  super_admin: allStaffPermissions,
  admin: allStaffPermissions.filter((permission) => permission !== "manage_staff" && permission !== "manage_settings"),
  order_manager: ["view_overview", "manage_orders", "manage_shipping", "manage_returns", "manage_refunds", "manage_customers", "manage_contact", "manage_notifications"],
  inventory_manager: ["view_overview", "manage_products", "manage_inventory", "manage_returns", "view_reports", "manage_notifications"],
  customer_support: ["view_overview", "manage_orders", "manage_customers", "manage_returns", "manage_contact", "manage_notifications"],
  content_manager: ["view_overview", "manage_cms", "manage_banners", "manage_media", "manage_seo", "view_reports"],
  analyst: ["view_overview", "view_reports", "view_advanced_analytics"]
};
var staffRoleSet = new Set(Object.keys(rolePermissionDefaults));
var effectiveStaffPermissions = (user) => {
  if (user.role !== "admin") return [];
  const role = user.staffRole && staffRoleSet.has(user.staffRole) ? user.staffRole : "super_admin";
  const cap = rolePermissionDefaults[role];
  if (!user.permissions?.length) return role === "super_admin" ? cap : [];
  return cap.filter((permission) => user.permissions.includes(permission));
};
var assertStaffPermission = (req, permission) => {
  if (!req.user || !effectiveStaffPermissions(req.user).includes(permission)) fail(403, "Your staff role does not allow this action");
};
var requestPermission = (path) => {
  const route = path.replace(/^\/api\/admin/, "") || "/";
  if (route.startsWith("/staff")) return "manage_staff";
  if (route.startsWith("/audit-logs")) return "view_audit_logs";
  if (route.startsWith("/notifications")) return "manage_notifications";
  if (route.startsWith("/notification-preferences")) return "manage_notifications";
  if (route.startsWith("/loyalty")) return "manage_customers";
  if (route.startsWith("/insights")) return "view_advanced_analytics";
  if (route.startsWith("/campaign-performance")) return "manage_campaigns";
  if (route.startsWith("/search")) return "view_overview";
  if (route.startsWith("/analytics")) return "view_reports";
  if (route.startsWith("/content/home-banners")) return "manage_banners";
  if (route.startsWith("/media")) return "manage_media";
  if (route.startsWith("/content")) return "manage_cms";
  if (route.startsWith("/settings")) return "manage_settings";
  if (route.startsWith("/contact-inquiries")) return "manage_contact";
  if (route.startsWith("/products")) return "manage_products";
  if (route.startsWith("/inventory")) return "manage_inventory";
  if (route.startsWith("/categories")) return "manage_categories";
  if (route.startsWith("/orders")) return "manage_orders";
  if (route.startsWith("/shipments")) return "manage_shipping";
  if (route.startsWith("/returns")) return "manage_returns";
  if (route.startsWith("/refunds")) return "manage_refunds";
  if (route.startsWith("/customers")) return "manage_customers";
  if (route.startsWith("/coupons")) return "manage_coupons";
  if (route.startsWith("/overview")) return "view_overview";
  if (route.startsWith("/summary")) return "view_overview";
  return null;
};
app.use("/api/admin", requireAuth, (req, res, next) => {
  const permission = requestPermission(req.originalUrl.split("?")[0]);
  if (!permission || !effectiveStaffPermissions(req.user).includes(permission)) {
    return res.status(403).json({ error: "Your staff role does not allow this action." });
  }
  next();
});
var recordAdminActivity = (req, action, targetEntity, targetId = "", metadata = {}) => {
  const actor = req.user;
  if (!actor || actor.role !== "admin") return;
  database.prepare(`
    INSERT INTO audit_logs (
      id, actor_id, actor_name, actor_role,
      action, target_entity, target_id, metadata_json, ip_address
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    randomUUID(),
    actor.id,
    actor.name || "Administrator",
    actor.staffRole || actor.role,
    action,
    targetEntity,
    targetId,
    JSON.stringify(metadata),
    req.ip || ""
  );
};
var defaultStoreCmsContent = {
  about: { eyebrow: "", title: "", description: "", promiseTitle: "", promiseDescription: "" },
  contact: { eyebrow: "", title: "", description: "", email: "", hours: "", location: "", conciergeTitle: "", conciergeDescription: "" },
  faq: { eyebrow: "", title: "", description: "", items: [] },
  policies: {
    shipping: { title: "", summary: "", body: "" },
    returns: { title: "", summary: "", body: "" },
    privacy: { title: "", summary: "", body: "" },
    terms: { title: "", summary: "", body: "" }
  },
  footer: { description: "", email: "", newsletterTitle: "", newsletterDescription: "" },
  seo: { title: "VYORA | Curated Indian Luxury", description: "", keywords: "", ogTitle: "", ogDescription: "" },
  storySections: []
};
var MEDIA_UPLOAD_LIMIT = 10 * 1024 * 1024;
var mediaFormats = {
  jpg: { mime: "image/jpeg", extension: "jpg" },
  jpeg: { mime: "image/jpeg", extension: "jpg" },
  png: { mime: "image/png", extension: "png" },
  webp: { mime: "image/webp", extension: "webp" },
  avif: { mime: "image/avif", extension: "avif" }
};
var imageDimensions = (content, mimeType) => {
  if (mimeType === "image/png" && content.length >= 24 && content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { width: content.readUInt32BE(16), height: content.readUInt32BE(20) };
  }
  if (mimeType === "image/jpeg" && content.length >= 4 && content[0] === 255 && content[1] === 216) {
    let offset = 2;
    while (offset + 4 < content.length) {
      if (content[offset] !== 255) {
        offset += 1;
        continue;
      }
      const marker = content[offset + 1];
      const length = content.readUInt16BE(offset + 2);
      if (length < 2 || offset + 2 + length > content.length) break;
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
        return { width: content.readUInt16BE(offset + 7), height: content.readUInt16BE(offset + 5) };
      }
      offset += 2 + length;
    }
  }
  if (mimeType === "image/webp" && content.length >= 30 && content.toString("ascii", 0, 4) === "RIFF" && content.toString("ascii", 8, 12) === "WEBP") {
    const chunk = content.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { width: 1 + content.readUIntLE(24, 3), height: 1 + content.readUIntLE(27, 3) };
    if (chunk === "VP8L" && content[20] === 47) {
      const bits = content.readUInt32LE(21);
      return { width: (bits & 16383) + 1, height: (bits >> 14 & 16383) + 1 };
    }
    if (chunk === "VP8 " && content.length >= 30 && content[23] === 157 && content[24] === 1 && content[25] === 42) {
      return { width: content.readUInt16LE(26) & 16383, height: content.readUInt16LE(28) & 16383 };
    }
  }
  if (mimeType === "image/avif" && content.length >= 16 && content.toString("ascii", 4, 8) === "ftyp") {
    const brands = content.toString("ascii", 8, Math.min(content.length, 64));
    if (!brands.includes("avif") && !brands.includes("avis")) return null;
    const marker = content.indexOf("ispe", 0, "ascii");
    if (marker >= 0 && marker + 16 <= content.length) return { width: content.readUInt32BE(marker + 8), height: content.readUInt32BE(marker + 12) };
  }
  return null;
};
var validateMediaBytes = (raw, mimeHeader, originalName) => {
  if (!Buffer.isBuffer(raw) || !raw.length) fail(400, "Choose an image file to upload");
  const content = raw;
  if (content.length > MEDIA_UPLOAD_LIMIT) fail(413, "Images must be 10 MB or smaller");
  const extension = originalName.split(".").pop()?.toLowerCase() || "";
  const format = mediaFormats[extension];
  if (!Object.prototype.hasOwnProperty.call(mediaFormats, extension) || mimeHeader.toLowerCase() !== format.mime) fail(415, "Use a JPG, PNG, WebP, or AVIF image with a matching file extension");
  const dimensions = imageDimensions(content, format.mime) ?? fail(415, "The image file is invalid or its dimensions are unsupported");
  if (dimensions.width < 1 || dimensions.height < 1 || dimensions.width > 5e4 || dimensions.height > 5e4 || dimensions.width * dimensions.height > 1e8) fail(415, "The image dimensions are unsupported");
  return { content, ...format, ...dimensions };
};
var cleanUploadedName = (value) => {
  const basename = value.replaceAll("\\", "/").split("/").pop() || "image";
  return basename.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180) || "image";
};
var sqliteBlob = (content) => {
  const bytes = new Uint8Array(new ArrayBuffer(content.length));
  bytes.set(content);
  return bytes;
};
var mediaAssetUrl = (id) => `/api/media/${encodeURIComponent(id)}`;
var mediaReferences = (id) => {
  const locations = [];
  const target = mediaAssetUrl(id);
  const visit = (value, location) => {
    if (typeof value === "string") {
      if (value === target || value.endsWith(target)) locations.push(location);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${location} ${index + 1}`));
      return;
    }
    if (!value || typeof value !== "object") return;
    const record = value;
    const label = ["title", "name", "heading"].map((key) => record[key]).find((item) => typeof item === "string" && item.trim());
    const childLocation = label ? `${location}: ${label}` : location;
    for (const [key, child] of Object.entries(record)) {
      if (key === "image" || key === "images" || key === "primaryImage") visit(child, childLocation);
      else if (child && typeof child === "object") visit(child, childLocation);
    }
  };
  const inspect = (json, label) => {
    if (!json) return;
    try {
      visit(JSON.parse(json), label);
    } catch {
    }
  };
  for (const row of database.prepare("SELECT data_json FROM home_banners").all()) inspect(row.data_json, "Homepage banner");
  for (const row of database.prepare("SELECT data_json FROM products").all()) inspect(row.data_json, "Product");
  for (const row of database.prepare("SELECT image FROM categories WHERE image <> ?").all("")) if (row.image === target || row.image.endsWith(target)) locations.push("Category image");
  for (const row of readCmsContentRows()) inspect(row.content_json, row.id === "brand_story" ? "Brand story" : "Store content");
  return [...new Set(locations)];
};
var mediaSummary = (row) => ({
  id: row.id,
  filename: row.filename,
  originalName: row.original_name,
  mimeType: row.mime_type,
  sizeBytes: row.size_bytes,
  width: row.width,
  height: row.height,
  altText: row.alt_text,
  url: mediaAssetUrl(row.id),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  usage: mediaReferences(row.id)
});
var mediaUpload = express.raw({ type: "image/*", limit: MEDIA_UPLOAD_LIMIT });
var authenticatedMediaHandler = (handler) => authenticate(handler)[1];
var uploadNameFromRequest = (req) => {
  try {
    return cleanUploadedName(decodeURIComponent(String(req.headers["x-upload-filename"] || "image")));
  } catch {
    return fail(400, "The uploaded filename is invalid");
  }
};
app.get("/api/media/:id", (req, res) => {
  const row = database.prepare("SELECT mime_type, content FROM media_assets WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "Image not found" });
  res.setHeader("Content-Type", row.mime_type);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=300, must-revalidate");
  return res.status(200).send(Buffer.from(row.content));
});
app.get("/api/admin/media", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const rows = database.prepare("SELECT id, filename, original_name, mime_type, size_bytes, width, height, alt_text, created_at, updated_at FROM media_assets ORDER BY created_at DESC, id DESC").all();
  res.json({ assets: rows.map(mediaSummary) });
}));
app.post("/api/admin/media", requireAuth, requireAdmin, mediaUpload, authenticatedMediaHandler((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const originalName = uploadNameFromRequest(req);
  const validated = validateMediaBytes(req.body, String(req.headers["content-type"] || "").split(";")[0], originalName);
  const id = randomUUID();
  const filename = `${id}.${validated.extension}`;
  database.prepare("INSERT INTO media_assets (id, filename, original_name, mime_type, size_bytes, width, height, content) VALUES ($id, $filename, $originalName, $mime, $size, $width, $height, $content)").run({ $id: id, $filename: filename, $originalName: originalName, $mime: validated.mime, $size: validated.content.length, $width: validated.width, $height: validated.height, $content: sqliteBlob(validated.content) });
  recordAdminActivity(req, "upload", "media_asset", id, { filename, sizeBytes: validated.content.length });
  const row = database.prepare("SELECT id, filename, original_name, mime_type, size_bytes, width, height, alt_text, created_at, updated_at FROM media_assets WHERE id = ?").get(id);
  res.status(201).json({ asset: mediaSummary(row) });
}));
app.patch("/api/admin/media/:id", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const altText = req.body?.altText;
  if (typeof altText !== "string" || altText.length > 500) fail(400, "Alt text must be 500 characters or fewer");
  const result = database.prepare("UPDATE media_assets SET alt_text = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(altText.trim(), req.params.id);
  if (!result.changes) fail(404, "Image not found");
  recordAdminActivity(req, "update", "media_asset", req.params.id, { field: "alt_text" });
  const row = database.prepare("SELECT id, filename, original_name, mime_type, size_bytes, width, height, alt_text, created_at, updated_at FROM media_assets WHERE id = ?").get(req.params.id);
  res.json({ asset: mediaSummary(row) });
}));
app.put("/api/admin/media/:id/replace", requireAuth, requireAdmin, mediaUpload, authenticatedMediaHandler((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const originalName = uploadNameFromRequest(req);
  const validated = validateMediaBytes(req.body, String(req.headers["content-type"] || "").split(";")[0], originalName);
  const replacementFilename = `${req.params.id}.${validated.extension}`;
  const result = database.prepare("UPDATE media_assets SET filename = $filename, original_name = $originalName, mime_type = $mime, size_bytes = $size, width = $width, height = $height, content = $content, updated_at = CURRENT_TIMESTAMP WHERE id = $id").run({ $filename: replacementFilename, $originalName: originalName, $mime: validated.mime, $size: validated.content.length, $width: validated.width, $height: validated.height, $content: sqliteBlob(validated.content), $id: req.params.id });
  if (!result.changes) fail(404, "Image not found");
  recordAdminActivity(req, "replace", "media_asset", req.params.id, { filename: replacementFilename, sizeBytes: validated.content.length });
  const row = database.prepare("SELECT id, filename, original_name, mime_type, size_bytes, width, height, alt_text, created_at, updated_at FROM media_assets WHERE id = ?").get(req.params.id);
  res.json({ asset: mediaSummary(row) });
}));
app.delete("/api/admin/media/:id", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const row = database.prepare("SELECT id FROM media_assets WHERE id = ?").get(req.params.id);
  if (!row) fail(404, "Image not found");
  const usage = mediaReferences(req.params.id);
  if (usage.length) return res.status(409).json({ error: "This image is still used by saved content. Replace or remove those image references before deleting it.", usage });
  database.prepare("DELETE FROM media_assets WHERE id = ?").run(req.params.id);
  recordAdminActivity(req, "delete", "media_asset", req.params.id);
  res.json({ success: true });
}));
var emptyBrandStory = {
  title: "",
  introduction: "",
  mission: "",
  vision: "",
  values: [],
  milestones: []
};
var cmsSettingsColumns = new Set(
  database.prepare("PRAGMA table_info(cms_settings)").all().map(({ name }) => name)
);
var usesLegacyCmsSettingsSchema = cmsSettingsColumns.has("key") && cmsSettingsColumns.has("data_json") && !cmsSettingsColumns.has("id");
var readCmsSettings = (id) => database.prepare(
  usesLegacyCmsSettingsSchema ? "SELECT data_json AS content_json FROM cms_settings WHERE key = ?" : "SELECT content_json FROM cms_settings WHERE id = ?"
).get(id);
var writeCmsSettings = (id, contentJson) => database.prepare(
  usesLegacyCmsSettingsSchema ? "INSERT INTO cms_settings (key, data_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET data_json = excluded.data_json" : "INSERT INTO cms_settings (id, content_json) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET content_json = excluded.content_json, updated_at = CURRENT_TIMESTAMP"
).run(id, contentJson);
var defaultAdminSettings = { lowStockThreshold: 10 };
var readAdminSettings = () => {
  const row = readCmsSettings("admin_settings");
  if (!row) return { ...defaultAdminSettings, updatedAt: null };
  try {
    const parsed = JSON.parse(row.content_json);
    const threshold = Number(parsed.lowStockThreshold);
    return {
      lowStockThreshold: Number.isInteger(threshold) && threshold >= 1 && threshold <= 500 ? threshold : defaultAdminSettings.lowStockThreshold,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null
    };
  } catch {
    return { ...defaultAdminSettings, updatedAt: null };
  }
};
var readCmsContentRows = () => database.prepare(
  usesLegacyCmsSettingsSchema ? "SELECT key AS id, data_json AS content_json FROM cms_settings WHERE key IN ('store_content','brand_story')" : "SELECT id, content_json FROM cms_settings WHERE id IN ('store_content','brand_story')"
).all();
var searchCmsSettings = (like) => database.prepare(
  usesLegacyCmsSettingsSchema ? "SELECT key FROM cms_settings WHERE key LIKE ? LIMIT 8" : "SELECT id AS key FROM cms_settings WHERE id LIKE ? LIMIT 8"
).all(like);
var readStoreCmsRecord = () => {
  const defaultRecord = { draft: defaultStoreCmsContent, published: defaultStoreCmsContent, updatedAt: null };
  const row = readCmsSettings("store_content");
  if (!row) return defaultRecord;
  try {
    const parsed = JSON.parse(row.content_json);
    if (parsed && typeof parsed === "object" && "draft" in parsed) {
      return {
        draft: parsed.draft || defaultStoreCmsContent,
        published: parsed.published || null,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null
      };
    }
    return { draft: parsed, published: parsed, updatedAt: null };
  } catch {
    return defaultRecord;
  }
};
var validBrandStory = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const story = value;
  const textFields = ["title", "introduction", "mission", "vision"];
  if (textFields.some((field) => typeof story[field] !== "string" || story[field].length > (field === "introduction" ? 4e3 : 500))) return false;
  if (!Array.isArray(story.values) || story.values.length > 20 || story.values.some((item) => typeof item !== "string" || item.length > 100)) return false;
  if (!Array.isArray(story.milestones) || story.milestones.length > 50) return false;
  return story.milestones.every((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const milestone = item;
    return typeof milestone.id === "string" && milestone.id.length <= 80 && typeof milestone.year === "string" && milestone.year.length <= 24 && typeof milestone.title === "string" && milestone.title.trim().length > 0 && milestone.title.length <= 160 && typeof milestone.description === "string" && milestone.description.length <= 1200 && typeof milestone.image === "string" && milestone.image.length <= 2e3 && (milestone.imageAlt === void 0 || typeof milestone.imageAlt === "string" && milestone.imageAlt.length <= 500);
  });
};
app.get("/api/content/home-banners", (_req, res) => {
  const rows = database.prepare("SELECT data_json FROM home_banners ORDER BY position ASC, rowid ASC").all();
  const now = Date.now();
  const banners = rows.map((row) => JSON.parse(row.data_json)).filter((banner) => {
    if (banner.active !== true) return false;
    const startsAt = typeof banner.startsAt === "string" ? Date.parse(banner.startsAt) : Number.NaN;
    const endsAt = typeof banner.endsAt === "string" ? Date.parse(banner.endsAt) : Number.NaN;
    return (!Number.isFinite(startsAt) || startsAt <= now) && (!Number.isFinite(endsAt) || endsAt >= now);
  });
  res.json({ banners });
});
app.get("/api/content/settings", (_req, res) => {
  const record = readStoreCmsRecord();
  res.json({ content: record.published || defaultStoreCmsContent });
});
app.get("/api/admin/content/settings", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  res.json(readStoreCmsRecord());
}));
app.put("/api/admin/content/home-banners", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const banners = req.body?.banners;
  const categories = /* @__PURE__ */ new Set(["all", ...database.prepare("SELECT id FROM categories").all().map((row) => row.id)]);
  if (!Array.isArray(banners) || banners.length > 12) fail(400, "Provide no more than 12 homepage banners");
  const bannerList = banners;
  const ids = /* @__PURE__ */ new Set();
  for (const raw of bannerList) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail(400, "Homepage banner details are invalid");
    const banner = raw;
    const id = typeof banner.id === "string" ? banner.id : "";
    if (!id.trim() || id.length > 100 || ids.has(id)) fail(400, "Each homepage banner needs a unique identifier");
    ids.add(id);
    const textLimits = { kicker: 100, edition: 100, title: 140, subtitle: 600, image: 2e3, ctaText: 80, secondaryCta: 80, ...banner.imageAlt === void 0 ? {} : { imageAlt: 500 } };
    for (const [field, maxLength] of Object.entries(textLimits)) {
      if (typeof banner[field] !== "string" || banner[field].length > maxLength) fail(400, `Homepage banner ${field} is invalid`);
    }
    for (const field of ["startsAt", "endsAt"]) {
      if (banner[field] !== void 0 && banner[field] !== "" && (typeof banner[field] !== "string" || banner[field].length > 40 || !Number.isFinite(Date.parse(banner[field])))) {
        fail(400, `Homepage banner ${field} must be a valid date and time`);
      }
    }
    if (typeof banner.startsAt === "string" && banner.startsAt && typeof banner.endsAt === "string" && banner.endsAt && Date.parse(banner.endsAt) <= Date.parse(banner.startsAt)) {
      fail(400, "Homepage banner end time must be after its start time");
    }
    if (!banner.title.trim() || !banner.image.trim() || !categories.has(String(banner.category)) || !categories.has(String(banner.secondaryCategory)) || typeof banner.active !== "boolean") {
      fail(400, "Homepage banner title, image, categories, or visibility are invalid");
    }
  }
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("DELETE FROM home_banners").run();
    const insert = database.prepare("INSERT INTO home_banners (id, position, data_json) VALUES (?, ?, ?)");
    bannerList.forEach((banner, index) => insert.run(String(banner.id), index, JSON.stringify(banner)));
    recordAdminActivity(req, "update", "home_banners", "", { count: bannerList.length });
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  res.json({ banners: bannerList });
}));
app.put("/api/admin/content/settings", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const content = req.body?.content;
  if (!content || typeof content !== "object" || Array.isArray(content)) fail(400, "CMS content must be a valid object");
  const sections = ["about", "contact", "faq", "policies", "footer", "seo"];
  if (sections.some((section) => !content[section] || typeof content[section] !== "object" || Array.isArray(content[section]))) fail(400, "One or more CMS sections are missing or invalid");
  const cms = content;
  const requireTextFields = (object, fields, maxLength) => {
    if (!object || typeof object !== "object" || Array.isArray(object)) return false;
    const value = object;
    return fields.every((field) => typeof value[field] === "string" && value[field].length <= maxLength);
  };
  if (!requireTextFields(cms.about, ["eyebrow", "title", "description", "promiseTitle", "promiseDescription"], 5e3) || !requireTextFields(cms.contact, ["eyebrow", "title", "description", "email", "hours", "location", "conciergeTitle", "conciergeDescription"], 2e3) || !requireTextFields(cms.faq, ["eyebrow", "title", "description"], 1e3) || !requireTextFields(cms.footer, ["description", "email", "newsletterTitle", "newsletterDescription"], 2e3) || !requireTextFields(cms.seo, ["title", "description", "keywords", "ogTitle", "ogDescription"], 1e3)) fail(400, "CMS text fields are invalid or too long");
  const faq = cms.faq;
  if (!Array.isArray(faq.items) || faq.items.length > 100 || faq.items.some((item) => !item || typeof item !== "object" || !requireTextFields(item, ["category", "question", "answer"], 4e3))) fail(400, "FAQ entries are invalid");
  const policies = cms.policies;
  for (const policyKey of ["shipping", "returns", "privacy", "terms"]) {
    if (!requireTextFields(policies[policyKey], ["title", "summary", "body"], 25e3)) fail(400, `The ${policyKey} policy is invalid`);
  }
  const storySections = content.storySections;
  const allowedStoryKinds = /* @__PURE__ */ new Set(["featured-collections", "category-highlights", "editorial", "promotion", "featured-products", "testimonial"]);
  if (storySections !== void 0 && (!Array.isArray(storySections) || storySections.length > 30 || storySections.some((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return true;
    const section = item;
    return typeof section.id !== "string" || section.id.length > 100 || !allowedStoryKinds.has(String(section.kind)) || typeof section.eyebrow !== "string" || section.eyebrow.length > 120 || typeof section.heading !== "string" || section.heading.trim().length === 0 || section.heading.length > 180 || typeof section.description !== "string" || section.description.length > 2e3 || typeof section.image !== "string" || section.image.length > 2e3 || section.imageAlt !== void 0 && (typeof section.imageAlt !== "string" || section.imageAlt.length > 500) || typeof section.ctaLabel !== "string" || section.ctaLabel.length > 80 || typeof section.category !== "string" || section.category.length > 80 || typeof section.active !== "boolean";
  }))) fail(400, "Story Builder sections are invalid");
  const serialized = JSON.stringify(content);
  if (serialized.length > 2e5) fail(400, "CMS content exceeds the allowed size");
  const previous = readStoreCmsRecord();
  const publish = req.body?.publish === true;
  const nextRecord = { draft: content, published: publish ? content : previous.published, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  database.exec("BEGIN IMMEDIATE");
  try {
    writeCmsSettings("store_content", JSON.stringify(nextRecord));
    database.prepare("INSERT INTO cms_publication_history(id,content_key,action,snapshot_json,actor_id) VALUES(?,?,?,?,?)").run(randomUUID(), "store_content", publish ? "publish" : "draft", JSON.stringify(nextRecord), req.user.id);
    recordAdminActivity(req, publish ? "publish" : "save_draft", "store_content", "store_content", { sections });
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  res.json({ content, ...nextRecord });
}));
app.get("/api/admin/content/brand-story", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const row = readCmsSettings("brand_story");
  let record = { draft: emptyBrandStory, published: null, updatedAt: null };
  if (row) {
    try {
      record = { ...record, ...JSON.parse(row.content_json) };
    } catch {
    }
  }
  res.json(record);
}));
app.get("/api/content/brand-story", (_req, res) => {
  const row = readCmsSettings("brand_story");
  if (!row) return res.json({ story: null });
  try {
    const record = JSON.parse(row.content_json);
    return res.json({ story: record.published || null });
  } catch {
    return res.json({ story: null });
  }
});
app.put("/api/admin/content/brand-story", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const story = req.body?.story;
  if (!validBrandStory(story)) return fail(400, "Brand story content is invalid");
  const validStory = story;
  const serializedStory = JSON.stringify(validStory);
  if (serializedStory.length > 1e5) fail(400, "Brand story exceeds the allowed size");
  const publish = req.body?.publish === true;
  if (publish) {
    const hasTitle = validStory.title.trim().length > 0;
    const hasBody = validStory.introduction.trim().length > 0 || validStory.mission.trim().length > 0 || validStory.vision.trim().length > 0 || validStory.values.some((value) => value.trim().length > 0) || validStory.milestones.some((item) => item.title.trim().length > 0 && item.description.trim().length > 0);
    if (!hasTitle || !hasBody) fail(400, "Add a story title and meaningful story content before publishing");
  }
  const previous = readCmsSettings("brand_story");
  let record = { draft: emptyBrandStory, published: null, updatedAt: null };
  if (previous) {
    try {
      record = { ...record, ...JSON.parse(previous.content_json) };
    } catch {
    }
  }
  const nextRecord = { draft: validStory, published: publish ? validStory : record.published, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  database.exec("BEGIN IMMEDIATE");
  try {
    writeCmsSettings("brand_story", JSON.stringify(nextRecord));
    database.prepare("INSERT INTO cms_publication_history(id,content_key,action,snapshot_json,actor_id) VALUES(?,?,?,?,?)").run(randomUUID(), "brand_story", publish ? "publish" : "draft", JSON.stringify(nextRecord), req.user.id);
    recordAdminActivity(req, publish ? "publish" : "save_draft", "brand_story", "brand_story");
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  res.json(nextRecord);
}));
app.post("/api/contact/inquiries", (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const subject = typeof req.body?.subject === "string" ? req.body.subject.trim() : "";
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (name.length < 2 || name.length > 100) fail(400, "Enter a name between 2 and 100 characters");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "Enter a valid email address");
  if (!subject || subject.length > 150) fail(400, "Enter an inquiry subject");
  if (message.length < 10 || message.length > 5e3) fail(400, "Your message must be between 10 and 5000 characters");
  const id = randomUUID();
  database.prepare("INSERT INTO contact_inquiries (id, name, email, subject, message) VALUES (?, ?, ?, ?, ?)").run(id, name, email, subject, message);
  res.status(201).json({ success: true, inquiryId: id });
});
app.get("/api/admin/contact-inquiries", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const inquiries = database.prepare("SELECT id, name, email, subject, message, status, created_at AS createdAt FROM contact_inquiries ORDER BY created_at DESC LIMIT 200").all();
  res.json({ inquiries });
}));
var staffMemberFromRow = (row) => {
  const role = staffRoleSet.has(String(row.staff_role)) ? String(row.staff_role) : "super_admin";
  let requested = [];
  try {
    const parsed = JSON.parse(String(row.permissions_json || "[]"));
    if (Array.isArray(parsed)) requested = parsed.filter((p) => allStaffPermissions.includes(p));
  } catch {
    requested = [];
  }
  const permissions = requested.length ? rolePermissionDefaults[role].filter((p) => requested.includes(p)) : role === "super_admin" ? rolePermissionDefaults[role] : [];
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    phone: String(row.phone || ""),
    staffRole: role,
    permissions,
    isActive: Number(row.is_active ?? 1) !== 0,
    lastLoginAt: sqliteTimestampToIso(String(row.last_login_at || "")) || void 0,
    activityCount: Number(row.activity_count || 0),
    lastActivityAt: sqliteTimestampToIso(String(row.last_activity_at || "")) || void 0,
    createdAt: sqliteTimestampToIso(String(row.created_at || "")) || String(row.created_at || ""),
    updatedAt: sqliteTimestampToIso(String(row.updated_at || "")) || void 0
  };
};
var staffRows = () => database.prepare(`
  SELECT u.id, u.name, u.email, u.phone, u.staff_role, u.permissions_json, u.is_active,
         u.last_login_at, u.created_at, u.updated_at,
         COUNT(a.id) AS activity_count, MAX(a.created_at) AS last_activity_at
  FROM users u LEFT JOIN audit_logs a ON a.actor_id = u.id
  WHERE u.role = 'admin' GROUP BY u.id ORDER BY u.created_at ASC
`).all();
var requireSuperAdmin = (req) => {
  if (req.user?.role !== "admin" || (req.user.staffRole || "super_admin") !== "super_admin") fail(403, "Super Admin access is required");
};
app.get("/api/admin/staff", ...authenticate((req, res) => {
  requireSuperAdmin(req);
  res.json({ staff: staffRows().map(staffMemberFromRow), roles: Object.keys(rolePermissionDefaults), permissions: allStaffPermissions, rolePermissions: rolePermissionDefaults });
}));
app.post("/api/admin/staff", ...authenticate(async (req, res) => {
  requireSuperAdmin(req);
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const phone = typeof req.body.phone === "string" ? req.body.phone.replace(/\D/g, "") : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const staffRole = req.body.staffRole;
  if (name.length < 2 || name.length > 100) fail(400, "Name must be 2\u2013100 characters");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail(400, "Enter a valid administrator email");
  if (phone && !/^\d{10,15}$/.test(phone)) fail(400, "Enter a valid phone number");
  if (password.length < 12 || password.length > 1024) fail(400, "Initial password must be at least 12 characters");
  if (!staffRoleSet.has(staffRole)) fail(400, "Choose a valid staff role");
  if (database.prepare("SELECT 1 FROM users WHERE email = ? COLLATE NOCASE").get(email)) fail(409, "An account already uses that email");
  const id = randomUUID();
  const hash = await passwordHash(password);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  database.prepare(`INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'admin', ?, ?, 'Silver', '[]', ?, ?)`).run(id, name, email, phone, hash, staffRole, JSON.stringify(rolePermissionDefaults[staffRole]), now, now);
  recordAdminActivity(req, "staff.created", "admin_account", id, { staffRole });
  res.status(201).json({ staff: staffMemberFromRow(staffRows().find((row) => row.id === id)) });
}));
app.patch("/api/admin/staff/:staffId", ...authenticate((req, res) => {
  requireSuperAdmin(req);
  const target = database.prepare("SELECT id, name, email, phone, role, staff_role, permissions_json, is_active FROM users WHERE id = ? AND role = 'admin'").get(req.params.staffId);
  if (!target) return fail(404, "Administrator account not found");
  const nextRole = req.body.staffRole ?? target.staff_role ?? "super_admin";
  if (!staffRoleSet.has(nextRole)) fail(400, "Choose a valid staff role");
  const isActive = typeof req.body.isActive === "boolean" ? req.body.isActive : Number(target.is_active ?? 1) !== 0;
  const name = typeof req.body.name === "string" ? req.body.name.trim() : String(target.name);
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : String(target.email);
  const phone = typeof req.body.phone === "string" ? req.body.phone.replace(/\D/g, "") : String(target.phone || "");
  if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || phone && !/^\d{10,15}$/.test(phone)) fail(400, "Administrator details are invalid");
  const supplied = req.body.permissions;
  let permissions = [];
  if (supplied !== void 0) {
    if (!Array.isArray(supplied) || supplied.some((p) => !allStaffPermissions.includes(p))) fail(400, "Permission list is invalid");
    permissions = Array.from(new Set(supplied));
    if (permissions.some((p) => !rolePermissionDefaults[nextRole].includes(p))) fail(400, "Selected permissions exceed this role\u2019s allowed access");
    if (nextRole === "super_admin" && permissions.length !== rolePermissionDefaults.super_admin.length) fail(400, "Super Admin retains the complete permission set");
  } else {
    try {
      permissions = JSON.parse(String(target.permissions_json || "[]"));
    } catch {
      permissions = [];
    }
    if (nextRole !== target.staff_role) permissions = rolePermissionDefaults[nextRole];
  }
  const currentRole = String(target.staff_role || "super_admin");
  const currentActive = Number(target.is_active ?? 1) !== 0;
  if (target.id === req.user.id && (nextRole !== "super_admin" || !isActive)) {
    const otherRoot = database.prepare("SELECT COUNT(*) AS count FROM users WHERE role='admin' AND staff_role='super_admin' AND is_active=1 AND id<>?").get(String(target.id));
    if (!otherRoot.count) fail(409, "You cannot remove your own access as the final active Super Admin");
  }
  if (currentRole === "super_admin" && currentActive && (nextRole !== "super_admin" || !isActive)) {
    const roots = database.prepare("SELECT COUNT(*) AS count FROM users WHERE role='admin' AND staff_role='super_admin' AND is_active=1 AND id<>?").get(String(target.id));
    if (!roots.count) fail(409, "At least one active Super Admin account must remain");
  }
  const collision = database.prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id <> ?").get(email, target.id);
  if (collision) fail(409, "Another account already uses that email");
  database.prepare("UPDATE users SET name=?, email=?, phone=?, staff_role=?, permissions_json=?, is_active=?, updated_at=? WHERE id=?").run(name, email, phone, nextRole, JSON.stringify(permissions), isActive ? 1 : 0, (/* @__PURE__ */ new Date()).toISOString(), target.id);
  if (!isActive) database.prepare("DELETE FROM sessions WHERE user_id = ?").run(target.id);
  recordAdminActivity(req, "staff.updated", "admin_account", String(target.id), { staffRole: nextRole, isActive, permissionCount: permissions.length });
  const row = staffRows().find((item) => item.id === target.id);
  res.json({ staff: staffMemberFromRow(row) });
}));
var insertAdminNotification = (eventKey, type, severity, title, message, targetTab, entityId, createdAt) => {
  database.prepare(`INSERT OR IGNORE INTO admin_notifications (id,event_key,type,severity,title,message,target_tab,entity_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)`).run(randomUUID(), eventKey, type, severity, title, message, targetTab, entityId, createdAt || (/* @__PURE__ */ new Date()).toISOString());
};
var collectAdminNotifications = () => {
  const defaultLowStockThreshold = readAdminSettings().lowStockThreshold;
  const orderRows = database.prepare("SELECT id, status, created_at FROM orders WHERE created_at >= datetime('now','-30 days') ORDER BY created_at DESC LIMIT 100").all();
  for (const row of orderRows) insertAdminNotification(`order:${row.id}`, "new_order", "info", "New order received", `Order ${row.id} was placed.`, "orders", row.id, row.created_at);
  const customers = database.prepare("SELECT id, created_at FROM users WHERE role='customer' AND created_at >= datetime('now','-30 days') ORDER BY created_at DESC LIMIT 100").all();
  for (const row of customers) insertAdminNotification(`customer:${row.id}`, "new_customer", "info", "New customer account", "A new customer account was created.", "customers", row.id, row.created_at);
  const inquiries = database.prepare("SELECT id, subject, created_at FROM contact_inquiries WHERE created_at >= datetime('now','-30 days') ORDER BY created_at DESC LIMIT 100").all();
  for (const row of inquiries) insertAdminNotification(`inquiry:${row.id}`, "contact_inquiry", "info", "New contact inquiry", row.subject || "A customer sent a message.", "contact", row.id, row.created_at);
  const products = database.prepare("SELECT id,name,stock,low_stock_threshold,updated_at FROM products WHERE COALESCE(is_active,1)=1").all();
  for (const row of products) {
    const out = row.stock <= 0;
    const low = !out && row.stock <= (row.low_stock_threshold || defaultLowStockThreshold);
    if (out || low) insertAdminNotification(`stock:${row.id}:${out ? "out" : "low"}:${row.updated_at}`, out ? "out_of_stock" : "low_stock", out ? "critical" : "warning", out ? "Product out of stock" : "Low stock alert", `${row.name}: ${row.stock} remaining.`, "inventory", row.id, row.updated_at);
  }
  const returns = database.prepare("SELECT id,order_id,status,created_at FROM return_requests WHERE created_at >= datetime('now','-30 days') ORDER BY created_at DESC LIMIT 100").all();
  for (const row of returns) insertAdminNotification(`return:${row.id}:${row.status}`, "return_requested", "warning", "Return request updated", `Return ${row.id} for order ${row.order_id} is ${row.status}.`, "returns", row.id, row.created_at);
  const refundRows = database.prepare("SELECT id,order_id,status,updated_at FROM refund_records WHERE updated_at >= datetime('now','-30 days') ORDER BY updated_at DESC LIMIT 100").all();
  for (const row of refundRows) insertAdminNotification(`refund:${row.id}:${row.status}`, "refund_status", row.status === "failed" ? "critical" : "info", "Refund status updated", `Refund for order ${row.order_id}: ${row.status}.`, "refunds", row.id, row.updated_at);
};
app.get("/api/admin/notifications", ...authenticate((req, res) => {
  collectAdminNotifications();
  const rows = database.prepare(`SELECT n.*, CASE WHEN r.notification_id IS NULL THEN 0 ELSE 1 END AS is_read FROM admin_notifications n LEFT JOIN admin_notification_reads r ON r.notification_id=n.id AND r.user_id=? ORDER BY n.created_at DESC LIMIT 100`).all(req.user.id);
  const permissions = new Set(effectiveStaffPermissions(req.user));
  const targetPermission = { orders: "manage_orders", customers: "manage_customers", contact: "manage_contact", inventory: "manage_inventory", returns: "manage_returns", refunds: "manage_refunds" };
  const visibleRows = rows.filter((row) => permissions.has(targetPermission[String(row.target_tab)]));
  res.json({ notifications: visibleRows.map((row) => ({ id: row.id, eventKey: row.event_key, type: row.type, severity: row.severity, title: row.title, message: row.message, targetTab: row.target_tab, entityId: row.entity_id, isRead: Boolean(row.is_read), createdAt: row.created_at })), unreadCount: visibleRows.filter((row) => !row.is_read).length });
}));
app.patch("/api/admin/notifications/:notificationId/read", ...authenticate((req, res) => {
  const exists = database.prepare("SELECT id FROM admin_notifications WHERE id=?").get(req.params.notificationId);
  if (!exists) fail(404, "Notification not found");
  database.prepare("INSERT OR IGNORE INTO admin_notification_reads (notification_id,user_id) VALUES (?,?)").run(req.params.notificationId, req.user.id);
  res.json({ success: true });
}));
app.post("/api/admin/notifications/read-all", ...authenticate((req, res) => {
  collectAdminNotifications();
  database.prepare("INSERT OR IGNORE INTO admin_notification_reads (notification_id,user_id) SELECT id, ? FROM admin_notifications").run(req.user.id);
  res.json({ success: true });
}));
var notificationPreferenceDefaults = { orders: true, inventory: true, customers: true, returns: true, refunds: true, inquiries: true };
app.get("/api/admin/notification-preferences", ...authenticate((req, res) => {
  const row = database.prepare("SELECT preferences_json, updated_at FROM admin_notification_preferences WHERE user_id=?").get(req.user.id);
  let preferences = notificationPreferenceDefaults;
  if (row) {
    try {
      preferences = { ...notificationPreferenceDefaults, ...JSON.parse(row.preferences_json) };
    } catch {
    }
  }
  res.json({ preferences, updatedAt: row?.updated_at ?? null });
}));
app.put("/api/admin/notification-preferences", ...authenticate((req, res) => {
  const input = req.body?.preferences;
  if (!input || typeof input !== "object" || Array.isArray(input)) fail(400, "Notification preferences must be an object");
  const preferences = { ...notificationPreferenceDefaults };
  for (const key of Object.keys(notificationPreferenceDefaults)) {
    if (typeof input[key] !== "boolean") fail(400, `Notification preference ${key} must be true or false`);
    preferences[key] = input[key];
  }
  const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  database.prepare(`INSERT INTO admin_notification_preferences(user_id,preferences_json,updated_at) VALUES(?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET preferences_json=excluded.preferences_json,updated_at=excluded.updated_at`).run(req.user.id, JSON.stringify(preferences), updatedAt);
  recordAdminActivity(req, "update", "notification_preferences", req.user.id);
  res.json({ preferences, updatedAt });
}));
app.get("/api/admin/loyalty", ...authenticate((req, res) => {
  const customers = database.prepare(`SELECT id,name,email,phone,club_tier,club_points,created_at FROM users
    WHERE role='customer' ORDER BY club_points DESC, created_at DESC LIMIT 500`).all();
  const ledger = database.prepare(`SELECT l.id,l.user_id AS userId,u.name AS customerName,u.email AS customerEmail,l.delta,l.balance_after AS balanceAfter,l.reason,l.note,l.actor_id AS actorId,l.created_at AS createdAt
    FROM loyalty_ledger l JOIN users u ON u.id=l.user_id ORDER BY l.created_at DESC LIMIT 200`).all();
  res.json({ customers: customers.map((c) => ({ id: c.id, name: c.name, email: c.email.endsWith("@phone.vyora.invalid") ? "" : c.email, phone: c.phone, tier: c.club_tier, points: Number(c.club_points || 0), joined: c.created_at })), ledger });
}));
app.post("/api/admin/loyalty/adjust", ...authenticate((req, res) => {
  const customerId = typeof req.body?.customerId === "string" ? req.body.customerId : "";
  const delta = Number(req.body?.delta);
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
  if (!customerId || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1e5 || reason.length < 3 || reason.length > 120 || note.length > 500) fail(400, "Enter a customer, a point change between -100,000 and 100,000, and a reason.");
  const customer = database.prepare("SELECT id,club_points FROM users WHERE id=? AND role='customer'").get(customerId);
  if (!customer) return fail(404, "Customer account not found");
  const balance = Math.max(0, Number(customer.club_points || 0) + delta);
  if (balance - Number(customer.club_points || 0) !== delta) fail(400, "Points cannot be reduced below zero");
  const id = randomUUID();
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("UPDATE users SET club_points=?,updated_at=? WHERE id=?").run(balance, (/* @__PURE__ */ new Date()).toISOString(), customerId);
    database.prepare("INSERT INTO loyalty_ledger(id,user_id,delta,balance_after,reason,note,actor_id) VALUES(?,?,?,?,?,?,?)").run(id, customerId, delta, balance, reason, note, req.user.id);
    recordAdminActivity(req, "adjust_points", "customer_loyalty", customerId, { delta, reason });
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  res.status(201).json({ entry: { id, userId: customerId, delta, balanceAfter: balance, reason, note, actorId: req.user.id, createdAt: (/* @__PURE__ */ new Date()).toISOString() } });
}));
var buildBusinessInsight = () => {
  const rows = database.prepare("SELECT data_json,created_at FROM orders ORDER BY created_at DESC").all();
  const orders = rows.map((row) => hydrateOrder(row.data_json, row.created_at));
  const monthly = /* @__PURE__ */ new Map();
  const now = /* @__PURE__ */ new Date();
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthly.set(key, { month: key, revenue: 0, orders: 0 });
  }
  for (const order of orders) {
    const time = parseOrderTimeMs(order);
    if (!time) continue;
    const d = new Date(time);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const m = monthly.get(key);
    if (m) {
      m.orders += 1;
      if (order.status !== "cancelled") m.revenue += Number(order.total || 0);
    }
  }
  const series = Array.from(monthly.values());
  const recent = series.slice(-6);
  const n = recent.length;
  const meanX = (n - 1) / 2;
  const meanY = n ? recent.reduce((s, p) => s + p.revenue, 0) / n : 0;
  const denom = recent.reduce((s, _, i) => s + (i - meanX) ** 2, 0);
  const slope = denom ? recent.reduce((s, p, i) => s + (i - meanX) * (p.revenue - meanY), 0) / denom : 0;
  const forecast = Array.from({ length: 3 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i + 1, 1));
    return { month: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, forecastRevenue: Math.max(0, Math.round(meanY + slope * (n - meanX + i + 1))) };
  });
  const current = series[series.length - 1] || { revenue: 0, orders: 0 };
  const previous = series[series.length - 2] || { revenue: 0, orders: 0 };
  return { generatedAt: (/* @__PURE__ */ new Date()).toISOString(), source: "SQLite order records; linear trend projection", metrics: { allTimeRevenue: orders.reduce((s, o) => s + (o.status === "cancelled" ? 0 : Number(o.total || 0)), 0), allTimeOrders: orders.length, averageOrderValue: orders.length ? orders.reduce((s, o) => s + Number(o.total || 0), 0) / orders.length : 0, latestMonthRevenue: current.revenue, previousMonthRevenue: previous.revenue, latestMonthOrders: current.orders }, monthly: series, forecast, observations: orders.length ? [] : ["No order records are available yet; projections will appear after recorded sales."] };
};
app.get("/api/admin/insights", ...authenticate((req, res) => {
  const insights = buildBusinessInsight();
  const snapshots = database.prepare("SELECT id,granularity,metrics_json AS metrics,created_by AS createdBy,created_at AS createdAt FROM insight_snapshots ORDER BY created_at DESC LIMIT 30").all();
  res.json({ insights, snapshots: snapshots.map((s) => ({ ...s, metrics: JSON.parse(s.metrics) })) });
}));
app.post("/api/admin/insights/snapshots", ...authenticate((req, res) => {
  const granularity = req.body?.granularity;
  if (granularity !== "weekly" && granularity !== "monthly") fail(400, "Snapshot cadence must be weekly or monthly");
  const insights = buildBusinessInsight();
  const id = randomUUID();
  database.prepare("INSERT INTO insight_snapshots(id,granularity,metrics_json,created_by) VALUES(?,?,?,?)").run(id, granularity, JSON.stringify(insights), req.user.id);
  recordAdminActivity(req, "save_snapshot", "business_insights", id, { granularity });
  res.status(201).json({ snapshot: { id, granularity, metrics: insights, createdBy: req.user.id, createdAt: (/* @__PURE__ */ new Date()).toISOString() } });
}));
app.get("/api/admin/campaign-performance", ...authenticate((req, res) => {
  const rows = database.prepare(`SELECT coupon_code AS code,COUNT(*) AS redemptions,COALESCE(SUM(discount_amount),0) AS discountGiven,COALESCE(SUM(order_total),0) AS attributedOrderValue,COUNT(DISTINCT user_id) AS customers,MAX(used_at) AS lastUsedAt FROM coupon_usages GROUP BY coupon_code ORDER BY redemptions DESC`).all();
  const summary = database.prepare("SELECT COUNT(*) AS redemptions,COALESCE(SUM(discount_amount),0) AS discountGiven,COALESCE(SUM(order_total),0) AS attributedOrderValue,COUNT(DISTINCT user_id) AS customers FROM coupon_usages").get();
  res.json({ campaigns: rows, summary, attributionSource: "Coupon redemption records linked to orders" });
}));
app.get("/api/admin/content/publications", ...authenticate((req, res) => {
  const history = database.prepare("SELECT id,content_key AS contentKey,action,actor_id AS actorId,created_at AS createdAt FROM cms_publication_history ORDER BY created_at DESC LIMIT 100").all();
  const bannerRows = database.prepare("SELECT id,data_json FROM home_banners ORDER BY position").all();
  const now = Date.now();
  const schedules = bannerRows.map((row) => {
    const banner = JSON.parse(row.data_json);
    const starts = typeof banner.startsAt === "string" ? Date.parse(banner.startsAt) : NaN;
    const ends = typeof banner.endsAt === "string" ? Date.parse(banner.endsAt) : NaN;
    const state = banner.active === false ? "paused" : Number.isFinite(starts) && starts > now ? "scheduled" : Number.isFinite(ends) && ends <= now ? "expired" : "live";
    return { id: row.id, title: banner.title || row.id, state, startsAt: banner.startsAt || null, endsAt: banner.endsAt || null };
  });
  res.json({ history, schedules });
}));
app.get("/api/admin/search", ...authenticate((req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
  if (query.length < 2) return res.json({ results: [] });
  const safeQuery = query.replace(/[\\%_]/g, "");
  if (safeQuery.length < 2) return res.json({ results: [] });
  const like = `%${safeQuery}%`;
  const permissions = new Set(effectiveStaffPermissions(req.user));
  const results = [];
  if (permissions.has("manage_products")) for (const row of database.prepare("SELECT id,name,sku FROM products WHERE name LIKE ? OR id LIKE ? OR sku LIKE ? LIMIT 8").all(like, like, like)) results.push({ type: "Product", id: row.id, label: row.name, detail: row.sku || row.id, targetTab: "products" });
  if (permissions.has("manage_orders")) for (const row of database.prepare("SELECT id,status FROM orders WHERE id LIKE ? ORDER BY created_at DESC LIMIT 8").all(like)) results.push({ type: "Order", id: row.id, label: `Order ${row.id}`, detail: row.status, targetTab: "orders" });
  if (permissions.has("manage_customers")) for (const row of database.prepare("SELECT id,name FROM users WHERE role='customer' AND (name LIKE ? OR id LIKE ?) LIMIT 8").all(like, like)) results.push({ type: "Customer", id: row.id, label: row.name, detail: row.id, targetTab: "customers" });
  if (permissions.has("manage_coupons")) for (const row of database.prepare("SELECT code FROM coupons WHERE code LIKE ? LIMIT 8").all(like)) results.push({ type: "Coupon", id: row.code, label: row.code, targetTab: "coupons" });
  if (permissions.has("manage_contact")) for (const row of database.prepare("SELECT id,subject,status FROM contact_inquiries WHERE subject LIKE ? OR id LIKE ? LIMIT 8").all(like, like)) results.push({ type: "Inquiry", id: row.id, label: row.subject || "Contact inquiry", detail: row.status, targetTab: "contact" });
  if (permissions.has("manage_cms")) for (const row of searchCmsSettings(like)) results.push({ type: "CMS content", id: row.key, label: row.key, targetTab: "siteContent" });
  res.json({ results: results.slice(0, 30) });
}));
app.get("/api/admin/audit-logs", ...authenticate((req, res) => {
  if (req.user.role !== "admin") {
    fail(403, "Administrator access is required");
  }
  const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(String(req.query.pageSize || "20"), 10) || 20)
  );
  const action = String(req.query.action || "").trim();
  const entity = String(req.query.entity || "").trim();
  const actorId = String(req.query.actorId || "").trim();
  const conditions = [];
  const params = [];
  if (action) {
    conditions.push("action = ?");
    params.push(action);
  }
  if (entity) {
    conditions.push("target_entity = ?");
    params.push(entity);
  }
  if (actorId) {
    conditions.push("actor_id = ?");
    params.push(actorId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const totalRow = database.prepare(`SELECT COUNT(*) AS total FROM audit_logs ${where}`).get(...params);
  const rows = database.prepare(`
      SELECT id, actor_id, actor_name, actor_role, action,
             target_entity, target_id, metadata_json, ip_address, created_at
      FROM audit_logs
      ${where}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, pageSize, (page - 1) * pageSize);
  const logs = rows.map((row) => {
    let metadata = {};
    try {
      const parsed = JSON.parse(row.metadata_json || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        metadata = parsed;
      }
    } catch {
      metadata = {};
    }
    return {
      id: row.id,
      actorId: row.actor_id,
      actorName: row.actor_name,
      actorRole: row.actor_role,
      action: row.action,
      targetEntity: row.target_entity,
      targetId: row.target_id,
      result: row.action === "login.failed" ? "failure" : "success",
      metadata,
      ipAddress: row.ip_address || "",
      createdAt: row.created_at
    };
  });
  const actors = database.prepare(`
    SELECT DISTINCT actor_id AS id, actor_name AS name
    FROM audit_logs
    ORDER BY actor_name
  `).all();
  const actions = database.prepare(`
      SELECT DISTINCT action FROM audit_logs ORDER BY action
    `).all().map((row) => row.action);
  const entities = database.prepare(`
      SELECT DISTINCT target_entity FROM audit_logs ORDER BY target_entity
    `).all().map((row) => row.target_entity);
  res.json({
    logs,
    total: Number(totalRow.total || 0),
    page,
    pageSize,
    actors,
    actions,
    entities
  });
}));
var asyncRoute = (handler) => (req, res, next) => {
  handler(req, res).catch(next);
};
var isHttpsRequest = (req) => req.secure;
var cookieAttributes = (req) => {
  const crossSiteCookie = process.env.SESSION_COOKIE_SAMESITE?.toLowerCase() === "none";
  if (crossSiteCookie && isHttpsRequest(req)) return "SameSite=None; Secure; Partitioned";
  return isHttpsRequest(req) ? "SameSite=Lax; Secure" : "SameSite=Lax";
};
var setSessionCookie = (req, res, token) => {
  res.setHeader(
    "Set-Cookie",
    `${sessionCookie}=${token}; HttpOnly; ${cookieAttributes(req)}; Path=/; Max-Age=${Math.floor(sessionLifetimeMs / 1e3)}`
  );
};
var clearSessionCookie = (req, res) => {
  res.setHeader("Set-Cookie", `${sessionCookie}=; HttpOnly; ${cookieAttributes(req)}; Path=/; Max-Age=0`);
};
var issueSession = (userId, req, res) => {
  const previousToken = getSessionToken(req);
  if (previousToken) {
    database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(previousToken));
  }
  const token = randomBytes(32).toString("hex");
  database.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(hashToken(token), userId, Date.now() + sessionLifetimeMs);
  setSessionCookie(req, res, token);
  return token;
};
var authAttempts = /* @__PURE__ */ new Map();
var authRateLimit = (req, _res, next) => {
  const key = req.ip || "unknown";
  const now = Date.now();
  const current = authAttempts.get(key);
  if (!current || current.resetAt < now) {
    authAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1e3 });
    return next();
  }
  current.count += 1;
  if (current.count > 20) return next(Object.assign(new Error("Too many sign-in attempts. Try again later."), { status: 429 }));
  next();
};
var hydrateProductRow = (row) => {
  const parsed = JSON.parse(row.data_json);
  const threshold = row.low_stock_threshold !== null && row.low_stock_threshold !== void 0 ? Number(row.low_stock_threshold) : parsed.lowStockThreshold ?? 10;
  const isActive = row.is_active !== null && row.is_active !== void 0 ? row.is_active !== 0 : parsed.isActive !== false;
  const updatedAt = row.updated_at || parsed.updatedAt || void 0;
  return {
    ...parsed,
    sku: row.sku || parsed.sku || "",
    isActive,
    lowStockThreshold: threshold,
    stockQuantity: Number(row.stock),
    inStock: Number(row.stock) > 0,
    updatedAt
  };
};
var generateUniqueSku = (category) => {
  const prefix = category.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "ITEM";
  for (let i = 0; i < 20; i++) {
    const suffix = randomBytes(3).toString("hex").toUpperCase();
    const candidate = `VY-${prefix}-${suffix}`;
    const exists = database.prepare("SELECT id FROM products WHERE sku = ? COLLATE NOCASE").get(candidate);
    if (!exists) return candidate;
  }
  return `VY-${prefix}-${Date.now().toString(36).toUpperCase()}`;
};
var recordInventoryLog = (entry) => {
  const id = `INV-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  const createdAt = entry.createdAt || (/* @__PURE__ */ new Date()).toISOString();
  database.prepare(`
    INSERT INTO inventory_logs (
      id, product_id, sku, product_name, previous_quantity, adjusted_quantity,
      new_quantity, reason, note, admin_id, admin_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    entry.productId,
    entry.sku,
    entry.productName,
    entry.previousQuantity,
    entry.adjustedQuantity,
    entry.newQuantity,
    entry.reason,
    entry.note || "",
    entry.adminId || "",
    entry.adminName || "",
    createdAt
  );
  return {
    id,
    productId: entry.productId,
    sku: entry.sku,
    productName: entry.productName,
    previousQuantity: entry.previousQuantity,
    adjustedQuantity: entry.adjustedQuantity,
    newQuantity: entry.newQuantity,
    reason: entry.reason,
    note: entry.note || void 0,
    adminId: entry.adminId || void 0,
    adminName: entry.adminName || void 0,
    createdAt
  };
};
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.get("/api/products", (_req, res) => {
  const rows = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE COALESCE(is_active, 1) = 1"
  ).all();
  res.json(rows.map(hydrateProductRow));
});
app.get("/api/categories", (_req, res) => {
  const rows = database.prepare("SELECT id, label, description, image FROM categories ORDER BY rowid").all();
  res.json({ categories: rows });
});
app.get("/api/coupons", (_req, res) => {
  const rows = database.prepare(`
    SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
    FROM coupons ORDER BY created_at DESC, rowid ASC
  `).all();
  const nowMs = Date.now();
  const validOffers = rows.map(hydrateCouponRow).filter((coupon) => isCouponCurrentlyOfferValid(coupon, nowMs));
  res.json({ coupons: validOffers });
});
app.post("/api/coupons/validate", (req, res) => {
  try {
    const code = typeof req.body.code === "string" ? req.body.code.trim().toUpperCase() : "";
    if (!code) fail(400, "Enter a coupon code");
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    const cartLines = [];
    for (const item of rawItems) {
      if (!item || typeof item.productId !== "string") continue;
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) continue;
      const prodRow = database.prepare(
        "SELECT data_json, COALESCE(is_active, 1) AS is_active FROM products WHERE id = ?"
      ).get(item.productId);
      if (!prodRow || prodRow.is_active === 0) continue;
      const product = JSON.parse(prodRow.data_json);
      cartLines.push({
        category: product.category,
        lineTotal: product.discountPrice * qty
      });
    }
    const sessionUser = getSessionUser(req);
    const result = evaluateCouponForCart(code, cartLines, sessionUser?.id);
    res.json({
      valid: true,
      coupon: result.coupon,
      discountAmount: result.couponDiscount,
      eligibleSubtotal: result.eligibleSubtotal
    });
  } catch (error) {
    const err = error;
    res.status(err.status || 400).json({ error: err.message || "This coupon could not be applied" });
  }
});
app.get("/api/payments/config", (_req, res) => {
  const { credentials, error } = getRazorpayCredentials();
  res.json({
    configured: Boolean(credentials),
    keyId: credentials?.keyId || null,
    diagnostics: razorpayCredentialDiagnostics,
    ...error ? { error } : {}
  });
});
app.post("/api/payments/razorpay/order", ...authenticate(async (req, res) => {
  const paymentMethod = req.body.paymentMethod;
  const deliverySpeed = req.body.deliverySpeed;
  const address = req.body.address;
  if (!["UPI", "Card", "Netbanking", "Wallet"].includes(paymentMethod)) fail(400, "Choose an online payment method");
  if (!["standard", "express"].includes(deliverySpeed)) fail(400, "Choose a valid delivery speed");
  const addressFields = ["fullName", "phone", "pincode", "city", "state", "street"];
  if (!address || typeof address !== "object" || addressFields.some((field) => typeof address[field] !== "string" || !address[field].trim()) || !["Home", "Work"].includes(address.type) || !/^\d{10,15}$/.test(address.phone.replace(/\D/g, "")) || !/^\d{6}$/.test(address.pincode)) {
    fail(400, "A complete delivery address with a valid phone number and 6-digit postal code is required");
  }
  const { credentials, error } = getRazorpayCredentials();
  if (!credentials) {
    return res.status(503).json({ error: `Online payments are unavailable. ${error} After updating .env, restart the API.` });
  }
  const checkout = {
    address,
    paymentMethod,
    deliverySpeed,
    couponCode: typeof req.body.couponCode === "string" ? req.body.couponCode : void 0,
    giftWrap: req.body.giftWrap === true
  };
  const amountPaise = calculateCheckoutAmountPaise(req.user.id, checkout);
  if (amountPaise < 100) fail(400, "Online payment requires a minimum order total of \u20B91");
  const gatewayOrder = await razorpayRequest("/orders", "POST", {
    amount: amountPaise,
    currency: "INR",
    receipt: `VYO-${randomUUID()}`,
    notes: { userId: req.user.id, paymentMethod }
  });
  const razorpayOrderId = String(gatewayOrder.id || "");
  if (!razorpayOrderId) fail(502, "Razorpay did not return a payment order. Please try again.");
  database.prepare(`
    INSERT INTO payment_intents (razorpay_order_id, user_id, amount_paise, data_json)
    VALUES (?, ?, ?, ?)
  `).run(razorpayOrderId, req.user.id, amountPaise, JSON.stringify(checkout));
  res.status(201).json({
    razorpayOrderId,
    amount: amountPaise,
    currency: "INR",
    keyId: credentials.keyId
  });
}));
app.post("/api/auth/signup", authRateLimit, asyncRoute(async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const phone = typeof req.body.phone === "string" ? req.body.phone.replace(/\D/g, "") : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (name.length < 2 || name.length > 100) fail(400, "Enter your full name");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "Enter a valid email address");
  if (phone && !/^\d{10,15}$/.test(phone)) fail(400, "Enter a valid phone number");
  if (!email && !phone) fail(400, "Enter an email address or phone number");
  if (password.length < 8 || password.length > 1024) fail(400, "Password must be between 8 and 1024 characters");
  const identity = email || phone;
  const duplicate = database.prepare("SELECT id FROM users WHERE (? <> '' AND email = ?) OR (? <> '' AND phone = ?)").get(email, email, phone, phone);
  if (duplicate) fail(409, "An account with that email or phone number already exists");
  const id = randomUUID();
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const role = email && adminEmail && email === adminEmail ? "admin" : "customer";
  const hash = await passwordHash(password);
  database.prepare(
    "INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, addresses_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(id, name, email || `${identity}@phone.vyora.invalid`, phone, hash, role, "Silver", "[]");
  const sessionToken = issueSession(id, req, res);
  res.status(201).json({ user: publicUser(userById(id)), sessionToken });
}));
app.post("/api/auth/login", authRateLimit, asyncRoute(async (req, res) => {
  const identity = typeof req.body.identity === "string" ? req.body.identity.trim() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (!identity || !password || password.length > 1024) fail(400, "Enter your email/phone and password");
  const normalizedEmail = identity.toLowerCase();
  const normalizedPhone = identity.replace(/\D/g, "");
  const row = database.prepare(
    "SELECT * FROM users WHERE email = ? COLLATE NOCASE OR (? <> '' AND phone = ?)"
  ).get(normalizedEmail, normalizedPhone, normalizedPhone);
  if (row === void 0) return fail(401, "The email/phone or password is incorrect");
  if (!await verifyPassword(password, String(row.password_hash))) {
    if (row.role === "admin") database.prepare(`INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(randomUUID(), String(row.id), String(row.name), String(row.staff_role || "super_admin"), "login.failed", "admin_account", String(row.id), "{}", String(req.ip || ""));
    return fail(401, "The email/phone or password is incorrect");
  }
  if (Number(row.is_active ?? 1) === 0) {
    return fail(403, "Your account has been deactivated. Please contact VYORA support for assistance.");
  }
  database.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run((/* @__PURE__ */ new Date()).toISOString(), String(row.id));
  if (row.role === "admin") {
    database.prepare(`INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(randomUUID(), String(row.id), String(row.name), String(row.staff_role || "super_admin"), "login.success", "admin_account", String(row.id), "{}", String(req.ip || ""));
  }
  const sessionToken = issueSession(String(row.id), req, res);
  res.json({ user: publicUser(userById(String(row.id))), sessionToken });
}));
app.get("/api/auth/me", ...authenticate((req, res) => res.json({ user: req.user })));
app.post("/api/auth/password", ...authenticate(async (req, res) => {
  const currentPassword = typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body.newPassword === "string" ? req.body.newPassword : "";
  if (!currentPassword || newPassword.length < 12 || newPassword.length > 1024) fail(400, "Enter your current password and a new password of at least 12 characters");
  const row = userById(req.user.id);
  if (!row) return fail(403, "Current password is incorrect");
  if (!await verifyPassword(currentPassword, String(row.password_hash))) fail(403, "Current password is incorrect");
  if (await verifyPassword(newPassword, String(row.password_hash))) fail(400, "Choose a password different from your current password");
  const newHash = await passwordHash(newPassword);
  database.prepare("UPDATE users SET password_hash=?, updated_at=? WHERE id=?").run(newHash, (/* @__PURE__ */ new Date()).toISOString(), req.user.id);
  database.prepare("DELETE FROM sessions WHERE user_id=?").run(req.user.id);
  const sessionToken = issueSession(req.user.id, req, res);
  if (req.user.role === "admin") recordAdminActivity(req, "password.changed", "admin_account", req.user.id);
  res.json({ success: true, sessionToken });
}));
app.post("/api/auth/logout", (req, res) => {
  const token = getSessionToken(req);
  if (token) database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  clearSessionCookie(req, res);
  res.json({ success: true });
});
app.patch("/api/auth/profile", ...authenticate((req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : req.user.name;
  const phone = typeof req.body.phone === "string" ? req.body.phone.replace(/\D/g, "") : req.user.phone;
  const addresses = req.body.addresses;
  if (name.length < 2 || name.length > 100) fail(400, "Enter a valid name");
  if (phone && !/^\d{10,15}$/.test(phone)) fail(400, "Enter a valid phone number");
  if (addresses !== void 0 && (!Array.isArray(addresses) || addresses.some(
    (address) => !address || typeof address.id !== "string" || typeof address.fullName !== "string" || typeof address.phone !== "string" || typeof address.pincode !== "string" || typeof address.city !== "string" || typeof address.state !== "string" || typeof address.street !== "string" || !["Home", "Work"].includes(address.type) || typeof address.isDefault !== "boolean"
  ))) fail(400, "One or more delivery addresses are invalid");
  const currentRow = userById(req.user.id);
  const savedAddresses = addresses === void 0 ? String(currentRow.addresses_json) : JSON.stringify(addresses);
  database.prepare("UPDATE users SET name = ?, phone = ?, addresses_json = ? WHERE id = ?").run(name, phone, savedAddresses, req.user.id);
  res.json({ user: publicUser(userById(req.user.id)) });
}));
app.get("/api/cart", ...authenticate((req, res) => {
  const rows = database.prepare(`
    SELECT c.item_id, c.product_id, c.quantity, c.selected_size, c.selected_color,
           p.id, p.stock, p.sku, p.is_active, p.low_stock_threshold, p.updated_at, p.data_json
    FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?
  `).all(req.user.id);
  const items = rows.map((row) => ({
    id: row.item_id,
    productId: row.product_id,
    product: hydrateProductRow(row),
    quantity: row.quantity,
    selectedSize: row.selected_size || void 0,
    selectedColor: row.selected_color || void 0
  }));
  res.json({ items });
}));
app.post("/api/cart/items", ...authenticate((req, res) => {
  const productId = String(req.body.productId || "");
  const quantity = Number(req.body.quantity);
  const size = typeof req.body.size === "string" ? req.body.size : void 0;
  const color = typeof req.body.color === "string" ? req.body.color : void 0;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) fail(400, "Quantity must be between 1 and 99");
  const row = database.prepare("SELECT stock, COALESCE(is_active, 1) AS is_active FROM products WHERE id = ?").get(productId);
  if (row === void 0) return fail(404, "Product not found");
  if (row.is_active === 0) fail(409, "This product is currently unavailable");
  const itemId = `${productId}-${size || "nosize"}-${color || "nocolor"}`;
  const existing = database.prepare("SELECT quantity FROM cart_items WHERE user_id = ? AND item_id = ?").get(req.user.id, itemId);
  const nextQuantity = (existing?.quantity || 0) + quantity;
  if (nextQuantity > row.stock) fail(409, "The requested quantity is not available");
  database.prepare(`
    INSERT INTO cart_items (user_id, item_id, product_id, quantity, selected_size, selected_color)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, item_id) DO UPDATE SET quantity = excluded.quantity
  `).run(req.user.id, itemId, productId, nextQuantity, size || null, color || null);
  res.status(201).json({ success: true });
}));
app.patch("/api/cart/items/:itemId", ...authenticate((req, res) => {
  const quantity = Number(req.body.quantity);
  const itemId = req.params.itemId;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) fail(400, "Quantity must be between 1 and 99");
  const row = database.prepare(`
    SELECT c.product_id, p.stock FROM cart_items c JOIN products p ON p.id = c.product_id
    WHERE c.user_id = ? AND c.item_id = ?
  `).get(req.user.id, itemId);
  if (row === void 0) return fail(404, "Cart item not found");
  if (quantity > row.stock) fail(409, "The requested quantity is not available");
  database.prepare("UPDATE cart_items SET quantity = ? WHERE user_id = ? AND item_id = ?").run(quantity, req.user.id, itemId);
  res.json({ success: true });
}));
app.delete("/api/cart/items/:itemId", ...authenticate((req, res) => {
  database.prepare("DELETE FROM cart_items WHERE user_id = ? AND item_id = ?").run(req.user.id, req.params.itemId);
  res.json({ success: true });
}));
app.get("/api/wishlist", ...authenticate((req, res) => {
  const rows = database.prepare("SELECT product_id FROM wishlists WHERE user_id = ?").all(req.user.id);
  res.json({ productIds: rows.map((row) => row.product_id) });
}));
app.put("/api/wishlist", ...authenticate((req, res) => {
  const productIds = req.body.productIds;
  if (!Array.isArray(productIds) || productIds.some((id) => typeof id !== "string")) fail(400, "Wishlist is invalid");
  const insert = database.prepare("INSERT OR IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)");
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("DELETE FROM wishlists WHERE user_id = ?").run(req.user.id);
    for (const id of [...new Set(productIds)]) {
      if (!database.prepare("SELECT id FROM products WHERE id = ?").get(id)) fail(400, "Wishlist includes an unknown product");
      insert.run(req.user.id, id);
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  res.json({ productIds });
}));
var hydrateOrder = (rawJson, dbCreatedAt, customer) => {
  const order = JSON.parse(rawJson);
  const createdAt = order.createdAt || sqliteTimestampToIso(dbCreatedAt);
  const statusHistory = Array.isArray(order.statusHistory) && order.statusHistory.length > 0 ? order.statusHistory : [{
    status: order.status,
    timestamp: createdAt || (/* @__PURE__ */ new Date()).toISOString(),
    note: "Order recorded"
  }];
  const cleanEmail = customer?.email && !customer.email.endsWith("@phone.vyora.invalid") ? customer.email : order.customerEmail;
  return {
    ...order,
    createdAt,
    customerName: order.customerName || customer?.name || order.shippingAddress?.fullName,
    customerEmail: cleanEmail,
    customerPhone: order.customerPhone || customer?.phone || order.shippingAddress?.phone,
    billingAddress: order.billingAddress || order.shippingAddress,
    statusHistory,
    shipment: order.shipment || {
      courierName: order.courierName,
      trackingNumber: order.trackingNumber,
      shipmentStatus: order.status === "cancelled" ? "cancelled" : order.status === "delivered" ? "delivered" : order.status === "out_for_delivery" ? "out_for_delivery" : order.status === "shipped" ? "dispatched" : order.status === "packed" ? "packed" : "pending",
      estimatedDeliveryDate: order.estimatedDeliveryDate
    }
  };
};
var loadShipmentHistoryMap = (orderIds) => {
  const result = /* @__PURE__ */ new Map();
  if (orderIds.length === 0) return result;
  const placeholders = orderIds.map(() => "?").join(", ");
  const rows = database.prepare(`
    SELECT id, order_id, shipment_status, courier_name, tracking_number, dispatch_date,
           estimated_delivery_date, actual_delivery_date, notes, updated_by, created_at
    FROM shipment_history
    WHERE order_id IN (${placeholders})
    ORDER BY created_at ASC, rowid ASC
  `).all(...orderIds);
  for (const row of rows) {
    const list = result.get(row.order_id) || [];
    list.push({
      id: row.id,
      orderId: row.order_id,
      shipmentStatus: row.shipment_status,
      courierName: row.courier_name || void 0,
      trackingNumber: row.tracking_number || void 0,
      dispatchDate: row.dispatch_date || void 0,
      estimatedDeliveryDate: row.estimated_delivery_date || void 0,
      actualDeliveryDate: row.actual_delivery_date || void 0,
      notes: row.notes || void 0,
      updatedBy: row.updated_by || void 0,
      createdAt: sqliteTimestampToIso(row.created_at) || row.created_at
    });
    result.set(row.order_id, list);
  }
  return result;
};
var attachShipmentHistoryToOrders = (orders) => {
  if (orders.length === 0) return orders;
  const historyMap = loadShipmentHistoryMap(orders.map((order) => order.id));
  return orders.map((order) => {
    const history = historyMap.get(order.id);
    if (!history || history.length === 0) return order;
    const latest = history[history.length - 1];
    return {
      ...order,
      shipment: {
        ...order.shipment,
        actualDeliveryDate: order.shipment?.actualDeliveryDate || order.shipment?.deliveredDate || latest.actualDeliveryDate,
        shipmentHistory: history
      }
    };
  });
};
var recordShipmentHistory = (entry) => {
  const id = `SH-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  const createdAt = entry.createdAt || (/* @__PURE__ */ new Date()).toISOString();
  database.prepare(`
    INSERT INTO shipment_history (
      id, order_id, shipment_status, courier_name, tracking_number, dispatch_date,
      estimated_delivery_date, actual_delivery_date, notes, updated_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    entry.orderId,
    entry.shipmentStatus,
    entry.courierName || "",
    entry.trackingNumber || "",
    entry.dispatchDate || "",
    entry.estimatedDeliveryDate || "",
    entry.actualDeliveryDate || "",
    entry.notes || "",
    entry.updatedBy || "",
    createdAt
  );
};
app.get("/api/orders", ...authenticate((req, res) => {
  if (req.user.role === "admin") {
    assertStaffPermission(req, "manage_orders");
    const rows2 = database.prepare(`
      SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
      FROM orders o
      LEFT JOIN users u ON u.id = o.user_id
      ORDER BY o.created_at DESC
    `).all();
    const orders2 = attachShipmentHistoryToOrders(
      rows2.map((row) => hydrateOrder(row.data_json, row.created_at, {
        name: row.user_name,
        email: row.user_email,
        phone: row.user_phone
      }))
    );
    return res.json({ orders: orders2 });
  }
  const rows = database.prepare("SELECT data_json, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC").all(req.user.id);
  const orders = attachShipmentHistoryToOrders(
    rows.map((row) => hydrateOrder(row.data_json, row.created_at))
  );
  res.json({ orders });
}));
app.get("/api/orders/:orderId", ...authenticate((req, res) => {
  if (req.user.role === "admin") assertStaffPermission(req, "manage_orders");
  const row = database.prepare(`
    SELECT o.user_id, o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    WHERE o.id = ?
  `).get(req.params.orderId);
  if (!row || req.user.role !== "admin" && row.user_id !== req.user.id) {
    return fail(404, "Order not found");
  }
  const hydrated = hydrateOrder(row.data_json, row.created_at, req.user.role === "admin" ? {
    name: row.user_name,
    email: row.user_email,
    phone: row.user_phone
  } : void 0);
  const [order] = attachShipmentHistoryToOrders([hydrated]);
  res.json({ order });
}));
app.post("/api/orders", ...authenticate(async (req, res) => {
  const idempotencyKey = typeof req.body.idempotencyKey === "string" ? req.body.idempotencyKey.trim() : "";
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    fail(400, "A valid checkout request key is required");
  }
  const previousOrder = database.prepare("SELECT data_json FROM orders WHERE user_id = ? AND idempotency_key = ?").get(req.user.id, idempotencyKey);
  if (previousOrder) {
    return res.json({ order: JSON.parse(previousOrder.data_json) });
  }
  let paymentIntent;
  if (req.body.paymentMethod !== "COD") {
    const razorpayOrderId = typeof req.body.razorpay_order_id === "string" ? req.body.razorpay_order_id : "";
    const razorpayPaymentId = typeof req.body.razorpay_payment_id === "string" ? req.body.razorpay_payment_id : "";
    const razorpaySignature = typeof req.body.razorpay_signature === "string" ? req.body.razorpay_signature : "";
    const { credentials, error } = getRazorpayCredentials();
    if (!credentials) return fail(503, `Razorpay payment verification is unavailable. ${error} Restart the API after updating .env.`);
    const intent = database.prepare(`
      SELECT razorpay_order_id, amount_paise, data_json FROM payment_intents
      WHERE razorpay_order_id = ? AND user_id = ? AND status = 'pending'
    `).get(razorpayOrderId, req.user.id);
    if (!intent || !razorpayPaymentId || !razorpaySignature) {
      return fail(400, "A valid pending Razorpay payment is required");
    }
    paymentIntent = intent;
    const expectedSignature = createHmac("sha256", credentials.keySecret).update(`${razorpayOrderId}|${razorpayPaymentId}`).digest();
    const receivedSignature = Buffer.from(razorpaySignature, "hex");
    if (receivedSignature.length !== expectedSignature.length || !timingSafeEqual(receivedSignature, expectedSignature)) {
      fail(400, "Razorpay payment signature verification failed");
    }
    req.body = { ...JSON.parse(intent.data_json), razorpay_payment_id: razorpayPaymentId };
  }
  const address = req.body.address;
  let paymentMethod = req.body.paymentMethod;
  const deliverySpeed = req.body.deliverySpeed;
  const addressFields = ["fullName", "phone", "pincode", "city", "state", "street"];
  if (!address || typeof address !== "object" || addressFields.some((field) => typeof address[field] !== "string" || !address[field].trim()) || !["Home", "Work"].includes(address.type)) {
    fail(400, "A complete delivery address is required");
  }
  if (!/^\d{10,15}$/.test(address.phone.replace(/\D/g, "")) || !/^\d{6}$/.test(address.pincode)) {
    fail(400, "Enter a valid phone number and 6-digit postal code");
  }
  if (!["UPI", "Card", "Netbanking", "Wallet", "COD"].includes(paymentMethod)) fail(400, "Choose a valid payment method");
  if (!["standard", "express"].includes(deliverySpeed)) fail(400, "Choose a valid delivery speed");
  const cartRows = database.prepare(`
    SELECT c.item_id, c.product_id, c.quantity, c.selected_size, c.selected_color, p.data_json, p.stock, COALESCE(p.is_active, 1) AS is_active
    FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?
  `).all(req.user.id);
  if (cartRows.length === 0) fail(400, "Your cart is empty");
  if (cartRows.some((row) => row.is_active === 0)) fail(409, "A product in your bag is no longer available");
  if (cartRows.some((row) => row.quantity > row.stock)) fail(409, "A cart item no longer has enough stock");
  const products = cartRows.map((row) => JSON.parse(row.data_json));
  const cartLines = cartRows.map((row, index) => ({
    category: products[index].category,
    lineTotal: products[index].discountPrice * row.quantity
  }));
  const subtotal = cartLines.reduce((sum, line) => sum + line.lineTotal, 0);
  const discount = cartRows.reduce((sum, row, index) => sum + (products[index].originalPrice - products[index].discountPrice) * row.quantity, 0);
  const couponCode = typeof req.body.couponCode === "string" ? req.body.couponCode.trim().toUpperCase() : "";
  const couponEvaluation = couponCode ? evaluateCouponForCart(couponCode, cartLines, req.user.id) : null;
  const coupon = couponEvaluation?.coupon;
  const couponDiscount = couponEvaluation?.couponDiscount ?? 0;
  const deliveryFee = deliverySpeed === "express" ? 149 : subtotal > 999 ? 0 : 99;
  const giftWrap = req.body.giftWrap === true;
  const total = Math.max(0, subtotal - couponDiscount + deliveryFee + (giftWrap ? 99 : 0));
  if (paymentIntent) {
    const verifiedIntent = paymentIntent;
    if (verifiedIntent.amount_paise !== Math.round(total * 100)) {
      fail(409, "Your cart changed after payment started. Please contact support before retrying.");
    }
    let payment = await razorpayRequest(`/payments/${encodeURIComponent(String(req.body.razorpay_payment_id))}`, "GET");
    if (payment.order_id !== verifiedIntent.razorpay_order_id || payment.amount !== verifiedIntent.amount_paise) {
      fail(400, "Razorpay payment details do not match this order");
    }
    if (payment.status === "authorized") {
      payment = await razorpayRequest(`/payments/${encodeURIComponent(String(req.body.razorpay_payment_id))}/capture`, "POST", {
        amount: verifiedIntent.amount_paise,
        currency: "INR"
      });
    }
    if (payment.status !== "captured") fail(402, "Razorpay has not captured this payment. Your order was not placed.");
    let verifiedMethod;
    switch (payment.method) {
      case "upi":
        verifiedMethod = "UPI";
        break;
      case "card":
        verifiedMethod = "Card";
        break;
      case "netbanking":
        verifiedMethod = "Netbanking";
        break;
      case "wallet":
        verifiedMethod = "Wallet";
        break;
      default:
        return fail(402, "Razorpay returned an unsupported payment method. Your order was not confirmed.");
    }
    paymentMethod = verifiedMethod;
  }
  const now = /* @__PURE__ */ new Date();
  const location = findLocationByCityOrState(`${address.city}, ${address.state}`);
  const deliveryDays = location ? deliverySpeed === "express" ? location.expressDays : location.standardDays : deliverySpeed === "express" ? 2 : 4;
  const deliveryDate = new Date(now.getTime() + deliveryDays * 864e5);
  const id = `VYO-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
  const createdAt = now.toISOString();
  const estimatedDeliveryDate = deliveryDate.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const order = {
    id,
    date: now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
    createdAt,
    customerName: req.user.name || address.fullName,
    customerEmail: req.user.email || void 0,
    customerPhone: req.user.phone || address.phone,
    items: cartRows.map((row, index) => ({
      productId: row.product_id,
      name: products[index].name,
      price: products[index].discountPrice,
      quantity: row.quantity,
      size: row.selected_size || void 0,
      color: row.selected_color || void 0,
      image: products[index].primaryImage
    })),
    subtotal,
    discount,
    couponApplied: coupon?.code,
    couponDiscount,
    giftWrap,
    deliveryFee,
    total,
    paymentMethod,
    paymentStatus: paymentIntent ? "Paid" : "Pending COD",
    paymentId: paymentIntent ? String(req.body.razorpay_payment_id) : void 0,
    paymentOrderId: paymentIntent?.razorpay_order_id,
    shippingAddress: address,
    billingAddress: address,
    status: "placed",
    statusHistory: [{
      status: "placed",
      timestamp: createdAt,
      note: paymentIntent ? "Order placed with verified Razorpay payment" : "Order placed (Cash on Delivery)",
      updatedBy: req.user.name || "Customer"
    }],
    shipment: {
      shipmentStatus: "pending",
      estimatedDeliveryDate
    },
    estimatedDeliveryDate
  };
  database.exec("BEGIN IMMEDIATE");
  let paymentClaimed = false;
  try {
    const duplicateOrder = database.prepare(
      "SELECT data_json FROM orders WHERE user_id = ? AND idempotency_key = ?"
    ).get(req.user.id, idempotencyKey);
    if (duplicateOrder) {
      database.exec("COMMIT");
      return res.json({ order: JSON.parse(duplicateOrder.data_json) });
    }
    if (paymentIntent) {
      const claimedIntent = database.prepare(`
        UPDATE payment_intents SET status = 'processing'
        WHERE razorpay_order_id = ? AND user_id = ? AND status = 'pending'
      `).run(paymentIntent.razorpay_order_id, req.user.id);
      if (Number(claimedIntent.changes) !== 1) fail(409, "This payment has already been used for an order");
      paymentClaimed = true;
    }
    const activeUserRow = database.prepare("SELECT is_active FROM users WHERE id = ?").get(req.user.id);
    if (!activeUserRow || Number(activeUserRow.is_active ?? 1) === 0) {
      fail(403, "Your account has been deactivated and cannot place orders.");
    }
    const orderStamp = (/* @__PURE__ */ new Date()).toISOString();
    if (coupon) {
      if (coupon.perUserLimit !== null && coupon.perUserLimit !== void 0) {
        const currentUserUsage = database.prepare(
          "SELECT COUNT(*) AS count FROM coupon_usages WHERE coupon_code = ? COLLATE NOCASE AND user_id = ?"
        ).get(coupon.code, req.user.id);
        if (Number(currentUserUsage.count) >= coupon.perUserLimit) {
          fail(409, `You have already reached the per-customer usage limit (${coupon.perUserLimit}) for this coupon`);
        }
      }
      const couponClaim = database.prepare(`
        UPDATE coupons
        SET used_count = used_count + 1, updated_at = ?
        WHERE code = ? COLLATE NOCASE
          AND COALESCE(is_active, 1) = 1
          AND (usage_limit IS NULL OR used_count < usage_limit)
      `).run(orderStamp, coupon.code);
      if (Number(couponClaim.changes) !== 1) {
        fail(409, "This coupon is no longer available or has reached its usage limit");
      }
      const refreshedCouponRow = database.prepare(`
        SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
        FROM coupons WHERE code = ? COLLATE NOCASE
      `).get(coupon.code);
      const updatedCouponJson = hydrateCouponRow(refreshedCouponRow);
      database.prepare("UPDATE coupons SET data_json = ? WHERE code = ? COLLATE NOCASE").run(JSON.stringify(updatedCouponJson), coupon.code);
      const usageId = `CU-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
      database.prepare(`
        INSERT INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        usageId,
        coupon.code,
        order.id,
        req.user.id,
        req.user.name || address.fullName,
        req.user.email || "",
        couponDiscount,
        total,
        orderStamp
      );
    }
    const insertOrder = database.prepare(
      "INSERT INTO orders (id, user_id, status, data_json, idempotency_key) VALUES (?, ?, ?, ?, ?)"
    );
    const updateStock = database.prepare(
      "UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ? AND COALESCE(is_active, 1) = 1"
    );
    for (const row of cartRows) {
      const stockUpdate = updateStock.run(row.quantity, row.product_id, row.quantity);
      if (Number(stockUpdate.changes) !== 1) fail(409, "A cart item no longer has enough stock");
      const current = database.prepare("SELECT stock, sku, data_json FROM products WHERE id = ?").get(row.product_id);
      const currentProduct = JSON.parse(current.data_json);
      const newStock = Number(current.stock);
      const prevStock = newStock + row.quantity;
      currentProduct.stockQuantity = Math.max(0, newStock);
      currentProduct.inStock = currentProduct.stockQuantity > 0;
      currentProduct.updatedAt = orderStamp;
      database.prepare("UPDATE products SET data_json = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(currentProduct), orderStamp, row.product_id);
      recordInventoryLog({
        productId: row.product_id,
        sku: current.sku || currentProduct.sku || "",
        productName: currentProduct.name,
        previousQuantity: prevStock,
        adjustedQuantity: -row.quantity,
        newQuantity: currentProduct.stockQuantity,
        reason: "order_sale",
        note: `Order #${order.id}`,
        adminId: req.user.id,
        adminName: req.user.name || "Customer",
        createdAt: orderStamp
      });
    }
    insertOrder.run(order.id, req.user.id, order.status, JSON.stringify(order), idempotencyKey);
    if (paymentIntent) {
      const completedIntent = database.prepare(`
        UPDATE payment_intents SET status = 'completed', order_id = ?, payment_id = ?
        WHERE razorpay_order_id = ? AND status = 'processing'
      `).run(order.id, String(req.body.razorpay_payment_id), paymentIntent.razorpay_order_id);
      if (Number(completedIntent.changes) !== 1) fail(409, "This payment has already been used for an order");
    }
    database.prepare("DELETE FROM cart_items WHERE user_id = ?").run(req.user.id);
    database.prepare("UPDATE users SET club_points = club_points + ? WHERE id = ?").run(Math.round(total / 10), req.user.id);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    if (paymentIntent && paymentClaimed) {
      try {
        await razorpayRequest(`/payments/${encodeURIComponent(String(req.body.razorpay_payment_id))}/refund`, "POST", {
          amount: paymentIntent.amount_paise
        });
      } catch (refundError) {
        console.error("Could not automatically refund a captured payment after order creation failed:", refundError);
      }
    }
    throw error;
  }
  res.status(201).json({ order });
}));
var orderStatuses = [
  "placed",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled"
];
var allowedOrderTransitions = {
  placed: ["confirmed", "processing", "packed", "cancelled"],
  confirmed: ["processing", "packed", "cancelled"],
  processing: ["packed", "shipped", "cancelled"],
  packed: ["shipped", "out_for_delivery", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: []
};
var humanizeOrderStatus = (status) => status.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
app.patch("/api/orders/:orderId/status", ...authenticate((req, res) => {
  assertStaffPermission(req, "manage_orders");
  const nextStatus = req.body.status;
  const note = typeof req.body.note === "string" ? req.body.note.trim().slice(0, 300) : "";
  if (!orderStatuses.includes(nextStatus)) fail(400, "Invalid order status");
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  let updatedOrder = null;
  let previousStatusForAudit = null;
  database.exec("BEGIN IMMEDIATE");
  try {
    const row = database.prepare(`
      SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
      FROM orders o
      LEFT JOIN users u ON u.id = o.user_id
      WHERE o.id = ?
    `).get(req.params.orderId);
    if (row === void 0) return fail(404, "Order not found");
    const order = hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    });
    if (order.status === nextStatus) {
      database.exec("COMMIT");
      return res.json({ order });
    }
    const allowed = allowedOrderTransitions[order.status] || [];
    if (!allowed.includes(nextStatus)) {
      fail(400, `Cannot change order from ${humanizeOrderStatus(order.status)} to ${humanizeOrderStatus(nextStatus)}.`);
    }
    const previousStatus = order.status;
    previousStatusForAudit = previousStatus;
    if (nextStatus === "cancelled") {
      if (!order.stockRestored) {
        const restoreStock = database.prepare("UPDATE products SET stock = stock + ? WHERE id = ?");
        for (const item of order.items) {
          const prodRow = database.prepare("SELECT data_json, stock, sku FROM products WHERE id = ?").get(item.productId);
          if (prodRow) {
            const prevStock = Number(prodRow.stock);
            restoreStock.run(item.quantity, item.productId);
            const product = JSON.parse(prodRow.data_json);
            product.stockQuantity = Math.max(0, prevStock + item.quantity);
            product.inStock = product.stockQuantity > 0;
            product.updatedAt = nowIso;
            database.prepare("UPDATE products SET data_json = ?, stock = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(product), product.stockQuantity, nowIso, item.productId);
            recordInventoryLog({
              productId: item.productId,
              sku: prodRow.sku || product.sku || "",
              productName: product.name,
              previousQuantity: prevStock,
              adjustedQuantity: item.quantity,
              newQuantity: product.stockQuantity,
              reason: "order_cancel_restock",
              note: `Order #${order.id} cancelled`,
              adminId: req.user.id,
              adminName: req.user.name || req.user.email || "Administrator",
              createdAt: nowIso
            });
          }
        }
        order.stockRestored = true;
      }
      order.cancelledAt = nowIso;
      order.cancellationReason = note || "Cancelled by store administrator";
      order.shipment = {
        ...order.shipment,
        shipmentStatus: "cancelled"
      };
    } else if (nextStatus === "packed") {
      order.shipment = {
        ...order.shipment,
        shipmentStatus: "packed"
      };
    } else if (nextStatus === "shipped") {
      order.shipment = {
        ...order.shipment,
        shipmentStatus: "dispatched",
        dispatchDate: order.shipment?.dispatchDate || nowIso.slice(0, 10)
      };
    } else if (nextStatus === "out_for_delivery") {
      order.shipment = {
        ...order.shipment,
        shipmentStatus: "out_for_delivery"
      };
    } else if (nextStatus === "delivered") {
      const actualDate = order.shipment?.actualDeliveryDate || order.shipment?.deliveredDate || nowIso.slice(0, 10);
      order.shipment = {
        ...order.shipment,
        shipmentStatus: "delivered",
        deliveredDate: actualDate,
        actualDeliveryDate: actualDate
      };
    }
    order.status = nextStatus;
    order.statusHistory = [
      ...order.statusHistory || [],
      {
        status: nextStatus,
        timestamp: nowIso,
        note: note || (nextStatus === "cancelled" ? "Order cancelled and eligible inventory restored" : `Status updated to ${humanizeOrderStatus(nextStatus)}`),
        updatedBy: req.user.name || req.user.email || "Administrator"
      }
    ];
    const result = database.prepare("UPDATE orders SET status = ?, data_json = ? WHERE id = ? AND status = ?").run(nextStatus, JSON.stringify(order), req.params.orderId, previousStatus);
    if (Number(result.changes) !== 1) {
      fail(409, "Order status was updated concurrently. Please refresh and try again.");
    }
    if (["packed", "shipped", "out_for_delivery", "delivered", "cancelled"].includes(nextStatus) && order.shipment?.shipmentStatus) {
      recordShipmentHistory({
        orderId: order.id,
        shipmentStatus: order.shipment.shipmentStatus,
        courierName: order.shipment.courierName || order.courierName,
        trackingNumber: order.shipment.trackingNumber || order.trackingNumber,
        dispatchDate: order.shipment.dispatchDate,
        estimatedDeliveryDate: order.shipment.estimatedDeliveryDate || order.estimatedDeliveryDate,
        actualDeliveryDate: order.shipment.actualDeliveryDate || order.shipment.deliveredDate,
        notes: note || `Order status updated to ${humanizeOrderStatus(nextStatus)}`,
        updatedBy: req.user.name || req.user.email || "Administrator",
        createdAt: nowIso
      });
    }
    const [enriched] = attachShipmentHistoryToOrders([order]);
    updatedOrder = enriched;
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  recordAdminActivity(req, "order.status_updated", "order", req.params.orderId, { previousStatus: previousStatusForAudit, status: nextStatus });
  recordAdminActivity(req, "shipment.updated", "order", req.params.orderId, { status: updatedOrder?.shipment?.shipmentStatus || "" });
  res.json({ order: updatedOrder });
}));
var allowedShipmentStatuses = [
  "pending",
  "packed",
  "dispatched",
  "shipped",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "failed",
  "cancelled"
];
var allowedShipmentTransitions = {
  pending: ["packed", "dispatched", "shipped", "in_transit", "cancelled"],
  packed: ["dispatched", "shipped", "in_transit", "out_for_delivery", "cancelled"],
  dispatched: ["shipped", "in_transit", "out_for_delivery", "delivered", "failed"],
  shipped: ["in_transit", "out_for_delivery", "delivered", "failed"],
  in_transit: ["out_for_delivery", "delivered", "failed"],
  out_for_delivery: ["delivered", "failed"],
  failed: ["packed", "dispatched", "shipped", "in_transit", "out_for_delivery", "delivered", "cancelled"],
  delivered: [],
  cancelled: []
};
app.patch("/api/orders/:orderId/shipment", ...authenticate((req, res) => {
  assertStaffPermission(req, "manage_shipping");
  const body = req.body;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  let updatedOrder = null;
  database.exec("BEGIN IMMEDIATE");
  try {
    const row = database.prepare(`
      SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
      FROM orders o
      LEFT JOIN users u ON u.id = o.user_id
      WHERE o.id = ?
    `).get(req.params.orderId);
    if (row === void 0) return fail(404, "Order not found");
    const order = hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    });
    if (order.status === "cancelled") {
      fail(400, "Cannot update shipment details on a cancelled order");
    }
    const currentShipmentStatus = order.shipment?.shipmentStatus || "pending";
    let nextShipmentStatus = currentShipmentStatus;
    if (body.shipmentStatus !== void 0) {
      if (!allowedShipmentStatuses.includes(body.shipmentStatus)) {
        fail(400, "Invalid shipment status");
      }
      if (body.shipmentStatus !== currentShipmentStatus) {
        const allowedNext = allowedShipmentTransitions[currentShipmentStatus] || [];
        if (!allowedNext.includes(body.shipmentStatus)) {
          fail(
            400,
            `Cannot change shipment from ${humanizeOrderStatus(currentShipmentStatus)} to ${humanizeOrderStatus(body.shipmentStatus)}.`
          );
        }
        nextShipmentStatus = body.shipmentStatus;
      }
    }
    const courierName = typeof body.courierName === "string" ? body.courierName.trim().slice(0, 120) : order.shipment?.courierName;
    const trackingNumber = typeof body.trackingNumber === "string" ? body.trackingNumber.trim().slice(0, 120) : order.shipment?.trackingNumber;
    const rawDispatchDate = typeof body.dispatchDate === "string" ? body.dispatchDate.trim().slice(0, 40) : order.shipment?.dispatchDate;
    const dispatchDate = rawDispatchDate || (["dispatched", "shipped", "in_transit"].includes(nextShipmentStatus) ? nowIso.slice(0, 10) : void 0);
    const rawActualDeliveryDate = typeof body.actualDeliveryDate === "string" ? body.actualDeliveryDate.trim().slice(0, 40) : typeof body.deliveredDate === "string" ? body.deliveredDate.trim().slice(0, 40) : order.shipment?.actualDeliveryDate || order.shipment?.deliveredDate;
    const actualDeliveryDate = nextShipmentStatus === "delivered" ? rawActualDeliveryDate || nowIso.slice(0, 10) : rawActualDeliveryDate;
    const estimatedDeliveryDate = typeof body.estimatedDeliveryDate === "string" && body.estimatedDeliveryDate.trim() ? body.estimatedDeliveryDate.trim().slice(0, 60) : order.estimatedDeliveryDate;
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 300) : order.shipment?.notes;
    const adminActor = req.user.name || req.user.email || "Administrator";
    order.courierName = courierName || void 0;
    order.trackingNumber = trackingNumber || void 0;
    order.estimatedDeliveryDate = estimatedDeliveryDate;
    order.shipment = {
      ...order.shipment,
      courierName: courierName || void 0,
      trackingNumber: trackingNumber || void 0,
      shipmentStatus: nextShipmentStatus,
      dispatchDate: dispatchDate || void 0,
      estimatedDeliveryDate,
      deliveredDate: actualDeliveryDate || void 0,
      actualDeliveryDate: actualDeliveryDate || void 0,
      notes: notes || void 0
    };
    let syncedOrderStatus = null;
    if (nextShipmentStatus === "packed" && ["placed", "confirmed", "processing"].includes(order.status)) {
      syncedOrderStatus = "packed";
    } else if (["dispatched", "shipped", "in_transit"].includes(nextShipmentStatus) && ["placed", "confirmed", "processing", "packed"].includes(order.status)) {
      syncedOrderStatus = "shipped";
    } else if (nextShipmentStatus === "out_for_delivery" && ["placed", "confirmed", "processing", "packed", "shipped"].includes(order.status)) {
      syncedOrderStatus = "out_for_delivery";
    } else if (nextShipmentStatus === "delivered" && order.status !== "delivered" && order.status !== "cancelled") {
      syncedOrderStatus = "delivered";
    }
    if (syncedOrderStatus && syncedOrderStatus !== order.status) {
      order.status = syncedOrderStatus;
      order.statusHistory = [
        ...order.statusHistory || [],
        {
          status: syncedOrderStatus,
          timestamp: nowIso,
          note: notes || `Shipment updated to ${humanizeOrderStatus(nextShipmentStatus)}${courierName ? ` via ${courierName}` : ""}`,
          updatedBy: adminActor
        }
      ];
    }
    database.prepare("UPDATE orders SET status = ?, data_json = ? WHERE id = ?").run(order.status, JSON.stringify(order), req.params.orderId);
    recordShipmentHistory({
      orderId: order.id,
      shipmentStatus: nextShipmentStatus,
      courierName: courierName || void 0,
      trackingNumber: trackingNumber || void 0,
      dispatchDate: dispatchDate || void 0,
      estimatedDeliveryDate,
      actualDeliveryDate: actualDeliveryDate || void 0,
      notes: notes || `Shipment ${humanizeOrderStatus(nextShipmentStatus)}${courierName ? ` \xB7 ${courierName}` : ""}${trackingNumber ? ` (${trackingNumber})` : ""}`,
      updatedBy: adminActor,
      createdAt: nowIso
    });
    const [enriched] = attachShipmentHistoryToOrders([order]);
    updatedOrder = enriched;
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  res.json({ order: updatedOrder });
}));
var parseOrderTimeMs = (order) => {
  if (order.createdAt) {
    const ms = Date.parse(order.createdAt);
    if (!Number.isNaN(ms)) return ms;
  }
  const fallback = Date.parse(order.date);
  return Number.isNaN(fallback) ? 0 : fallback;
};
var getIsoWeekKey = (date) => {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((copy.getTime() - yearStart.getTime()) / 864e5 + 1) / 7);
  return {
    key: `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`,
    label: `W${weekNo} ${copy.getUTCFullYear()}`
  };
};
app.get("/api/admin/summary", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const orderRows = database.prepare("SELECT data_json, created_at FROM orders ORDER BY created_at DESC").all();
  const orders = orderRows.map((row) => hydrateOrder(row.data_json, row.created_at));
  const productRows = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products"
  ).all();
  const products = productRows.map(hydrateProductRow);
  const customers = database.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'customer'").get();
  const recordedRevenue = orders.reduce((total, order) => total + Number(order.total || 0), 0);
  res.json({
    customers: customers.count,
    products: products.length,
    orders: orders.length,
    revenue: recordedRevenue,
    recentOrders: effectiveStaffPermissions(req.user).includes("manage_orders") ? orders.slice(0, 6) : [],
    lowStock: products.filter((product) => product.stockQuantity < 15).sort((a, b) => a.stockQuantity - b.stockQuantity).slice(0, 8)
  });
}));
app.get("/api/admin/analytics", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const rawRange = String(req.query.range || "30d");
  const range = ["today", "yesterday", "7d", "30d", "90d", "thisMonth", "previousMonth", "thisYear", "1y", "all", "custom"].includes(rawRange) ? rawRange : "30d";
  const rawGranularity = String(req.query.granularity || "daily");
  const granularity = ["daily", "weekly", "monthly", "yearly"].includes(rawGranularity) ? rawGranularity : "daily";
  const now = /* @__PURE__ */ new Date();
  let startMs = null;
  let endMs = now.getTime();
  const queryStart = typeof req.query.startDate === "string" ? req.query.startDate.trim() : "";
  const queryEnd = typeof req.query.endDate === "string" ? req.query.endDate.trim() : "";
  if (range === "custom") {
    const parseDateOnly = (value) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
      const parsed = Date.parse(`${value}T00:00:00.000Z`);
      return Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value ? null : parsed;
    };
    const parsedStart = parseDateOnly(queryStart) ?? fail(400, "A valid custom start date is required");
    startMs = parsedStart;
    if (queryEnd) {
      const parsedEnd = parseDateOnly(queryEnd) ?? fail(400, "Custom end date must be valid");
      if (parsedEnd < parsedStart) fail(400, "Custom end date must not precede the start date");
      endMs = parsedEnd + 864e5 - 1;
    }
  } else if (range === "today") {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  } else if (range === "yesterday") {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1);
    endMs = startMs + 864e5 - 1;
  } else if (range === "thisMonth") {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  } else if (range === "previousMonth") {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1);
    endMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1;
  } else if (range === "thisYear") {
    startMs = Date.UTC(now.getUTCFullYear(), 0, 1);
  } else if (range === "7d") {
    startMs = now.getTime() - 7 * 864e5;
  } else if (range === "30d") {
    startMs = now.getTime() - 30 * 864e5;
  } else if (range === "90d") {
    startMs = now.getTime() - 90 * 864e5;
  } else if (range === "1y") {
    startMs = now.getTime() - 365 * 864e5;
  }
  const orderRows = database.prepare(`
    SELECT o.user_id, o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    ORDER BY o.created_at DESC
  `).all();
  const allOrders = orderRows.map((row) => ({
    userId: row.user_id,
    order: hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    })
  }));
  const productRows = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products"
  ).all();
  const products = productRows.map(hydrateProductRow);
  const productById = new Map(products.map((product) => [product.id, product]));
  const categoryRows = database.prepare("SELECT id, label FROM categories").all();
  const categoryLabelMap = new Map(categoryRows.map((row) => [row.id, row.label || row.id]));
  const customerRows = database.prepare(`
    SELECT id, name, email, phone, club_tier, created_at
    FROM users
    WHERE role = 'customer'
    ORDER BY created_at DESC
  `).all();
  const inRange = (ms) => startMs === null ? true : ms >= startMs && ms <= endMs;
  const periodOrders = allOrders.filter(({ order }) => inRange(parseOrderTimeMs(order)));
  const activeOrders = periodOrders.filter(({ order }) => order.status !== "cancelled");
  const cancelledInPeriod = periodOrders.filter(({ order }) => order.status === "cancelled");
  const recordedRevenue = periodOrders.reduce((sum, { order }) => sum + Number(order.total || 0), 0);
  const totalRevenue = activeOrders.reduce((sum, { order }) => sum + order.total, 0);
  const grossRevenue = activeOrders.reduce(
    (sum, { order }) => sum + order.subtotal + order.discount,
    0
  );
  const cancelledRevenue = cancelledInPeriod.reduce((sum, { order }) => sum + order.total, 0);
  const totalDiscounts = activeOrders.reduce((sum, { order }) => sum + order.discount + order.couponDiscount, 0);
  const pendingOrders = periodOrders.filter(({ order }) => ["placed", "confirmed"].includes(order.status)).length;
  const processingOrders = periodOrders.filter(({ order }) => ["processing", "packed"].includes(order.status)).length;
  const shippedOrders = periodOrders.filter(({ order }) => ["shipped", "out_for_delivery"].includes(order.status)).length;
  const deliveredOrders = periodOrders.filter(({ order }) => order.status === "delivered").length;
  const cancelledOrders = cancelledInPeriod.length;
  const lowStockList = products.filter((product) => product.stockQuantity < 15).sort((a, b) => a.stockQuantity - b.stockQuantity);
  const outOfStockCount = products.filter((product) => product.stockQuantity === 0).length;
  let previousRevenue = 0;
  let previousRecordedRevenue = 0;
  let previousOrdersCount = 0;
  let previousCustomersCount = 0;
  let revenueChangePercent = null;
  let recordedRevenueChangePercent = null;
  let ordersChangePercent = null;
  let customersChangePercent = null;
  if (startMs !== null && endMs > startMs) {
    const duration = endMs - startMs;
    let prevStart = startMs - duration;
    let prevEnd = startMs - 1;
    if (range === "today" || range === "yesterday") {
      prevStart = startMs - 864e5;
      prevEnd = endMs - 864e5;
    } else if (range === "thisMonth") {
      prevStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1);
      const previousMonthEnd = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1;
      prevEnd = Math.min(prevStart + duration, previousMonthEnd);
    } else if (range === "previousMonth") {
      prevStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1);
      prevEnd = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1) - 1;
    } else if (range === "thisYear") {
      prevStart = Date.UTC(now.getUTCFullYear() - 1, 0, 1);
      const endDate = new Date(endMs);
      const previousMonthLastDay = new Date(Date.UTC(now.getUTCFullYear() - 1, endDate.getUTCMonth() + 1, 0)).getUTCDate();
      prevEnd = Date.UTC(
        now.getUTCFullYear() - 1,
        endDate.getUTCMonth(),
        Math.min(endDate.getUTCDate(), previousMonthLastDay),
        endDate.getUTCHours(),
        endDate.getUTCMinutes(),
        endDate.getUTCSeconds(),
        endDate.getUTCMilliseconds()
      );
    }
    const prevPeriodOrders = allOrders.filter(({ order }) => {
      const ms = parseOrderTimeMs(order);
      return ms >= prevStart && ms <= prevEnd;
    });
    const previousActiveOrders = prevPeriodOrders.filter(({ order }) => order.status !== "cancelled");
    previousRevenue = previousActiveOrders.reduce((sum, { order }) => sum + order.total, 0);
    previousRecordedRevenue = prevPeriodOrders.reduce((sum, { order }) => sum + Number(order.total || 0), 0);
    previousOrdersCount = prevPeriodOrders.length;
    previousCustomersCount = customerRows.filter((customer) => {
      const iso = sqliteTimestampToIso(customer.created_at);
      const ms = iso ? Date.parse(iso) : 0;
      return ms >= prevStart && ms <= prevEnd;
    }).length;
    const currentCustomersInRange = customerRows.filter((customer) => {
      const iso = sqliteTimestampToIso(customer.created_at);
      const ms = iso ? Date.parse(iso) : 0;
      return ms >= startMs && ms <= endMs;
    }).length;
    revenueChangePercent = previousRevenue > 0 ? Math.round((totalRevenue - previousRevenue) / previousRevenue * 1e3) / 10 : null;
    recordedRevenueChangePercent = previousRecordedRevenue > 0 ? Math.round((recordedRevenue - previousRecordedRevenue) / previousRecordedRevenue * 1e3) / 10 : null;
    ordersChangePercent = previousOrdersCount > 0 ? Math.round((periodOrders.length - previousOrdersCount) / previousOrdersCount * 1e3) / 10 : null;
    customersChangePercent = previousCustomersCount > 0 ? Math.round((currentCustomersInRange - previousCustomersCount) / previousCustomersCount * 1e3) / 10 : null;
  }
  const buckets = /* @__PURE__ */ new Map();
  const makeBucketInfo = (date) => {
    if (granularity === "daily") {
      const key2 = date.toISOString().slice(0, 10);
      const label = date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
      return { key: key2, label };
    }
    if (granularity === "weekly") {
      return getIsoWeekKey(date);
    }
    if (granularity === "monthly") {
      const key2 = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      const label = date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
      return { key: key2, label };
    }
    const key = String(date.getUTCFullYear());
    return { key, label: key };
  };
  if (granularity === "daily") {
    const days = range === "today" || range === "yesterday" ? 1 : range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : range === "thisMonth" ? now.getUTCDate() : range === "previousMonth" ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate() : 14;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(endMs - i * 864e5);
      const info = makeBucketInfo(d);
      if (!buckets.has(info.key)) {
        buckets.set(info.key, { ...info, revenue: 0, orders: 0, cancelled: 0 });
      }
    }
  } else if (granularity === "monthly") {
    const months = range === "1y" || range === "all" ? 12 : 6;
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const info = makeBucketInfo(d);
      if (!buckets.has(info.key)) {
        buckets.set(info.key, { ...info, revenue: 0, orders: 0, cancelled: 0 });
      }
    }
  }
  for (const { order } of periodOrders) {
    const ms = parseOrderTimeMs(order);
    if (!ms) continue;
    const info = makeBucketInfo(new Date(ms));
    const entry = buckets.get(info.key) || { ...info, revenue: 0, orders: 0, cancelled: 0 };
    entry.orders += 1;
    entry.revenue += Number(order.total || 0);
    if (order.status === "cancelled") entry.cancelled += 1;
    buckets.set(info.key, entry);
  }
  const revenueSeries = Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
  const categoryStats = /* @__PURE__ */ new Map();
  const productStats = /* @__PURE__ */ new Map();
  for (const { order } of activeOrders) {
    for (const item of order.items) {
      const product = productById.get(item.productId);
      const categoryId = product?.category || "other";
      const categoryLabel = categoryLabelMap.get(categoryId) || humanizeOrderStatus(categoryId);
      const lineRevenue = item.price * item.quantity;
      const catEntry = categoryStats.get(categoryId) || {
        categoryId,
        label: categoryLabel,
        unitsSold: 0,
        revenue: 0,
        orderIds: /* @__PURE__ */ new Set()
      };
      catEntry.unitsSold += item.quantity;
      catEntry.revenue += lineRevenue;
      catEntry.orderIds.add(order.id);
      categoryStats.set(categoryId, catEntry);
      const prodEntry = productStats.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        category: categoryLabel,
        image: product?.primaryImage || item.image || "",
        unitsSold: 0,
        revenue: 0,
        currentStock: product?.stockQuantity ?? 0
      };
      prodEntry.unitsSold += item.quantity;
      prodEntry.revenue += lineRevenue;
      productStats.set(item.productId, prodEntry);
    }
  }
  const categorySales = Array.from(categoryStats.values()).map(({ orderIds, ...rest }) => ({ ...rest, ordersCount: orderIds.size })).sort((a, b) => b.revenue - a.revenue);
  const bestSellers = Array.from(productStats.values()).sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue).slice(0, 8);
  const customerSpendMap = /* @__PURE__ */ new Map();
  for (const { userId, order } of allOrders) {
    const prev = customerSpendMap.get(userId) || { count: 0, spent: 0 };
    prev.count += 1;
    if (order.status !== "cancelled") prev.spent += order.total;
    customerSpendMap.set(userId, prev);
  }
  const recentCustomers = customerRows.slice(0, 8).map((customer) => {
    const spend = customerSpendMap.get(customer.id) || { count: 0, spent: 0 };
    return {
      id: customer.id,
      name: customer.name,
      email: customer.email.endsWith("@phone.vyora.invalid") ? "" : customer.email,
      phone: customer.phone || "",
      clubTier: customer.club_tier === "Platinum" || customer.club_tier === "Gold" ? customer.club_tier : "Silver",
      createdAt: sqliteTimestampToIso(customer.created_at) || customer.created_at,
      orderCount: spend.count,
      totalSpent: spend.spent
    };
  });
  const payload = {
    range,
    granularity,
    startDate: queryStart || void 0,
    endDate: queryEnd || void 0,
    kpis: {
      recordedRevenue,
      totalRevenue,
      grossRevenue,
      cancelledRevenue,
      totalDiscounts,
      totalOrders: periodOrders.length,
      totalCustomers: customerRows.length,
      totalProducts: products.length,
      pendingOrders,
      processingOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      lowStockProducts: lowStockList.length,
      outOfStockProducts: outOfStockCount,
      avgOrderValue: activeOrders.length > 0 ? Math.round(totalRevenue / activeOrders.length) : 0
    },
    comparison: {
      revenueChangePercent,
      recordedRevenueChangePercent,
      ordersChangePercent,
      customersChangePercent,
      previousRevenue,
      previousOrders: previousOrdersCount,
      previousCustomers: previousCustomersCount
    },
    revenueSeries,
    categorySales,
    bestSellers,
    recentOrders: periodOrders.slice(0, 6).map(({ order }) => order),
    recentCustomers,
    lowStock: products.filter((product) => product.stockQuantity < 15).sort((a, b) => a.stockQuantity - b.stockQuantity).slice(0, 10)
  };
  if (!effectiveStaffPermissions(req.user).includes("manage_orders")) payload.recentOrders = [];
  if (!effectiveStaffPermissions(req.user).includes("manage_customers")) payload.recentCustomers = [];
  res.json(payload);
}));
app.get("/api/admin/overview", ...authenticate((req, res) => {
  assertStaffPermission(req, "view_overview");
  const orderRows = database.prepare("SELECT data_json, created_at FROM orders ORDER BY created_at DESC").all();
  const orders = orderRows.map((row) => hydrateOrder(row.data_json, row.created_at));
  const productRows = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products"
  ).all();
  const products = productRows.map(hydrateProductRow);
  const customerRows = database.prepare(`
    SELECT id, name, email, phone, club_tier, created_at
    FROM users WHERE role = 'customer' ORDER BY created_at DESC
  `).all();
  const customerOrderRows = database.prepare(`
    SELECT user_id, data_json, created_at FROM orders WHERE user_id IS NOT NULL
  `).all();
  const customerSpend = /* @__PURE__ */ new Map();
  for (const row of customerOrderRows) {
    const order = hydrateOrder(row.data_json, row.created_at);
    const current = customerSpend.get(row.user_id) || { orders: 0, spend: 0, lastOrder: null };
    current.orders += 1;
    if (order.status !== "cancelled") current.spend += Number(order.total || 0);
    const time = parseOrderTimeMs(order);
    if (!current.lastOrder || time > Date.parse(current.lastOrder)) current.lastOrder = order.createdAt || order.date;
    customerSpend.set(row.user_id, current);
  }
  const categories = database.prepare("SELECT id, label FROM categories ORDER BY label COLLATE NOCASE").all();
  const categoryCounts = /* @__PURE__ */ new Map();
  for (const product of products) categoryCounts.set(product.category, (categoryCounts.get(product.category) || 0) + 1);
  const monthMap = /* @__PURE__ */ new Map();
  const now = /* @__PURE__ */ new Date();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const monthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = `${monthDate.getUTCFullYear()}-${String(monthDate.getUTCMonth() + 1).padStart(2, "0")}`;
    monthMap.set(key, { month: monthDate.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }) + ` ${monthDate.getUTCFullYear()}`, orders: 0, revenue: 0 });
  }
  for (const order of orders) {
    const timestamp = parseOrderTimeMs(order);
    if (!timestamp) continue;
    const date = new Date(timestamp);
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    const month = monthMap.get(key);
    if (month) {
      month.orders += 1;
      month.revenue += Number(order.total || 0);
    }
  }
  const pending = orders.filter((order) => ["placed", "confirmed"].includes(order.status)).length;
  res.json({
    stats: {
      revenue: orders.reduce((sum, order) => sum + Number(order.total || 0), 0),
      orders: orders.length,
      customers: customerRows.length,
      products: products.length,
      lowStock: products.filter((product) => product.stockQuantity < 15).length,
      pending
    },
    monthlySales: Array.from(monthMap.values()),
    categories: categories.map((category) => ({ id: category.id, label: category.label, products: categoryCounts.get(category.id) || 0 })),
    customers: customerRows.map((customer) => {
      const activity = customerSpend.get(customer.id) || { orders: 0, spend: 0, lastOrder: null };
      return {
        id: customer.id,
        name: customer.name,
        email: customer.email.endsWith("@phone.vyora.invalid") ? "" : customer.email,
        phone: customer.phone || "",
        tier: ["Silver", "Gold", "Platinum"].includes(customer.club_tier) ? customer.club_tier : "Silver",
        joined: sqliteTimestampToIso(customer.created_at) || customer.created_at,
        orders: activity.orders,
        spend: activity.spend,
        lastOrder: activity.lastOrder
      };
    })
  });
}));
var normalizeAndValidateSku = (rawSku, category, excludeProductId) => {
  const cleaned = typeof rawSku === "string" ? rawSku.trim().toUpperCase() : "";
  const sku = cleaned || generateUniqueSku(category);
  if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(sku)) {
    fail(400, "SKU must be 2\u201340 characters using letters, numbers, hyphens, or underscores.");
  }
  const conflict = excludeProductId ? database.prepare("SELECT id FROM products WHERE sku = ? COLLATE NOCASE AND id <> ?").get(sku, excludeProductId) : database.prepare("SELECT id FROM products WHERE sku = ? COLLATE NOCASE").get(sku);
  if (conflict) {
    fail(409, `SKU "${sku}" is already assigned to another product.`);
  }
  return sku;
};
var saveProduct = (product, isNew) => {
  const isActiveInt = product.isActive === false ? 0 : 1;
  const threshold = Number.isInteger(product.lowStockThreshold) ? Number(product.lowStockThreshold) : 10;
  const updatedAt = product.updatedAt || (/* @__PURE__ */ new Date()).toISOString();
  const payload = {
    ...product,
    isActive: isActiveInt === 1,
    lowStockThreshold: threshold,
    updatedAt
  };
  const statement = isNew ? database.prepare(`
        INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `) : database.prepare(`
        UPDATE products
        SET category = ?, name = ?, price = ?, stock = ?, sku = ?, is_active = ?, low_stock_threshold = ?, updated_at = ?, data_json = ?
        WHERE id = ?
      `);
  if (isNew) {
    statement.run(
      payload.id,
      payload.category,
      payload.name,
      payload.discountPrice,
      payload.stockQuantity,
      payload.sku || "",
      isActiveInt,
      threshold,
      updatedAt,
      JSON.stringify(payload)
    );
  } else {
    statement.run(
      payload.category,
      payload.name,
      payload.discountPrice,
      payload.stockQuantity,
      payload.sku || "",
      isActiveInt,
      threshold,
      updatedAt,
      JSON.stringify(payload),
      payload.id
    );
  }
};
app.get("/api/admin/products", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const rows = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY updated_at DESC, rowid ASC"
  ).all();
  res.json({ products: rows.map(hydrateProductRow) });
}));
app.post("/api/admin/products", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const product = req.body;
  if (!product || typeof product.name !== "string" || !product.name.trim() || product.name.length > 200 || typeof product.category !== "string" || !database.prepare("SELECT id FROM categories WHERE id = ?").get(product.category) || !Number.isFinite(product.originalPrice) || product.originalPrice < 0 || !Number.isFinite(product.discountPrice) || product.discountPrice < 0 || product.discountPrice > product.originalPrice || !Number.isInteger(product.stockQuantity) || product.stockQuantity < 0 || !Array.isArray(product.images) || product.images.some(
    (image) => typeof image !== "string" || image.length > 5e5
  )) {
    fail(400, "Product name, price, and stock are required");
  }
  const threshold = product.lowStockThreshold === void 0 ? 10 : Number(product.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 1e4) {
    fail(400, "Low stock threshold must be a whole number between 0 and 10,000");
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const sku = normalizeAndValidateSku(product.sku, product.category);
  const saved = {
    ...product,
    id: `vyo-${randomUUID()}`,
    sku,
    isActive: product.isActive !== false,
    lowStockThreshold: threshold,
    inStock: product.stockQuantity > 0,
    updatedAt: nowIso
  };
  database.exec("BEGIN IMMEDIATE");
  try {
    saveProduct(saved, true);
    if (saved.stockQuantity > 0) {
      recordInventoryLog({
        productId: saved.id,
        sku,
        productName: saved.name,
        previousQuantity: 0,
        adjustedQuantity: saved.stockQuantity,
        newQuantity: saved.stockQuantity,
        reason: "restock",
        note: "Initial product creation stock",
        adminId: req.user.id,
        adminName: req.user.name || req.user.email || "Administrator",
        createdAt: nowIso
      });
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  recordAdminActivity(req, "product.created", "product", saved.id, { productName: saved.name, category: saved.category, sku: saved.sku });
  res.status(201).json({ product: saved });
}));
app.put("/api/admin/products/:productId", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const product = req.body;
  if (!product || product.id !== req.params.productId || typeof product.name !== "string" || !product.name.trim() || product.name.length > 200 || typeof product.category !== "string" || !database.prepare("SELECT id FROM categories WHERE id = ?").get(product.category) || !Number.isFinite(product.originalPrice) || product.originalPrice < 0 || !Number.isFinite(product.discountPrice) || product.discountPrice < 0 || product.discountPrice > product.originalPrice || !Number.isInteger(product.stockQuantity) || product.stockQuantity < 0 || !Array.isArray(product.images) || product.images.some(
    (image) => typeof image !== "string" || image.length > 5e5
  )) {
    fail(400, "Product update is invalid");
  }
  const existingRow = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold FROM products WHERE id = ?"
  ).get(product.id);
  if (!existingRow) return fail(404, "Product not found");
  const threshold = product.lowStockThreshold === void 0 ? Number(existingRow.low_stock_threshold ?? 10) : Number(product.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 1e4) {
    fail(400, "Low stock threshold must be a whole number between 0 and 10,000");
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const sku = normalizeAndValidateSku(product.sku ?? existingRow.sku, product.category, product.id);
  const updated = {
    ...product,
    sku,
    isActive: product.isActive === void 0 ? existingRow.is_active !== 0 : product.isActive !== false,
    lowStockThreshold: threshold,
    inStock: product.stockQuantity > 0,
    updatedAt: nowIso
  };
  database.exec("BEGIN IMMEDIATE");
  try {
    saveProduct(updated, false);
    recordAdminActivity(
      req,
      "product.updated",
      "product",
      updated.id,
      {
        productName: updated.name,
        category: updated.category
      }
    );
    const delta = updated.stockQuantity - Number(existingRow.stock);
    if (delta !== 0) {
      recordInventoryLog({
        productId: updated.id,
        sku,
        productName: updated.name,
        previousQuantity: Number(existingRow.stock),
        adjustedQuantity: delta,
        newQuantity: updated.stockQuantity,
        reason: "manual",
        note: "Updated via product catalog editor",
        adminId: req.user.id,
        adminName: req.user.name || req.user.email || "Administrator",
        createdAt: nowIso
      });
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  res.json({ product: updated });
}));
app.patch("/api/admin/products/:productId/visibility", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  if (typeof req.body.isActive !== "boolean") fail(400, "Specify whether the product is active");
  const row = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?"
  ).get(req.params.productId);
  if (!row) return fail(404, "Product not found");
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const product = hydrateProductRow(row);
  product.isActive = req.body.isActive;
  product.updatedAt = nowIso;
  database.prepare("UPDATE products SET is_active = ?, updated_at = ?, data_json = ? WHERE id = ?").run(req.body.isActive ? 1 : 0, nowIso, JSON.stringify(product), req.params.productId);
  recordAdminActivity(req, "product.visibility_changed", "product", product.id, {
    productName: product.name,
    isActive: product.isActive
  });
  res.json({ product });
}));
app.patch("/api/admin/products/:productId/sku", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const rawSku = typeof req.body.sku === "string" ? req.body.sku.trim().toUpperCase() : "";
  if (!rawSku) fail(400, "Enter a valid SKU");
  const row = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?"
  ).get(req.params.productId);
  if (!row) return fail(404, "Product not found");
  const product = hydrateProductRow(row);
  const sku = normalizeAndValidateSku(rawSku, product.category, product.id);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  product.sku = sku;
  product.updatedAt = nowIso;
  database.prepare("UPDATE products SET sku = ?, updated_at = ?, data_json = ? WHERE id = ?").run(sku, nowIso, JSON.stringify(product), req.params.productId);
  res.json({ product });
}));
app.patch("/api/admin/products/:productId/threshold", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const threshold = Number(req.body.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 1e4) {
    fail(400, "Low stock threshold must be a whole number between 0 and 10,000");
  }
  const row = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?"
  ).get(req.params.productId);
  if (!row) return fail(404, "Product not found");
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const product = hydrateProductRow(row);
  product.lowStockThreshold = threshold;
  product.updatedAt = nowIso;
  database.prepare("UPDATE products SET low_stock_threshold = ?, updated_at = ?, data_json = ? WHERE id = ?").run(threshold, nowIso, JSON.stringify(product), req.params.productId);
  res.json({ product });
}));
app.delete("/api/admin/products/:productId", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const product = database.prepare("SELECT name,sku FROM products WHERE id=?").get(req.params.productId);
  database.prepare("DELETE FROM cart_items WHERE product_id = ?").run(req.params.productId);
  database.prepare("DELETE FROM wishlists WHERE product_id = ?").run(req.params.productId);
  const result = database.prepare("DELETE FROM products WHERE id = ?").run(req.params.productId);
  if (Number(result.changes) === 0) fail(404, "Product not found");
  recordAdminActivity(req, "product.deleted", "product", req.params.productId, { productName: product?.name || "", sku: product?.sku || "" });
  res.json({ success: true });
}));
var mapInventoryLogRow = (row) => ({
  id: row.id,
  productId: row.product_id,
  sku: row.sku,
  productName: row.product_name,
  previousQuantity: Number(row.previous_quantity),
  adjustedQuantity: Number(row.adjusted_quantity),
  newQuantity: Number(row.new_quantity),
  reason: row.reason,
  note: row.note || void 0,
  adminId: row.admin_id || void 0,
  adminName: row.admin_name || void 0,
  createdAt: sqliteTimestampToIso(row.created_at) || row.created_at
});
app.get("/api/admin/inventory", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const rows = database.prepare(
    "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY stock ASC, name ASC"
  ).all();
  const products = rows.map(hydrateProductRow);
  const logRows = database.prepare(
    "SELECT * FROM inventory_logs ORDER BY created_at DESC, rowid DESC LIMIT 100"
  ).all();
  const totalUnits = products.reduce((sum, item) => sum + item.stockQuantity, 0);
  const activeSkus = products.filter((item) => item.isActive !== false).length;
  const defaultLowStockThreshold = readAdminSettings().lowStockThreshold;
  const lowStockCount = products.filter(
    (item) => item.stockQuantity > 0 && item.stockQuantity <= (item.lowStockThreshold || defaultLowStockThreshold)
  ).length;
  const outOfStockCount = products.filter((item) => item.stockQuantity === 0).length;
  res.json({
    summary: {
      totalSkus: products.length,
      activeSkus,
      totalUnits,
      lowStockCount,
      outOfStockCount
    },
    products,
    logs: logRows.map(mapInventoryLogRow)
  });
}));
var adminAdjustmentReasons = /* @__PURE__ */ new Set([
  "restock",
  "damaged",
  "returned",
  "correction",
  "manual"
]);
app.post("/api/admin/inventory/adjust", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const productId = typeof req.body.productId === "string" ? req.body.productId.trim() : "";
  const adjustment = Number(req.body.adjustment);
  const reason = req.body.reason;
  const note = typeof req.body.note === "string" ? req.body.note.trim().slice(0, 300) : "";
  if (!productId) fail(400, "Select a product to adjust");
  if (!Number.isInteger(adjustment) || adjustment === 0 || Math.abs(adjustment) > 1e5) {
    fail(400, "Enter a valid non-zero whole number adjustment");
  }
  if (!adminAdjustmentReasons.has(reason)) {
    fail(400, "Choose a valid inventory adjustment reason");
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  let updatedProduct = null;
  let logEntry = null;
  database.exec("BEGIN IMMEDIATE");
  try {
    const row = database.prepare(
      "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?"
    ).get(productId);
    if (!row) return fail(404, "Product not found");
    const previousQuantity = Number(row.stock);
    const newQuantity = previousQuantity + adjustment;
    if (newQuantity < 0) {
      fail(400, `Cannot reduce stock below 0. Available stock is ${previousQuantity}.`);
    }
    const product = hydrateProductRow(row);
    product.stockQuantity = newQuantity;
    product.inStock = newQuantity > 0;
    product.updatedAt = nowIso;
    database.prepare("UPDATE products SET stock = ?, updated_at = ?, data_json = ? WHERE id = ?").run(newQuantity, nowIso, JSON.stringify(product), productId);
    logEntry = recordInventoryLog({
      productId,
      sku: product.sku || "",
      productName: product.name,
      previousQuantity,
      adjustedQuantity: adjustment,
      newQuantity,
      reason,
      note,
      adminId: req.user.id,
      adminName: req.user.name || req.user.email || "Administrator",
      createdAt: nowIso
    });
    updatedProduct = product;
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  recordAdminActivity(req, "inventory.adjusted", "product", productId, { productName: logEntry?.productName, adjustment, reason, newQuantity: logEntry?.newQuantity });
  res.json({ product: updatedProduct, log: logEntry });
}));
app.get("/api/admin/inventory/logs", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const productId = typeof req.query.productId === "string" ? req.query.productId.trim() : "";
  const reason = typeof req.query.reason === "string" ? req.query.reason.trim() : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const rawLimit = Number(req.query.limit || 200);
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 200;
  let rows = database.prepare(
    "SELECT * FROM inventory_logs ORDER BY created_at DESC, rowid DESC LIMIT ?"
  ).all(limit);
  if (productId) rows = rows.filter((r) => r.product_id === productId);
  if (reason && reason !== "all") rows = rows.filter((r) => r.reason === reason);
  if (search) {
    rows = rows.filter(
      (r) => [r.product_name, r.sku, r.note, r.admin_name, r.reason].some(
        (val) => (val || "").toLowerCase().includes(search)
      )
    );
  }
  res.json({ logs: rows.map(mapInventoryLogRow) });
}));
app.get("/api/admin/settings", ...authenticate((req, res) => {
  assertStaffPermission(req, "manage_settings");
  res.json(readAdminSettings());
}));
app.put("/api/admin/settings", ...authenticate((req, res) => {
  assertStaffPermission(req, "manage_settings");
  const threshold = Number(req.body?.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > 500) fail(400, "Low-stock threshold must be a whole number from 1 to 500");
  const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  const settings = { lowStockThreshold: threshold, updatedAt };
  writeCmsSettings("admin_settings", JSON.stringify(settings));
  recordAdminActivity(req, "settings.updated", "admin_settings", "low_stock_threshold", { lowStockThreshold: threshold });
  res.json(settings);
}));
app.post("/api/admin/categories", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const id = typeof req.body.id === "string" ? req.body.id.trim().toLowerCase() : "";
  const label = typeof req.body.label === "string" ? req.body.label.trim() : "";
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  const image = typeof req.body.image === "string" ? req.body.image.trim() : "";
  if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(id) || id === "all" || label.length < 2 || label.length > 100 || description.length > 1e3 || image.length > 2e3) {
    fail(400, "Category name, identifier, or description is invalid");
  }
  try {
    database.prepare("INSERT INTO categories (id, label, description, image) VALUES (?, ?, ?, ?)").run(id, label, description, image);
  } catch (error) {
    if (error.message.includes("UNIQUE")) fail(409, "A category with that identifier already exists");
    throw error;
  }
  recordAdminActivity(req, "category.created", "category", id, { label });
  res.status(201).json({ category: { id, label, description, image } });
}));
app.put("/api/admin/categories/:categoryId", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const label = typeof req.body.label === "string" ? req.body.label.trim() : "";
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  const image = typeof req.body.image === "string" ? req.body.image.trim() : "";
  if (label.length < 2 || label.length > 100 || description.length > 1e3 || image.length > 2e3) {
    fail(400, "Category name, description, or image is invalid");
  }
  const result = database.prepare(
    "UPDATE categories SET label = ?, description = ?, image = ? WHERE id = ?"
  ).run(label, description, image, req.params.categoryId);
  if (Number(result.changes) === 0) fail(404, "Category not found");
  recordAdminActivity(req, "category.updated", "category", req.params.categoryId, { label });
  res.json({ category: { id: req.params.categoryId, label, description, image } });
}));
app.delete("/api/admin/categories/:categoryId", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const productCount = database.prepare("SELECT COUNT(*) AS count FROM products WHERE category = ?").get(req.params.categoryId);
  if (productCount.count > 0) fail(409, "Move or delete this category\u2019s products before removing it");
  const referencedCoupon = database.prepare("SELECT code, data_json FROM coupons").all().find((row) => {
    try {
      const coupon = JSON.parse(row.data_json);
      return Array.isArray(coupon.applicableCategories) && coupon.applicableCategories.includes(req.params.categoryId);
    } catch {
      return false;
    }
  });
  if (referencedCoupon) fail(409, `Remove this category from coupon ${referencedCoupon.code} before deleting it`);
  const referencedBanner = database.prepare("SELECT id, data_json FROM home_banners").all().find((row) => {
    try {
      const banner = JSON.parse(row.data_json);
      return banner.category === req.params.categoryId || banner.secondaryCategory === req.params.categoryId;
    } catch {
      return false;
    }
  });
  if (referencedBanner) fail(409, `Remove this category from homepage campaign ${referencedBanner.id} before deleting it`);
  const result = database.prepare("DELETE FROM categories WHERE id = ?").run(req.params.categoryId);
  if (Number(result.changes) === 0) fail(404, "Category not found");
  recordAdminActivity(req, "category.deleted", "category", req.params.categoryId);
  res.json({ success: true });
}));
var buildAdminCustomer = (row, userOrders) => {
  const nonCancelled = userOrders.filter((o) => o.status !== "cancelled");
  const cancelled = userOrders.filter((o) => o.status === "cancelled");
  const lifetimeSpent = nonCancelled.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const avgOrderValue = nonCancelled.length > 0 ? Math.round(lifetimeSpent / nonCancelled.length) : 0;
  const sortedDates = userOrders.map((o) => o.createdAt || sqliteTimestampToIso(o.date) || "").filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a));
  const addresses = JSON.parse(String(row.addresses_json || "[]"));
  return {
    id: row.id,
    name: row.name,
    email: row.email.endsWith("@phone.vyora.invalid") ? "" : row.email,
    phone: row.phone || "",
    role: row.role === "admin" ? "admin" : "customer",
    clubTier: row.club_tier === "Platinum" || row.club_tier === "Gold" ? row.club_tier : "Silver",
    clubPoints: Number(row.club_points || 0),
    isActive: row.is_active === null || row.is_active === void 0 ? true : Number(row.is_active) !== 0,
    createdAt: sqliteTimestampToIso(row.created_at) || row.created_at,
    updatedAt: sqliteTimestampToIso(row.updated_at) || void 0,
    totalOrders: userOrders.length,
    completedOrders: userOrders.filter((o) => o.status === "delivered").length,
    cancelledOrders: cancelled.length,
    lifetimeSpent,
    avgOrderValue,
    lastOrderDate: sortedDates[0] || void 0,
    addressCount: addresses.length
  };
};
app.get("/api/admin/customers", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const userRows = database.prepare(`
    SELECT id, name, email, phone, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at
    FROM users
    WHERE role = 'customer'
    ORDER BY created_at DESC
  `).all();
  const orderRows = database.prepare("SELECT user_id, data_json, created_at FROM orders ORDER BY created_at DESC").all();
  const ordersByUser = /* @__PURE__ */ new Map();
  for (const r of orderRows) {
    const list = ordersByUser.get(r.user_id) || [];
    list.push(hydrateOrder(r.data_json, r.created_at));
    ordersByUser.set(r.user_id, list);
  }
  const customers = userRows.map((u) => buildAdminCustomer(u, ordersByUser.get(u.id) || []));
  const stats = {
    totalCustomers: customers.length,
    activeCustomers: customers.filter((c) => c.isActive).length,
    inactiveCustomers: customers.filter((c) => !c.isActive).length,
    totalLifetimeValue: customers.reduce((sum, c) => sum + c.lifetimeSpent, 0)
  };
  res.json({ customers, stats });
}));
app.get("/api/admin/customers/:customerId", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const row = database.prepare(`
    SELECT id, name, email, phone, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at
    FROM users WHERE id = ?
  `).get(req.params.customerId);
  if (!row) return fail(404, "Customer not found");
  const orderRows = database.prepare(
    "SELECT data_json, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC"
  ).all(row.id);
  const customerOrders = orderRows.map((o) => hydrateOrder(o.data_json, o.created_at, {
    name: row.name,
    email: row.email,
    phone: row.phone
  }));
  const categoryRows = database.prepare("SELECT id, label FROM categories").all();
  const categoryLabelMap = new Map(categoryRows.map((c) => [c.id, c.label || c.id]));
  const productRows = database.prepare("SELECT id, category FROM products").all();
  const productCategoryMap = new Map(productRows.map((p) => [p.id, p.category]));
  const catTotals = /* @__PURE__ */ new Map();
  const paymentCounts = /* @__PURE__ */ new Map();
  const couponsSet = /* @__PURE__ */ new Set();
  let totalCouponSavings = 0;
  for (const ord of customerOrders) {
    paymentCounts.set(ord.paymentMethod, (paymentCounts.get(ord.paymentMethod) || 0) + 1);
    if (ord.couponApplied) couponsSet.add(ord.couponApplied);
    if (ord.status !== "cancelled") {
      totalCouponSavings += Number(ord.couponDiscount || 0);
      const seenCatsInOrder = /* @__PURE__ */ new Set();
      for (const item of ord.items) {
        const catId = productCategoryMap.get(item.productId) || "other";
        const existing = catTotals.get(catId) || {
          categoryId: catId,
          label: categoryLabelMap.get(catId) || humanizeOrderStatus(catId),
          ordersCount: 0,
          totalSpent: 0
        };
        if (!seenCatsInOrder.has(catId)) {
          existing.ordersCount += 1;
          seenCatsInOrder.add(catId);
        }
        existing.totalSpent += item.price * item.quantity;
        catTotals.set(catId, existing);
      }
    }
  }
  const baseCustomer = buildAdminCustomer(row, customerOrders);
  const detail = {
    customer: {
      ...baseCustomer,
      addresses: JSON.parse(String(row.addresses_json || "[]"))
    },
    orders: customerOrders,
    insights: {
      topCategories: Array.from(catTotals.values()).sort((a, b) => b.totalSpent - a.totalSpent).slice(0, 5),
      paymentMethods: Array.from(paymentCounts.entries()).map(([method, count]) => ({ method, count })).sort((a, b) => b.count - a.count),
      couponsUsed: Array.from(couponsSet),
      totalCouponSavings
    }
  };
  res.json(detail);
}));
app.patch("/api/admin/customers/:customerId/status", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  if (typeof req.body.isActive !== "boolean") fail(400, "Specify whether the customer account is active");
  if (req.params.customerId === req.user.id && !req.body.isActive) {
    fail(400, "You cannot deactivate your own administrator account.");
  }
  const row = database.prepare(`
    SELECT id, name, email, phone, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at
    FROM users WHERE id = ?
  `).get(req.params.customerId);
  if (!row) return fail(404, "Customer not found");
  if (row.role === "admin") {
    fail(403, "Administrator accounts cannot be modified from Customer Management.");
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?").run(req.body.isActive ? 1 : 0, nowIso, row.id);
    if (!req.body.isActive) {
      database.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.id);
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  const refreshed = database.prepare(`
    SELECT id, name, email, phone, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at
    FROM users WHERE id = ?
  `).get(row.id);
  const orderRows = database.prepare("SELECT data_json, created_at FROM orders WHERE user_id = ?").all(row.id);
  const customerOrders = orderRows.map((o) => hydrateOrder(o.data_json, o.created_at));
  res.json({ customer: buildAdminCustomer(refreshed, customerOrders) });
}));
var parseAndValidateCouponBody = (body, existingCode) => {
  const code = (existingCode || (typeof body.code === "string" ? body.code : "")).trim().toUpperCase();
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const discountType = body.discountType === "fixed" ? "fixed" : body.discountType === "percentage" ? "percentage" : null;
  const discountValue = Number(body.discountValue);
  const minOrderValue = Number(body.minOrderValue ?? 0);
  const maxDiscount = body.maxDiscount === void 0 || body.maxDiscount === null || body.maxDiscount === "" ? void 0 : Number(body.maxDiscount);
  const isActive = body.isActive === void 0 ? true : Boolean(body.isActive);
  const parseOptionalDate = (val, label) => {
    if (val === void 0 || val === null || val === "") return null;
    if (typeof val !== "string") return fail(400, `${label} is invalid`);
    const ms = Date.parse(val);
    if (Number.isNaN(ms)) return fail(400, `${label} is invalid`);
    return new Date(ms).toISOString();
  };
  const startsAt = parseOptionalDate(body.startsAt, "Start date");
  const expiresAt = parseOptionalDate(body.expiresAt, "Expiry date");
  if (startsAt && expiresAt && Date.parse(expiresAt) < Date.parse(startsAt)) {
    fail(400, "Expiry date cannot be earlier than start date");
  }
  const parseOptionalLimit = (val, label) => {
    if (val === void 0 || val === null || val === "") return null;
    const num = Number(val);
    if (!Number.isInteger(num) || num < 1 || num > 1e6) {
      fail(400, `${label} must be a positive whole number`);
    }
    return num;
  };
  const usageLimit = parseOptionalLimit(body.usageLimit, "Total usage limit");
  const perUserLimit = parseOptionalLimit(body.perUserLimit, "Per-customer usage limit");
  const applicableCategories = Array.isArray(body.applicableCategories) ? [...new Set(body.applicableCategories.filter((c) => typeof c === "string" && c.trim().length > 0))] : [];
  for (const catId of applicableCategories) {
    if (!database.prepare("SELECT id FROM categories WHERE id = ?").get(catId)) {
      fail(400, `Unknown category restriction: ${catId}`);
    }
  }
  if (!/^[A-Z0-9_-]{3,30}$/.test(code) || !description || description.length > 250 || !discountType || !Number.isFinite(discountValue) || discountValue <= 0 || !Number.isFinite(minOrderValue) || minOrderValue < 0 || discountType === "percentage" && discountValue > 100 || maxDiscount !== void 0 && (!Number.isFinite(maxDiscount) || maxDiscount <= 0)) {
    return fail(400, "Coupon code, discount, and threshold details are invalid");
  }
  return {
    code,
    description,
    discountType,
    discountValue,
    minOrderValue,
    ...maxDiscount !== void 0 ? { maxDiscount } : {},
    isActive,
    startsAt,
    expiresAt,
    usageLimit,
    perUserLimit,
    applicableCategories
  };
};
app.get("/api/admin/coupons", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const couponRows = database.prepare(`
    SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
    FROM coupons ORDER BY created_at DESC, rowid ASC
  `).all();
  const coupons = couponRows.map(hydrateCouponRow);
  const usageRows = database.prepare(`
    SELECT id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at
    FROM coupon_usages
    ORDER BY used_at DESC, rowid DESC
    LIMIT 200
  `).all();
  const usages = usageRows.map((u) => ({
    id: u.id,
    couponCode: u.coupon_code.toUpperCase(),
    orderId: u.order_id,
    userId: u.user_id,
    customerName: u.customer_name || "Customer",
    customerEmail: u.customer_email || "",
    discountAmount: Number(u.discount_amount || 0),
    orderTotal: Number(u.order_total || 0),
    usedAt: sqliteTimestampToIso(u.used_at) || u.used_at
  }));
  const statsAgg = database.prepare(
    "SELECT COUNT(*) AS count, COALESCE(SUM(discount_amount), 0) AS total_discount FROM coupon_usages"
  ).get();
  const nowMs = Date.now();
  const payload = {
    coupons,
    stats: {
      totalCoupons: coupons.length,
      activeCoupons: coupons.filter((c) => isCouponCurrentlyOfferValid(c, nowMs)).length,
      totalRedemptions: Math.max(
        Number(statsAgg.count || 0),
        coupons.reduce((sum, c) => sum + (c.usedCount ?? 0), 0)
      ),
      totalDiscountGiven: Number(statsAgg.total_discount || 0)
    },
    usages
  };
  res.json(payload);
}));
app.post("/api/admin/coupons", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const validated = parseAndValidateCouponBody(req.body);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const coupon = {
    ...validated,
    usedCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso
  };
  try {
    database.prepare(`
      INSERT INTO coupons (code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      coupon.code,
      JSON.stringify(coupon),
      coupon.isActive === false ? 0 : 1,
      coupon.startsAt ?? null,
      coupon.expiresAt ?? null,
      coupon.usageLimit ?? null,
      coupon.perUserLimit ?? null,
      0,
      nowIso,
      nowIso
    );
  } catch (error) {
    if (error.message.includes("UNIQUE") || error.message.includes("PRIMARY KEY")) {
      fail(409, `Coupon code "${coupon.code}" already exists`);
    }
    throw error;
  }
  recordAdminActivity(req, "coupon.created", "coupon", coupon.code, { isActive: coupon.isActive !== false });
  res.status(201).json({ coupon });
}));
app.put("/api/admin/coupons/:code", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const existing = database.prepare(`
    SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
    FROM coupons WHERE code = ? COLLATE NOCASE
  `).get(req.params.code);
  if (!existing) return fail(404, "Coupon not found");
  const existingHydrated = hydrateCouponRow(existing);
  const validated = parseAndValidateCouponBody(req.body, existing.code);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const updated = {
    ...validated,
    usedCount: existingHydrated.usedCount ?? 0,
    createdAt: existingHydrated.createdAt || nowIso,
    updatedAt: nowIso
  };
  database.prepare(`
    UPDATE coupons
    SET data_json = ?, is_active = ?, starts_at = ?, expires_at = ?, usage_limit = ?, per_user_limit = ?, updated_at = ?
    WHERE code = ? COLLATE NOCASE
  `).run(
    JSON.stringify(updated),
    updated.isActive === false ? 0 : 1,
    updated.startsAt ?? null,
    updated.expiresAt ?? null,
    updated.usageLimit ?? null,
    updated.perUserLimit ?? null,
    nowIso,
    existing.code
  );
  recordAdminActivity(req, "coupon.updated", "coupon", existing.code, { isActive: updated.isActive !== false });
  res.json({ coupon: updated });
}));
app.patch("/api/admin/coupons/:code/status", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  if (typeof req.body.isActive !== "boolean") fail(400, "Specify whether the coupon is active");
  const existing = database.prepare(`
    SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
    FROM coupons WHERE code = ? COLLATE NOCASE
  `).get(req.params.code);
  if (!existing) return fail(404, "Coupon not found");
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const hydrated = hydrateCouponRow(existing);
  const updated = { ...hydrated, isActive: req.body.isActive, updatedAt: nowIso };
  database.prepare("UPDATE coupons SET is_active = ?, updated_at = ?, data_json = ? WHERE code = ? COLLATE NOCASE").run(req.body.isActive ? 1 : 0, nowIso, JSON.stringify(updated), existing.code);
  recordAdminActivity(req, "coupon.status_updated", "coupon", existing.code, { isActive: req.body.isActive });
  res.json({ coupon: updated });
}));
app.delete("/api/admin/coupons/:code", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const result = database.prepare("DELETE FROM coupons WHERE code = ? COLLATE NOCASE").run(req.params.code);
  if (Number(result.changes) === 0) fail(404, "Coupon not found");
  recordAdminActivity(req, "coupon.deleted", "coupon", req.params.code);
  res.json({ success: true });
}));
var RETURN_WINDOW_DAYS = 7;
var validReturnReasons = ["damaged", "defective", "wrong_item", "missing_item", "other"];
var validReturnStatuses = ["pending", "approved", "rejected", "received", "inspected", "refunded"];
var allowedReturnTransitions = {
  pending: ["approved", "rejected"],
  approved: ["received", "rejected"],
  received: ["inspected"],
  inspected: [],
  rejected: [],
  refunded: []
};
var getOrderDeliveredTimestampIso = (order) => {
  const shipmentDelivered = order.shipment?.actualDeliveryDate || order.shipment?.deliveredDate;
  if (shipmentDelivered) {
    const parsed = Date.parse(shipmentDelivered.includes("T") ? shipmentDelivered : `${shipmentDelivered}T12:00:00.000Z`);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  const deliveredEvent = [...order.statusHistory || []].reverse().find((ev) => ev.status === "delivered");
  if (deliveredEvent?.timestamp) {
    const parsed = Date.parse(deliveredEvent.timestamp);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  const historyRow = database.prepare(
    "SELECT created_at FROM shipment_history WHERE order_id = ? AND shipment_status = 'delivered' ORDER BY created_at DESC LIMIT 1"
  ).get(order.id);
  if (historyRow?.created_at) {
    return sqliteTimestampToIso(historyRow.created_at) || order.createdAt;
  }
  return order.createdAt;
};
var mapReturnItemRow = (row) => ({
  id: row.id,
  returnId: row.return_id,
  orderId: row.order_id,
  productId: row.product_id,
  productName: row.product_name,
  sku: row.sku,
  unitPrice: Number(row.unit_price),
  orderedQuantity: Number(row.ordered_quantity),
  requestedQuantity: Number(row.requested_quantity),
  receivedQuantity: Number(row.received_quantity),
  restockableQuantity: Number(row.restockable_quantity),
  damagedQuantity: Number(row.damaged_quantity),
  inspectionStatus: row.inspection_status,
  restocked: Number(row.restocked) !== 0,
  restockedAt: sqliteTimestampToIso(row.restocked_at),
  inspectedBy: row.inspected_by || void 0
});
var hydrateReturnRequests = (rows) => {
  if (rows.length === 0) return [];
  const placeholders = rows.map(() => "?").join(", ");
  const itemRows = database.prepare(
    `SELECT * FROM return_items WHERE return_id IN (${placeholders}) ORDER BY rowid ASC`
  ).all(...rows.map((r) => r.id));
  const itemsByReturn = /* @__PURE__ */ new Map();
  for (const itemRow of itemRows) {
    const list = itemsByReturn.get(itemRow.return_id) || [];
    list.push(mapReturnItemRow(itemRow));
    itemsByReturn.set(itemRow.return_id, list);
  }
  return rows.map((row) => {
    const parsedOrder = row.order_data_json ? JSON.parse(row.order_data_json) : null;
    const cleanEmail = row.customer_email && !row.customer_email.endsWith("@phone.vyora.invalid") ? row.customer_email : parsedOrder?.customerEmail || "";
    let timeline = [];
    try {
      timeline = JSON.parse(row.timeline_json || "[]");
    } catch {
      timeline = [];
    }
    return {
      id: row.id,
      orderId: row.order_id,
      userId: row.user_id,
      customerName: row.customer_name || parsedOrder?.customerName || parsedOrder?.shippingAddress?.fullName || "Customer",
      customerEmail: cleanEmail,
      customerPhone: row.customer_phone || parsedOrder?.customerPhone || parsedOrder?.shippingAddress?.phone || "",
      status: row.status,
      reason: row.reason,
      description: row.description || "",
      adminNotes: row.admin_notes || "",
      returnWindowDays: Number(row.return_window_days || RETURN_WINDOW_DAYS),
      deliveredAt: sqliteTimestampToIso(row.delivered_at) || row.delivered_at || void 0,
      eligibleUntil: sqliteTimestampToIso(row.eligible_until) || row.eligible_until || void 0,
      estimatedRefundAmount: Number(row.estimated_refund_amount || 0),
      refundedAmount: Number(row.refunded_amount || 0),
      orderPaymentMethod: parsedOrder?.paymentMethod,
      orderPaymentStatus: parsedOrder?.paymentStatus,
      orderTotal: parsedOrder?.total,
      items: itemsByReturn.get(row.id) || [],
      timeline,
      createdAt: sqliteTimestampToIso(row.created_at) || row.created_at,
      updatedAt: sqliteTimestampToIso(row.updated_at) || row.updated_at,
      approvedAt: sqliteTimestampToIso(row.approved_at),
      rejectedAt: sqliteTimestampToIso(row.rejected_at),
      receivedAt: sqliteTimestampToIso(row.received_at),
      inspectedAt: sqliteTimestampToIso(row.inspected_at),
      refundedAt: sqliteTimestampToIso(row.refunded_at)
    };
  });
};
var loadSingleReturnRequest = (returnId) => {
  const row = database.prepare(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone, o.data_json AS order_data_json
    FROM return_requests rr
    LEFT JOIN users u ON u.id = rr.user_id
    LEFT JOIN orders o ON o.id = rr.order_id
    WHERE rr.id = ?
  `).get(returnId);
  if (!row) return null;
  return hydrateReturnRequests([row])[0] || null;
};
var mapRefundRecordRow = (row) => ({
  id: row.id,
  orderId: row.order_id,
  returnId: row.return_id || void 0,
  userId: row.user_id,
  customerName: row.customer_name || "Customer",
  customerEmail: row.customer_email && !row.customer_email.endsWith("@phone.vyora.invalid") ? row.customer_email : "",
  method: row.method,
  status: row.status,
  amount: Number(row.amount),
  currency: row.currency || "INR",
  paymentId: row.payment_id || void 0,
  gatewayRefundId: row.gateway_refund_id || void 0,
  gatewayStatus: row.gateway_status || void 0,
  referenceId: row.reference_id || void 0,
  idempotencyKey: row.idempotency_key,
  notes: row.notes || "",
  processedBy: row.processed_by || void 0,
  createdAt: sqliteTimestampToIso(row.created_at) || row.created_at,
  updatedAt: sqliteTimestampToIso(row.updated_at) || row.updated_at,
  completedAt: sqliteTimestampToIso(row.completed_at)
});
var getCommittedOrderRefundTotals = (orderId) => {
  const rows = database.prepare(
    "SELECT status, amount FROM refund_records WHERE order_id = ? AND status IN ('successful', 'manually_completed', 'processing', 'pending')"
  ).all(orderId);
  let settled = 0;
  let pendingOrProcessing = 0;
  for (const r of rows) {
    const amt = Number(r.amount || 0);
    if (r.status === "successful" || r.status === "manually_completed") {
      settled += amt;
    } else {
      pendingOrProcessing += amt;
    }
  }
  return {
    settled: Math.round(settled * 100) / 100,
    pendingOrProcessing: Math.round(pendingOrProcessing * 100) / 100,
    committed: Math.round((settled + pendingOrProcessing) * 100) / 100
  };
};
app.get("/api/returns", ...authenticate((req, res) => {
  const rows = database.prepare(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone, o.data_json AS order_data_json
    FROM return_requests rr
    LEFT JOIN users u ON u.id = rr.user_id
    LEFT JOIN orders o ON o.id = rr.order_id
    WHERE rr.user_id = ?
    ORDER BY rr.created_at DESC, rr.rowid DESC
  `).all(req.user.id);
  res.json({ returns: hydrateReturnRequests(rows) });
}));
app.get("/api/returns/:returnId", ...authenticate((req, res) => {
  if (req.user.role === "admin") assertStaffPermission(req, "manage_returns");
  const rr = loadSingleReturnRequest(req.params.returnId);
  if (!rr || req.user.role !== "admin" && rr.userId !== req.user.id) {
    return fail(404, "Return request not found");
  }
  res.json({ returnRequest: rr });
}));
app.post("/api/returns", ...authenticate((req, res) => {
  const orderId = typeof req.body.orderId === "string" ? req.body.orderId.trim() : "";
  const reason = req.body.reason;
  const description = typeof req.body.description === "string" ? req.body.description.trim().slice(0, 600) : "";
  const submittedItems = Array.isArray(req.body.items) ? req.body.items : [];
  if (!orderId) fail(400, "Select an order for your return request");
  if (!validReturnReasons.includes(reason)) {
    fail(400, "Select a valid return reason (damaged, defective, wrong item, missing item, or other)");
  }
  if (submittedItems.length === 0) {
    fail(400, "Select at least one item and quantity to return");
  }
  const now = /* @__PURE__ */ new Date();
  const nowIso = now.toISOString();
  const returnId = `RET-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  database.exec("BEGIN IMMEDIATE");
  try {
    const orderRow = database.prepare(
      "SELECT id, user_id, status, data_json, created_at FROM orders WHERE id = ?"
    ).get(orderId);
    if (!orderRow || orderRow.user_id !== req.user.id) {
      return fail(404, "Order not found");
    }
    const order = hydrateOrder(orderRow.data_json, orderRow.created_at);
    if (order.status !== "delivered") {
      fail(400, "Return requests can only be submitted for delivered orders.");
    }
    const deliveredIso = getOrderDeliveredTimestampIso(order) || nowIso;
    const deliveredMs = Date.parse(deliveredIso);
    const eligibleUntilMs = deliveredMs + RETURN_WINDOW_DAYS * 864e5;
    const eligibleUntilIso = new Date(eligibleUntilMs).toISOString();
    if (now.getTime() > eligibleUntilMs) {
      fail(400, `The ${RETURN_WINDOW_DAYS}-day return window for order #${order.id} has closed.`);
    }
    const existingItemRows = database.prepare(`
      SELECT ri.product_id, ri.requested_quantity
      FROM return_items ri
      JOIN return_requests rr ON rr.id = ri.return_id
      WHERE rr.order_id = ? AND rr.status <> 'rejected'
    `).all(order.id);
    const alreadyRequestedMap = /* @__PURE__ */ new Map();
    for (const r of existingItemRows) {
      alreadyRequestedMap.set(r.product_id, (alreadyRequestedMap.get(r.product_id) || 0) + Number(r.requested_quantity));
    }
    const orderItemByProduct = /* @__PURE__ */ new Map();
    for (const item of order.items) {
      const existing = orderItemByProduct.get(item.productId);
      if (existing) {
        existing.orderedQty += item.quantity;
      } else {
        orderItemByProduct.set(item.productId, {
          name: item.name,
          price: item.price,
          orderedQty: item.quantity
        });
      }
    }
    const seenProducts = /* @__PURE__ */ new Set();
    const validatedLines = [];
    for (const line of submittedItems) {
      const productId = typeof line?.productId === "string" ? line.productId.trim() : "";
      const quantity = Number(line?.quantity);
      if (!productId || !Number.isInteger(quantity) || quantity < 1) {
        fail(400, "Return quantities must be whole numbers of 1 or more");
      }
      if (seenProducts.has(productId)) {
        fail(400, "Duplicate product lines are not allowed in a single return request");
      }
      seenProducts.add(productId);
      const orderedInfo = orderItemByProduct.get(productId);
      if (!orderedInfo) {
        return fail(400, `Product ${productId} is not part of order #${order.id}`);
      }
      const alreadyRequested = alreadyRequestedMap.get(productId) || 0;
      const remainingReturnable = Math.max(0, orderedInfo.orderedQty - alreadyRequested);
      if (remainingReturnable <= 0) {
        fail(409, `A return request has already been submitted for all quantities of "${orderedInfo.name}".`);
      }
      if (quantity > remainingReturnable) {
        fail(
          409,
          `Only ${remainingReturnable} unit${remainingReturnable === 1 ? "" : "s"} of "${orderedInfo.name}" remain eligible for return.`
        );
      }
      const prodRow = database.prepare("SELECT sku FROM products WHERE id = ?").get(productId);
      validatedLines.push({
        productId,
        productName: orderedInfo.name,
        sku: prodRow?.sku || "",
        unitPrice: orderedInfo.price,
        orderedQuantity: orderedInfo.orderedQty,
        requestedQuantity: quantity
      });
    }
    const orderItemsSubtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const netItemsRatio = orderItemsSubtotal > 0 ? Math.max(0, orderItemsSubtotal - (order.couponDiscount || 0)) / orderItemsSubtotal : 1;
    const requestedGross = validatedLines.reduce((sum, line) => sum + line.unitPrice * line.requestedQuantity, 0);
    const { committed } = getCommittedOrderRefundTotals(order.id);
    const remainingOrderRefundCap = Math.max(0, Math.round((order.total - committed) * 100) / 100);
    const estimatedRefundAmount = Math.min(
      remainingOrderRefundCap,
      Math.round(requestedGross * netItemsRatio * 100) / 100
    );
    const timeline = [{
      status: "pending",
      timestamp: nowIso,
      note: `Return requested by customer (${reason.replace(/_/g, " ")})`,
      updatedBy: req.user.name || req.user.email || "Customer"
    }];
    database.prepare(`
      INSERT INTO return_requests (
        id, order_id, user_id, status, reason, description, admin_notes,
        return_window_days, delivered_at, eligible_until, estimated_refund_amount,
        refunded_amount, timeline_json, created_at, updated_at
      ) VALUES (?, ?, ?, 'pending', ?, ?, '', ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      returnId,
      order.id,
      req.user.id,
      reason,
      description,
      RETURN_WINDOW_DAYS,
      deliveredIso,
      eligibleUntilIso,
      estimatedRefundAmount,
      JSON.stringify(timeline),
      nowIso,
      nowIso
    );
    const insertReturnItem = database.prepare(`
      INSERT INTO return_items (
        id, return_id, order_id, product_id, product_name, sku, unit_price,
        ordered_quantity, requested_quantity, received_quantity, restockable_quantity,
        damaged_quantity, inspection_status, restocked, inspected_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'pending_inspection', 0, '')
    `);
    for (const line of validatedLines) {
      const itemRowId = `RI-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
      insertReturnItem.run(
        itemRowId,
        returnId,
        order.id,
        line.productId,
        line.productName,
        line.sku,
        line.unitPrice,
        line.orderedQuantity,
        line.requestedQuantity
      );
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  const returnRequest = loadSingleReturnRequest(returnId);
  res.status(201).json({ returnRequest });
}));
app.get("/api/admin/returns", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const rows = database.prepare(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone, o.data_json AS order_data_json
    FROM return_requests rr
    LEFT JOIN users u ON u.id = rr.user_id
    LEFT JOIN orders o ON o.id = rr.order_id
    ORDER BY rr.created_at DESC, rr.rowid DESC
  `).all();
  const returns = hydrateReturnRequests(rows);
  const stats = {
    totalReturns: returns.length,
    pendingReturns: returns.filter((r) => r.status === "pending").length,
    approvedReturns: returns.filter((r) => r.status === "approved").length,
    receivedReturns: returns.filter((r) => r.status === "received").length,
    inspectedReturns: returns.filter((r) => r.status === "inspected").length,
    refundedReturns: returns.filter((r) => r.status === "refunded").length,
    rejectedReturns: returns.filter((r) => r.status === "rejected").length,
    pendingInspectionItems: returns.reduce(
      (sum, r) => ["approved", "received"].includes(r.status) ? sum + r.items.filter((it) => it.inspectionStatus !== "inspected").length : sum,
      0
    )
  };
  res.json({ returns, stats });
}));
app.patch("/api/admin/returns/:returnId/status", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const nextStatus = req.body.status;
  const adminNotes = typeof req.body.adminNotes === "string" ? req.body.adminNotes.trim().slice(0, 500) : "";
  if (!validReturnStatuses.includes(nextStatus)) {
    fail(400, "Invalid return status");
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const actor = req.user.name || req.user.email || "Administrator";
  database.exec("BEGIN IMMEDIATE");
  try {
    const row = database.prepare("SELECT * FROM return_requests WHERE id = ?").get(req.params.returnId);
    if (!row) return fail(404, "Return request not found");
    const currentStatus = row.status;
    if (currentStatus === nextStatus) {
      fail(409, `Return request is already marked as ${humanizeOrderStatus(currentStatus)}.`);
    }
    const allowed = allowedReturnTransitions[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
      fail(400, `Cannot change return request from ${humanizeOrderStatus(currentStatus)} to ${humanizeOrderStatus(nextStatus)}.`);
    }
    if (nextStatus === "rejected" && !adminNotes) {
      fail(400, "Provide an explanation note when rejecting a return request.");
    }
    let timeline = [];
    try {
      timeline = JSON.parse(row.timeline_json || "[]");
    } catch {
      timeline = [];
    }
    timeline.push({
      status: nextStatus,
      timestamp: nowIso,
      note: adminNotes || `Return ${humanizeOrderStatus(nextStatus)}`,
      updatedBy: actor
    });
    database.prepare(`
      UPDATE return_requests
      SET status = ?,
          admin_notes = COALESCE(NULLIF(?, ''), admin_notes),
          timeline_json = ?,
          updated_at = ?,
          approved_at = CASE WHEN ? = 'approved' THEN COALESCE(approved_at, ?) ELSE approved_at END,
          rejected_at = CASE WHEN ? = 'rejected' THEN COALESCE(rejected_at, ?) ELSE rejected_at END,
          received_at = CASE WHEN ? = 'received' THEN COALESCE(received_at, ?) ELSE received_at END,
          inspected_at = CASE WHEN ? = 'inspected' THEN COALESCE(inspected_at, ?) ELSE inspected_at END
      WHERE id = ? AND status = ?
    `).run(
      nextStatus,
      adminNotes,
      JSON.stringify(timeline),
      nowIso,
      nextStatus,
      nowIso,
      nextStatus,
      nowIso,
      nextStatus,
      nowIso,
      nextStatus,
      nowIso,
      req.params.returnId,
      currentStatus
    );
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  recordAdminActivity(req, "return.status_updated", "return_request", req.params.returnId, { status: nextStatus });
  res.json({ returnRequest: loadSingleReturnRequest(req.params.returnId) });
}));
app.post("/api/admin/returns/:returnId/inspect", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const submittedItems = Array.isArray(req.body.items) ? req.body.items : [];
  const adminNotes = typeof req.body.adminNotes === "string" ? req.body.adminNotes.trim().slice(0, 500) : "";
  if (submittedItems.length === 0) {
    fail(400, "Provide inspection quantities for returned items");
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const actor = req.user.name || req.user.email || "Administrator";
  database.exec("BEGIN IMMEDIATE");
  try {
    const rrRow = database.prepare("SELECT * FROM return_requests WHERE id = ?").get(req.params.returnId);
    if (!rrRow) return fail(404, "Return request not found");
    if (!["approved", "received", "inspected"].includes(rrRow.status)) {
      fail(400, `Cannot inspect items while return request is in ${humanizeOrderStatus(rrRow.status)} state.`);
    }
    const dbItems = database.prepare("SELECT * FROM return_items WHERE return_id = ?").all(req.params.returnId);
    const itemByProduct = new Map(dbItems.map((it) => [it.product_id, it]));
    let totalRestockedThisPass = 0;
    let totalDamagedThisPass = 0;
    for (const input of submittedItems) {
      const productId = typeof input?.productId === "string" ? input.productId.trim() : "";
      const receivedQty = Number(input?.receivedQuantity);
      const restockableQty = Number(input?.restockableQuantity);
      const damagedQty = Number(input?.damagedQuantity);
      const existingItem = itemByProduct.get(productId);
      if (!existingItem) return fail(400, `Product ${productId} does not belong to return #${rrRow.id}`);
      if (!Number.isInteger(receivedQty) || receivedQty < 0 || !Number.isInteger(restockableQty) || restockableQty < 0 || !Number.isInteger(damagedQty) || damagedQty < 0) {
        fail(400, "Inspection quantities must be non-negative whole numbers");
      }
      if (receivedQty > existingItem.requested_quantity) {
        fail(400, `Received quantity for "${existingItem.product_name}" cannot exceed requested return quantity (${existingItem.requested_quantity}).`);
      }
      if (restockableQty + damagedQty > receivedQty) {
        fail(400, `Restockable + damaged quantity for "${existingItem.product_name}" cannot exceed received quantity (${receivedQty}).`);
      }
      if (existingItem.restocked !== 0) {
        fail(409, `Inventory restoration was already completed for "${existingItem.product_name}". Duplicate stock restoration is blocked.`);
      }
      if (restockableQty > 0) {
        const prodRow = database.prepare(
          "SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?"
        ).get(productId);
        if (!prodRow) return fail(404, `Catalog product "${existingItem.product_name}" no longer exists`);
        const prevStock = Number(prodRow.stock);
        const newStock = prevStock + restockableQty;
        const product = hydrateProductRow(prodRow);
        product.stockQuantity = newStock;
        product.inStock = newStock > 0;
        product.updatedAt = nowIso;
        database.prepare("UPDATE products SET stock = ?, updated_at = ?, data_json = ? WHERE id = ?").run(newStock, nowIso, JSON.stringify(product), productId);
        recordInventoryLog({
          productId,
          sku: product.sku || existingItem.sku || "",
          productName: product.name,
          previousQuantity: prevStock,
          adjustedQuantity: restockableQty,
          newQuantity: newStock,
          reason: "return_restock",
          note: `Return #${rrRow.id} inspection restock (Order #${rrRow.order_id})`,
          adminId: req.user.id,
          adminName: actor,
          createdAt: nowIso
        });
      }
      database.prepare(`
        UPDATE return_items
        SET received_quantity = ?,
            restockable_quantity = ?,
            damaged_quantity = ?,
            inspection_status = 'inspected',
            restocked = CASE WHEN ? > 0 THEN 1 ELSE restocked END,
            restocked_at = CASE WHEN ? > 0 THEN ? ELSE restocked_at END,
            inspected_by = ?
        WHERE id = ?
      `).run(
        receivedQty,
        restockableQty,
        damagedQty,
        restockableQty,
        restockableQty,
        nowIso,
        actor,
        existingItem.id
      );
      totalRestockedThisPass += restockableQty;
      totalDamagedThisPass += damagedQty;
    }
    let timeline = [];
    try {
      timeline = JSON.parse(rrRow.timeline_json || "[]");
    } catch {
      timeline = [];
    }
    timeline.push({
      status: "inspected",
      timestamp: nowIso,
      note: adminNotes || `Inspection complete \xB7 ${totalRestockedThisPass} restockable, ${totalDamagedThisPass} damaged`,
      updatedBy: actor
    });
    database.prepare(`
      UPDATE return_requests
      SET status = CASE WHEN status = 'refunded' THEN status ELSE 'inspected' END,
          admin_notes = COALESCE(NULLIF(?, ''), admin_notes),
          timeline_json = ?,
          received_at = COALESCE(received_at, ?),
          inspected_at = COALESCE(inspected_at, ?),
          updated_at = ?
      WHERE id = ?
    `).run(adminNotes, JSON.stringify(timeline), nowIso, nowIso, nowIso, req.params.returnId);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  recordAdminActivity(req, "return.inspected", "return_request", req.params.returnId, { itemCount: submittedItems.length });
  res.json({ returnRequest: loadSingleReturnRequest(req.params.returnId) });
}));
app.get("/api/admin/refunds", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const refundRows = database.prepare(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr
    LEFT JOIN users u ON u.id = rr.user_id
    ORDER BY rr.created_at DESC, rr.rowid DESC
  `).all();
  const refunds = refundRows.map(mapRefundRecordRow);
  const orderRows = database.prepare(`
    SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    ORDER BY o.created_at DESC
  `).all();
  const refundedByOrder = /* @__PURE__ */ new Map();
  for (const r of refunds) {
    if (r.status === "failed") continue;
    const entry = refundedByOrder.get(r.orderId) || { settled: 0, pending: 0 };
    if (r.status === "successful" || r.status === "manually_completed") {
      entry.settled += r.amount;
    } else {
      entry.pending += r.amount;
    }
    refundedByOrder.set(r.orderId, entry);
  }
  const refundableOrders = orderRows.map((row) => hydrateOrder(row.data_json, row.created_at, {
    name: row.user_name,
    email: row.user_email,
    phone: row.user_phone
  })).filter((order) => order.paymentStatus === "Paid" || order.status === "delivered").map((order) => {
    const counts = refundedByOrder.get(order.id) || { settled: 0, pending: 0 };
    const remaining = Math.max(0, Math.round((order.total - counts.settled - counts.pending) * 100) / 100);
    return {
      orderId: order.id,
      customerName: order.customerName || order.shippingAddress.fullName,
      customerEmail: order.customerEmail || "",
      orderStatus: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      paymentId: order.paymentId,
      orderTotal: order.total,
      alreadyRefunded: Math.round(counts.settled * 100) / 100,
      pendingOrProcessing: Math.round(counts.pending * 100) / 100,
      remainingRefundable: remaining,
      createdAt: order.createdAt
    };
  });
  const completedStatuses = ["successful", "manually_completed"];
  const stats = {
    totalRefunds: refunds.length,
    totalRefundedAmount: Math.round(
      refunds.filter((r) => completedStatuses.includes(r.status)).reduce((sum, r) => sum + r.amount, 0) * 100
    ) / 100,
    pendingRefunds: refunds.filter((r) => r.status === "pending").length,
    processingRefunds: refunds.filter((r) => r.status === "processing").length,
    successfulRefunds: refunds.filter((r) => r.status === "successful").length,
    manualCompletedRefunds: refunds.filter((r) => r.status === "manually_completed").length,
    failedRefunds: refunds.filter((r) => r.status === "failed").length
  };
  res.json({
    refunds,
    refundableOrders,
    razorpayConfigured: Boolean(getRazorpayCredentials().credentials),
    stats
  });
}));
var syncReturnRefundCompletion = (returnId, refundAmount, refundId, actor, nowIso) => {
  if (!returnId) return;
  const rrRow = database.prepare("SELECT * FROM return_requests WHERE id = ?").get(returnId);
  if (!rrRow) return;
  const newRefundedTotal = Math.round((Number(rrRow.refunded_amount || 0) + refundAmount) * 100) / 100;
  let timeline = [];
  try {
    timeline = JSON.parse(rrRow.timeline_json || "[]");
  } catch {
    timeline = [];
  }
  timeline.push({
    status: "refunded",
    timestamp: nowIso,
    note: `Refund #${refundId} completed (\u20B9${refundAmount.toLocaleString("en-IN")})`,
    updatedBy: actor
  });
  database.prepare(`
    UPDATE return_requests
    SET status = 'refunded',
        refunded_amount = ?,
        refunded_at = COALESCE(refunded_at, ?),
        timeline_json = ?,
        updated_at = ?
    WHERE id = ?
  `).run(newRefundedTotal, nowIso, JSON.stringify(timeline), nowIso, returnId);
};
app.post("/api/admin/refunds", ...authenticate(async (req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const orderId = typeof req.body.orderId === "string" ? req.body.orderId.trim() : "";
  const returnId = typeof req.body.returnId === "string" && req.body.returnId.trim() ? req.body.returnId.trim() : null;
  const mode = req.body.mode === "razorpay" ? "razorpay" : "manual";
  const method = req.body.method;
  const amount = Math.round(Number(req.body.amount) * 100) / 100;
  const idempotencyKey = typeof req.body.idempotencyKey === "string" ? req.body.idempotencyKey.trim() : "";
  const referenceId = typeof req.body.referenceId === "string" ? req.body.referenceId.trim().slice(0, 120) : "";
  const notes = typeof req.body.notes === "string" ? req.body.notes.trim().slice(0, 500) : "";
  const markCompleted = req.body.markCompleted === true;
  if (!orderId) fail(400, "Select an order for the refund");
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    fail(400, "A valid idempotency key is required to prevent duplicate refunds");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    fail(400, "Enter a positive refund amount");
  }
  if (!["razorpay", "manual_cod", "manual_bank"].includes(method)) {
    fail(400, "Choose a valid refund method");
  }
  if (mode === "razorpay" && method !== "razorpay") {
    fail(400, 'Razorpay gateway refunds must use method "razorpay"');
  }
  if (mode === "manual" && markCompleted && !referenceId && !notes) {
    fail(400, "Provide a payout reference ID or completion note when marking a manual refund completed");
  }
  const existingIdem = database.prepare(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr
    LEFT JOIN users u ON u.id = rr.user_id
    WHERE rr.idempotency_key = ?
  `).get(idempotencyKey);
  if (existingIdem) {
    return res.json({ refund: mapRefundRecordRow(existingIdem), idempotent: true });
  }
  if (mode === "razorpay" && !getRazorpayCredentials().credentials) {
    fail(
      503,
      "Razorpay Test Mode credentials are not configured on this server. Configure RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET or use Manual Refund Tracking.",
      true
    );
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const actor = req.user.name || req.user.email || "Administrator";
  const refundId = `RFD-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  let reservedOrderPaymentId = "";
  database.exec("BEGIN IMMEDIATE");
  try {
    const txExisting = database.prepare("SELECT id FROM refund_records WHERE idempotency_key = ?").get(idempotencyKey);
    if (txExisting) {
      database.exec("COMMIT");
      const fullExisting = database.prepare(`
        SELECT rr.*, u.name AS customer_name, u.email AS customer_email
        FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
      `).get(txExisting.id);
      return res.json({ refund: mapRefundRecordRow(fullExisting), idempotent: true });
    }
    const orderRow = database.prepare("SELECT id, user_id, status, data_json, created_at FROM orders WHERE id = ?").get(orderId);
    if (!orderRow) return fail(404, "Order not found");
    const order = hydrateOrder(orderRow.data_json, orderRow.created_at);
    if (mode === "razorpay") {
      if (order.paymentMethod === "COD" || order.paymentStatus !== "Paid" || !order.paymentId) {
        return fail(400, "Automatic Razorpay refund is only eligible for orders paid online with a captured Razorpay payment ID.");
      }
      reservedOrderPaymentId = order.paymentId;
    } else {
      if (order.paymentStatus !== "Paid" && order.status !== "delivered") {
        fail(400, "Unpaid COD orders that were never delivered are not eligible for a refund.");
      }
    }
    if (returnId) {
      const retRow = database.prepare("SELECT id, order_id, status, reason FROM return_requests WHERE id = ?").get(returnId);
      if (!retRow || retRow.order_id !== order.id) {
        return fail(400, "Selected return request does not match this order");
      }
      if (retRow.status === "refunded") {
        fail(409, `Return #${returnId} has already been refunded.`);
      }
      if (retRow.status === "pending" || retRow.status === "rejected") {
        fail(400, `Cannot process refund while return #${returnId} is ${retRow.status}. Approve and inspect it first.`);
      }
      if (retRow.status === "approved" && retRow.reason !== "missing_item") {
        fail(400, `Return #${returnId} items must be received and inspected before issuing a refund.`);
      }
    }
    const { committed } = getCommittedOrderRefundTotals(order.id);
    const remainingCap = Math.max(0, Math.round((order.total - committed) * 100) / 100);
    if (remainingCap <= 0) {
      fail(409, `Order #${order.id} has already been fully refunded (\u20B9${order.total.toLocaleString("en-IN")}).`);
    }
    if (amount > remainingCap) {
      fail(
        409,
        `Refund amount \u20B9${amount.toLocaleString("en-IN")} exceeds remaining refundable balance \u20B9${remainingCap.toLocaleString("en-IN")} on order #${order.id}.`
      );
    }
    const initialStatus = mode === "razorpay" ? "processing" : markCompleted ? "manually_completed" : "pending";
    database.prepare(`
      INSERT INTO refund_records (
        id, order_id, return_id, user_id, method, status, amount, currency,
        payment_id, gateway_refund_id, gateway_status, reference_id,
        idempotency_key, notes, processed_by, created_at, updated_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', ?, '', '', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      refundId,
      order.id,
      returnId,
      orderRow.user_id,
      method,
      initialStatus,
      amount,
      order.paymentId || "",
      mode === "manual" ? referenceId : "",
      idempotencyKey,
      notes,
      actor,
      nowIso,
      nowIso,
      initialStatus === "manually_completed" ? nowIso : null
    );
    if (initialStatus === "manually_completed") {
      syncReturnRefundCompletion(returnId, amount, refundId, actor, nowIso);
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  if (mode === "razorpay") {
    try {
      const gw = await razorpayRequest(`/payments/${encodeURIComponent(reservedOrderPaymentId)}/refund`, "POST", {
        amount: Math.round(amount * 100),
        notes: {
          orderId,
          ...returnId ? { returnId } : {},
          ...notes ? { reason: notes.slice(0, 200) } : {}
        }
      });
      const gwRefundId = typeof gw.id === "string" ? gw.id : "";
      const gwStatusRaw = typeof gw.status === "string" ? gw.status.toLowerCase() : "";
      const mappedStatus = gwStatusRaw === "processed" ? "successful" : gwStatusRaw === "pending" || gwStatusRaw === "created" ? "processing" : "failed";
      const finishIso = (/* @__PURE__ */ new Date()).toISOString();
      database.exec("BEGIN IMMEDIATE");
      try {
        database.prepare(`
          UPDATE refund_records
          SET status = ?,
              gateway_refund_id = ?,
              gateway_status = ?,
              reference_id = COALESCE(NULLIF(reference_id, ''), ?),
              updated_at = ?,
              completed_at = ?
          WHERE id = ?
        `).run(
          mappedStatus,
          gwRefundId,
          gwStatusRaw || "unknown",
          gwRefundId,
          finishIso,
          mappedStatus === "successful" ? finishIso : null,
          refundId
        );
        if (mappedStatus === "successful") {
          syncReturnRefundCompletion(returnId, amount, refundId, actor, finishIso);
        }
        database.exec("COMMIT");
      } catch (dbErr) {
        database.exec("ROLLBACK");
        throw dbErr;
      }
    } catch (gwError) {
      const failIso = (/* @__PURE__ */ new Date()).toISOString();
      const errMessage = gwError instanceof Error ? gwError.message : String(gwError);
      database.prepare(`
        UPDATE refund_records
        SET status = 'failed',
            gateway_status = 'error',
            notes = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        notes ? `${notes} \xB7 Gateway error: ${errMessage}`.slice(0, 500) : `Gateway error: ${errMessage}`.slice(0, 500),
        failIso,
        refundId
      );
      throw gwError;
    }
  }
  const savedRow = database.prepare(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
  `).get(refundId);
  recordAdminActivity(req, "refund.created", "refund", refundId, { status: savedRow.status, amount, method });
  res.status(201).json({ refund: mapRefundRecordRow(savedRow), idempotent: false });
}));
app.patch("/api/admin/refunds/:refundId", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const nextStatus = req.body.status;
  const referenceId = typeof req.body.referenceId === "string" ? req.body.referenceId.trim().slice(0, 120) : "";
  const notes = typeof req.body.notes === "string" ? req.body.notes.trim().slice(0, 500) : "";
  if (!["manually_completed", "failed"].includes(nextStatus)) {
    fail(400, "Invalid refund completion update");
  }
  if (nextStatus === "manually_completed" && !referenceId && !notes) {
    fail(400, "Provide a refund payout reference ID or completion note");
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const actor = req.user.name || req.user.email || "Administrator";
  database.exec("BEGIN IMMEDIATE");
  try {
    const row = database.prepare("SELECT * FROM refund_records WHERE id = ?").get(req.params.refundId);
    if (!row) return fail(404, "Refund record not found");
    if (row.status === "successful" || row.status === "manually_completed") {
      fail(409, "This refund has already been completed and cannot be modified");
    }
    database.prepare(`
      UPDATE refund_records
      SET status = ?,
          reference_id = COALESCE(NULLIF(?, ''), reference_id),
          notes = COALESCE(NULLIF(?, ''), notes),
          processed_by = ?,
          updated_at = ?,
          completed_at = ?
      WHERE id = ?
    `).run(
      nextStatus,
      referenceId,
      notes,
      actor,
      nowIso,
      nextStatus === "manually_completed" ? nowIso : null,
      row.id
    );
    if (nextStatus === "manually_completed") {
      syncReturnRefundCompletion(row.return_id, Number(row.amount), row.id, actor, nowIso);
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  const updatedRow = database.prepare(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
  `).get(req.params.refundId);
  recordAdminActivity(req, "refund.status_updated", "refund", req.params.refundId, { status: nextStatus });
  res.json({ refund: mapRefundRecordRow(updatedRow) });
}));
app.post("/api/admin/refunds/:refundId/sync", ...authenticate(async (req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const row = database.prepare("SELECT * FROM refund_records WHERE id = ?").get(req.params.refundId);
  if (!row) return fail(404, "Refund record not found");
  if (!row.gateway_refund_id) {
    fail(400, "This refund does not have a Razorpay refund ID to verify.");
  }
  const gw = await razorpayRequest(`/refunds/${encodeURIComponent(row.gateway_refund_id)}`, "GET");
  const gwStatusRaw = typeof gw.status === "string" ? gw.status.toLowerCase() : "";
  const mappedStatus = gwStatusRaw === "processed" ? "successful" : gwStatusRaw === "failed" ? "failed" : "processing";
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const actor = req.user.name || req.user.email || "Administrator";
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare(`
      UPDATE refund_records
      SET status = ?,
          gateway_status = ?,
          updated_at = ?,
          completed_at = CASE WHEN ? = 'successful' THEN COALESCE(completed_at, ?) ELSE completed_at END
      WHERE id = ?
    `).run(mappedStatus, gwStatusRaw || "unknown", nowIso, mappedStatus, nowIso, row.id);
    if (mappedStatus === "successful" && row.status !== "successful") {
      syncReturnRefundCompletion(row.return_id, Number(row.amount), row.id, actor, nowIso);
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  const updatedRow = database.prepare(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
  `).get(req.params.refundId);
  res.json({ refund: mapRefundRecordRow(updatedRow) });
}));
app.get("/api/admin/shipments", ...authenticate((req, res) => {
  if (req.user.role !== "admin") fail(403, "Administrator access is required");
  const rows = database.prepare(`
    SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    ORDER BY o.created_at DESC
  `).all();
  const shipments = attachShipmentHistoryToOrders(
    rows.map((row) => hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    }))
  );
  const nonCancelled = shipments.filter((o) => o.status !== "cancelled");
  const stats = {
    totalOrders: shipments.length,
    pendingDispatch: nonCancelled.filter((o) => {
      const s = o.shipment?.shipmentStatus || "pending";
      return s === "pending" || s === "packed";
    }).length,
    inTransit: nonCancelled.filter((o) => {
      const s = o.shipment?.shipmentStatus || "pending";
      return s === "dispatched" || s === "shipped" || s === "in_transit";
    }).length,
    outForDelivery: nonCancelled.filter((o) => o.shipment?.shipmentStatus === "out_for_delivery").length,
    delivered: nonCancelled.filter((o) => o.shipment?.shipmentStatus === "delivered" || o.status === "delivered").length,
    failed: nonCancelled.filter((o) => o.shipment?.shipmentStatus === "failed").length
  };
  res.json({ shipments, stats });
}));
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});
app.use((error, _req, res, _next) => {
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({
    error: status >= 500 && !error.expose ? "A server error occurred" : error.message
  });
});
async function startServer() {
  const httpServer = createServer(app);
  let viteServer = null;
  if (process.env.NODE_ENV !== "production") {
    if (process.env.CONTROL_PLANE_PORT && !process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = "true";
    }
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer }
      },
      appType: "spa"
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distPath = join(serverDirectory, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(join(distPath, "index.html"));
    });
  }
  database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
  const listenWithRetry = (attempt = 0) => new Promise((resolve, reject) => {
    const onError = (err) => {
      httpServer.off("listening", onListening);
      if (err.code === "EADDRINUSE" && attempt < 6) {
        setTimeout(() => {
          listenWithRetry(attempt + 1).then(resolve, reject);
        }, 350);
        return;
      }
      reject(err);
    };
    const onListening = () => {
      httpServer.off("error", onError);
      console.log(`VYORA listening on http://0.0.0.0:${port}`);
      resolve();
    };
    httpServer.once("error", onError);
    httpServer.once("listening", onListening);
    httpServer.listen(port, "0.0.0.0");
  });
  await listenWithRetry();
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    Promise.allSettled([
      new Promise((resolve) => httpServer.close(() => resolve())),
      viteServer ? viteServer.close() : Promise.resolve()
    ]).finally(() => {
      process.exit(0);
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
startServer().catch((error) => {
  console.error("Failed to start VYORA server:", error);
  process.exit(1);
});
