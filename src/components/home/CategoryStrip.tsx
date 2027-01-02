import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { ProductImage } from '../common/ProductImage';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicCurtainFrame,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';

interface CategoryItem {
  id: CategoryId;
  name: string;
  subtitle: string;
  count: string;
  image: string;
}

export const CATEGORIES: CategoryItem[] = [
  {
    id: 'fashion',
    name: 'Couture & Fashion',
    subtitle: 'Sarees, Sherwanis & Lehengas',
    count: '19 Creations',
    image: 'https://cdn.shopify.com/s/files/1/1224/2138/products/RoohiRS0002RedPureKatanSilkShikaargahSaree19.jpg?width=1200'
  },
  {
    id: 'jewellery',
    name: 'Fine Jewellery',
    subtitle: 'Polki, Kadas & Moissanite',
    count: '9 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0971/4060/5203/files/DSCF0577.webp?width=1200'
  },
  {
    id: 'beauty',
    name: 'Ayurveda & Beauty',
    subtitle: 'Elixirs, Mists & Niche Oudh',
    count: '9 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1SADHEV_Aloe_Vera_and_Saffron_Gel_with_Kumkumadi_Tailam1.jpg?width=1200'
  },
  {
    id: 'electronics',
    name: 'Electronics & Audio',
    subtitle: 'Speakers, Watches & ANC',
    count: '9 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200'
  },
  {
    id: 'home',
    name: 'Living & Decor',
    subtitle: 'Brass Urlis, Dohars & Lamps',
    count: '9 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-194_B.jpg?width=1200'
  },
  {
    id: 'footwear',
    name: 'Artisan Footwear',
    subtitle: 'Mojaris, Juttis & Block Heels',
    count: '9 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200'
  },
  {
    id: 'bags',
    name: 'Bags & Luggage',
    subtitle: 'Leather Duffles & Zari Potlis',
    count: '8 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC0035.jpg?width=1200'
  },
  {
    id: 'toys',
    name: 'Toys & Games',
    subtitle: 'Channapatna & Sheesham Chess',
    count: '8 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0276/7139/6412/files/snugglestacking7.png?width=1200'
  },
  {
    id: 'stationery',
    name: 'Books & Stationery',
    subtitle: 'Hand-Bound Khadi Journals',
    count: '8 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Navy-Blue-front.jpg?width=1200'
  },
  {
    id: 'fitness',
    name: 'Sports & Fitness',
    subtitle: 'Organic Cork Yoga Gear',
    count: '8 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0615/5606/4462/files/1_cf434c31-3d40-4fee-9d35-f12d9f5257e8.jpg?width=1200'
  },
  {
    id: 'essentials',
    name: 'Gourmet Pantry',
    subtitle: 'Mongra Saffron & A2 Ghee',
    count: '8 Creations',
    image: 'https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeFOP.jpg?width=1200'
  },
  {
    id: 'gifting',
    name: 'Gifts & Hampers',
    subtitle: 'Royal Brass Keepsake Trunks',
    count: '8 Creations',
    image: 'https://cdn.shopify.com/s/files/1/0017/0639/3644/files/Pro-CaptureOne0129copy2.webp?width=1200'
  }
];

export const CategoryStrip: React.FC = () => {
  const { openCategoryPage, categories, products } = useStore();

  const categoryCards = categories.map((category) => {
    const fallback = CATEGORIES.find((item) => item.id === category.id);
    const productCount = products.filter((product) => product.isActive !== false && product.category === category.id).length;
    return {
      id: category.id,
      name: category.label,
      subtitle: category.description || fallback?.subtitle || 'Explore the VYORA collection',
      count: `${productCount} ${productCount === 1 ? 'creation' : 'creations'}`,
      productCount,
      image: category.image || fallback?.image || ''
    };
  });

  const handleSelect = (catId: CategoryId, subCat: string | null = null) => {
    openCategoryPage(catId, subCat);
  };

  return (
    <section className="relative overflow-hidden vyora-bg-cream border-b border-[#E6D6C4] py-6 sm:py-8">
      <CinematicAtmosphere preset="grid-minimal" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Editorial Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-4">
        <CinematicCounterTrackHeading
          shiftX={6}
          shiftY={4}
          eyebrow={
            <p className="typo-eyebrow text-[#7A1438] pl-0.5">
              <AnimatedNumber value={categories.length} /> Curated Pavilions
            </p>
          }
          heading={
            <h2 className="typo-h1 text-neutral-900 mt-1.5">
              <CinematicTextReveal text="Explore by Category" stagger={0.055} />
            </h2>
          }
          subtitle={
            <CinematicMaskLine delay={0.08} direction="up">
              <p className="typo-body-sm text-neutral-600 mt-1 max-w-xl">
                From women’s & men’s designer couture and fine jewellery to acoustic electronics, pure skincare, footwear, and home décor.
              </p>
            </CinematicMaskLine>
          }
        />

        <button
          onClick={() => handleSelect('all')}
          className="vyora-gold-underline inline-flex min-h-[40px] items-center gap-1.5 pb-1 typo-btn-sm text-[#5B112B] hover:text-[#380811] group cursor-pointer shrink-0 self-start sm:self-end"
        >
          <span>Browse Complete Catalog</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
        </button>
      </div>
      <CinematicLightTrail className="mb-3.5" />

      {/* Restrained Curated Edit Shortcuts (avoids duplicating all 12 pavilion cards below) */}
      <CinematicReveal variant="slide-left" duration={0.48} delay={0.08}>
      <nav aria-label="Curated edit shortcuts" className="flex items-center gap-x-5 gap-y-2 overflow-x-auto pb-3 mb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {[
          { label: 'Women’s Couture', onClick: () => handleSelect('fashion', '__women__') },
          { label: 'Men’s Tailoring', onClick: () => handleSelect('fashion', '__men__') },
          { label: 'Kids & Baby', onClick: () => handleSelect('all', '__kids__') },
          { label: 'Festival Collection', onClick: () => openCategoryPage('all', null, { collectionFilter: 'festival', sortBy: 'popular' }) },
          { label: 'Under ₹999 Finds', onClick: () => openCategoryPage('all', null, { priceRange: 'under1k', sortBy: 'price-asc' }) },
          { label: 'Under ₹2,000 Finds', onClick: () => openCategoryPage('all', null, { priceRange: 'under2k', sortBy: 'popular' }) },
          { label: '30%+ Seasonal Privileges', onClick: () => openCategoryPage('all', null, { sortBy: 'discount-desc', collectionFilter: 'deals', minDiscount: 30 }) }
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className="vyora-gold-underline inline-flex min-h-[40px] items-center pb-1 text-xs font-semibold text-[#4A0E17] hover:text-[#7A1438] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] rounded-xs cursor-pointer"
          >
            {item.label}
          </button>
        ))}
      </nav>
      </CinematicReveal>

      {/* Rich Full-Bleed Editorial Image Category Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-4">
        {categoryCards.map((cat, idx) => (
          <button
            key={cat.id}
            onClick={() => handleSelect(cat.id)}
            className="vyora-luxury-card group relative aspect-square rounded-xl overflow-hidden border border-[#E5D9CE] hover:border-[#D4AF37] shadow-2xs text-left cursor-pointer hover:-translate-y-1 transition-transform duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] bg-[#2A0710]"
          >
            {/* Category Photography with Alternating Shutter Curtain Reveal */}
            <CinematicCurtainFrame
              direction={idx % 2 === 0 ? 'up' : 'left'}
              delay={(idx % 6) * 0.055}
              duration={0.72}
              className="w-full h-full"
            >
              <ProductImage
                src={cat.image}
                alt={cat.name}
                category={cat.id}
                loading="lazy"
                decoding="async"
                className={`w-full h-full object-cover ${
                  cat.id === 'fashion'
                    ? 'object-[78%_10%]'
                    : cat.id === 'jewellery'
                      ? 'object-[66%_52%]'
                      : cat.id === 'beauty'
                        ? 'object-[52%_52%]'
                        : cat.id === 'electronics'
                          ? 'object-[48%_56%]'
                          : cat.id === 'home'
                            ? 'object-[42%_48%]'
                            : 'object-center'
                } transition-transform duration-700 ease-out group-hover:scale-[1.03]`}
              />
            </CinematicCurtainFrame>

            {/* Measured Bottom Scrim */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#1E040A]/94 via-[#1E040A]/58 to-[#1E040A]/12 transition-opacity duration-300" />

            {/* Subtle Inner Gold Frame on Hover */}
            <div className="absolute inset-2 rounded-lg border border-[#D4AF37]/0 group-hover:border-[#D4AF37]/45 transition-colors duration-300 pointer-events-none" />

            {/* Category Title & Count */}
            <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 flex flex-col justify-end">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#D4AF37] tabular-nums">
                <AnimatedNumber value={cat.productCount} /> {cat.productCount === 1 ? 'creation' : 'creations'}
              </span>
              <h3 className="font-serif text-sm sm:text-base font-bold text-white leading-snug mt-0.5">
                {cat.name}
              </h3>
              <p className="text-[11px] text-rose-100/80 line-clamp-1 mt-0.5">
                {cat.subtitle}
              </p>
              <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#D4AF37] opacity-85 group-hover:opacity-100 transition-opacity">
                <span>Explore</span>
                <ArrowRight className="w-3 h-3 transition-transform duration-300 group-hover:translate-x-1" />
              </div>
            </div>
          </button>
        ))}
      </div>
      </div>
    </section>
  );
};
