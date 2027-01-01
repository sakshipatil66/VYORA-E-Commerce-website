import type { CategoryId } from '../types';
import type { ProductGenderGroup } from './categories';

export type Stage4DepartmentId =
  | 'womens_fashion'
  | 'mens_fashion'
  | 'kids_baby'
  | 'jewellery'
  | 'beauty'
  | 'footwear'
  | 'bags_accessories'
  | 'home_kitchen'
  | 'electronics'
  | 'grocery_essentials'
  | 'toys_stationery'
  | 'sports_fitness'
  | 'gifts_lifestyle';

export interface Stage4ProposedProduct {
  id: string;
  sku: string;
  batchNumber: 1 | 2 | 3 | 4 | 5 | 6;
  departmentId: Stage4DepartmentId;
  departmentLabel: string;
  category: CategoryId;
  subCategory: string;
  name: string;
  description: string;
  material: string;
  gender: ProductGenderGroup;
  colors: string[];
  sizes: string[];
  /** Indicative wholesale/retail estimate — NOT a live price. Must be verified with vendor before activation. */
  proposedPrice: number;
  /** Always equals proposedPrice until verified promotional pricing exists. */
  originalPrice: number;
  discountPercent: 0;
  priceStatus: 'needs_vendor_verification';
  rating: 0;
  reviewCount: 0;
  stockQuantity: 0;
  inStock: false;
  isActive: false;
  isFestival?: boolean;
  /** Plain string path (no binary import so Node/tsx validators run cleanly). Empty when pending_verification. */
  primaryImage: string;
  imageStatus: 'verified_local_asset' | 'pending_verification';
}

interface RawSpec {
  name: string;
  subCategory: string;
  material: string;
  colors: string[];
  sizes: string[];
  price: number;
  description: string;
  category?: CategoryId;
  gender?: ProductGenderGroup;
  isFestival?: boolean;
  primaryImage?: string;
}

function buildDeptProducts(
  deptId: Stage4DepartmentId,
  deptLabel: string,
  skuCode: string,
  idPrefix: string,
  batchNumber: 1 | 2 | 3 | 4 | 5 | 6,
  defaultCategory: CategoryId,
  defaultGender: ProductGenderGroup,
  specs: RawSpec[]
): Stage4ProposedProduct[] {
  return specs.map((spec, idx) => {
    const seq = String(idx + 1).padStart(3, '0');
    const primaryImage = spec.primaryImage ?? '';
    return {
      id: `vyo-exp-${idPrefix}-${seq}`,
      sku: `VY-EXP-${skuCode}-${seq}`,
      batchNumber,
      departmentId: deptId,
      departmentLabel: deptLabel,
      category: spec.category ?? defaultCategory,
      subCategory: spec.subCategory,
      name: spec.name,
      description: spec.description,
      material: spec.material,
      gender: spec.gender ?? defaultGender,
      colors: spec.colors,
      sizes: spec.sizes,
      proposedPrice: spec.price,
      originalPrice: spec.price,
      discountPercent: 0,
      priceStatus: 'needs_vendor_verification',
      rating: 0,
      reviewCount: 0,
      stockQuantity: 0,
      inStock: false,
      isActive: false,
      isFestival: spec.isFestival ?? false,
      primaryImage,
      imageStatus: primaryImage ? 'verified_local_asset' : 'pending_verification'
    };
  });
}

// ============================================================================
// BATCH 1: WOMEN'S FASHION (45 Proposed SKUs)
// ============================================================================
const WOMENS_FASHION_SPECS: RawSpec[] = [
  // Sarees (5)
  { name: 'Kanjivaram Temple Border Silk Saree — Deep Plum', subCategory: 'Sarees', material: 'Pure mulberry silk with zari border', colors: ['Deep Plum', 'Antique Gold'], sizes: ['Free Size (5.5m + 0.8m blouse)'], price: 6899, isFestival: true, description: 'Traditional Kanjivaram weave finished with contrasting temple checks and woven pallu.' },
  { name: 'Chanderi Tissue Floral Organza Saree — Ivory Mist', subCategory: 'Sarees', material: 'Silk-cotton organza blend', colors: ['Ivory Mist', 'Champagne'], sizes: ['Free Size (5.5m + 0.8m blouse)'], price: 2899, isFestival: true, description: 'Featherlight sheer Chanderi drape featuring subtle woven floral buttis.' },
  { name: 'Maheshwari Handloom Zari Pallu Saree — Wine Berry', subCategory: 'Sarees', material: 'Mercerized cotton-silk', colors: ['Wine Berry', 'Gold'], sizes: ['Free Size (5.5m + 0.8m blouse)'], price: 2499, description: 'Reversible bugdi-bordered Maheshwari saree crafted for day-to-evening comfort.' },
  { name: 'Linen Jamdani Woven Border Saree — Sage & Ivory', subCategory: 'Sarees', material: '60-count pure linen', colors: ['Sage Green', 'Ivory'], sizes: ['Free Size (5.5m + 0.8m blouse)'], price: 3299, description: 'Breathable handloom linen saree accented with geometric Jamdani motifs.' },
  { name: 'Georgette Sequin Scallop Party Saree — Champagne Rose', subCategory: 'Sarees', material: 'Viscose georgette', colors: ['Champagne Rose', 'Gold'], sizes: ['Free Size (5.5m + 0.8m blouse)'], price: 2799, isFestival: true, description: 'Fluid cocktail drape edged with tonal scalloped sequin embroidery.' },
  // Kurtis (4)
  { name: 'Lucknowi Chikankari Cotton Straight Kurti — Ivory', subCategory: 'Kurtis', material: '100% combed cotton', colors: ['Ivory', 'Pearl White'], sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], price: 1199, description: 'Hand-finished floral shadow-work kurti designed for warm-weather everyday wear.' },
  { name: 'Ajrakh Handblock A-Line Kurti — Indigo & Rust', subCategory: 'Kurtis', material: 'Organic cotton mulmul', colors: ['Indigo', 'Rust'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 999, description: 'Natural-dyed Kutch Ajrakh geometric print A-line kurti with wooden buttons.' },
  { name: 'Modal Silk Pintuck Festive Kurti — Maroon Wine', subCategory: 'Kurtis', material: 'Modal silk blend', colors: ['Maroon Wine', 'Gold Trim'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1499, isFestival: true, description: 'Lustrous straight-cut kurti featuring vertical pintucks and zari-piped sleeves.' },
  { name: 'Kalamkari Peplum Short Kurti — Mustard Ochre', subCategory: 'Kurtis', material: 'Slub cotton', colors: ['Mustard', 'Brown'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 849, description: 'Flared short kurti in heritage Kalamkari vine motifs, ideal over denim or palazzos.' },
  // Kurta Sets (4)
  { name: 'Chanderi Embroidered Kurta & Organza Dupatta Set — Rose Quartz', subCategory: 'Kurta Sets', material: 'Chanderi cotton-silk', colors: ['Rose Quartz', 'Ivory'], sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], price: 2899, isFestival: true, description: 'Three-piece straight kurta, tapered pants, and floral scalloped organza dupatta.' },
  { name: 'Bandhani Cotton Anarkali Kurta Set — Rani Pink', subCategory: 'Kurta Sets', material: 'Cambric cotton', colors: ['Rani Pink', 'White'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1999, isFestival: true, description: 'Tiered Bandhani-dyed Anarkali kurta paired with matching salwar and chiffon stole.' },
  { name: 'Ivory Schiffli Cotton Kurta & Palazzo Set', subCategory: 'Kurta Sets', material: 'Schiffli embroidered cotton', colors: ['Ivory', 'Ecru'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 2199, description: 'Breezy eyelet-embroidered straight kurta paired with lace-hemmed cotton palazzos.' },
  { name: 'Emerald Viscose Zardozi Kurta Set with Potli Sleeve', subCategory: 'Kurta Sets', material: 'Viscose silk blend', colors: ['Emerald Green', 'Antique Gold'], sizes: ['S', 'M', 'L', 'XL'], price: 3499, isFestival: true, description: 'Celebration kurta set detailed with delicate neck zardozi and woven jacquard dupatta.' },
  // Dresses (4) — flagship verified image #1
  { name: 'Burgundy Linen-Cotton Midi Wrap Dress', subCategory: 'Dresses', material: 'Breathable linen-cotton blend', colors: ['Burgundy Wine', 'Deep Plum'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 1899, primaryImage: '/src/assets/images/exp_women_western_dress_1798777497869.jpg', description: 'Tailored A-line midi wrap dress featuring puffed three-quarter sleeves, waist tie belt, and concealed side pockets.' },
  { name: 'Satin Bias-Cut Slip Midi Dress — Champagne Gold', subCategory: 'Dresses', material: 'Matte satin polyester', colors: ['Champagne', 'Bronze'], sizes: ['XS', 'S', 'M', 'L'], price: 1699, description: 'Minimalist cowl-neck slip dress cut on the bias for graceful movement.' },
  { name: 'Tiered Floral Georgette Maxi Dress — Blush Ivory', subCategory: 'Dresses', material: 'Lined poly georgette', colors: ['Blush', 'Ivory'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 1599, description: 'Floaty tiered maxi sundress with smocked bodice and softly gathered ruffle sleeves.' },
  { name: 'Tailored Double-Breasted Blazer Dress — Obsidian', subCategory: 'Dresses', material: 'Stretch crepe suiting', colors: ['Obsidian Black', 'Gold Buttons'], sizes: ['XS', 'S', 'M', 'L'], price: 2499, description: 'Structured evening blazer dress finished with satin notch lapels and brass-tone buttons.' },
  // Gowns (3)
  { name: 'Mirrorwork Flared Festive Gown — Midnight Wine', subCategory: 'Gowns', material: 'Heavy georgette with crepe lining', colors: ['Midnight Wine', 'Silver'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 4299, isFestival: true, description: 'Floor-length flared ethnic gown accented with foil mirrorwork yoke and sheer dupatta.' },
  { name: 'Pleated Metallic Cocktail Gown — Antique Bronze', subCategory: 'Gowns', material: 'Sunburst pleated satin', colors: ['Antique Bronze', 'Gold'], sizes: ['XS', 'S', 'M', 'L'], price: 3799, description: 'Evening cape-sleeve pleated gown with fluid floor-sweeping skirt.' },
  { name: 'Ivory Lace Empire-Waist Reception Gown', subCategory: 'Gowns', material: 'Guipure lace and net', colors: ['Ivory', 'Champagne'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 4999, isFestival: true, description: 'Romantic scalloped-lace bodice flowing into an airy layered tulle skirt.' },
  // Tops (3)
  { name: 'Ribbed Square-Neck Knit Top — Warm Ivory', subCategory: 'Tops', material: 'Cotton-modal rib knit', colors: ['Warm Ivory', 'Espresso'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 699, description: 'Everyday fitted square-neck pullover knitted with soft four-way stretch.' },
  { name: 'Embroidered Bishop-Sleeve Boho Blouse — Terracotta', subCategory: 'Tops', material: 'Rayon slub weave', colors: ['Terracotta', 'Cream'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 899, description: 'Relaxed peasant blouse trimmed with geometric threadwork and tassel neck ties.' },
  { name: 'Pleated Satin Halter Neck Evening Top — Ruby', subCategory: 'Tops', material: 'Lustrous satin', colors: ['Ruby Red', 'Black'], sizes: ['XS', 'S', 'M', 'L'], price: 1099, description: 'Sleeveless keyhole halter top designed for tailored trousers or high-rise skirts.' },
  // Jeans (3)
  { name: 'High-Rise Wide-Leg Raw Indigo Denim Jeans', subCategory: 'Jeans', material: '11oz cotton denim', colors: ['Raw Indigo'], sizes: ['26', '28', '30', '32', '34', '36'], price: 1499, description: 'Clean-hem wide-leg silhouette crafted in rigid vintage-inspired dark wash denim.' },
  { name: 'Vintage Wash Straight-Fit Mom Jeans — Mid Blue', subCategory: 'Jeans', material: '98% cotton, 2% elastane', colors: ['Mid Blue', 'Ice Blue'], sizes: ['26', '28', '30', '32', '34'], price: 1399, description: 'Comfort-stretch ankle-length straight jeans with subtle whiskering.' },
  { name: 'Flared Bootcut High-Waist Jeans — Jet Black', subCategory: 'Jeans', material: 'Stretch cotton twill denim', colors: ['Jet Black'], sizes: ['26', '28', '30', '32', '34', '36'], price: 1599, description: 'Elongating bootcut denim featuring tonal stitching and structured waistband.' },
  // Co-ord Sets (3)
  { name: 'Linen Notch-Collar Shirt & Wide Trouser Co-ord — Sand', subCategory: 'Co-ord Sets', material: 'Pure washed linen', colors: ['Sand Beige', 'Olive'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 2299, description: 'Relaxed resort-ready two-piece co-ord with coconut-shell buttons and elastic back waist.' },
  { name: 'Satin Kimono Wrap & Straight Pant Co-ord — Emerald', subCategory: 'Co-ord Sets', material: 'Soft satin crepe', colors: ['Emerald', 'Wine'], sizes: ['XS', 'S', 'M', 'L'], price: 2199, isFestival: true, description: 'Luxe lounge-to-dinner co-ord set featuring belted kimono sleeves.' },
  { name: 'Block-Print Cotton Peplum & Culotte Co-ord — Indigo', subCategory: 'Co-ord Sets', material: 'Cambric cotton', colors: ['Indigo', 'Ivory'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1499, description: 'Crisp handblock cotton co-ord offering effortless daytime coordination.' },
  // Leggings (3)
  { name: 'Four-Way Stretch Cotton Churidar Leggings — Wine', subCategory: 'Leggings', material: '95% combed cotton, 5% lycra', colors: ['Wine', 'Black', 'Ivory'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 449, description: 'Opaque bio-washed cotton churidar leggings with flat elastic waistband.' },
  { name: 'Ankle-Length Bio-Wash Essential Leggings — Charcoal', subCategory: 'Leggings', material: 'Cotton-spandex jersey', colors: ['Charcoal', 'Navy', 'Beige'], sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], price: 399, description: 'Breathable everyday ankle leggings built to resist pilling and fading.' },
  { name: 'Thermal Fleece-Lined Winter Leggings — Espresso', subCategory: 'Leggings', material: 'Brushed micro-fleece blend', colors: ['Espresso', 'Black'], sizes: ['S', 'M', 'L', 'XL'], price: 699, description: 'Warm opaque winter layering leggings with soft brushed interior.' },
  // Palazzos (3)
  { name: 'Flared Chiffon Sharara Palazzo — Antique Gold', subCategory: 'Palazzos', material: 'Georgette with santoon lining', colors: ['Antique Gold', 'Ivory'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 999, isFestival: true, description: 'Wide pleated festive palazzo finished with delicate gota border.' },
  { name: 'Wide-Leg Cotton Mull Everyday Palazzo — Off White', subCategory: 'Palazzos', material: '100% cotton', colors: ['Off White', 'Black'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 599, description: 'Airy wide-leg summer trousers featuring drawstring waist and twin pockets.' },
  { name: 'Brocade Pleated Festive Culotte Palazzo — Crimson', subCategory: 'Palazzos', material: 'Silk jacquard blend', colors: ['Crimson', 'Gold'], sizes: ['S', 'M', 'L', 'XL'], price: 1299, isFestival: true, description: 'Structured brocade palazzo engineered to pair with solid silk kurtas.' },
  // Dupattas (3)
  { name: 'Phulkari Hand-Embroidered Silk Dupatta — Rani & Gold', subCategory: 'Dupattas', material: 'Tussar silk blend', colors: ['Rani Pink', 'Mustard', 'Gold'], sizes: ['2.4m x 0.95m'], price: 1699, isFestival: true, description: 'Dense geometric Punjabi Phulkari embroidery bordered with handmade tassels.' },
  { name: 'Kota Doria Zari Check Lightweight Dupatta — Ivory', subCategory: 'Dupattas', material: 'Cotton-silk Kota Doria', colors: ['Ivory', 'Gold'], sizes: ['2.5m x 0.9m'], price: 799, description: 'Sheer breathable square-khat weave dupatta trimmed in fine gold zari.' },
  { name: 'Velvet Embroidered Bridal Shawl Dupatta — Maroon', subCategory: 'Dupattas', material: 'Micro silk velvet', colors: ['Maroon', 'Antique Gold'], sizes: ['2.4m x 1.0m'], price: 2499, isFestival: true, description: 'Plush winter wedding dupatta edged in intricate metallic vine borders.' },
  // Shirts (2)
  { name: 'Crisp Organic Poplin Oversized Shirt — Ivory', subCategory: 'Shirts', material: '100% organic cotton poplin', colors: ['Ivory', 'Sky Blue'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 1199, description: 'Relaxed dropped-shoulder button-down tailored with mother-of-pearl buttons.' },
  { name: 'Mulberry Silk-Blend Utility Work Shirt — Wine Slate', subCategory: 'Shirts', material: 'Silk-viscose twill', colors: ['Wine Slate', 'Taupe'], sizes: ['XS', 'S', 'M', 'L'], price: 1699, description: 'Fluid office-ready collared shirt featuring buttoned chest flap pockets.' },
  // Ethnic Wear (3)
  { name: 'Rajasthani Leheriya Skirt & Blouse Ethnic Set — Saffron', subCategory: 'Ethnic Wear', material: 'Art silk georgette', colors: ['Saffron', 'Magenta'], sizes: ['S', 'M', 'L', 'XL'], price: 2799, isFestival: true, description: 'Vibrant diagonal Leheriya skirt ensemble completed with gotta-trimmed blouse.' },
  { name: 'Paithani Border Silk Half-Saree Ensemble — Peacock Teal', subCategory: 'Ethnic Wear', material: 'Pure silk blend', colors: ['Peacock Teal', 'Gold'], sizes: ['S', 'M', 'L', 'XL'], price: 4699, isFestival: true, description: 'Classic South Indian half-saree drape showcasing woven peacock motifs.' },
  { name: 'Mirror-Border Garba Flared Chaniya Choli — Rust & Wine', subCategory: 'Ethnic Wear', material: 'Pure cotton', colors: ['Rust', 'Wine', 'Ivory'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 3199, isFestival: true, description: 'High-volume 6-metre cotton flared skirt crafted for Navratri festivities.' },
  // Western Wear (2)
  { name: 'High-Waist Pleated Satin Midi Skirt — Espresso', subCategory: 'Western Wear', material: 'Silky matte satin', colors: ['Espresso', 'Champagne'], sizes: ['XS', 'S', 'M', 'L'], price: 1399, description: 'Knife-pleated midi skirt with concealed side zipper and flowing drape.' },
  { name: 'Tailored Wool-Blend Longline Trench Vest — Camel', subCategory: 'Western Wear', material: 'Brushed twill blend', colors: ['Camel', 'Charcoal'], sizes: ['XS', 'S', 'M', 'L'], price: 2299, description: 'Sleeveless layering vest with tie sash designed for transitional styling.' }
];

// ============================================================================
// BATCH 2: MEN'S FASHION (40) + KIDS & BABY (28) = 68 Proposed SKUs
// ============================================================================
const MENS_FASHION_SPECS: RawSpec[] = [
  // T-Shirts (4)
  { name: 'Heavyweight 240GSM Supima Cotton Crew Tee — Deep Wine', subCategory: 'T-Shirts', material: '100% Supima cotton', colors: ['Deep Wine', 'Ivory', 'Black'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 799, description: 'Boxy-relaxed everyday crewneck engineered for shape retention and matte softness.' },
  { name: 'Knitted Textured Collar Polo T-Shirt — Stone Ivory', subCategory: 'T-Shirts', material: 'Breathable cotton piqué', colors: ['Stone Ivory', 'Olive'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1099, description: 'Retro open-placket polo knit with ribbed cuffs and hem.' },
  { name: 'Oversized Acid-Wash Drop-Shoulder Tee — Charcoal Slate', subCategory: 'T-Shirts', material: '220GSM combed cotton', colors: ['Charcoal Slate'], sizes: ['S', 'M', 'L', 'XL'], price: 699, description: 'Relaxed streetwear silhouette washed for a subtle vintage matte finish.' },
  { name: 'Longline Waffle-Knit Henley T-Shirt — Espresso Brown', subCategory: 'T-Shirts', material: 'Thermal cotton waffle', colors: ['Espresso', 'Oatmeal'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 899, description: 'Layering henley shirt with three-button placket and curved hem.' },
  // Shirts (4)
  { name: 'Pure Belgian Linen Mandarin-Collar Shirt — Off White', subCategory: 'Shirts', material: '100% European flax linen', colors: ['Off White', 'Sand'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1799, description: 'Airy summer shirt finished with curved cuffs and natural shell buttons.' },
  { name: 'Brushed Oxford Button-Down Shirt — Burgundy Check', subCategory: 'Shirts', material: '100% cotton Oxford', colors: ['Burgundy Check', 'Navy Check'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1399, description: 'Structured casual button-down tailored with box-pleat back yoke.' },
  { name: 'Slim Stretch Non-Iron Poplin Formal Shirt — Crisp White', subCategory: 'Shirts', material: 'Wrinkle-resistant cotton blend', colors: ['Crisp White', 'Ice Blue'], sizes: ['38', '40', '42', '44', '46'], price: 1499, description: 'Boardroom dress shirt crafted with spread collar and crisp French seams.' },
  { name: 'Indigo Block-Print Half-Sleeve Resort Shirt', subCategory: 'Shirts', material: 'Soft viscose-cotton', colors: ['Indigo', 'Ivory'], sizes: ['S', 'M', 'L', 'XL'], price: 1199, description: 'Camp-collar vacation shirt printed with traditional geometric block motifs.' },
  // Jeans (3)
  { name: 'Selvedge Comfort-Stretch Tapered Jeans — Dark Indigo', subCategory: 'Jeans', material: '12oz selvedge cotton denim', colors: ['Dark Indigo'], sizes: ['28', '30', '32', '34', '36', '38'], price: 1999, description: 'Clean tapered denim reinforced with copper rivets and subtle stretch.' },
  { name: 'Relaxed Straight-Fit Carpenter Jeans — Washed Slate', subCategory: 'Jeans', material: '100% heavy cotton denim', colors: ['Washed Slate', 'Ecru'], sizes: ['28', '30', '32', '34', '36'], price: 1699, description: 'Durable straight-cut jeans with utility stitching and roomy thigh profile.' },
  { name: 'Slim-Fit Stay-Black Stretch Denim Jeans', subCategory: 'Jeans', material: 'Color-lock cotton elastane', colors: ['Jet Black'], sizes: ['28', '30', '32', '34', '36', '38'], price: 1599, description: 'Versatile matte-black denim treated to resist wash fading.' },
  // Trousers (3)
  { name: 'Double-Pleated Gurkha Linen-Blend Trousers — Taupe', subCategory: 'Trousers', material: 'Linen-cotton twill', colors: ['Taupe', 'Ivory', 'Olive'], sizes: ['28', '30', '32', '34', '36'], price: 1899, description: 'High-waisted heritage trousers finished with side buckle waist adjusters.' },
  { name: 'Tapered Four-Way Stretch Everyday Chinos — Khaki Sand', subCategory: 'Trousers', material: '97% cotton twill, 3% spandex', colors: ['Khaki Sand', 'Navy'], sizes: ['28', '30', '32', '34', '36', '38'], price: 1399, description: 'Soft garment-dyed chinos designed for office-to-weekend wear.' },
  { name: 'Tailored Wool-Blend Formal Trousers — Charcoal', subCategory: 'Trousers', material: 'Poly-viscose-wool suiting', colors: ['Charcoal', 'Black'], sizes: ['30', '32', '34', '36', '38'], price: 1799, description: 'Clean flat-front formal pants finished with concealed hook closure.' },
  // Kurtas (4)
  { name: 'Lucknowi Chikankari Cotton-Silk Straight Kurta — Ivory', subCategory: 'Kurtas', material: 'Cotton-silk blend', colors: ['Ivory', 'Cream'], sizes: ['36', '38', '40', '42', '44'], price: 1999, isFestival: true, description: 'Breathable festive kurta accented with tone-on-tone floral chikan threadwork.' },
  { name: 'Raw Silk Pintuck Collar Festive Kurta — Royal Maroon', subCategory: 'Kurtas', material: 'Art raw silk', colors: ['Royal Maroon', 'Bronze'], sizes: ['36', '38', '40', '42', '44'], price: 2299, isFestival: true, description: 'Richly textured long kurta featuring concealed placket and antique brass buttons.' },
  { name: 'Handloom Khadi Cotton Short Everyday Kurta — Sage', subCategory: 'Kurtas', material: '100% spun khadi cotton', colors: ['Sage', 'Oatmeal'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 999, description: 'Relaxed knee-above kurta crafted to pair effortlessly with jeans or linen trousers.' },
  { name: 'Mirror-Yoke Asymmetric Pathani Kurta — Deep Black', subCategory: 'Kurtas', material: 'Soft viscose silk', colors: ['Deep Black'], sizes: ['38', '40', '42', '44'], price: 2199, isFestival: true, description: 'Structured festive Pathani kurta detailed with subtle metallic yoke embroidery.' },
  // Sherwanis (3)
  { name: 'Ivory Zardozi Open-Front Bridal Sherwani', subCategory: 'Sherwanis', material: 'Pure dupion silk with lining', colors: ['Ivory', 'Antique Gold'], sizes: ['36', '38', '40', '42', '44'], price: 12999, isFestival: true, description: 'Ceremonial wedding sherwani handcrafted with zardozi collar and cuff motifs.' },
  { name: 'Wine Velvet Embroidered Achkan Sherwani Set', subCategory: 'Sherwanis', material: 'Micro silk velvet', colors: ['Wine', 'Gold'], sizes: ['38', '40', '42', '44'], price: 14499, isFestival: true, description: 'Regal evening wedding ensemble complete with ivory churidar and stole.' },
  { name: 'Champagne Tissue Bandhgala Jodhpuri Sherwani', subCategory: 'Sherwanis', material: 'Silk brocade tissue', colors: ['Champagne', 'Bronze'], sizes: ['36', '38', '40', '42', '44'], price: 11499, isFestival: true, description: 'Structured Jodhpuri silhouette featuring custom antique coin buttons.' },
  // Jackets (3)
  { name: 'Suede-Finish Minimalist Bomber Jacket — Espresso', subCategory: 'Jackets', material: 'Faux suede microfiber', colors: ['Espresso', 'Camel'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 2799, description: 'Smart-casual zip bomber lined with breathable satin twill and ribbed cuffs.' },
  { name: 'Quilted Matelassé Field Overshirt Jacket — Olive', subCategory: 'Jackets', material: 'Waxed-feel cotton shell', colors: ['Olive', 'Navy'], sizes: ['S', 'M', 'L', 'XL'], price: 2499, description: 'Lightweight transitional jacket with dual snap chest pockets.' },
  { name: 'Raw Selvedge Classic Trucker Denim Jacket — Indigo', subCategory: 'Jackets', material: '13oz rigid cotton denim', colors: ['Indigo'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 2299, description: 'Timeless collared denim jacket with copper shank hardware.' },
  // Hoodies (3) — flagship verified image #2
  { name: 'Heavyweight Plum-Wine Cotton Fleece Pullover Hoodie', subCategory: 'Hoodies', material: '400GSM brushed cotton fleece', colors: ['Plum Wine', 'Charcoal'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1899, primaryImage: '/src/assets/images/exp_men_casual_hoodie_1798777498289.jpg', description: 'Heavyweight minimalist pullover hoodie with double-lined hood, brushed interior, kangaroo pocket, and ribbed hem.' },
  { name: 'Zip-Through French Terry Athleisure Hoodie — Heather Grey', subCategory: 'Hoodies', material: '320GSM French terry cotton', colors: ['Heather Grey', 'Black'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1599, description: 'Full-zip everyday layering hoodie engineered for breathable comfort.' },
  { name: 'Half-Zip Stand-Collar Sweatshirt Hoodie — Oatmeal', subCategory: 'Hoodies', material: 'Loopback cotton fleece', colors: ['Oatmeal', 'Forest'], sizes: ['S', 'M', 'L', 'XL'], price: 1699, description: 'Elevated smart-casual funnel-neck pullover with matte metal zipper.' },
  // Blazers (3)
  { name: 'Tailored Textured Linen Single-Breasted Blazer — Sand', subCategory: 'Blazers', material: 'Pure linen-cotton canvas', colors: ['Sand', 'Stone Blue'], sizes: ['36', '38', '40', '42', '44'], price: 4499, description: 'Half-lined summer blazer featuring soft shoulder construction and horn buttons.' },
  { name: 'Midnight Wine Velvet Evening Tuxedo Blazer', subCategory: 'Blazers', material: 'Cotton-silk velvet', colors: ['Midnight Wine', 'Black'], sizes: ['36', '38', '40', '42', '44'], price: 5499, isFestival: true, description: 'Reception dinner jacket trimmed with sleek satin shawl lapels.' },
  { name: 'Slim Stretch Navy Hopsack Work Blazer', subCategory: 'Blazers', material: 'Breathable wool-poly weave', colors: ['Deep Navy', 'Charcoal'], sizes: ['36', '38', '40', '42', '44', '46'], price: 3999, description: 'Crease-resistant travel blazer tailored with double back vents.' },
  // Casual Wear (3)
  { name: 'Relaxed Linen Drawstring Co-ord Set — Sage Olive', subCategory: 'Casual Wear', material: 'Washed linen-cotton', colors: ['Sage Olive', 'Ecru'], sizes: ['S', 'M', 'L', 'XL'], price: 2499, description: 'Coordinated resort camp shirt and tapered lounge pants.' },
  { name: 'Heavy Knit Crewneck Cotton Sweater — Camel', subCategory: 'Casual Wear', material: '100% combed cotton knit', colors: ['Camel', 'Wine'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], price: 1699, description: 'Chunky fisherman-rib pullover suited for cool evenings.' },
  { name: 'Cargo Utility Tapered Joggers — Slate Olive', subCategory: 'Casual Wear', material: 'Ripstop cotton elastane', colors: ['Slate Olive', 'Black'], sizes: ['28', '30', '32', '34', '36'], price: 1299, description: 'Tapered ankle joggers built with six gusseted utility pockets.' },
  // Formal Wear (3)
  { name: 'Three-Piece Peak-Lapel Ceremonial Suit — Charcoal', subCategory: 'Formal Wear', material: 'Super 110s wool blend', colors: ['Charcoal', 'Navy'], sizes: ['36', '38', '40', '42', '44'], price: 7999, description: 'Sharp tailored jacket, matching waistcoat, and flat-front trousers.' },
  { name: 'Double-Breasted Waistcoat & Tie Formal Set — Wine', subCategory: 'Formal Wear', material: 'Satin-blend jacquard', colors: ['Wine', 'Bronze'], sizes: ['36', '38', '40', '42', '44'], price: 2199, description: 'Reception vest finished with adjustable waist strap and silk pocket square.' },
  { name: 'Textured Herringbone Formal Vest — Oatmeal', subCategory: 'Formal Wear', material: 'Cotton-wool tweed blend', colors: ['Oatmeal', 'Brown'], sizes: ['38', '40', '42', '44'], price: 1899, description: 'Classic waistcoat suited for semi-formal winter gatherings.' },
  // Ethnic Wear (4)
  { name: 'Jacquard Brocade Nehru Bundi Jacket — Antique Gold', subCategory: 'Ethnic Wear', material: 'Silk-blend woven brocade', colors: ['Antique Gold', 'Ivory'], sizes: ['36', '38', '40', '42', '44'], price: 2699, isFestival: true, description: 'Sleeveless structured Nehru vest designed to layer over solid kurtas.' },
  { name: 'Quilted Velvet Festive Bandhgala Jacket — Emerald', subCategory: 'Ethnic Wear', material: 'Micro velvet', colors: ['Emerald', 'Maroon'], sizes: ['38', '40', '42', '44'], price: 3299, isFestival: true, description: 'Plush mandarin-collar festive jacket accented with antique brass buttons.' },
  { name: 'Tussar Silk Embroidered Angrakha Kurta — Mustard', subCategory: 'Ethnic Wear', material: 'Tussar art silk', colors: ['Mustard', 'Ivory'], sizes: ['38', '40', '42', '44'], price: 2599, isFestival: true, description: 'Traditional overlapping tie-side kurta for haldi and daytime rituals.' },
  { name: 'Handloom Dhoti & Silk Border Kurta Set — Cream Gold', subCategory: 'Ethnic Wear', material: 'Pure cotton-silk', colors: ['Cream', 'Antique Gold'], sizes: ['36', '38', '40', '42', '44'], price: 2999, isFestival: true, description: 'Pre-pleated easy-drape dhoti paired with classic zari-edged kurta.' }
];

const KIDS_BABY_SPECS: RawSpec[] = [
  // Baby Clothes (4)
  { name: 'Organic Muslin Wrap Kimono Romper Set (Pack of 2) — Ivory', subCategory: 'Baby Clothes', material: '100% GOTS organic muslin', colors: ['Ivory', 'Sage'], sizes: ['0-3M', '3-6M', '6-12M'], price: 799, category: 'fashion', gender: 'kids', description: 'Soft breathable snap-side newborn rompers gentle on delicate skin.' },
  { name: 'Handblock Cotton Baby Jabla & Nappy Set — Soft Yellow', subCategory: 'Baby Clothes', material: 'Natural-dyed cotton mulmul', colors: ['Soft Yellow', 'White'], sizes: ['0-3M', '3-6M', '6-9M'], price: 649, category: 'fashion', gender: 'kids', description: 'Lightweight tie-shoulder jablas printed with vegetable-based dyes.' },
  { name: 'Knitted Cable Cotton Baby Cardigan — Warm Cream', subCategory: 'Baby Clothes', material: 'Combed baby cotton knit', colors: ['Warm Cream', 'Blush'], sizes: ['3-6M', '6-12M', '12-18M'], price: 899, category: 'fashion', gender: 'kids', description: 'Heirloom wooden-button cardigan offering cozy breathable warmth.' },
  { name: 'Bear-Eared Organic Terry Hooded Baby Jumpsuit — Taupe', subCategory: 'Baby Clothes', material: 'Organic cotton terry', colors: ['Taupe', 'Oatmeal'], sizes: ['3-6M', '6-12M', '12-18M'], price: 999, category: 'fashion', gender: 'kids', description: 'Zip-front footed cozy romper suited for cool mornings and stroller naps.' },
  // Kids Dresses (4) — flagship verified image #3
  { name: 'Girls Block-Printed Festive Cotton Dress — Deep Wine & Gold', subCategory: 'Kids Dresses', material: 'Breathable handblock cotton', colors: ['Deep Wine', 'Gold Trim', 'Ivory'], sizes: ['2-3Y', '3-4Y', '4-5Y', '5-6Y', '7-8Y'], price: 1199, category: 'fashion', gender: 'kids', isFestival: true, primaryImage: '/src/assets/images/exp_kids_ethnic_dress_1798777497841.jpg', description: 'Handcrafted festive girls dress with flared skirt, subtle gold zari hem trimming, and soft cotton lining for all-day comfort.' },
  { name: 'Tulle Layered Floral Birthday Party Dress — Rose Pink', subCategory: 'Kids Dresses', material: 'Soft cotton lining with net tulle', colors: ['Rose Pink', 'Ivory'], sizes: ['2-3Y', '3-4Y', '5-6Y', '7-8Y', '9-10Y'], price: 1499, category: 'fashion', gender: 'kids', isFestival: true, description: 'Airy sleeveless tulle dress finished with satin waist bow and hidden zip.' },
  { name: 'Pinafore Corduroy Dress & Ribbed Tee Set — Rust', subCategory: 'Kids Dresses', material: 'Cotton corduroy & jersey', colors: ['Rust', 'Cream'], sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y'], price: 1299, category: 'fashion', gender: 'kids', description: 'Everyday layered pinafore ensemble designed for effortless school or outing wear.' },
  { name: 'Smocked Chiffon Flutter-Sleeve Summer Frock — Buttercup', subCategory: 'Kids Dresses', material: 'Soft rayon-cotton', colors: ['Buttercup', 'Ivory'], sizes: ['1-2Y', '3-4Y', '5-6Y', '7-8Y'], price: 899, category: 'fashion', gender: 'kids', description: 'Breezy smocked bodice frock with cheerful botanical prints.' },
  // Boys Clothing (4)
  { name: 'Boys Festive Linen Kurta & Churidar Set — Ivory & Gold', subCategory: 'Boys Clothing', material: 'Cotton-linen blend', colors: ['Ivory', 'Gold'], sizes: ['1-2Y', '3-4Y', '5-6Y', '7-8Y', '9-10Y'], price: 1299, category: 'fashion', gender: 'kids', isFestival: true, description: 'Breathable ceremonial kurta ensemble finished with subtle mandarin piping.' },
  { name: 'Boys Brocade Nehru Jacket & Kurta Trio — Royal Wine', subCategory: 'Boys Clothing', material: 'Silk-blend brocade & cotton', colors: ['Royal Wine', 'Ivory'], sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-12Y'], price: 1899, category: 'fashion', gender: 'kids', isFestival: true, description: 'Three-piece wedding outfit comprising jacquard vest, soft cotton kurta, and pant.' },
  { name: 'Boys Striped Cotton Polo & Chino Shorts Set', subCategory: 'Boys Clothing', material: '100% breathable cotton', colors: ['Navy & Cream', 'Khaki'], sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y'], price: 999, category: 'fashion', gender: 'kids', description: 'Play-ready smart casual set with elastic back waist shorts.' },
  { name: 'Boys Graphic Dinosaur Fleece Jogger Track Set — Olive', subCategory: 'Boys Clothing', material: 'Brushed cotton terry', colors: ['Olive', 'Charcoal'], sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'], price: 1199, category: 'fashion', gender: 'kids', description: 'Matching crewneck sweatshirt and ribbed-cuff joggers for cooler play days.' },
  // Girls Clothing (4)
  { name: 'Girls Mirrorwork Lehenga Choli Set — Rani & Mustard', subCategory: 'Girls Clothing', material: 'Cotton silk with soft lining', colors: ['Rani Pink', 'Mustard'], sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-12Y'], price: 1999, category: 'fashion', gender: 'kids', isFestival: true, description: 'Comfortable elastic-waist flared lehenga paired with gota-edged choli and net dupatta.' },
  { name: 'Girls Chikankari Straight Kurti & Sharara Set — Mint', subCategory: 'Girls Clothing', material: 'Mulmul cotton', colors: ['Mint', 'White'], sizes: ['3-4Y', '5-6Y', '7-8Y', '9-10Y'], price: 1399, category: 'fashion', gender: 'kids', isFestival: true, description: 'Soft breathable cotton festive set with gentle hand-stitched motifs.' },
  { name: 'Girls Denim Dungaree & Striped Tee Two-Piece Set', subCategory: 'Girls Clothing', material: 'Soft-wash stretch denim', colors: ['Light Indigo', 'White'], sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y'], price: 1349, category: 'fashion', gender: 'kids', description: 'Adjustable strap denim overalls paired with crisp cotton top.' },
  { name: 'Girls Knitted Co-ord Cardigan & Flared Pant — Lavender', subCategory: 'Girls Clothing', material: 'Soft acrylic-cotton knit', colors: ['Lavender', 'Cream'], sizes: ['3-4Y', '5-6Y', '7-8Y', '9-10Y'], price: 1499, category: 'fashion', gender: 'kids', description: 'Cozy two-piece knitwear lounge set for travel and chilly evenings.' },
  // Newborn Essentials (3)
  { name: 'Organic Cotton Muslin Swaddle Wraps (Set of 3) — Botanical', subCategory: 'Newborn Essentials', material: '100% double-gauze organic muslin', colors: ['Ivory', 'Sage', 'Rust'], sizes: ['110cm x 110cm'], price: 899, category: 'essentials', gender: 'kids', description: 'Ultra-soft generous swaddles usable as nursing covers or stroller blankets.' },
  { name: 'Newborn 7-Piece Hospital Gift Layette Box — Cream', subCategory: 'Newborn Essentials', material: 'Organic interlock cotton', colors: ['Cream', 'Sand'], sizes: ['0-3M'], price: 1499, category: 'gifting', gender: 'kids', description: 'Includes cap, mittens, booties, bib, swaddle, jabla, and knotted gown.' },
  { name: 'Waterproof Organic Bamboo Crib Mattress Protector', subCategory: 'Newborn Essentials', material: 'Bamboo terry & TPU barrier', colors: ['White'], sizes: ['60cm x 120cm', '70cm x 130cm'], price: 799, category: 'home', gender: 'kids', description: 'Crinkle-free breathable sheet protector keeping baby cribs dry and hygienic.' },
  // Kids Footwear (3)
  { name: 'Kids Velvet Embroidered Festive Juttis — Maroon Gold', subCategory: 'Kids Footwear', material: 'Soft velvet with padded insole', colors: ['Maroon', 'Gold'], sizes: ['EU 22', 'EU 24', 'EU 26', 'EU 28', 'EU 30'], price: 699, category: 'footwear', gender: 'kids', isFestival: true, description: 'Cushioned slip-on ethnic juttis crafted without stiff heel counters.' },
  { name: 'Kids Lightweight Hook-and-Loop Mesh Sneakers — Ivory Navy', subCategory: 'Kids Footwear', material: 'Breathable knit mesh & EVA sole', colors: ['Ivory Navy', 'Blush'], sizes: ['EU 24', 'EU 26', 'EU 28', 'EU 30', 'EU 32'], price: 899, category: 'footwear', gender: 'kids', description: 'Flexible anti-slip running shoes with easy twin velcro straps.' },
  { name: 'Toddlers Soft-Leather First-Walker Sandals — Tan', subCategory: 'Kids Footwear', material: 'Chrome-free soft leather', colors: ['Tan', 'Cream'], sizes: ['EU 19', 'EU 20', 'EU 21', 'EU 22'], price: 749, category: 'footwear', gender: 'kids', description: 'Closed-toe protective walker sandals supporting natural arch motion.' },
  // School Bags (3)
  { name: 'Ergonomic Water-Resistant Elementary Backpack — Wine Berry', subCategory: 'School Bags', material: '600D recycled polyester', colors: ['Wine Berry', 'Navy'], sizes: ['18L (Ages 5-8)'], price: 1199, category: 'bags', gender: 'kids', description: 'Padded chest-strap backpack with twin bottle pockets and reflective trims.' },
  { name: 'Juniors Insulated Bento Lunch Bag & Bottle Sleeve', subCategory: 'School Bags', material: 'Thermal foil-lined canvas', colors: ['Sage', 'Mustard'], sizes: ['6L'], price: 549, category: 'bags', gender: 'kids', description: 'Easy-wipe lunch tote sized for stainless steel tiffin boxes.' },
  { name: 'Kids Rolling Cabin Trolley School Bag — Deep Teal', subCategory: 'School Bags', material: 'Waterproof Oxford weave', colors: ['Deep Teal', 'Burgundy'], sizes: ['24L (Ages 7-12)'], price: 2199, category: 'bags', gender: 'kids', description: 'Telescopic handle wheeled bag easing heavy textbook loads.' },
  // Baby Accessories (3)
  { name: 'Organic Cotton Drool Bibs (Pack of 4) — Earth Tones', subCategory: 'Baby Accessories', material: 'Muslin front & terry back', colors: ['Ivory', 'Clay', 'Sage', 'Mustard'], sizes: ['Adjustable Snap (0-18M)'], price: 499, category: 'essentials', gender: 'kids', description: 'Absorbent snap bibs gentle around sensitive newborn necks.' },
  { name: 'Handcrafted Food-Grade Silicone Teething Ring & Clip', subCategory: 'Baby Accessories', material: 'BPA-free silicone & beechwood', colors: ['Sage', 'Dusty Rose'], sizes: ['One Size'], price: 449, category: 'toys', gender: 'kids', description: 'Textured soothing teether engineered for small grasping hands.' },
  { name: 'Wide-Brim Breathable Cotton Baby Sun Hat — Cream', subCategory: 'Baby Accessories', material: '100% organic cotton twill', colors: ['Cream', 'Sand'], sizes: ['0-6M', '6-18M', '18-36M'], price: 399, category: 'bags', gender: 'kids', description: 'Soft chin-strap sun hat offering UPF-friendly outdoor shade.' }
];

// ============================================================================
// BATCH 3: JEWELLERY (26) + BEAUTY & PERSONAL CARE (28) = 54 Proposed SKUs
// ============================================================================
const JEWELLERY_SPECS: RawSpec[] = [
  // Earrings (3)
  { name: 'Meenakari Dome Jhumka Drop Earrings — Wine & Gold', subCategory: 'Earrings', material: 'Brass with 22K gold plating & enamel', colors: ['Wine', 'Antique Gold'], sizes: ['6.5cm Drop'], price: 1199, isFestival: true, description: 'Hand-enamelled bell jhumkas accented with tiny freshwater pearl drops.' },
  { name: '925 Sterling Silver Baroque Pearl Huggie Hoops', subCategory: 'Earrings', material: 'BIS 925 silver & natural pearls', colors: ['Silver', 'Pearl'], sizes: ['2.4cm Drop'], price: 1699, description: 'Everyday convertible hoops with detachable baroque pearl charms.' },
  { name: 'Oxidised Silver Floral Studs — Tribal Antique', subCategory: 'Earrings', material: 'Oxidised brass-silver alloy', colors: ['Antique Silver'], sizes: ['2.2cm'], price: 399, description: 'Lightweight carved lotus stud earrings complementing cotton kurtis.' },
  // Necklaces (3)
  { name: 'Layered Kundan Rani Haar Long Necklace — Ivory Pearl', subCategory: 'Necklaces', material: 'Gold-plated brass & glass kundan', colors: ['Gold', 'Ivory Pearl'], sizes: ['Adjustable Dori'], price: 2499, isFestival: true, description: 'Multi-strand heirloom necklace ideal for bridal and festive layering.' },
  { name: 'Minimalist Sterling Silver Herringbone Chain Necklace', subCategory: 'Necklaces', material: '925 sterling silver (18K vermeil)', colors: ['Gold', 'Silver'], sizes: ['16" + 2" Extender'], price: 1899, description: 'Liquid-drape flat chain designed to wear solo or layered with pendants.' },
  { name: 'Temple Coin Laxmi Short Haar — Matte Gold', subCategory: 'Necklaces', material: 'Copper-brass antique matte gold', colors: ['Matte Gold'], sizes: ['Adjustable Dori'], price: 1799, isFestival: true, description: 'Traditional South Indian coin collar crafted with antique temple patina.' },
  // Rings (3)
  { name: 'Adjustable Uncut Polki Cocktail Ring — Champagne', subCategory: 'Rings', material: 'Gold-plated brass & glass polki', colors: ['Gold', 'Champagne'], sizes: ['Adjustable'], price: 799, isFestival: true, description: 'Statement floral polki ring with smooth comfort-fit adjustable band.' },
  { name: '925 Silver Emerald-Cut Solitaire Stacking Ring', subCategory: 'Rings', material: '925 sterling silver & cubic zirconia', colors: ['Silver', 'Emerald Green'], sizes: ['US 5', 'US 6', 'US 7', 'US 8'], price: 1199, description: 'Crisp bezel-set colored stone band crafted for effortless daily stacking.' },
  { name: 'Twin Twist Signet Minimalist Ring — Rose Gold Vermeil', subCategory: 'Rings', material: '18K rose gold over 925 silver', colors: ['Rose Gold'], sizes: ['US 5', 'US 6', 'US 7', 'US 8'], price: 999, description: 'Sculptural interlocking everyday ring polished to a mirror sheen.' },
  // Bangles (3)
  { name: 'Hand-Engraved Matte Gold Temple Kadas (Pair)', subCategory: 'Bangles', material: 'Antique brass finish', colors: ['Matte Gold'], sizes: ['2.4', '2.6', '2.8'], price: 1099, isFestival: true, description: 'Openable screw-clasp heirloom kadas etched with fine floral relief.' },
  { name: 'Set of 12 Velvet & Zari Glass Festive Bangles — Wine', subCategory: 'Bangles', material: 'Matte velvet glass & alloy', colors: ['Wine', 'Gold'], sizes: ['2.4', '2.6', '2.8'], price: 549, isFestival: true, description: 'Curated bridal bangle stack blending jewel-tone glass and stone spacers.' },
  { name: 'Enamel Meenakari Floral Bangle Trio — Emerald', subCategory: 'Bangles', material: 'Brass with hand enamel', colors: ['Emerald', 'Gold'], sizes: ['2.4', '2.6', '2.8'], price: 899, description: 'Slim colorful stackable bangles suited for festive kurtas and sarees.' },
  // Bracelets (3)
  { name: 'Dainty 925 Silver Evil-Eye Charm Bracelet', subCategory: 'Bracelets', material: '925 sterling silver & enamel', colors: ['Silver', 'Cobalt Blue'], sizes: ['6.5" + 1" Extender'], price: 1099, description: 'Featherlight daily chain bracelet finished with secure lobster clasp.' },
  { name: 'Brushed Gold Cuff Minimalist Open Bracelet', subCategory: 'Bracelets', material: 'Stainless steel 18K PVD gold', colors: ['Gold'], sizes: ['Adjustable'], price: 899, description: 'Water-resistant sculpted cuff retaining shine through humid climates.' },
  { name: 'Freshwater Rice Pearl Tennis Link Bracelet', subCategory: 'Bracelets', material: 'Gold-plated brass & natural pearls', colors: ['Pearl', 'Gold'], sizes: ['Adjustable'], price: 1299, description: 'Classic pearl wrist line adding understated polish to silk shirts.' },
  // Anklets (3)
  { name: 'Oxidised Silver Ghungroo Traditional Payal (Pair)', subCategory: 'Anklets', material: 'Silver-alloy with mini bells', colors: ['Antique Silver'], sizes: ['10.5 inch'], price: 649, isFestival: true, description: 'Delicate tinkling bridal payals featuring flexible S-hook closures.' },
  { name: 'Gold Vermeil Beaded Minimalist Chain Anklet', subCategory: 'Anklets', material: '18K gold-plated 925 silver', colors: ['Gold'], sizes: ['9.5" + 1" Extender'], price: 899, description: 'Sleek fine-link ankle chain accented with tiny diamond-cut gold beads.' },
  { name: 'Black Thread Nazar Suraksha Silver Anklet', subCategory: 'Anklets', material: '925 silver & braided silk cord', colors: ['Black', 'Silver'], sizes: ['Adjustable'], price: 499, description: 'Lightweight contemporary protection anklet crafted for daily wear.' },
  // Mangalsutras (2)
  { name: 'Minimalist Diamond-Cut Solitaire Short Mangalsutra', subCategory: 'Mangalsutras', material: '18K gold vermeil & CZ', colors: ['Black & Gold'], sizes: ['16 inch'], price: 1399, isFestival: true, description: 'Modern office-friendly delicate black-bead chain with solitaire pendant.' },
  { name: 'Traditional Temple Vati Gold-Plated Long Mangalsutra', subCategory: 'Mangalsutras', material: 'Brass 22K micro-gold plating', colors: ['Black & Gold'], sizes: ['26 inch'], price: 1899, isFestival: true, description: 'Classic dual-line ceremonial mangalsutra with textured dome pendant.' },
  // Bridal Sets (2)
  { name: 'Royal Jaipur Kundan Bridal Choker, Jhumka & Tikka Set', subCategory: 'Bridal Sets', material: 'Gold-plated brass & kundan glass', colors: ['Ruby', 'Pearl', 'Gold'], sizes: ['Adjustable'], price: 5499, isFestival: true, description: 'Complete wedding jewelry suite packaged inside a velvet heirloom box.' },
  { name: 'Temple Matte Gold Bridal Necklace & Earring Suite', subCategory: 'Bridal Sets', material: 'Antique brass-gold plating', colors: ['Antique Gold'], sizes: ['Adjustable'], price: 4299, isFestival: true, description: 'Regal South Indian bridal collar matched with statement drop jhumkas.' },
  // Pendants (2)
  { name: 'Initial Medallion 18K PVD Gold Pendant Necklace', subCategory: 'Pendants', material: 'Hypoallergenic steel PVD gold', colors: ['Gold'], sizes: ['18 inch'], price: 799, description: 'Tarnish-resistant satin-brushed coin pendant on fine box chain.' },
  { name: 'Carved Amethyst Teardrop 925 Silver Pendant', subCategory: 'Pendants', material: '925 sterling silver & amethyst', colors: ['Purple', 'Silver'], sizes: ['18 inch'], price: 1499, description: 'Natural faceted violet gemstone framed in minimalist claw setting.' },
  // Maang Tikkas (2)
  { name: 'Pearl-Strung Crescent Polki Maang Tikka', subCategory: 'Maang Tikkas', material: 'Gold-plated brass & pearls', colors: ['Ivory Pearl', 'Gold'], sizes: ['One Size'], price: 799, isFestival: true, description: 'Graceful crescent forehead ornament designed for bridal and sangeet looks.' },
  { name: 'Side Passa Jhumar Hair Ornament — Kundan & Emerald', subCategory: 'Maang Tikkas', material: 'Brass & glass kundan stones', colors: ['Emerald', 'Gold'], sizes: ['One Size'], price: 1099, isFestival: true, description: 'Multi-chain festive side passa securing effortlessly with hidden pin hook.' }
];

const BEAUTY_SPECS: RawSpec[] = [
  // Skincare (4)
  { name: 'Centella & Ceramide Barrier Repair Mist — 100ml', subCategory: 'Skincare', material: 'Botanical hydrosol mist', colors: ['Clear Mist'], sizes: ['100ml'], price: 599, description: 'Alcohol-free calming facial mist designed for sensitive and humid-climate skin.' },
  { name: 'Saffron & Almond Ayurvedic Night Recovery Balm — 50g', subCategory: 'Skincare', material: 'Cold-pressed plant butter balm', colors: ['Amber Cream'], sizes: ['50g'], price: 899, description: 'Overnight lipid-rich balm formulated to soften dry flaky patches.' },
  { name: 'PHA & Rosewater Gentle Pore Refining Toner — 150ml', subCategory: 'Skincare', material: 'Liquid toner', colors: ['Rose Tint'], sizes: ['150ml'], price: 549, description: 'Non-stripping exfoliating toner smoothing texture without redness.' },
  { name: 'Squalane & Bakuchiol Overnight Renewal Facial Oil — 30ml', subCategory: 'Skincare', material: 'Botanical oil elixir', colors: ['Golden Oil'], sizes: ['30ml'], price: 1099, description: 'Plant-based retinol alternative promoting supple morning radiance.' },
  // Face Wash (3)
  { name: 'Neem, Tulsi & Salicylic Gel Face Wash — 150ml', subCategory: 'Face Wash', material: 'Sulfate-free gel cleanser', colors: ['Clear Gel'], sizes: ['150ml'], price: 349, description: 'Clarifying daily wash tailored for oily and blemish-prone skin types.' },
  { name: 'Raw Honey & Oat Milk Creamy Cleanser — 120ml', subCategory: 'Face Wash', material: 'Non-foaming lotion cleanser', colors: ['Ivory Cream'], sizes: ['120ml'], price: 399, description: 'Comforting pH-balanced cleanser preserving natural skin barrier oils.' },
  { name: 'Saffron & Sandalwood Brightening Ubtan Face Wash — 100ml', subCategory: 'Face Wash', material: 'Fine exfoliating cream wash', colors: ['Saffron Gold'], sizes: ['100ml'], price: 329, description: 'Traditional botanical daily wash lifting dullness and city pollution.' },
  // Moisturizers (3)
  { name: 'Rice Water & Niacinamide Gel Moisturizer — 50g', subCategory: 'Moisturizers', material: 'Oil-free water gel', colors: ['Translucent White'], sizes: ['50g'], price: 549, description: 'Featherlight cooling hydration gel suited for humid Indian summers.' },
  { name: '5-Ceramide Deep Barrier Recovery Cream — 60g', subCategory: 'Moisturizers', material: 'Rich velvet cream', colors: ['White'], sizes: ['60g'], price: 699, description: 'Fragrance-free restorative moisturizer replenishing compromised dry skin.' },
  { name: 'SPF 50 PA++++ Invisible Fluid Gel Sunscreen — 50ml', subCategory: 'Moisturizers', material: 'Broad-spectrum hybrid fluid', colors: ['No White Cast'], sizes: ['50ml'], price: 499, description: 'Fast-absorbing matte sunscreen sitting cleanly under daily makeup.' },
  // Serums (3) — flagship verified image #4
  { name: '20% Vitamin C & Kashmiri Saffron Glow Serum — 30ml', subCategory: 'Serums', material: 'Stabilized Vitamin C & botanicals', colors: ['Amber Glass'], sizes: ['30ml'], price: 899, primaryImage: '/src/assets/images/exp_beauty_vitamin_c_serum_1798777498482.jpg', description: 'Brightening botanical dropper serum housed in UV-shielding amber frosted glass with brass collar to support even radiant tone.' },
  { name: '10% Niacinamide & Zinc Blemish Control Serum — 30ml', subCategory: 'Serums', material: 'Water-based active serum', colors: ['Clear Dropper'], sizes: ['30ml'], price: 549, description: 'Targeted clarifying serum minimizing excess shine and visible pores.' },
  { name: 'Multi-Molecular Hyaluronic Acid Plumping Serum — 30ml', subCategory: 'Serums', material: 'Triple-weight HA serum', colors: ['Clear Dropper'], sizes: ['30ml'], price: 599, description: 'Deep surface-to-core humectant serum layering seamlessly under moisturizers.' },
  // Makeup (3)
  { name: 'Velvet Cream Cheek & Lip Multi-Tint — Terracotta Rose', subCategory: 'Makeup', material: 'Buildable cream pigment', colors: ['Terracotta Rose', 'Wine Plum'], sizes: ['6g Pot'], price: 499, gender: 'women', description: 'Blendable matte-dewy tint enriched with shea butter and vitamin E.' },
  { name: 'Silky Setting Translucent Loose Powder — Ivory', subCategory: 'Makeup', material: 'Micro-milled talc-free powder', colors: ['Translucent Ivory', 'Warm Honey'], sizes: ['12g'], price: 649, gender: 'women', description: 'Soft-focus blurring powder locking base makeup without creasing.' },
  { name: 'Rose-Gold Baked Illuminating Highlighter Compact', subCategory: 'Makeup', material: 'Micro-shimmer pressed powder', colors: ['Champagne', 'Rose Gold'], sizes: ['8g'], price: 699, gender: 'women', description: 'Finely milled luminous glow powder delivering seamless glass-skin finish.' },
  // Lipsticks (3)
  { name: 'Velvet Matte Transfer-Proof Bullet Lipstick — Royal Wine', subCategory: 'Lipsticks', material: 'Enriched matte wax blend', colors: ['Royal Wine', 'Crimson'], sizes: ['4.2g'], price: 449, gender: 'women', description: 'One-stroke rich pigment infused with jojoba oil for non-drying wear.' },
  { name: 'Hydrating Peptide Lip Oil Gloss — Clear Rose', subCategory: 'Lipsticks', material: 'Non-sticky botanical oil', colors: ['Clear Rose', 'Berry'], sizes: ['5ml'], price: 399, gender: 'women', description: 'Plush mirror-shine gloss smoothing fine lip lines effortlessly.' },
  { name: 'Soft Suede Liquid Lip Cream — Cinnamon Nude', subCategory: 'Lipsticks', material: 'Whipped mousse pigment', colors: ['Cinnamon Nude', 'Mauve'], sizes: ['4.5ml'], price: 479, gender: 'women', description: 'Airy velvet liquid formula offering comfortable 8-hour color pay-off.' },
  // Kajal (2)
  { name: 'Ayurvedic Almond Oil Kohl Kajal Pencil — Jet Black', subCategory: 'Kajal', material: 'Smudge-proof kohl wax', colors: ['Jet Black'], sizes: ['0.35g Twist-Up'], price: 299, gender: 'women', description: 'Waterline-safe matte black kajal enriched with soothing almond oil.' },
  { name: 'Precision Felt-Tip Waterproof Liquid Eyeliner — Espresso', subCategory: 'Kajal', material: 'Carbon-free liquid ink', colors: ['Espresso', 'Jet Black'], sizes: ['1.2ml'], price: 399, gender: 'women', description: 'Flexible micro-brush tip executing fine winged lines cleanly.' },
  // Foundation (2)
  { name: 'Skin-Tint Serum Foundation SPF 30 — Warm Beige', subCategory: 'Foundation', material: 'Light-to-medium fluid tint', colors: ['Ivory', 'Warm Beige', 'Golden Tan'], sizes: ['30ml'], price: 799, gender: 'women', description: 'Breathable satin skin tint evening redness with natural skin-like texture.' },
  { name: 'Full-Coverage Matte Serum Concealer — Sand', subCategory: 'Foundation', material: 'Crease-resistant cream', colors: ['Fair', 'Sand', 'Caramel'], sizes: ['6ml'], price: 449, gender: 'women', description: 'High-pigment brightening wand neutralizing dark circles effortlessly.' },
  // Hair Care (3)
  { name: 'Rosemary & Redensyl Scalp Growth Tonic — 100ml', subCategory: 'Hair Care', material: 'Water-based spray tonic', colors: ['Amber Spray'], sizes: ['100ml'], price: 649, description: 'Non-greasy leave-in follicle tonic refreshed with steam-distilled rosemary.' },
  { name: 'Argan & Keratin Frizz-Control Hair Repair Mask — 200g', subCategory: 'Hair Care', material: 'Rich conditioning butter', colors: ['Ivory Cream'], sizes: ['200g'], price: 599, description: 'Deep-moisture weekly mask smoothing heat-damaged ends.' },
  { name: 'Hibiscus & Shikakai Sulfate-Free Gentle Shampoo — 250ml', subCategory: 'Hair Care', material: 'Herbal botanical cleanser', colors: ['Amber Gel'], sizes: ['250ml'], price: 449, description: 'Mild foaming wash maintaining natural scalp moisture and shine.' },
  // Perfumes (2)
  { name: 'Sandalwood, Cardamom & Vetiver Eau de Parfum — 50ml', subCategory: 'Perfumes', material: '20% perfume oil extrait', colors: ['Frosted Glass'], sizes: ['50ml'], price: 1499, description: 'Warm woody unisex signature fragrance crafted with aged Mysuru sandalwood notes.' },
  { name: 'White Jasmine & Bergamot Floral Pocket Mist — 15ml', subCategory: 'Perfumes', material: 'Travel atomiser EDP', colors: ['Glass Vial'], sizes: ['15ml'], price: 499, description: 'Handbag-friendly radiant floral perfume suited for daytime gifting.' }
];

// ============================================================================
// BATCH 4: FOOTWEAR (24) + BAGS & ACCESSORIES (24) = 48 Proposed SKUs
// ============================================================================
const FOOTWEAR_SPECS: RawSpec[] = [
  // Women's Footwear (8)
  { name: 'Ivory Pearl-Beaded Bridal Punjabi Juttis', subCategory: 'Womens Ethnic Juttis', material: 'Raw silk upper & leather lining', colors: ['Ivory', 'Gold'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 1499, gender: 'women', isFestival: true, description: 'Hand-embroidered bridal juttis fitted with double memory-foam insole.' },
  { name: 'Braided Metallic Gold Block-Heel Sandals', subCategory: 'Heels', material: 'Vegan leather & cushioned sole', colors: ['Champagne Gold', 'Rose Gold'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 1699, gender: 'women', description: 'Stable 2.5-inch square block heel transitioning from weddings to cocktails.' },
  { name: 'Suede Wine Square-Toe Mule Loafers', subCategory: 'Flats', material: 'Soft faux suede', colors: ['Wine', 'Black'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 1299, gender: 'women', description: 'Slip-on tailored office mules finished with antique gold horsebit buckle.' },
  { name: 'Hand-Braided Leather Kolhapuri Chappals — Tan', subCategory: 'Kolhapuri', material: 'Vegetable-tanned leather', colors: ['Tan', 'Burgundy'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 1099, gender: 'women', description: 'Artisanal open-toe flats molded over padded arch-support footbeds.' },
  { name: 'Minimalist Ivory Knit Running Sneakers', subCategory: 'Sneakers', material: 'Engineered flyknit & Phylon sole', colors: ['Ivory', 'Beige'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 1899, gender: 'women', description: 'Featherlight shock-absorbing trainers designed for daily walking.' },
  { name: 'Strappy Cork-Footbed Comfort Wedge Sandals — Sand', subCategory: 'Sandals', material: 'Cork midsole & suede straps', colors: ['Sand', 'Espresso'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 1499, gender: 'women', description: 'Contoured anatomical wedge sandals offering all-day sightseeing support.' },
  { name: 'Pointed-Toe Satin Bow Slingback Kitten Heels — Black', subCategory: 'Heels', material: 'Lustrous satin upper', colors: ['Black', 'Wine'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 1599, gender: 'women', description: 'Elegant 1.75-inch slingback pumps finished with delicate ankle elastic.' },
  { name: 'Embroidered Mirrorwork Boho T-Strap Flats', subCategory: 'Flats', material: 'Woven cotton & TPR sole', colors: ['Ivory & Rust'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 899, gender: 'women', description: 'Vibrant handcrafted flat sandals suited for resort holidays and casual kurtis.' },
  // Men's Footwear (8)
  { name: 'Hand-Stitched Full-Grain Leather Penny Loafers — Chestnut', subCategory: 'Loafers', material: 'Full-grain cowhide leather', colors: ['Chestnut', 'Black'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'], price: 2999, gender: 'men', description: 'Goodyear-welted aesthetic slip-on loafers lined in breathable calfskin.' },
  { name: 'Royal Zari Velvet Ceremonial Mojaris — Deep Wine', subCategory: 'Mens Ethnic Mojaris', material: 'Silk velvet & leather sole', colors: ['Deep Wine', 'Gold'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'], price: 1799, gender: 'men', isFestival: true, description: 'Padded ethnic slip-ons crafted to coordinate seamlessly with sherwanis.' },
  { name: 'Tan Hand-Burnished Oxford Formal Shoes', subCategory: 'Formal Shoes', material: 'Full-grain leather upper', colors: ['Tan', 'Espresso'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'], price: 3299, gender: 'men', description: 'Cap-toe lace-up formal dress shoes with anti-slip stacked rubber heel.' },
  { name: 'Minimalist White Full-Grain Court Sneakers', subCategory: 'Sneakers', material: 'Smooth leather & cupsole rubber', colors: ['Crisp White', 'Gum Sole'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'], price: 2499, gender: 'men', description: 'Clean low-top versatile sneakers pairing with chinos, denim, or linen suits.' },
  { name: 'Suede Chelsea Ankle Boots — Dark Espresso', subCategory: 'Boots', material: 'Water-resistant suede leather', colors: ['Espresso', 'Black'], sizes: ['UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'], price: 3799, gender: 'men', description: 'Classic pull-on ankle boots featuring twin elastic gussets and crepe sole.' },
  { name: 'Men’s Traditional Leather Kolhapuri Sandals — Natural Tan', subCategory: 'Sandals', material: 'Vegetable-tanned leather', colors: ['Natural Tan', 'Dark Brown'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'], price: 1299, gender: 'men', description: 'Sturdy hand-stitched ethnic open sandals improving in patina with age.' },
  { name: 'Breathable Cushioned Road-Running Trainers — Slate', subCategory: 'Sports Shoes', material: 'Engineered mesh & dual-density foam', colors: ['Slate', 'Black'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'], price: 2199, gender: 'men', description: 'Responsive heel-to-toe cushioned running shoes for daily road miles.' },
  { name: 'Memory-Foam Cross-Strap Leather Recovery Slides — Black', subCategory: 'Slides', material: 'Soft grain leather & EVA base', colors: ['Black', 'Brown'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'], price: 899, gender: 'men', description: 'Contoured everyday house and travel slides crafted for gentle arch relief.' },
  // Kids / Unisex Footwear (8)
  { name: 'Unisex Cork Two-Buckle Footbed Sandals — Stone Taupe', subCategory: 'Sandals', material: 'Natural cork & nubuck vegan upper', colors: ['Stone Taupe', 'Olive'], sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'], price: 1399, gender: 'unisex', description: 'Adjustable twin-buckle sandals supporting long walking comfort.' },
  { name: 'Canvas High-Top Heritage Lace Sneakers — Cream', subCategory: 'Sneakers', material: '12oz organic cotton canvas', colors: ['Cream', 'Forest Green'], sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'], price: 1499, gender: 'unisex', description: 'Vulcanized rubber-toe casual canvas sneakers built for everyday wear.' },
  { name: 'Slip-On Padded Knit Recovery Clogs — Oatmeal', subCategory: 'Slides', material: 'Lightweight EVA molded foam', colors: ['Oatmeal', 'Charcoal'], sizes: ['UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'], price: 699, gender: 'unisex', description: 'Waterproof ventilated slip-ons suited for monsoon commutes and lounging.' },
  { name: 'Kids Festive Gold-Zari Velvet Mojaris — Cream', subCategory: 'Kids Footwear', material: 'Soft velvet & cushioned foam', colors: ['Cream', 'Gold'], sizes: ['EU 23', 'EU 25', 'EU 27', 'EU 29', 'EU 31'], price: 799, gender: 'kids', isFestival: true, description: 'Bling-trimmed ceremonial slip-ons engineered to stay comfortably on active feet.' },
  { name: 'Suede Driving Moccasins — Cognac Brown', subCategory: 'Loafers', material: 'Supple suede with nub sole', colors: ['Cognac', 'Navy'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'], price: 2299, gender: 'men', description: 'Flexible pebbled-sole driving loafers designed for effortless travel style.' },
  { name: 'Woven Raffia Square-Toe Mule Flats — Natural', subCategory: 'Flats', material: 'Woven straw raffia & soft PU', colors: ['Natural', 'Tan'], sizes: ['IND 4', 'IND 5', 'IND 6', 'IND 7', 'IND 8'], price: 1199, gender: 'women', description: 'Coastal-inspired breezy slip-ons complementing linen dresses and trousers.' },
  { name: 'Classic Derby Brogue Dress Shoes — Oxblood', subCategory: 'Formal Shoes', material: 'Polished cowhide leather', colors: ['Oxblood', 'Black'], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'], price: 3499, gender: 'men', description: 'Wingtip perforated dress shoes crafted for formal celebrations and office wear.' },
  { name: 'Arch-Support Orthopedic Walking Slip-Ons — Charcoal', subCategory: 'Comfort Footwear', material: 'Stretch knit & rebound foam', colors: ['Charcoal', 'Navy'], sizes: ['IND 5', 'IND 6', 'IND 7', 'IND 8', 'IND 9', 'IND 10'], price: 1299, gender: 'unisex', description: 'Wide-toe comfort shoes minimizing plantar fatigue during long hours standing.' }
];

const BAGS_ACCESSORIES_SPECS: RawSpec[] = [
  // Handbags & Totes (5)
  { name: 'Structured Pebbled Vegan-Leather Work Tote — Wine', subCategory: 'Tote Bags', material: 'Pebbled microfiber leather', colors: ['Wine', 'Espresso', 'Tan'], sizes: ['Fits 15.6" Laptop'], price: 1999, gender: 'women', description: 'Three-compartment zip tote with reinforced shoulder straps and trolley sleeve.' },
  { name: 'Handwoven Jute & Cotton Market Tote — Ivory Stripe', subCategory: 'Tote Bags', material: 'Natural jute & cotton webbing', colors: ['Ivory', 'Rust'], sizes: ['Large (42x34cm)'], price: 799, gender: 'women', description: 'Eco-conscious spacious tote lined with wipeable canvas and inner zip pocket.' },
  { name: 'Quilted Chain-Strap Crossbody Sling Bag — Champagne', subCategory: 'Sling Bags', material: 'Smooth quilted PU leather', colors: ['Champagne', 'Black'], sizes: ['Medium (22x14cm)'], price: 1299, gender: 'women', description: 'Compact evening crossbody featuring magnetic brass lock and dual slip slots.' },
  { name: 'Crescent Minimalist Shoulder Hobo Bag — Cognac', subCategory: 'Handbags', material: 'Full-grain leather', colors: ['Cognac', 'Black'], sizes: ['Medium (28x17cm)'], price: 2499, gender: 'women', description: 'Sculptural curved underarm bag secured with smooth YKK metal zipper.' },
  { name: 'Brass-Clasp Brocade Bridal Box Clutch — Maroon', subCategory: 'Clutches', material: 'Banarasi silk brocade', colors: ['Maroon', 'Gold'], sizes: ['20x12x5cm'], price: 1599, gender: 'women', isFestival: true, description: 'Hard-shell festive evening box clutch complete with detachable gold chain.' },
  // Potlis & Backpacks (5)
  { name: 'Zardozi Velvet Pearl-Handle Bridal Potli — Ivory Gold', subCategory: 'Potli Bags', material: 'Raw silk & pearl tassels', colors: ['Ivory Gold', 'Ruby'], sizes: ['21x22cm'], price: 1399, gender: 'women', isFestival: true, description: 'Drawstring heirloom wedding potli spacious enough for smartphone and essentials.' },
  { name: 'Full-Grain Roll-Top Commuter Laptop Backpack — Tan', subCategory: 'Backpacks', material: 'Waxed canvas & leather trims', colors: ['Tan', 'Olive'], sizes: ['22L (Fits 16")'], price: 2999, gender: 'unisex', description: 'Weather-resistant urban backpack padded with ergonomic mesh back panel.' },
  { name: 'Minimalist Anti-Theft Slim Office Backpack — Charcoal', subCategory: 'Backpacks', material: 'Ballistic nylon', colors: ['Charcoal', 'Black'], sizes: ['18L (Fits 15.6")'], price: 2199, gender: 'unisex', description: 'Structured business pack featuring concealed passport pocket and luggage strap.' },
  { name: 'Canvas & Leather Weekender Cabin Duffle — Olive', subCategory: 'Travel Bags', material: '16oz heavy canvas & saddle leather', colors: ['Olive', 'Navy'], sizes: ['38L Cabin'], price: 2799, gender: 'unisex', description: 'Carry-on compliant travel duffle fitted with detachable padded shoulder strap.' },
  { name: 'Hard-Shell Polycarbonate Cabin Trolley Spinner — Wine', subCategory: 'Travel Bags', material: 'Matte ribbed polycarbonate', colors: ['Wine', 'Champagne'], sizes: ['55cm Cabin (38L)'], price: 4499, gender: 'unisex', description: '360-degree silent spinner wheels with TSA lock and compression organizer.' },
  // Wallets & Belts (5)
  { name: 'RFID-Blocking Full-Grain Leather Bifold Wallet — Espresso', subCategory: 'Wallets', material: 'Vegetable-tanned leather', colors: ['Espresso', 'Tan'], sizes: ['11x9cm'], price: 899, gender: 'men', description: 'Slim 8-card everyday wallet stitched with waxed linen thread.' },
  { name: 'Zip-Around Continental Card & Coin Wallet — Wine', subCategory: 'Wallets', material: 'Pebbled leather', colors: ['Wine', 'Ivory'], sizes: ['19x10cm'], price: 1199, gender: 'women', description: 'Roomy clutch-style wallet organizing notes, cards, coins, and smartphone.' },
  { name: 'Reversible Formal Full-Grain Leather Belt — Black/Tan', subCategory: 'Belts', material: 'Full-grain buffalo leather', colors: ['Black / Tan'], sizes: ['30', '32', '34', '36', '38', '40'], price: 999, gender: 'men', description: 'Two-in-one swivel brass buckle belt serving formal and casual wardrobes.' },
  { name: 'Slim Gold-Buckle Sculpted Waist Belt — Ivory', subCategory: 'Belts', material: 'Smooth calfskin leather', colors: ['Ivory', 'Tan', 'Black'], sizes: ['S', 'M', 'L'], price: 799, gender: 'women', description: 'Refined cinch belt elevating wrap dresses, blazers, and sarees.' },
  { name: 'Minimalist Leather Cardholder Sleeve — Cognac', subCategory: 'Wallets', material: 'Top-grain saddle leather', colors: ['Cognac', 'Charcoal'], sizes: ['10x7cm'], price: 499, gender: 'unisex', description: 'Ultra-thin pocket sleeve holding up to 5 cards and folded bills.' },
  // Scarves, Sunglasses & Accessories (9)
  { name: 'Modal-Silk Handblock Printed Lightweight Stole — Wine', subCategory: 'Scarves & Stoles', material: 'Modal silk blend', colors: ['Wine', 'Ivory'], sizes: ['200x70cm'], price: 899, gender: 'women', description: 'Lustrous drape stole finishing both ethnic kurtas and monochrome coats.' },
  { name: 'Pure Cashmere-Feel Winter Pashmina Wrap — Oatmeal', subCategory: 'Scarves & Stoles', material: 'Fine combed wool blend', colors: ['Oatmeal', 'Deep Plum'], sizes: ['200x100cm'], price: 1999, gender: 'unisex', description: 'Generous featherlight travel shawl offering cozy airplane and evening warmth.' },
  { name: 'Polarized Acetate Tortoiseshell Wayfarer Sunglasses', subCategory: 'Sunglasses', material: 'Cellulose acetate & UV400 lens', colors: ['Tortoiseshell', 'Black'], sizes: ['52mm Lens'], price: 1499, gender: 'unisex', description: 'Glare-cutting polarized sunglasses with spring-hinged durable temples.' },
  { name: 'Brushed Gold Metal Aviator Polarized Sunglasses', subCategory: 'Sunglasses', material: 'Stainless steel frame & UV400', colors: ['Gold / Green Lens'], sizes: ['58mm Lens'], price: 1399, gender: 'unisex', description: 'Timeless teardrop aviators with adjustable silicone nose pads.' },
  { name: 'Six-Slot Velvet-Lined Travel Jewellery Organizer Case', subCategory: 'Accessories', material: 'Vegan leather & plush velvet', colors: ['Ivory', 'Wine'], sizes: ['10x10x5cm'], price: 699, gender: 'women', description: 'Compact zipper pouch safeguarding rings, chains, and earrings in transit.' },
  { name: 'Silk Satin Heatless Hair Scrunchies Set (Pack of 5)', subCategory: 'Accessories', material: '100% charmeuse satin', colors: ['Wine', 'Champagne', 'Ivory', 'Black', 'Gold'], sizes: ['Standard'], price: 399, gender: 'women', description: 'Friction-free hair ties minimizing breakage and overnight creases.' },
  { name: 'Woven Raffia Wide-Brim Resort Sun Hat — Natural', subCategory: 'Accessories', material: 'Packable braided straw', colors: ['Natural', 'Black Ribbon'], sizes: ['Adjustable Inner'], price: 799, gender: 'women', description: 'Foldable breezy beach sun hat with inner sweatband tie.' },
  { name: 'Full-Grain Leather Passport & Boarding Pass Folio', subCategory: 'Travel Accessories', material: 'Top-grain smooth leather', colors: ['Espresso', 'Burgundy'], sizes: ['14x10cm'], price: 999, gender: 'unisex', description: 'Slim travel organizer housing passport, cards, SIM pin, and luggage tags.' },
  { name: 'Compact Auto-Open Windproof Travel Umbrella — Wine', subCategory: 'Accessories', material: 'Fiberglass ribs & Teflon canopy', colors: ['Wine', 'Navy'], sizes: ['28cm Folded'], price: 699, gender: 'unisex', description: 'One-button canopy engineered to resist monsoon gusts effortlessly.' }
];

// ============================================================================
// BATCH 5: HOME & KITCHEN (30) + ELECTRONICS (22) + GROCERY & ESSENTIALS (24) = 76 Proposed SKUs
// ============================================================================
const HOME_KITCHEN_SPECS: RawSpec[] = [
  // Cookware (4) — flagship verified image #5
  { name: 'Hand-Hammered Brass Tin-Lined Cooking Handi (2.2L)', subCategory: 'Cookware', material: 'Pure heavy-gauge brass, kalai tin inside', colors: ['Burnished Gold Brass'], sizes: ['2.2 Litre with Lid'], price: 2899, primaryImage: '/src/assets/images/exp_kitchen_brass_cookware_1798777498996.jpg', isFestival: true, description: 'Traditional hammered brass handi with hand-applied food-safe tin interior lining ideal for slow-cooked biryanis and curries.' },
  { name: 'Pre-Seasoned Cast Iron Skillet Pan (10 inch)', subCategory: 'Cookware', material: 'Heavy foundry cast iron', colors: ['Matte Black'], sizes: ['26cm / 10 inch'], price: 1499, description: 'Naturally non-stick heirloom skillet delivering even searing across gas and induction.' },
  { name: 'Tri-Ply Stainless Steel Kadhai with Glass Lid (3.5L)', subCategory: 'Cookware', material: '304 food-grade tri-ply steel', colors: ['Brushed Silver'], sizes: ['24cm / 3.5L'], price: 2199, description: 'Induction-ready bonded base kadhai preventing hotspots and scorching.' },
  { name: 'Earthen Terracotta Clay Biryani Handi with Lid (2L)', subCategory: 'Cookware', material: 'Unglazed natural fired clay', colors: ['Terracotta'], sizes: ['2 Litre'], price: 799, description: 'Traditional slow-simmer pot infusing rich earthy aroma into rice dishes.' },
  // Dining & Kitchen Storage (5)
  { name: '16-Piece Matte Ivory Stoneware Dinner Set', subCategory: 'Dinnerware', material: 'Lead-free glazed stoneware', colors: ['Matte Ivory', 'Speckled Sand'], sizes: ['Service for 4'], price: 3299, description: 'Dishwasher- and microwave-safe plates, quarter plates, and deep bowls.' },
  { name: 'Airtight Borosilicate Glass Kitchen Storage Jars (Set of 6)', subCategory: 'Kitchen Storage', material: 'Borosilicate glass & bamboo lid', colors: ['Clear / Natural Wood'], sizes: ['500ml x 3, 1000ml x 3'], price: 1399, description: 'Silicone-ring sealed pantry canisters keeping spices and grains crisp.' },
  { name: 'Pure Brass Masala Dabba Spice Box with 7 Bowls', subCategory: 'Kitchen Storage', material: 'Food-safe solid brass', colors: ['Antique Gold'], sizes: ['20cm Diameter'], price: 1999, isFestival: true, description: 'Heirloom spice organizer fitted with tiny brass measuring spoon and tight lid.' },
  { name: 'Hand-Turned Acacia Wood Serving Bowl & Tongs', subCategory: 'Servingware', material: 'Sustainable oiled acacia wood', colors: ['Warm Walnut'], sizes: ['28cm Bowl'], price: 1299, description: 'Natural grain salad and fruit centerpiece finished with food-grade beeswax.' },
  { name: 'Double-Wall Handblown Glass Chai & Espresso Cups (Set of 4)', subCategory: 'Drinkware', material: 'Thermal borosilicate glass', colors: ['Clear'], sizes: ['160ml'], price: 899, description: 'Condensation-free insulated glasses keeping beverages hot while cool to touch.' },
  // Kitchen Tools & Appliances (3)
  { name: 'Precision Burr Manual Coffee Grinder — Stainless Steel', subCategory: 'Kitchen Tools', material: 'Steel burrs & aluminum body', colors: ['Matte Black'], sizes: ['25g Hopper'], price: 1799, description: '30-click grind adjustment dial delivering consistent grounds from espresso to French press.' },
  { name: 'End-Grain Teak Wood Heavy Chopping Board', subCategory: 'Kitchen Tools', material: 'Solid seasoned teak wood', colors: ['Warm Teak'], sizes: ['40x28x3cm'], price: 1199, description: 'Knife-friendly reversible butcher block with carved juice groove.' },
  { name: 'Gooseneck Electric Temperature-Control Kettle (0.9L)', subCategory: 'Kitchen Tools', material: '304 stainless steel', colors: ['Matte Ivory', 'Black'], sizes: ['0.9 Litre'], price: 2499, description: 'Precision pour spout kettle tailored for loose-leaf teas and pour-over coffee.' },
  // Bedding & Textiles (6)
  { name: '300TC Organic Percale Cotton Bedsheet Set — Warm Ivory', subCategory: 'Bedding', material: '100% long-staple organic cotton', colors: ['Warm Ivory', 'Sage'], sizes: ['Queen (90x100")', 'King (108x108")'], price: 2199, description: 'Crisp hotel-grade breathable fitted & flat sheet with two pillow covers.' },
  { name: 'Jaipuri Handblock Reversible Mulmul Dohar — Wine Floral', subCategory: 'Bedding', material: '3-layer pure cotton mulmul', colors: ['Wine Floral', 'Ivory'], sizes: ['Single', 'Double'], price: 1799, description: 'Lightweight AC quilt offering gentle breathable drape year-round.' },
  { name: 'Tufted Boho Textured Cotton Cushion Covers (Set of 2)', subCategory: 'Cushion Covers', material: '100% slub cotton', colors: ['Ivory', 'Wine Accent'], sizes: ['16x16"', '18x18"'], price: 799, description: 'Concealed zip accent covers lending tactile warmth to sofas and beds.' },
  { name: 'Linen Blend Sheer Light-Filtering Curtains (Pair)', subCategory: 'Curtains', material: 'Poly-linen open weave', colors: ['Oatmeal', 'Off White'], sizes: ['5ft', '7ft', '9ft'], price: 1599, description: 'Airy tab-top curtains diffusing harsh glare while maintaining daytime privacy.' },
  { name: 'Hand-Tufted Wool & Cotton Blend Runner Rug — Sand', subCategory: 'Rugs & Mats', material: '70% wool, 30% cotton', colors: ['Sand', 'Rust'], sizes: ['2x6 ft', '4x6 ft'], price: 2699, description: 'Plush low-pile woven area rug anchoring hallways and reading corners.' },
  { name: '600GSM Combed Egyptian-Cotton Bath Towel Set (2 Pack)', subCategory: 'Bath Linen', material: '100% plush combed cotton', colors: ['Ivory', 'Charcoal', 'Wine'], sizes: ['70x140cm'], price: 1199, description: 'Highly absorbent quick-dry towels double-stitched along edges for longevity.' },
  // Home Decor & Lighting (12)
  { name: 'Hammered Brass Peacock Floating Diya Urli Bowl', subCategory: 'Brass Decor', material: 'Solid cast brass', colors: ['Antique Gold'], sizes: ['12 inch'], price: 2299, isFestival: true, description: 'Festive entryway centerpiece sized for floating petals and tea lights.' },
  { name: 'Fluted Matte Ceramic Minimalist Flower Vase — Cream', subCategory: 'Vases & Planters', material: 'High-fired glazed ceramic', colors: ['Cream', 'Terracotta'], sizes: ['24cm Tall'], price: 999, description: 'Sculptural ribbed tabletop vessel styled for fresh or dried pampas stems.' },
  { name: 'Handwoven Cane & Solid Wood Table Lamp', subCategory: 'Lighting', material: 'Natural rattan cane & mango wood', colors: ['Natural Honey'], sizes: ['38cm Tall'], price: 1899, description: 'Warm ambient bedside lamp diffusing soft geometric light shadows.' },
  { name: 'Sandalwood & Oud Hand-Poured Soy Wax Candle (220g)', subCategory: 'Candles & Fragrance', material: '100% soy wax, cotton wick', colors: ['Amber Glass'], sizes: ['220g (45hr burn)'], price: 699, description: 'Small-batch clean-burning botanical candle housed in reusable fluted glass.' },
  { name: 'Brass Reed Diffuser & Ceramic Lotus Oil Burner Set', subCategory: 'Candles & Fragrance', material: 'Glazed ceramic & solid brass', colors: ['Ivory', 'Gold'], sizes: ['100ml'], price: 1099, isFestival: true, description: 'Flameless aromatherapy accent scenting bedrooms and study corners softly.' },
  { name: 'Carved Sheesham Wood Round Wall Mirror — Antique Walnut', subCategory: 'Wall Decor', material: 'Seasoned Sheesham wood & glass', colors: ['Walnut'], sizes: ['24 inch Diameter'], price: 2799, description: 'Hand-beveled heirloom wall mirror bringing warm depth to entry foyers.' },
  { name: 'Framed Minimalist Botanical Line-Art Prints (Set of 3)', subCategory: 'Wall Decor', material: 'Matte cotton paper & oak frame', colors: ['Beige / Oak'], sizes: ['12x16" Each'], price: 1699, description: 'Ready-to-hang gallery wall trio printed with fade-resistant archival inks.' },
  { name: 'Macramé Hand-Knotted Cotton Hanging Planter Pair', subCategory: 'Vases & Planters', material: '4mm braided natural cotton cord', colors: ['Ecru'], sizes: ['85cm Drop'], price: 599, description: 'Ceiling-mounted space-saving plant holders suited for trailing pothos.' },
  { name: 'Solid Brass Temple Bell Toran Door Hanging', subCategory: 'Brass Decor', material: 'Brass & braided cotton', colors: ['Gold'], sizes: ['90cm Length'], price: 1199, isFestival: true, description: 'Melodious festive doorway garland crafted by Moradabad metal artisans.' },
  { name: 'Woven Seagrass Lidded Laundry & Toy Basket', subCategory: 'Home Storage', material: 'Natural dried seagrass', colors: ['Natural Straw'], sizes: ['45L'], price: 1399, description: 'Breathable hand-braided floor hamper tidying throws, toys, or linens.' },
  { name: 'Silent Sweep Minimalist Brass-Rim Wall Clock (12")', subCategory: 'Home Decor', material: 'Brushed metal & glass cover', colors: ['Ivory / Gold'], sizes: ['12 inch'], price: 1499, description: 'Non-ticking quartz wall timepiece keeping study and living spaces serene.' },
  { name: 'Brass-Inlaid Mango Wood Coaster Set (6 pcs with Stand)', subCategory: 'Servingware', material: 'Mango wood & brass inlay', colors: ['Dark Walnut / Gold'], sizes: ['10cm Square'], price: 699, description: 'Geometric inlaid drink coasters protecting wooden coffee tables from rings.' }
];

const ELECTRONICS_SPECS: RawSpec[] = [
  // Audio (6)
  { name: 'Hybrid ANC Over-Ear Studio Headphones — Champagne', subCategory: 'Headphones', material: 'Anodized aluminum & memory leather', colors: ['Champagne', 'Obsidian'], sizes: ['One Size'], price: 4999, description: '42dB active noise cancellation delivering up to 50 hours battery playback.' },
  { name: 'Low-Latency True Wireless Earbuds with Spatial Audio', subCategory: 'Earbuds', material: 'Matte polycarbonate case', colors: ['Ivory', 'Wine'], sizes: ['One Size'], price: 2499, description: 'Quad-mic ENC calling earbuds offering 36 hours combined USB-C charging.' },
  { name: 'Retro Walnut & Brass Portable Bluetooth Speaker', subCategory: 'Speakers', material: 'Real walnut veneer & woven grille', colors: ['Walnut / Brass'], sizes: ['18x9x10cm'], price: 3299, description: 'Warm 20W stereo tabletop speaker supporting Bluetooth 5.3 and AUX input.' },
  { name: 'IP67 Waterproof Pocket Shower Bluetooth Speaker', subCategory: 'Speakers', material: 'Silicone-wrapped rugged shell', colors: ['Sage', 'Charcoal'], sizes: ['9cm'], price: 1199, description: 'Clip-anywhere compact outdoor speaker resilient against splashes and rain.' },
  { name: '2.1 Compact Soundbar with Wireless Subwoofer (120W)', subCategory: 'Speakers', material: 'Matte metal mesh', colors: ['Black'], sizes: ['60cm Bar'], price: 5999, description: 'HDMI ARC living-room TV soundbar engineered for crisp dialogue clarity.' },
  { name: 'Clip-On Wireless Dual-Mic Podcast Collar Microphone', subCategory: 'Audio Accessories', material: 'ABS & foam windscreen', colors: ['Black'], sizes: ['USB-C / Lightning'], price: 1399, description: 'Plug-and-play creator lapel mic filtering ambient street and fan noise.' },
  // Wearables & Charging (7)
  { name: 'AMOLED Round Smart Chronograph Watch — Tan Leather', subCategory: 'Smartwatches', material: 'Stainless steel bezel & leather strap', colors: ['Gold / Tan', 'Silver / Black'], sizes: ['44mm'], price: 3999, description: 'Always-on 1.43" display tracking sleep, SpO2, steps, and Bluetooth calling.' },
  { name: '10000mAh Qi2 Magnetic Wireless Slim Power Bank', subCategory: 'Power Banks', material: 'Brushed aluminum & silicone pad', colors: ['Titanium Grey', 'Ivory'], sizes: ['14mm Thin'], price: 1999, description: 'Snap-on 15W wireless & 20W PD USB-C backup battery for daily commutes.' },
  { name: '65W GaN 3-Port Compact Fast Wall Charger', subCategory: 'Chargers & Cables', material: 'Flame-retardant GaN shell', colors: ['Ivory', 'Black'], sizes: ['Pocket Size'], price: 1499, description: 'Simultaneously fast-charges laptop, phone, and earbuds from one plug.' },
  { name: '3-in-1 Foldable MagSafe Travel Charging Stand', subCategory: 'Chargers & Cables', material: 'Alloy hinge & soft-touch pad', colors: ['Ivory', 'Charcoal'], sizes: ['Folded 8x8cm'], price: 2299, description: 'Neat bedside dock charging phone, watch, and earbuds with one cable.' },
  { name: '20000mAh 65W Laptop-Grade Fast Power Bank', subCategory: 'Power Banks', material: 'Matte anodized chassis', colors: ['Matte Black'], sizes: ['Compact Brick'], price: 2999, description: 'Airline-safe high-capacity cell reviving ultrabooks and smartphones rapidly.' },
  { name: 'Braided Kevlar USB-C to USB-C 100W Fast Cable (2m)', subCategory: 'Chargers & Cables', material: 'Nylon-braided copper core', colors: ['Burgundy', 'Black'], sizes: ['2 Metre'], price: 499, description: 'Tangle-resistant reinforced fast-sync cord tested for 20,000 bends.' },
  { name: 'Ultra-Slim Smart Health & Sleep Tracking Ring — Gold', subCategory: 'Smartwatches', material: 'Titanium shell', colors: ['Brushed Gold', 'Black'], sizes: ['US 7', 'US 8', 'US 9', 'US 10'], price: 4499, description: 'Screen-free titanium wearable monitoring resting heart rate and sleep trends.' },
  // Desk & Smart Home (9)
  { name: '75% Gasket-Mount Wireless Mechanical Keyboard', subCategory: 'Computer Accessories', material: 'PBT keycaps & aluminum frame', colors: ['Ivory / Wine', 'Grey'], sizes: ['75% Layout'], price: 4299, description: 'Hot-swappable tri-mode tactile keyboard engineered for smooth quiet typing.' },
  { name: 'Ergonomic Vertical Silent Wireless Mouse — Charcoal', subCategory: 'Computer Accessories', material: 'Matte soft-grip polymer', colors: ['Charcoal', 'Sand'], sizes: ['Right Hand'], price: 1299, description: 'Natural handshake posture mouse reducing wrist strain during long workdays.' },
  { name: 'Anodized Aluminum Foldable Laptop Riser Stand', subCategory: 'Computer Accessories', material: '4mm CNC aluminum', colors: ['Silver', 'Space Grey'], sizes: ['Fits 11"-17"'], price: 1199, description: 'Multi-angle elevated desk stand promoting cooler airflow and posture.' },
  { name: 'Eye-Care Asymmetric Monitor Light Bar with Dial', subCategory: 'Smart Home', material: 'Aluminum alloy clamp', colors: ['Black'], sizes: ['45cm Bar'], price: 2199, description: 'Zero-screen-glare desk illumination adjusting warmth from 2700K to 6500K.' },
  { name: 'Full-HD 1080p Auto-Focus Privacy Shutter Webcam', subCategory: 'Computer Accessories', material: 'Alloy clip & glass optics', colors: ['Black'], sizes: ['USB-A / C'], price: 1899, description: 'Dual noise-reducing mics delivering crisp video calls in low light.' },
  { name: 'Smart Wi-Fi App-Controlled Warm Ambient Floor Lamp', subCategory: 'Smart Home', material: 'Powder-coated steel & LED strip', colors: ['Matte Black'], sizes: ['140cm Tall'], price: 2999, description: 'Minimalist corner mood lighting syncing smoothly with voice assistants.' },
  { name: 'Digital LED Kitchen & Study Pomodoro Desk Timer', subCategory: 'Smart Home', material: 'Brushed aluminum dial', colors: ['Espresso', 'Black'], sizes: ['7.5cm'], price: 799, description: 'Magnetic twist-dial countdown clock keeping focus blocks screen-free.' },
  { name: 'Portable Rechargeable Ultrasonic Aroma Humidifier', subCategory: 'Smart Home', material: 'BPA-free matte vessel', colors: ['Warm White'], sizes: ['400ml'], price: 1099, description: 'Whisper-quiet bedside cool mist easing dry air-conditioned rooms.' },
  { name: '7-in-1 Aluminum USB-C Hub (4K HDMI, SD, PD 100W)', subCategory: 'Computer Accessories', material: 'Space-grade aluminum', colors: ['Space Grey'], sizes: ['Slim Dongle'], price: 1699, description: 'Single-cable laptop expansion docking station supporting crisp 4K monitors.' }
];

const GROCERY_ESSENTIALS_SPECS: RawSpec[] = [
  // Oils, Ghee & Sweeteners (5)
  { name: 'Cold-Pressed Wood-Ghani Groundnut Oil (1 Litre)', subCategory: 'Oils & Ghee', material: 'Single-origin unrefined oil', colors: ['Glass Bottle'], sizes: ['1 Litre'], price: 499, description: 'Slow wooden-churned peanut oil preserving natural aroma and nutrients.' },
  { name: 'Cold-Pressed Extra Virgin Coconut Oil (500ml)', subCategory: 'Oils & Ghee', material: '100% Kerala raw coconut', colors: ['Glass Jar'], sizes: ['500ml'], price: 429, description: 'Unbleached aromatic coconut oil suited for cooking, baking, and hair rituals.' },
  { name: 'Organic Unfiltered Forest Sidr Honey (350g)', subCategory: 'Sweeteners', material: 'Raw monofloral honey', colors: ['Amber Glass'], sizes: ['350g'], price: 699, description: 'Lab-tested raw honey harvested sustainably with zero added sugar syrups.' },
  { name: 'Palm Jaggery Powder (Karupatti) — Chemical Free (500g)', subCategory: 'Sweeteners', material: 'Traditional dried palm sap', colors: ['Kraft Pouch'], sizes: ['500g'], price: 299, description: 'Mineral-rich unrefined sweetener ideal for morning filter coffee and desserts.' },
  { name: 'Small-Batch Cold-Pressed Black Sesame (Til) Oil (500ml)', subCategory: 'Oils & Ghee', material: 'Stone-pressed raw sesame', colors: ['Glass Bottle'], sizes: ['500ml'], price: 449, description: 'Nutty heirloom cooking oil prized in traditional South Indian kitchens.' },
  // Tea & Coffee (5)
  { name: 'Single-Estate Chikmagalur Arabica Medium Roast Coffee (250g)', subCategory: 'Tea & Coffee', material: '100% washed Arabica beans', colors: ['Matte Foil Bag'], sizes: ['250g Whole Bean', '250g Ground'], price: 449, description: 'Balanced dark chocolate and toasted almond tasting notes.' },
  { name: 'Traditional South Indian Brass Filter Kaapi Blend (80:20)', subCategory: 'Tea & Coffee', material: 'Roasted Arabica-chicory blend', colors: ['Gold Foil'], sizes: ['250g'], price: 279, description: 'Bold aromatic decoction grind formulated for stainless or brass filters.' },
  { name: 'Assam Second-Flush Loose Leaf Orthodox Masala Chai (200g)', subCategory: 'Tea & Coffee', material: 'Whole leaf tea & whole spices', colors: ['Tin Caddy'], sizes: ['200g'], price: 399, description: 'Malty Assam leaves blended with green cardamom, ginger, and clove.' },
  { name: 'Kashmiri Kahwa Loose Leaf Green Tea with Almond & Saffron', subCategory: 'Tea & Coffee', material: 'Green tea, saffron, rose petals', colors: ['Tin Caddy'], sizes: ['100g'], price: 549, isFestival: true, description: 'Fragrant warming infusion steeped with whole crushed cardamom pods.' },
  { name: 'Whole Dried Chamomile & Tulsi Caffeine-Free Tisane (50g)', subCategory: 'Tea & Coffee', material: 'Whole sun-dried blossoms', colors: ['Glass Jar'], sizes: ['50g'], price: 349, description: 'Calming evening herbal infusion crafted with zero dust or artificial flavors.' },
  // Spices & Staples (5)
  { name: 'Lakadong High-Curcumin Turmeric Powder (200g)', subCategory: 'Spices', material: 'Single-origin Meghalaya root', colors: ['Amber Glass'], sizes: ['200g'], price: 299, description: 'Vibrant aromatic heirloom haldi naturally rich in curcumin oils.' },
  { name: 'Malabar Tellicherry Bold Black Peppercorns (150g)', subCategory: 'Spices', material: 'Hand-picked whole berries', colors: ['Glass Jar'], sizes: ['150g'], price: 279, description: 'Late-harvest aromatic peppercorns prized for crisp citrusy warmth.' },
  { name: 'Idukki Green Cardamom Bold 8mm Pods (50g)', subCategory: 'Spices', material: 'Whole graded green elaichi', colors: ['Airtight Jar'], sizes: ['50g'], price: 349, description: 'Intensely fragrant whole pods lifting biryanis, kheer, and morning chai.' },
  { name: 'Aged Dehradun Long-Grain Heritage Basmati Rice (2kg)', subCategory: 'Grains & Staples', material: '24-month aged white rice', colors: ['Cotton Sack'], sizes: ['2kg'], price: 549, description: 'Naturally aromatic extra-long slender grain cooking fluffy and separate.' },
  { name: 'Organic Unpolished Mixed Millet Grain Pantry Pack (1.5kg)', subCategory: 'Grains & Staples', material: 'Foxtail, Little & Ragi millets', colors: ['Kraft Box'], sizes: ['3 x 500g'], price: 399, description: 'High-fiber everyday grain trio supporting balanced home cooking.' },
  // Dry Fruits & Snacks (5)
  { name: 'Mamra Kashmiri Unsalted Raw Almonds (250g)', subCategory: 'Dry Fruits', material: 'Single-crop sweet almonds', colors: ['Resealable Tin'], sizes: ['250g'], price: 799, description: 'Naturally oil-rich heirloom almonds crunching sweet without roasting oil.' },
  { name: 'Slow-Roasted Himalayan Pink Salt Cashews (200g)', subCategory: 'Dry Fruits', material: 'Whole W240 grade cashews', colors: ['Amber Jar'], sizes: ['200g'], price: 399, description: 'Oil-free dry-roasted crunchy nuts lightly dusted with mineral salt.' },
  { name: 'Medjool Soft Premium Unpitted Dates (400g)', subCategory: 'Dry Fruits', material: 'Sun-ripened whole dates', colors: ['Gift Box'], sizes: ['400g'], price: 599, description: 'Naturally caramel-sweet chewy dates rich in fiber and potassium.' },
  { name: 'Foxnut Roasted Peri-Peri & Herbs Makhana Duo (2 x 90g)', subCategory: 'Healthy Snacks', material: 'Popped lotus seeds in olive oil', colors: ['Twin Pack'], sizes: ['180g'], price: 299, description: 'Guilt-free crunchy tea-time snack roasted cleanly with natural spices.' },
  { name: '70% Single-Origin Dark Chocolate & Sea Salt Bar (80g)', subCategory: 'Healthy Snacks', material: 'Idukki bean-to-bar cacao', colors: ['Foil Wrap'], sizes: ['80g'], price: 299, description: 'Small-batch stone-ground couverture chocolate sweetened lightly with cane sugar.' },
  // Daily Essentials & Home Care (4)
  { name: 'Cold-Processed Sandalwood & Vetiver Artisan Bath Soap (3x100g)', subCategory: 'Daily Essentials', material: 'Olive, coconut & shea oils', colors: ['Kraft Sleeve'], sizes: ['300g'], price: 449, description: 'Glycerin-rich handmade bath bars lathering gently without sulfates.' },
  { name: 'Plant-Based Lemongrass All-Purpose Surface Spray (500ml)', subCategory: 'Daily Essentials', material: 'Biodegradable botanical cleanser', colors: ['Amber Spray'], sizes: ['500ml'], price: 299, description: 'Food-safe countertop cleaner leaving fresh natural citrus aroma.' },
  { name: 'Natural Bamboo Charcoal Air Purifying Linen Bags (Set of 4)', subCategory: 'Daily Essentials', material: 'Activated Moso bamboo charcoal', colors: ['Linen Grey'], sizes: ['4 x 75g'], price: 399, description: 'Fragrance-free odor and moisture absorbers renewing closets and shoe racks.' },
  { name: 'Neem Wood Hand-Carved Wide-Tooth Detangling Comb', subCategory: 'Daily Essentials', material: '100% seasoned natural neem wood', colors: ['Natural Wood'], sizes: ['19cm'], price: 199, description: 'Anti-static rounded-tip comb gliding gently without snagging wet hair.' }
];

// ============================================================================
// BATCH 6: TOYS & STATIONERY (18) + SPORTS & FITNESS (18) + GIFTS & LIFESTYLE (18) = 54 Proposed SKUs
// ============================================================================
const TOYS_STATIONERY_SPECS: RawSpec[] = [
  // Toys (9)
  { name: 'Montessori Wooden Rainbow Arch Stacker (10 Piece)', subCategory: 'Wooden Toys', material: 'Rubberwood & non-toxic water paint', colors: ['Muted Earth Tones'], sizes: ['28x14cm'], price: 1299, category: 'toys', gender: 'kids', description: 'Open-ended balance and imaginative play arch nurturing spatial skills.' },
  { name: 'Magnetic Architectural Building Tiles Set (64 Piece)', subCategory: 'Educational Toys', material: 'BPA-free ABS & encased magnets', colors: ['Translucent Pastel'], sizes: ['64 Pieces'], price: 1899, category: 'toys', gender: 'kids', description: 'STEM construction tiles letting children engineer 3D castles and bridges.' },
  { name: 'Wooden Pretend-Play Tea Party & Bakery Crate', subCategory: 'Pretend Play', material: 'FSC beechwood', colors: ['Cream & Sage'], sizes: ['14 Pieces'], price: 1499, category: 'toys', gender: 'kids', description: 'Smooth-edged tactile teapot, cups, and wooden pastries for group play.' },
  { name: 'Organic Cotton Hand-Crocheted Elephant Plush Toy', subCategory: 'Soft Toys', material: 'Organic cotton yarn & polyfill', colors: ['Soft Grey'], sizes: ['26cm Tall'], price: 799, category: 'toys', gender: 'kids', description: 'Machine-washable heirloom cuddle companion with stitched safety eyes.' },
  { name: 'Hand-Painted Indian Wildlife Wooden Memory Match Game', subCategory: 'Educational Toys', material: 'Natural birch plywood tiles', colors: ['Botanical Prints'], sizes: ['24 Tiles'], price: 699, category: 'toys', gender: 'kids', description: 'Illustrated tigers, peacocks, and elephants teaching species recognition.' },
  { name: 'Foldable Birch Balance Board for Active Indoor Play', subCategory: 'Active Play', material: 'Laminated curved birch & felt base', colors: ['Natural Wood'], sizes: ['82x30cm'], price: 2499, category: 'toys', gender: 'kids', description: 'Wobble board supporting coordination, reading lounging, and active play.' },
  { name: 'Channapatna Lacquer Spinning Tops Collector Set (5 pcs)', subCategory: 'Wooden Toys', material: 'Ivory wood & vegetable dye lacquer', colors: ['Assorted'], sizes: ['Box of 5'], price: 599, category: 'toys', gender: 'kids', description: 'Classic GI-crafted heritage tops spinning smoothly on tabletops.' },
  { name: '1000-Piece Botanical Art Jigsaw Puzzle — Royal Garden', subCategory: 'Board Games', material: 'Recycled matte thick chipboard', colors: ['Multicolor Art'], sizes: ['70x50cm'], price: 899, category: 'toys', gender: 'unisex', description: 'Glare-free illustrated heirloom puzzle designed for family weekends.' },
  { name: 'Roll-Up Leather Backgammon Travel Board Game', subCategory: 'Board Games', material: 'Full-grain suede & wooden checkers', colors: ['Wine & Ivory'], sizes: ['36x24cm Open'], price: 1499, category: 'toys', gender: 'unisex', description: 'Pocket-friendly classic strategy board bundling dice and zip pouch.' },
  // Stationery (9)
  { name: 'Undated Linen Hardcover 2025 Daily Planner — Wine', subCategory: 'Planners', material: '120GSM fountain-pen-friendly paper', colors: ['Wine', 'Sage'], sizes: ['A5 (240 pages)'], price: 799, category: 'stationery', gender: 'unisex', description: 'Lay-flat thread-bound productivity organizer with twin ribbon markers.' },
  { name: 'Hand-Stitched Deckle-Edge Cotton Rag Sketchbook', subCategory: 'Notebooks', material: '200GSM acid-free khadi paper', colors: ['Natural Tan Leather'], sizes: ['A5 Landscape'], price: 699, category: 'stationery', gender: 'unisex', description: 'Watercolour-friendly handmade cotton rag journal with wrap tie closure.' },
  { name: 'Refillable Matte Brass Rollerball Executive Pen', subCategory: 'Pens & Writing', material: 'Machined solid brass', colors: ['Matte Gold'], sizes: ['0.5mm Tip'], price: 899, category: 'stationery', gender: 'unisex', description: 'Balanced weighted metal pen accepting universal ink refills.' },
  { name: 'Botanical Brass Wax Seal Stamp & Pearl Beads Kit', subCategory: 'Craft & Desk', material: 'Rosewood handle & brass head', colors: ['Olive / Gold'], sizes: ['12-Piece Box'], price: 799, category: 'stationery', gender: 'unisex', isFestival: true, description: 'Envelope sealing set elevating wedding invitations and thank-you notes.' },
  { name: '24-Shade Professional Artist Watercolour Tin Palette', subCategory: 'Art Supplies', material: 'Rich pigment pans in steel box', colors: ['24 Assorted'], sizes: ['Travel Tin'], price: 1199, category: 'stationery', gender: 'unisex', description: 'Blendable transparent botanical hues tailored for illustration journals.' },
  { name: 'Minimalist Acrylic & Walnut Desk Pen Organizer Tray', subCategory: 'Craft & Desk', material: 'Solid walnut wood', colors: ['Walnut'], sizes: ['22x10cm'], price: 849, category: 'stationery', gender: 'unisex', description: 'Clean desktop catch-all tidying pens, clips, eyeglasses, and sticky notes.' },
  { name: 'Japanese Mild-Tone Dual-Tip Highlighter Set (6 Pack)', subCategory: 'Pens & Writing', material: 'Quick-dry water-based ink', colors: ['Muted Pastels'], sizes: ['6 Pens'], price: 399, category: 'stationery', gender: 'unisex', description: 'Zero-bleed chisel and bullet tips keeping study notes legible.' },
  { name: 'Leather-Bound Refillable Recipe & Gratitude Journal', subCategory: 'Notebooks', material: 'Top-grain leather & cream paper', colors: ['Cognac', 'Wine'], sizes: ['A5'], price: 1099, category: 'stationery', gender: 'unisex', description: 'Keepsake memory notebook crafted to hold family recipes across generations.' },
  { name: 'Brass Page-Holder Bookmark & Fine Ruler Duo', subCategory: 'Craft & Desk', material: 'Etched brushed brass', colors: ['Antique Gold'], sizes: ['15cm'], price: 349, category: 'stationery', gender: 'unisex', description: 'Ultra-thin metallic clip doubling as metric straightedge inside planners.' }
];

const SPORTS_FITNESS_SPECS: RawSpec[] = [
  // Yoga & Mobility (6) — flagship verified image #6
  { name: 'Woven Fabric Non-Slip Resistance Band Set (3 Levels)', subCategory: 'Resistance Gear', material: 'Woven elastic cotton-latex blend', colors: ['Wine', 'Blush', 'Ivory'], sizes: ['Light, Medium & Heavy + Pouch'], price: 799, primaryImage: '/src/assets/images/exp_fitness_resistance_set_1798777498804.jpg', description: 'Trio of non-rolling woven fabric loop bands with graduated tension stored inside an unbleached cotton drawstring bag.' },
  { name: '6mm Natural Suede-Top Alignment Yoga Mat — Plum', subCategory: 'Yoga Gear', material: 'Microfiber suede & natural rubber', colors: ['Plum', 'Sage'], sizes: ['183x66cm'], price: 2199, description: 'Extra-grip sweat-activated mat etched with subtle alignment guide lines.' },
  { name: 'Organic Buckwheat Hull Round Meditation Cushion', subCategory: 'Yoga Gear', material: 'Removable organic cotton cover', colors: ['Wine', 'Oatmeal'], sizes: ['36x14cm'], price: 1299, description: 'Firm ergonomic zafu lifting hips comfortably during seated pranayama.' },
  { name: 'High-Density Textured Foam Recovery Roller (45cm)', subCategory: 'Recovery', material: 'Closed-cell EVA foam', colors: ['Charcoal', 'Wine'], sizes: ['45x14cm'], price: 899, description: 'Firm myofascial release roller easing tight calves, quads, and upper back.' },
  { name: 'Pure Linen Adjustable Yoga Mat Carrying Strap', subCategory: 'Yoga Gear', material: 'Heavyweight cotton-linen webbing', colors: ['Natural', 'Rust'], sizes: ['180cm'], price: 399, description: 'Loop-cinch dual-purpose strap doubling as hamstring stretching aid.' },
  { name: 'Deep-Tissue Cork Massage Peanut & Trigger Ball Set', subCategory: 'Recovery', material: 'Natural antimicrobial cork', colors: ['Natural Cork'], sizes: ['8cm Ball + Peanut'], price: 699, description: 'Firm lightweight recovery tools targeting shoulder knots and foot arches.' },
  // Strength & Training (6)
  { name: 'Pair of Matte Silicone-Coated Cast Iron Dumbbells (2kg each)', subCategory: 'Strength Training', material: 'Cast iron core & soft silicone', colors: ['Deep Wine', 'Sage'], sizes: ['2 x 2kg'], price: 1199, description: 'Hexagonal roll-proof floor-safe weights suited for Pilates and toning.' },
  { name: 'Weighted Leather-Grip Steel Core Jump Rope', subCategory: 'Cardio', material: 'Braided steel cable & ball bearings', colors: ['Black / Brass'], sizes: ['Adjustable 3m'], price: 649, description: 'Smooth tangle-free speed rope elevating cardio conditioning anywhere.' },
  { name: 'Wearable Adjustable Wrist & Ankle Weights (1kg Pair)', subCategory: 'Strength Training', material: 'Sweatproof silicone steel bars', colors: ['Ivory', 'Charcoal'], sizes: ['2 x 0.5kg'], price: 999, description: 'Low-profile velcro weights adding gentle resistance to walks and yoga flows.' },
  { name: 'Ergonomic Push-Up Walnut Wood Parallettes Pair', subCategory: 'Strength Training', material: 'Solid walnut & anti-slip base', colors: ['Walnut'], sizes: ['25cm Long'], price: 1399, description: 'Neutral-grip bodyweight bars relieving wrist extension during planks and dips.' },
  { name: 'Soft-Shell 6kg Fabric Kettlebell — Charcoal Slate', subCategory: 'Strength Training', material: 'Heavy canvas & steel-shot fill', colors: ['Charcoal'], sizes: ['6kg'], price: 1699, description: 'Home-friendly cushioned kettlebell safe around hardwood and tiled floors.' },
  { name: 'Breathable Padded Leather Weight-Lifting Gym Gloves', subCategory: 'Gym Accessories', material: 'Suede palm & mesh back', colors: ['Black', 'Brown'], sizes: ['S', 'M', 'L', 'XL'], price: 599, description: 'Grip-enhancing half-finger gloves preventing calluses on heavy barbell sets.' },
  // Hydration, Bags & Active Apparel (6)
  { name: 'Insulated Vacuum Stainless Sports Water Bottle (750ml)', subCategory: 'Hydration', material: '18/8 BPA-free stainless steel', colors: ['Wine', 'Sand', 'Black'], sizes: ['750ml'], price: 899, description: 'Leak-proof sipper keeping water ice-cold for 24 hours outdoors.' },
  { name: 'Pure Seamless Hammered Copper Ayurvedic Bottle (950ml)', subCategory: 'Hydration', material: '99.9% solid food-grade copper', colors: ['Hammered Copper'], sizes: ['950ml'], price: 1099, description: 'Leak-proof silicone-gasketed vessel crafted for mindful overnight hydration.' },
  { name: 'Compact Water-Resistant Gym Duffle with Shoe Tunnel', subCategory: 'Gym Accessories', material: 'Recycled ripstop polyester', colors: ['Wine', 'Black'], sizes: ['28L'], price: 1599, description: 'Ventilated side shoe compartment isolating trainers from fresh apparel.' },
  { name: 'Quick-Dry Ultra-Compact Microfiber Gym Towel (2 Pack)', subCategory: 'Gym Accessories', material: '80/20 microfiber suede', colors: ['Charcoal', 'Sage'], sizes: ['40x80cm'], price: 499, description: 'Snap-loop antibacterial sweat towels drying three times faster than cotton.' },
  { name: 'Seamless High-Waist Sculpting Active Leggings — Wine', subCategory: 'Activewear', material: '4-way stretch nylon-spandex', colors: ['Wine', 'Black'], sizes: ['XS', 'S', 'M', 'L', 'XL'], price: 1399, gender: 'women', description: 'Squat-proof matte compression tights with hidden waistband key pocket.' },
  { name: 'Anti-Friction Breathable Trail Running Socks (3 Pair)', subCategory: 'Activewear', material: 'Merino-cotton technical knit', colors: ['Ivory', 'Grey', 'Black'], sizes: ['UK 5-8', 'UK 9-11'], price: 549, description: 'Cushioned heel-tab athletic socks wicking sweat cleanly on long runs.' }
];

const GIFTS_LIFESTYLE_SPECS: RawSpec[] = [
  // Festive & Wedding Hampers (6)
  { name: 'Shubh Deepavali Brass Diya, Urli & Artisanal Candle Box', subCategory: 'Festive Hampers', material: 'Solid brass, soy wax, rigid gift box', colors: ['Wine & Gold Box'], sizes: ['4-Piece Hamper'], price: 2499, isFestival: true, description: 'Curated ribbon-tied Diwali gift trunk finished with complimentary note card.' },
  { name: 'Royal Wedding Shagun Keepsake Trunk — Velvet & Brass', subCategory: 'Wedding Gifts', material: 'Velvet-wrapped MDF & brass clasp', colors: ['Royal Wine', 'Gold'], sizes: ['35x24x14cm'], price: 2999, isFestival: true, description: 'Empty heirloom trousseau box ready for sweets, jewellery, or cash envelopes.' },
  { name: 'Artisanal Chai & Biscuit Ceramic Gift Crate', subCategory: 'Festive Hampers', material: 'Tin caddy, stoneware mugs, wooden crate', colors: ['Natural / Ivory'], sizes: ['4-Piece Set'], price: 1699, isFestival: true, description: 'Assam masala chai paired with two hand-thrown stoneware chai kulhads.' },
  { name: 'Couples Monogram-Ready Pure Linen Bathrobe Duo Gift Box', subCategory: 'Wedding Gifts', material: 'Waffle organic cotton-linen', colors: ['Ivory & Sand'], sizes: ['Free Size Set of 2'], price: 3799, isFestival: true, description: 'Relaxed spa-inspired waffle robes boxed neatly for newlywed housewarmings.' },
  { name: 'Ayurvedic Evening Spa & Sleep Ritual Wellness Hamper', subCategory: 'Wellness Gifts', material: 'Silk eye mask, pillow mist, bath salts', colors: ['Lavender / Cream'], sizes: ['3-Piece Box'], price: 1899, isFestival: true, description: 'Soothing self-care gifting suite encouraging restorative rest.' },
  { name: 'Gourmet Dry Fruit & Saffron Brass Katori Festive Tray', subCategory: 'Festive Hampers', material: 'Brass bowls & walnut tray', colors: ['Antique Gold / Walnut'], sizes: ['5-Piece Tray'], price: 2299, isFestival: true, description: 'Hosting centerpiece presenting nuts, raisins, and saffron stylishly.' },
  // Corporate & Executive Gifts (5)
  { name: 'Executive Leather Desk Mat, Pen & Coaster Gift Suite', subCategory: 'Corporate Gifts', material: 'Vegan leather & brushed brass', colors: ['Espresso / Gold'], sizes: ['4-Piece Box'], price: 2499, description: 'Minimalist work-from-home upgrade crafted for leadership milestones.' },
  { name: 'Insulated Vacuum Tumbler & Hardcover Planner Welcome Kit', subCategory: 'Corporate Gifts', material: 'Steel tumbler & linen A5 planner', colors: ['Charcoal / Ivory'], sizes: ['3-Piece Box'], price: 1599, description: 'Polished employee onboarding box pairing daily desk and hydration staples.' },
  { name: 'Artisanal Single-Origin Coffee & French Press Starter Box', subCategory: 'Corporate Gifts', material: 'Borosilicate press & 250g Arabica', colors: ['Matte Black'], sizes: ['2-Piece Set'], price: 1899, description: 'Thoughtful client appreciation box suited for morning ritual lovers.' },
  { name: 'Travel Leather Cable Organizer & Tech Passport Kit', subCategory: 'Corporate Gifts', material: 'Top-grain leather & canvas', colors: ['Cognac', 'Black'], sizes: ['2-Piece Box'], price: 1999, description: 'Compact frequent-flyer gift keeping chargers, adapters, and passports tidy.' },
  { name: 'Solid Brass Tabletop Card Holder & Nameplate Pair', subCategory: 'Corporate Gifts', material: 'Brushed heavy brass', colors: ['Antique Gold'], sizes: ['12cm'], price: 1299, description: 'Architectural workspace accent elevating executive reception desks.' },
  // Housewarming, Keepsakes & Lifestyle (7)
  { name: 'Housewarming Pure Brass Kalash & Lakshmi Diya Gift Box', subCategory: 'Housewarming Gifts', material: 'Hand-cast heavy brass', colors: ['Burnished Gold'], sizes: ['3-Piece Set'], price: 2199, isFestival: true, description: 'Auspicious Griha Pravesh keepsake presented in padded velvet lining.' },
  { name: 'Hand-Carved Mango Wood Cake Stand & Dome Keepsake', subCategory: 'Housewarming Gifts', material: 'Seasoned wood & clear glass', colors: ['Natural Honey'], sizes: ['28cm Diameter'], price: 2299, description: 'Heirloom hosting centerpiece showcasing pastries, cheeses, or mithai.' },
  { name: 'Memory Keepsake Linen Photo Album (100 Sleeves)', subCategory: 'Lifestyle Keepsakes', material: 'Archival acid-free pages & linen cover', colors: ['Wine', 'Ivory'], sizes: ['24x28cm'], price: 1199, description: 'Embossed heirloom coffee-table album preserving milestone family prints.' },
  { name: 'Personalized-Ready Brass Wax Seal Stationery Gift Trunk', subCategory: 'Lifestyle Keepsakes', material: 'Cotton rag sheets, envelopes, seal kit', colors: ['Ivory / Gold'], sizes: ['20-Piece Box'], price: 1499, description: 'Tactile letter-writing box celebrating slow correspondence and handwritten notes.' },
  { name: 'Organic Essential Oil Trio Gift Set (Lavender, Eucalyptus, Sandal)', subCategory: 'Wellness Gifts', material: '100% pure steam-distilled oils', colors: ['Amber Glass'], sizes: ['3 x 15ml'], price: 999, description: 'Aromatherapy starter collection suited for diffusers and warm evening baths.' },
  { name: 'Handcrafted Terracotta Tabletop Mini Planter Gift Trio', subCategory: 'Housewarming Gifts', material: 'Glazed & raw terracotta with saucers', colors: ['Ivory / Clay'], sizes: ['3 x 10cm Pots'], price: 899, description: 'Breathable drainage-hole succulent vessels brightening kitchen windowsills.' },
  { name: 'Minimalist Ceramic Incense Holder & Nag Champa Cones Box', subCategory: 'Lifestyle Keepsakes', material: 'Stoneware dish & charcoal-free cones', colors: ['Speckled Sand'], sizes: ['Dish + 40 Cones'], price: 699, description: 'Calm evening sanctuary kit scented with natural resins and temple florals.' }
];

export const STAGE4_EXPANSION_BATCHES: Stage4ProposedProduct[] = [
  ...buildDeptProducts('womens_fashion', "Women's Fashion", 'WF', 'wf', 1, 'fashion', 'women', WOMENS_FASHION_SPECS),
  ...buildDeptProducts('mens_fashion', "Men's Fashion", 'MF', 'mf', 2, 'fashion', 'men', MENS_FASHION_SPECS),
  ...buildDeptProducts('kids_baby', 'Kids & Baby', 'KB', 'kb', 2, 'fashion', 'kids', KIDS_BABY_SPECS),
  ...buildDeptProducts('jewellery', 'Jewellery', 'JW', 'jw', 3, 'jewellery', 'women', JEWELLERY_SPECS),
  ...buildDeptProducts('beauty', 'Beauty & Personal Care', 'BT', 'bt', 3, 'beauty', 'unisex', BEAUTY_SPECS),
  ...buildDeptProducts('footwear', 'Footwear', 'FW', 'fw', 4, 'footwear', 'unisex', FOOTWEAR_SPECS),
  ...buildDeptProducts('bags_accessories', 'Bags & Accessories', 'BG', 'bg', 4, 'bags', 'unisex', BAGS_ACCESSORIES_SPECS),
  ...buildDeptProducts('home_kitchen', 'Home & Kitchen', 'HK', 'hk', 5, 'home', 'unisex', HOME_KITCHEN_SPECS),
  ...buildDeptProducts('electronics', 'Electronics', 'EL', 'el', 5, 'electronics', 'unisex', ELECTRONICS_SPECS),
  ...buildDeptProducts('grocery_essentials', 'Grocery & Daily Essentials', 'GE', 'ge', 5, 'essentials', 'unisex', GROCERY_ESSENTIALS_SPECS),
  ...buildDeptProducts('toys_stationery', 'Toys & Stationery', 'TS', 'ts', 6, 'toys', 'unisex', TOYS_STATIONERY_SPECS),
  ...buildDeptProducts('sports_fitness', 'Sports & Fitness', 'SF', 'sf', 6, 'fitness', 'unisex', SPORTS_FITNESS_SPECS),
  ...buildDeptProducts('gifts_lifestyle', 'Gifts & Lifestyle', 'GL', 'gl', 6, 'gifting', 'unisex', GIFTS_LIFESTYLE_SPECS)
];

export const STAGE4_BATCH_SUMMARY = [
  { batch: 1, label: "Women's Fashion Core", departments: ["Women's Fashion"] },
  { batch: 2, label: "Men's Fashion & Kids/Baby", departments: ["Men's Fashion", 'Kids & Baby'] },
  { batch: 3, label: 'Fine Jewellery & Beauty', departments: ['Jewellery', 'Beauty & Personal Care'] },
  { batch: 4, label: 'Footwear & Bags/Accessories', departments: ['Footwear', 'Bags & Accessories'] },
  { batch: 5, label: 'Home & Kitchen, Electronics & Grocery', departments: ['Home & Kitchen', 'Electronics', 'Grocery & Daily Essentials'] },
  { batch: 6, label: 'Toys & Stationery, Sports & Fitness, Gifts', departments: ['Toys & Stationery', 'Sports & Fitness', 'Gifts & Lifestyle'] }
] as const;
