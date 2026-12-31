import React, { useMemo } from 'react';
import { ArrowRight, Compass } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId, Product } from '../../types';
import { ProductImage } from '../common/ProductImage';
import {
  CinematicCurtainFrame,
  CinematicLightTrail,
  CinematicReveal,
  CinematicScrollAperture,
  CinematicTextReveal
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';

interface OccasionCardSpec {
  id: string;
  eyebrow: string;
  title: string;
  caption: string;
  targetCategory: CategoryId;
  subCategory?: string | null;
  filterFn: (p: Product) => boolean;
  cta: string;
}

const OCCASION_SPECS: OccasionCardSpec[] = [
  {
    id: 'occasion-wedding',
    eyebrow: 'Bridal & Festive',
    title: 'Ceremonial Silks & Sherwanis',
    caption: 'Pure Katan weaves, organza drapes, and festive ensembles crafted for grand gatherings.',
    targetCategory: 'fashion',
    filterFn: (p) => p.category === 'fashion',
    cta: 'Shop Couture'
  },
  {
    id: 'occasion-jewels',
    eyebrow: 'Heirloom Vault',
    title: 'Polki, Kundan & Sterling Silver',
    caption: 'Statement chokers, temple jhumkas, and certified 925 pieces for timeless occasions.',
    targetCategory: 'jewellery',
    filterFn: (p) => p.category === 'jewellery',
    cta: 'Shop Jewellery'
  },
  {
    id: 'occasion-rituals',
    eyebrow: 'Self-Care & Scent',
    title: 'Ayurveda & Fine Perfumery',
    caption: 'Saffron elixirs, copper-distilled mists, and Kannauj oudh extraits for daily rituals.',
    targetCategory: 'beauty',
    filterFn: (p) => p.category === 'beauty',
    cta: 'Shop Apothecary'
  },
  {
    id: 'occasion-sanctuary',
    eyebrow: 'Interiors & Hosting',
    title: 'Brass Living & Handloom Home',
    caption: 'Moradabad urlis, mulmul dohars, and warm artisan accents for serene spaces.',
    targetCategory: 'home',
    filterFn: (p) => p.category === 'home',
    cta: 'Shop Living'
  },
  {
    id: 'occasion-acoustic',
    eyebrow: 'Modern Craft Tech',
    title: 'Audio, Timepieces & Desk',
    caption: 'Teakwood Bluetooth speakers, leather smartwatches, and refined everyday electronics.',
    targetCategory: 'electronics',
    filterFn: (p) => p.category === 'electronics',
    cta: 'Shop Tech'
  },
  {
    id: 'occasion-gifting',
    eyebrow: 'Shagun & Keepsakes',
    title: 'Footwear, Bags & Gift Trunks',
    caption: 'Leather duffles, hand-embroidered mojaris, and curated keepsake gift hampers.',
    targetCategory: 'gifting',
    filterFn: (p) => p.category === 'gifting' || p.category === 'bags' || p.category === 'footwear',
    cta: 'Shop Gifting'
  }
];

export const DiscoveryMosaicSection: React.FC = () => {
  const { products, openCategoryPage } = useStore();

  const cards = useMemo(() => {
    return OCCASION_SPECS.map((spec) => {
      const matching = products.filter((p) => p.isActive !== false && spec.filterFn(p));
      const cover = matching.find((p) => p.primaryImage && p.featured) || matching.find((p) => p.primaryImage) || matching[0];
      const secondary = matching.find((p) => p.id !== cover?.id && p.primaryImage);
      return {
        ...spec,
        count: matching.length,
        coverImage: cover?.primaryImage || '',
        coverAlt: cover?.name || spec.title,
        secondaryImage: secondary?.primaryImage || '',
        secondaryAlt: secondary?.name || spec.title
      };
    }).filter((c) => c.count > 0);
  }, [products]);

  if (cards.length === 0) return null;

  return (
    <section
      id="occasion-discovery-section"
      className="scroll-mt-24 bg-[#F6EFE9]/75 border-y border-[#EAE0D6] py-5 sm:py-6"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-3.5">
          <CinematicCounterTrackHeading
            shiftX={8}
            shiftY={6}
            className="space-y-1.5 max-w-2xl"
            eyebrow={
              <div className="flex items-center gap-2 typo-eyebrow text-[#7A1438]">
                <Compass className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Curated Lookbook Grid</span>
                <span aria-hidden="true">·</span>
                <span>Shop by Occasion</span>
              </div>
            }
            heading={
              <h2 className="typo-h1 text-neutral-900">
                <CinematicTextReveal text="Visual Worlds Crafted for Every Moment" stagger={0.045} />
              </h2>
            }
            subtitle={
              <CinematicMaskLine delay={0.12} direction="up">
                <p className="typo-body-sm text-neutral-600">
                  Browse genuine catalogue photography paired by mood and occasion — click any world to open its filtered collection.
                </p>
              </CinematicMaskLine>
            }
          />
          <button
            type="button"
            onClick={() => openCategoryPage('all', null)}
            className="vyora-gold-underline inline-flex items-center gap-1.5 pb-1 typo-btn-sm text-[#5B112B] hover:text-[#380811] group cursor-pointer self-start sm:self-auto shrink-0"
          >
            <span>View Complete Marketplace</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
        <CinematicLightTrail className="mb-4" />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((card, idx) => (
            <CinematicReveal key={card.id} delay={(idx % 3) * 0.06} className="h-full">
              <button
                type="button"
                onClick={() => openCategoryPage(card.targetCategory, card.subCategory ?? null)}
                className="vyora-luxury-card group relative w-full h-full flex flex-col text-left rounded-2xl bg-[#FFFDFB] border border-[#E5D9CE] hover:border-[#D4AF37] overflow-hidden shadow-2xs cursor-pointer hover:-translate-y-1"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-[#C9A24B] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-out"
                />
                {/* Dual-Frame Real Product Photography Collage */}
                <CinematicScrollAperture direction={idx % 2 === 0 ? 'left' : 'right'} zoomFrom={1.08} shiftY={12} className="w-full">
                <div className="grid grid-cols-12 gap-0.5 bg-[#EAE0D6] aspect-[16/9] w-full overflow-hidden">
                  <CinematicCurtainFrame
                    direction="left"
                    delay={(idx % 3) * 0.08}
                    duration={0.78}
                    className={`${card.secondaryImage ? 'col-span-7' : 'col-span-12'} bg-[#F5EFEA] h-full`}
                  >
                    <ProductImage
                      src={card.coverImage}
                      alt={card.coverAlt}
                      category={card.targetCategory}
                      loading="lazy"
                      decoding="async"
                      className={`w-full h-full object-cover ${
                        card.targetCategory === 'fashion' ? 'object-top' : 'object-center'
                      } transition-transform duration-700 ease-out group-hover:scale-106`}
                    />
                  </CinematicCurtainFrame>
                  {card.secondaryImage && (
                    <CinematicCurtainFrame
                      direction="right"
                      delay={(idx % 3) * 0.08 + 0.08}
                      duration={0.78}
                      className="col-span-5 bg-[#F5EFEA] h-full"
                    >
                      <ProductImage
                        src={card.secondaryImage}
                        alt={card.secondaryAlt}
                        category={card.targetCategory}
                        loading="lazy"
                        decoding="async"
                        className={`w-full h-full object-cover ${
                          card.targetCategory === 'fashion' ? 'object-top' : 'object-center'
                        } transition-transform duration-700 ease-out group-hover:scale-107 group-hover:-translate-x-1`}
                      />
                    </CinematicCurtainFrame>
                  )}
                </div>
                </CinematicScrollAperture>

                {/* Editorial Card Copy */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-[#7A1438]">
                      <span>{card.eyebrow}</span>
                      <span aria-hidden="true" className="text-neutral-300">·</span>
                      <span className="text-neutral-500 font-mono tabular-nums">
                        {card.count} items
                      </span>
                    </div>
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-neutral-900 group-hover:text-[#5B112B] transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs text-neutral-600 leading-relaxed line-clamp-2">
                      {card.caption}
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A0E17] pt-1">
                    <span>{card.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37] transition-transform duration-300 group-hover:translate-x-1" />
                  </span>
                </div>
              </button>
            </CinematicReveal>
          ))}
        </div>
      </div>
    </section>
  );
};
