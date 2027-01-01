import React, { useMemo } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { ProductImage } from '../common/ProductImage';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicCurtainFrame,
  CinematicDepthReveal,
  CinematicKenBurnsFrame,
  CinematicLightTrail,
  CinematicTextReveal
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';
import {
  CinematicVideoBackground,
  VYORA_VIDEO_ASSETS
} from '../common/CinematicVideoBackground';
import heroRoyalCouture from '../../assets/images/hero_royal_couture_1793694603599.jpg';
import heroRoyalCoutureWebp from '../../assets/images/hero_royal_couture_1793694603599.webp';
import heroAcousticTech from '../../assets/images/hero_acoustic_tech_1793696284624.jpg';
import heroAcousticTechWebp from '../../assets/images/hero_acoustic_tech_1793696284624.webp';
import heroAyurvedaAtelier from '../../assets/images/hero_ayurveda_atelier_1793696297589.jpg';
import heroAyurvedaAtelierWebp from '../../assets/images/hero_ayurveda_atelier_1793696297589.webp';
import heroBrassLiving from '../../assets/images/hero_brass_living_1793694607275.jpg';
import heroBrassLivingWebp from '../../assets/images/hero_brass_living_1793694607275.webp';

interface CollectionWorld {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  webpImage: string;
  category: CategoryId;
  accentCategories: CategoryId[];
  cta: string;
  spanClass: string;
}

const WORLDS: CollectionWorld[] = [
  {
    id: 'world-couture-bridal',
    eyebrow: 'Couture · Sarees · Bridal Jewels',
    title: 'The Royal Wedding & Ceremonial Wardrobe',
    description:
      'Kadhua Banarasi silks, raw silk sherwanis, Jaipur Polki chokers, and velvet bridal juttis curated for milestone celebrations.',
    image: heroRoyalCouture,
    webpImage: heroRoyalCoutureWebp,
    category: 'fashion',
    accentCategories: ['fashion', 'jewellery', 'footwear'],
    cta: 'Shop Couture Edit',
    spanClass: 'lg:col-span-7 lg:row-span-2 min-h-[235px] lg:min-h-[310px]'
  },
  {
    id: 'world-acoustic-tech',
    eyebrow: 'Audio · Smartwatches · Desk Gear',
    title: 'Acoustic Wood & Precision Wearables',
    description:
      'Handcrafted walnut speakers, leather AMOLED chronographs, and MagSafe desk stations.',
    image: heroAcousticTech,
    webpImage: heroAcousticTechWebp,
    category: 'electronics',
    accentCategories: ['electronics', 'bags'],
    cta: 'Explore Tech Atelier',
    spanClass: 'lg:col-span-5 min-h-[185px]'
  },
  {
    id: 'world-ayurveda-leather',
    eyebrow: 'Ayurveda · Niche Parfum · Travel Leather',
    title: 'Botanical Rituals & Fine Leather',
    description:
      '26-herb Kumkumadi elixirs, aged Assam oudh extraits, and full-grain weekender duffles.',
    image: heroAyurvedaAtelier,
    webpImage: heroAyurvedaAtelierWebp,
    category: 'beauty',
    accentCategories: ['beauty', 'bags'],
    cta: 'Explore Apothecary',
    spanClass: 'lg:col-span-5 min-h-[185px]'
  },
  {
    id: 'world-sanctuary-living',
    eyebrow: 'Brass Decor · Handloom Dohars · Hampers',
    title: 'The Mindful Indian Sanctuary & Royal Gifting',
    description:
      'Moradabad solid brass urlis, carved Sheesham diffuser lamps, block-printed mulmul quilts, and heirloom festive trunks.',
    image: heroBrassLiving,
    webpImage: heroBrassLivingWebp,
    category: 'home',
    accentCategories: ['home', 'gifting', 'stationery'],
    cta: 'Shop Living & Gifting',
    spanClass: 'lg:col-span-12 min-h-[240px] sm:min-h-[300px] lg:min-h-[400px]'
  }
];

export const FeaturedCollections: React.FC = () => {
  const { products, openCategoryPage } = useStore();

  const handleOpenWorld = (
    cat: CategoryId,
    sub: string | null = null,
    preset?: Parameters<typeof openCategoryPage>[2]
  ) => {
    openCategoryPage(cat, sub, preset);
  };

  // Pick genuine distinct catalog thumbnails per lookbook world and bottom curation card
  const worldSamples = useMemo(() => {
    const active = products.filter((p) => p.isActive !== false && p.primaryImage);
    const map: Record<string, typeof active> = {};
    for (const world of WORLDS) {
      const picked: typeof active = [];
      for (const cat of world.accentCategories) {
        const match = active.find((p) => p.category === cat && !picked.some((x) => x.id === p.id));
        if (match) picked.push(match);
        if (picked.length === 3) break;
      }
      map[world.id] = picked;
    }
    return map;
  }, [products]);

  const curationCards = useMemo(() => {
    const active = products.filter((p) => p.isActive !== false && p.primaryImage);
    const giftImgs = active.filter((p) => p.category === 'gifting' || p.category === 'home').slice(0, 2);
    const womenImgs = active.filter((p) => p.category === 'fashion').slice(0, 2);
    const dealImgs = [...active]
      .filter((p) => p.discountPercent >= 25 || p.isFlashSale)
      .sort((a, b) => b.discountPercent - a.discountPercent)
      .slice(0, 2);

    return [
      {
        tag: 'Seasonal Wedding Edit',
        title: 'Shagun Boxes & Bridal Trousseau',
        desc: 'Curated brass hampers, Kanjivaram drapes, and velvet bridal juttis.',
        cta: 'Shop Gifting & Hampers',
        thumbs: giftImgs,
        onClick: () => handleOpenWorld('gifting')
      },
      {
        tag: 'Everyday Heritage',
        title: 'Women’s Handloom & Chanderi',
        desc: 'Breathable weaves, Sanganer cotton kurtis, and signature zari co-ords.',
        cta: 'Browse Women’s Edit',
        thumbs: womenImgs,
        onClick: () => handleOpenWorld('fashion', '__women__')
      },
      {
        tag: 'Festive Vault Privileges',
        title: '30%+ Off Guild Allocations',
        desc: 'Limited seasonal markdowns across certified handloom and artisan pieces.',
        cta: 'View Vault Markdowns',
        thumbs: dealImgs,
        onClick: () => handleOpenWorld('all', null, { sortBy: 'discount-desc', collectionFilter: 'deals', minDiscount: 30 })
      }
    ];
  }, [products]);

  return (
    <section className="relative overflow-hidden vyora-bg-silk border-y border-[#E6D6C4] py-5 sm:py-6">
      <CinematicAtmosphere preset="home" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-3.5">
        <CinematicCounterTrackHeading
          shiftX={8}
          shiftY={6}
          eyebrow={
            <div className="flex items-center gap-2 typo-eyebrow text-[#7A1438]">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Signature Lookbooks</span>
              <span aria-hidden="true">·</span>
              <span>Multi-Category Worlds</span>
            </div>
          }
          heading={
            <h2 className="typo-h1 text-neutral-900 mt-1">
              <CinematicTextReveal text="Featured Marketplace Collections" stagger={0.05} />
            </h2>
          }
        />

        <button
          type="button"
          onClick={() => handleOpenWorld('all')}
          className="vyora-gold-underline inline-flex items-center gap-1.5 pb-1 typo-btn-sm text-[#5B112B] hover:text-[#380811] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] rounded group cursor-pointer"
        >
          <span>Explore All Collections</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
        </button>
      </div>
      <CinematicLightTrail className="mb-4" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {WORLDS.map((world, idx) => {
          const samples = worldSamples[world.id] || [];
          return (
            <button
              key={world.id}
              type="button"
              onClick={() => handleOpenWorld(world.category)}
              className={`vyora-luxury-card group relative rounded-2xl overflow-hidden border border-[#E5D9CE] hover:border-[#D4AF37] shadow-sm cursor-pointer flex items-end text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${world.spanClass}`}
            >
              <CinematicCurtainFrame
                direction={idx === 0 ? 'up' : idx === 1 ? 'right' : 'left'}
                delay={idx * 0.08}
                duration={0.86}
                className="absolute inset-0 w-full h-full"
              >
                <CinematicKenBurnsFrame
                  direction={
                    idx === 0
                      ? 'drift-up'
                      : idx === 1
                        ? 'pan-left'
                        : idx === 2
                          ? 'pan-right'
                          : 'pull-right'
                  }
                  duration={14 + idx * 2}
                  className="absolute inset-0 w-full h-full"
                >
                  <picture className="contents">
                    <source srcSet={world.webpImage} type="image/webp" />
                    <img
                      src={world.image}
                      alt={world.title}
                      width={1376}
                      height={768}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  </picture>
                </CinematicKenBurnsFrame>
              </CinematicCurtainFrame>
              {world.id === 'world-couture-bridal' && (
                <CinematicVideoBackground
                  src={VYORA_VIDEO_ASSETS.royalCouture.desktop}
                  mobileSrc={VYORA_VIDEO_ASSETS.royalCouture.mobile}
                  poster={world.webpImage}
                  lazy
                  preload="none"
                  objectPositionClass="object-[76%_24%]"
                  opacityClass="opacity-88"
                  exclusiveGroup="editorial-flow"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#1E040A]/92 via-[#1E040A]/42 to-[#1E040A]/10" />
              <div className="absolute inset-3 rounded-xl border border-[#D4AF37]/0 group-hover:border-[#D4AF37]/40 transition-colors duration-300 pointer-events-none" />

              <div className="relative z-10 w-full p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
                <CinematicMaskLine
                  delay={idx * 0.08 + 0.1}
                  duration={0.56}
                  direction="up"
                  className="max-w-xl space-y-1.5"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37] flex items-center gap-2">
                    <span className="font-mono tabular-nums text-[#F3D77D]">0{idx + 1}</span>
                    <span aria-hidden="true" className="w-3 h-px bg-[#C9A24B]/70" />
                    <span>{world.eyebrow}</span>
                  </p>
                  <h3 className={`font-serif font-bold text-white leading-tight ${idx === 0 ? 'text-xl sm:text-2xl lg:text-3xl' : 'text-lg sm:text-xl lg:text-2xl'}`}>
                    {world.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-rose-100/85 leading-relaxed line-clamp-2 max-w-lg">
                    {world.description}
                  </p>
                  <div className="pt-1 sm:pt-1.5 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 py-1.5 px-3.5 sm:px-4 rounded-full bg-white/95 group-hover:bg-[#D4AF37] text-[#2A070F] text-xs font-semibold transition-colors shadow-xs shrink-0">
                      <span>{world.cta}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>

                    {samples.length > 0 && (
                      <div className="flex sm:hidden items-center -space-x-2 shrink-0">
                        {samples.map((sample) => (
                          <div
                            key={`mob-${sample.id}`}
                            className="w-9 h-10 rounded-md overflow-hidden border border-[#FAF7F5]/85 shadow-md bg-[#22050B]"
                          >
                            <ProductImage
                              src={sample.primaryImage}
                              alt={sample.name}
                              category={sample.category}
                              compact
                              className={`w-full h-full ${
                                sample.category === 'fashion'
                                  ? 'object-cover object-top'
                                  : 'object-contain object-center p-0.5 bg-[#FCFBF9]'
                              }`}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CinematicMaskLine>

                {samples.length > 0 && (
                  <div className="hidden sm:flex items-center -space-x-2.5 shrink-0 pb-1">
                    {samples.map((sample) => (
                      <div
                        key={sample.id}
                        className="w-12 h-14 md:w-14 md:h-16 rounded-lg overflow-hidden border-2 border-[#FAF7F5]/85 shadow-lg bg-[#22050B] transition-transform duration-300 group-hover:translate-y-[-3px]"
                      >
                        <ProductImage
                          src={sample.primaryImage}
                          alt={sample.name}
                          category={sample.category}
                          compact
                          className={`w-full h-full ${
                            sample.category === 'fashion'
                              ? 'object-cover object-top'
                              : 'object-contain object-center p-0.5 bg-[#FCFBF9]'
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Seasonal & Festive Curations Bar with Real Catalog Thumbnails */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        {curationCards.map((item, idx) => (
          <CinematicDepthReveal
            key={item.title}
            tiltAxis="x"
            delay={idx * 0.08}
            className="h-full"
          >
            <button
              type="button"
              onClick={item.onClick}
              className="vyora-luxury-card relative overflow-hidden w-full h-full text-left rounded-xl bg-[#FFFDFB] hover:bg-[#FAF3EC] border border-[#E5D9CE] hover:border-[#D4AF37] p-4 shadow-2xs flex items-center justify-between gap-4 cursor-pointer group hover:-translate-y-0.5"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#C9A24B] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-out"
              />
              <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5 h-full">
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7A1438]">
                    {item.tag}
                  </span>
                  <h3 className="font-serif text-base sm:text-lg font-bold text-neutral-900 group-hover:text-[#5B112B] transition-colors leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-neutral-600 leading-relaxed line-clamp-2">
                    {item.desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B112B]">
                  <span>{item.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37] transition-transform group-hover:translate-x-1" />
                </span>
              </div>

              {item.thumbs.length > 0 && (
                <div className="grid grid-cols-1 gap-1.5 shrink-0 w-16 sm:w-[70px]">
                  {item.thumbs.slice(0, 2).map((thumb) => (
                    <div
                      key={thumb.id}
                      className="aspect-square rounded-lg overflow-hidden border border-[#E5D9CE] bg-[#F2EAE2]"
                    >
                      <ProductImage
                        src={thumb.primaryImage}
                        alt={thumb.name}
                        category={thumb.category}
                        compact
                        className={`w-full h-full ${
                          thumb.category === 'fashion'
                            ? 'object-cover object-top'
                            : 'object-contain object-center p-1 bg-[#FCFBF9]'
                        } transition-transform duration-500 group-hover:scale-105`}
                      />
                    </div>
                  ))}
                </div>
              )}
            </button>
          </CinematicDepthReveal>
        ))}
      </div>
      </div>
    </section>
  );
};
