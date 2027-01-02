import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, ShieldCheck, HeartHandshake, Sparkles, ArrowRight, Compass } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api, BrandStoryContent } from '../../lib/api';
import { useCmsContentState } from '../../hooks/useCmsContent';
import { getCuratedShowcaseTier } from '../../data/categories';
import { ProductCarousel } from '../common/ProductCarousel';
import { ProductImage } from '../common/ProductImage';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicAmbientDivider,
  CinematicChapterParallax,
  CinematicKenBurnsFrame,
  CinematicParallax,
  CinematicParallaxSplit,
  CinematicReveal,
  CinematicScrollAperture,
  CinematicSplitImageReveal,
  CinematicStagger,
  CinematicStaggerItem,
  CinematicTextReveal
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicLetterReveal,
  CinematicMaskLine
} from '../common/CinematicTypography';
import {
  CinematicVideoBackground,
  VYORA_VIDEO_ASSETS
} from '../common/CinematicVideoBackground';
import aboutArtisanHands from '../../assets/images/about_artisan_hands_1793694632158.jpg';
import aboutArtisanHandsWebp from '../../assets/images/about_artisan_hands_1793694632158.webp';
import editorialSilkLoom from '../../assets/images/editorial_silk_loom_1793694607835.jpg';
import editorialSilkLoomWebp from '../../assets/images/editorial_silk_loom_1793694607835.webp';

const MAKER_CLUSTERS = [
  { region: 'Varanasi, UP', craft: 'Katan silk, brocade & antique dabka', note: 'Generational pit-loom weavers', category: 'fashion' },
  { region: 'Jaipur, Rajasthan', craft: 'Kundan polki jewelry & Bagru block prints', note: 'Royal meenakari & hand-setting', category: 'jewellery' },
  { region: 'Kannauj, UP', craft: 'Steam-distilled Damask rose attars', note: 'Copper deg-bhapka perfumery', category: 'beauty' },
  { region: 'Chanderi, MP', craft: 'Gossamer cotton-silk anarkalis', note: 'Hand-spun sheer zari weaves', category: 'fashion' }
];

export const AboutPage: React.FC = () => {
  const { products, setActivePage, setSelectedCategory, openCategoryPage } = useStore();
  const { content: cmsContent, error: cmsError, reload: reloadCms } = useCmsContentState();
  const [brandStory, setBrandStory] = useState<BrandStoryContent | null>(null);
  const [storyLoadError, setStoryLoadError] = useState<string | null>(null);

  const loadBrandStory = useCallback(() => {
    let active = true;
    setStoryLoadError(null);
    api
      .publicBrandStory()
      .then(({ story }) => {
        if (!active) return;
        setBrandStory(story);
        setStoryLoadError(null);
      })
      .catch((cause: Error) => {
        if (!active) return;
        console.warn('Could not load brand story:', cause);
        setStoryLoadError(cause.message || 'Unable to load brand story details.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => loadBrandStory(), [loadBrandStory]);

  const activeProducts = useMemo(() => products.filter((p) => p.isActive !== false), [products]);

  const flagshipProducts = useMemo(() => {
    return [...activeProducts]
      .sort(
        (a, b) =>
          getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category) ||
          (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
          b.rating - a.rating
      )
      .slice(0, 12);
  }, [activeProducts]);

  const categoryCount = useMemo(() => new Set(activeProducts.map((p) => p.category)).size, [activeProducts]);
  const brandCount = useMemo(() => new Set(activeProducts.map((p) => p.brand)).size, [activeProducts]);

  const clusterProducts = useMemo(() => {
    const usedIds = new Set<string>();
    return MAKER_CLUSTERS.map((cluster) => {
      const match =
        products.find(
          (p) => p.isActive !== false && p.category === cluster.category && !usedIds.has(p.id) && p.images?.[0]
        ) ||
        products.find((p) => p.isActive !== false && !usedIds.has(p.id) && p.images?.[0]) ||
        null;
      if (match) usedIds.add(match.id);
      return match;
    });
  }, [products]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 sm:space-y-7">
      {/* 1. Distinct Editorial Monograph Split Hero */}
      <section className="relative overflow-hidden rounded-3xl vyora-bg-silk border border-[#E6D6C4] p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
        <CinematicAtmosphere preset="grid-minimal" variant="champagne" />
        <CinematicChapterParallax offsetY={20} className="relative z-10 lg:col-span-6 space-y-4">
          <CinematicCounterTrackHeading
            shiftX={8}
            shiftY={6}
            className="space-y-4"
            eyebrow={
              <CinematicReveal immediate>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#7A1438]">
                  <Sparkles className="w-3.5 h-3.5 text-[#B8922E]" />
                  <span>{cmsContent?.about.eyebrow || 'The Maison & The Mission'}</span>
                </div>
              </CinematicReveal>
            }
            heading={
              <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#2D0A11] leading-[1.1] tracking-tight">
                <CinematicTextReveal
                  text={cmsContent?.about.title || brandStory?.title || 'Crafting Contemporary Indian Luxury from Ancient Loom Roots'}
                  immediate
                  stagger={0.032}
                />
              </h1>
            }
            subtitle={
              <CinematicMaskLine immediate delay={0.14} direction="up">
                <p className="text-sm sm:text-base text-neutral-600 leading-relaxed font-light max-w-xl">
                  {brandStory?.introduction || cmsContent?.about.description || 'Headquartered in Pune, Maharashtra, India, VYORA was born out of a profound reverence for India’s living craft continuum — uniting generational makers on one modern marketplace.'}
                </p>
              </CinematicMaskLine>
            }
          />

          <CinematicReveal immediate delay={0.2}>
            <div className="pt-4 border-t border-[#E3D6C9] grid grid-cols-3 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-8 sm:gap-y-3 text-xs">
              <div>
                <span className="block font-serif text-2xl font-bold text-[#4A0E17] tabular-nums">
                  <AnimatedNumber value={activeProducts.length} suffix="+" />
                </span>
                <span className="text-neutral-500 uppercase tracking-wider text-[10px]">Curated Creations</span>
              </div>
              <div>
                <span className="block font-serif text-2xl font-bold text-[#4A0E17] tabular-nums">
                  <AnimatedNumber value={categoryCount} />
                </span>
                <span className="text-neutral-500 uppercase tracking-wider text-[10px]">Departments</span>
              </div>
              <div>
                <span className="block font-serif text-2xl font-bold text-[#4A0E17] tabular-nums">
                  <AnimatedNumber value={brandCount} suffix="+" />
                </span>
                <span className="text-neutral-500 uppercase tracking-wider text-[10px]">Partner Ateliers</span>
              </div>
            </div>
          </CinematicReveal>

          <CinematicReveal immediate delay={0.24}>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setActivePage('shop');
                }}
                className="vyora-btn-press py-3 px-7 text-xs font-semibold text-white bg-[#4A0E17] hover:bg-[#380811] rounded-full transition-colors inline-flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <span>Explore The Collection</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePage('contact');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="py-3 px-6 text-xs font-semibold text-[#4A0E17] border border-[#D8C7B8] bg-white hover:bg-[#FAF2EB] rounded-full transition-colors cursor-pointer"
              >
                Visit Pune Concierge
              </button>
            </div>
          </CinematicReveal>
        </CinematicChapterParallax>

        <div className="relative z-10 lg:col-span-6">
          <CinematicSplitImageReveal orientation="vertical" tone="wine" duration={0.94} className="rounded-2xl aspect-[4/3] sm:aspect-[5/4] bg-[#2D0A11] border border-[#DFD1C2] shadow-lg">
            <CinematicKenBurnsFrame direction="drift-down" duration={16} maxScale={1.06} className="w-full h-full">
              <picture className="block w-full h-full">
                <source srcSet={aboutArtisanHandsWebp} type="image/webp" />
                <img
                  src={aboutArtisanHands}
                  alt="Indian artisan craftsmanship"
                  width={1376}
                  height={768}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </picture>
            </CinematicKenBurnsFrame>
            <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#D4AF37]/35" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#180408]/92 via-[#180408]/50 to-transparent p-5 sm:p-7">
              <span className="text-[10px] uppercase font-bold text-[#D4AF37] tracking-[0.2em]">
                {cmsContent?.about.promiseTitle || 'Our Sacred Promise'}
              </span>
              <p className="font-serif text-lg sm:text-xl font-bold text-white mt-1 leading-snug">
                {cmsContent?.about.promiseDescription || 'Zero Imitations. 100% Certified Direct Artisan Hands.'}
              </p>
            </div>
          </CinematicSplitImageReveal>
        </div>
      </section>

      {(cmsError || storyLoadError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-[#4A0E17]"
        >
          <span>{storyLoadError || cmsError}</span>
          <button
            type="button"
            onClick={() => {
              if (cmsError) reloadCms();
              if (storyLoadError) loadBrandStory();
            }}
            className="rounded-md border border-[#4A0E17]/20 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {brandStory && (brandStory.mission || brandStory.vision || brandStory.values.length > 0 || brandStory.milestones.length > 0) && (
        <CinematicReveal>
          <section className="space-y-5 rounded-2xl border border-[#EBE4DD] bg-[#FAF7F5] p-5 sm:p-7">
            {(brandStory.mission || brandStory.vision) && (
              <div className="grid gap-5 md:grid-cols-2">
                {brandStory.mission && (
                  <article className="rounded-xl border border-[#EBE4DD] bg-white p-6">
                    <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#9A7652]">Our mission</p>
                    <p className="mt-2 text-sm leading-6 text-neutral-700">{brandStory.mission}</p>
                  </article>
                )}
                {brandStory.vision && (
                  <article className="rounded-xl border border-[#EBE4DD] bg-white p-6">
                    <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#9A7652]">Our vision</p>
                    <p className="mt-2 text-sm leading-6 text-neutral-700">{brandStory.vision}</p>
                  </article>
                )}
              </div>
            )}
            {brandStory.values.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#9A7652]">Values we carry</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {brandStory.values.map((value) => (
                    <span key={value} className="rounded-full border border-[#decdb4] bg-white px-3 py-2 text-xs font-medium text-[#54353a]">
                      {value}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {brandStory.milestones.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#9A7652]">Our journey</p>
                <div className="mt-4 space-y-5 border-l border-[#C5A46D] pl-5">
                  {brandStory.milestones.map((milestone) => (
                    <article key={milestone.id} className="relative grid gap-3 sm:grid-cols-[72px_1fr]">
                      <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full border-2 border-[#FAF7F5] bg-[#8A5D32]" />
                      <p className="font-serif text-sm font-semibold text-[#6D3D40]">{milestone.year}</p>
                      <div>
                        {milestone.image && (
                          <div className="mb-3 flex h-[240px] w-full max-w-md items-center justify-center overflow-hidden rounded-xl border border-[#E6D9CC] bg-[#F4ECE3] sm:h-[260px]">
                            <img
                              src={milestone.image}
                              alt={milestone.imageAlt || milestone.title}
                              loading="lazy"
                              className="h-full w-full object-contain"
                            />
                          </div>
                        )}
                        <h3 className="font-serif text-lg font-semibold text-neutral-900">{milestone.title}</h3>
                        <p className="mt-1 text-sm leading-6 text-neutral-600">{milestone.description}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>
        </CinematicReveal>
      )}

      {/* 2. Secondary Silk Loom Film & Parallax Editorial Split Banner */}
      <CinematicReveal variant="scale-in">
        <div className="relative rounded-2xl overflow-hidden bg-[#24050B] border border-[#DFD1C2] shadow-lg grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="relative md:col-span-7 flex items-center p-5 sm:p-8 bg-gradient-to-r from-[#1A0307] via-[#2D070F] to-[#24050B]">
            <CinematicAtmosphere preset="fashion" variant="wine" intensity="medium" />
            <CinematicCounterTrackHeading
              shiftX={9}
              shiftY={7}
              className="relative z-10 max-w-lg text-white space-y-2"
              eyebrow={
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                  <CinematicLetterReveal text="Loom to Living Room" stagger={0.022} />
                </p>
              }
              heading={
                <h2 className="font-serif text-2xl sm:text-3xl font-bold leading-tight">
                  <CinematicTextReveal text="Preserving Centuries of Hand-Crafted Mastery" stagger={0.032} />
                </h2>
              }
              subtitle={
                <CinematicMaskLine delay={0.14} direction="up">
                  <p className="text-xs sm:text-sm text-rose-100/85 font-light leading-relaxed">
                    Every creation travels directly from regional guilds in Varanasi, Jaipur, Kannauj, and Chanderi to our curation desk in Pune.
                  </p>
                </CinematicMaskLine>
              }
            />
          </div>
          <div className="relative md:col-span-5 aspect-[4/5] sm:aspect-[4/4] md:aspect-auto md:min-h-[300px] md:max-h-[380px] overflow-hidden bg-[#1A0307]">
            <CinematicParallax offset={28} className="w-full h-full">
              <picture className="block w-full h-full">
                <source srcSet={editorialSilkLoomWebp} type="image/webp" />
                <img
                  src={editorialSilkLoom}
                  alt="Traditional Indian silk loom weaving heritage"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-[50%_20%]"
                />
              </picture>
            </CinematicParallax>
            <CinematicVideoBackground
              src={VYORA_VIDEO_ASSETS.maisonSilk.desktop}
              poster={editorialSilkLoomWebp}
              lazy
              preload="none"
              objectPositionClass="object-center"
              opacityClass="opacity-85"
              exclusiveGroup="editorial-flow"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-[#24050B]/55 via-transparent to-transparent" />
            <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#D4AF37]/30" />
          </div>
        </div>
      </CinematicReveal>

      {/* 2b. Alternating Split-Screen Craft Monograph (Synchronized Image + Typography) */}
      <section className="rounded-3xl border border-[#E6DAD0] bg-[#FAF6F1] p-5 sm:p-7 overflow-x-clip">
        <CinematicParallaxSplit
          reverse
          mediaOffset={28}
          contentOffset={-18}
          media={
            <CinematicScrollAperture
              direction="right"
              zoomFrom={1.12}
              shiftY={20}
              className="rounded-2xl aspect-[4/3] bg-[#2D0A11] border border-[#DFD1C2] shadow-md"
            >
              <CinematicKenBurnsFrame direction="pan-right" duration={18} maxScale={1.05} className="w-full h-full">
                <picture className="block w-full h-full">
                  <source srcSet={aboutArtisanHandsWebp} type="image/webp" />
                  <img
                    src={aboutArtisanHands}
                    alt="Generational artisan hands crafting VYORA textiles and metalwork"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </picture>
              </CinematicKenBurnsFrame>
              <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#C9A24B]/35" />
            </CinematicScrollAperture>
          }
          content={
            <div className="space-y-4">
              <CinematicCounterTrackHeading
                shiftX={7}
                shiftY={4}
                className="space-y-3"
                eyebrow={
                  <p className="typo-eyebrow text-[#7A1438]">
                    <CinematicLetterReveal text="Direct Guild Provenance" stagger={0.02} />
                  </p>
                }
                heading={
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11] leading-[1.15]">
                    <CinematicTextReveal text="Four Living Regions. One Curation Standard." stagger={0.04} />
                  </h2>
                }
                subtitle={
                  <CinematicMaskLine delay={0.1} direction="up">
                    <p className="text-sm text-neutral-600 leading-relaxed font-light max-w-lg">
                      From Varanasi pit-loom silks and Jaipur Kundan stone-setting to Kannauj copper-distilled rose attars and Chanderi gossamer zari, every piece enters our Pune curation desk directly from its originating guild.
                    </p>
                  </CinematicMaskLine>
                }
              />
              <div className="pt-2 border-t border-[#E4D5C6] grid grid-cols-2 gap-x-6 gap-y-3 max-w-md text-xs">
                {MAKER_CLUSTERS.map((cluster, idx) => (
                  <div key={`mono-${cluster.region}`} className="space-y-0.5">
                    <span className="font-mono text-[10px] tracking-[0.2em] text-[#9A7426] tabular-nums">
                      0{idx + 1}
                    </span>
                    <p className="font-serif font-semibold text-[#2D0A11]">{cluster.region}</p>
                    <p className="text-[11px] text-neutral-600 leading-snug">{cluster.note}</p>
                  </div>
                ))}
              </div>
            </div>
          }
        />
      </section>

      {/* 3. Three Pillars Grid */}
      <section className="space-y-6">
        <CinematicAmbientDivider />
        <CinematicStagger className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <CinematicStaggerItem>
            <div className="h-full p-5 bg-white rounded-2xl border border-[#EBE4DD] shadow-2xs space-y-2.5">
              <div className="w-11 h-11 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center">
                <Award className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-lg font-bold text-neutral-900">Certified Purity</h3>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed font-light">
                Every raw silk saree carries the official Silk Mark of India. Every silver piece is BIS hallmarked 925, and all Ayurvedic serums carry Ministry of AYUSH GMP verification.
              </p>
            </div>
          </CinematicStaggerItem>

          <CinematicStaggerItem>
            <div className="h-full p-5 bg-white rounded-2xl border border-[#EBE4DD] shadow-2xs space-y-2.5">
              <div className="w-11 h-11 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-lg font-bold text-neutral-900">Direct Weaver Dignity</h3>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed font-light">
                By eliminating up to 5 distributor markups, our artisan guilds earn up to 4× standard market wages, keeping younger generations inspired to continue their families&apos; ancestral looms.
              </p>
            </div>
          </CinematicStaggerItem>

          <CinematicStaggerItem>
            <div className="h-full p-5 bg-white rounded-2xl border border-[#EBE4DD] shadow-2xs space-y-2.5">
              <div className="w-11 h-11 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-lg font-bold text-neutral-900">Conscious Packaging</h3>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed font-light">
                We use unbleached cotton muslin bags, natural cedar wood tags, and recyclable corrugated boxes crafted from post-consumer agricultural waste.
              </p>
            </div>
          </CinematicStaggerItem>
        </CinematicStagger>
      </section>

      {/* 4. Primary Maker Clusters */}
      <CinematicReveal>
        <section className="rounded-2xl border border-[#E6DAD0] bg-gradient-to-br from-[#FFFDF9] to-[#F5EDE4] p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="typo-eyebrow text-[#7A1438] inline-flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#B8922E]" />
                Heritage Geography
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11] mt-1">
                Our Primary Maker Clusters Across India
              </h2>
            </div>
          </div>
          <CinematicStagger className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {MAKER_CLUSTERS.map((cluster, idx) => {
              const preview = clusterProducts[idx];
              return (
                <CinematicStaggerItem key={cluster.region}>
                  <button
                    type="button"
                    onClick={() => openCategoryPage(cluster.category, null)}
                    className="group w-full h-full text-left p-4 rounded-xl bg-[#FFFDFB] border border-[#E6D9CC] hover:border-[#D4AF37] transition-[border-color,box-shadow] space-y-2 shadow-2xs hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer flex flex-col"
                  >
                    {preview && (
                      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#FCFBF9] border border-[#EDE2D7]">
                        <ProductImage
                          src={preview.images?.[0]}
                          alt={`${cluster.region} craft preview`}
                          category={preview.category}
                          className="w-full h-full object-contain object-center p-1.5 bg-[#FCFBF9] transition-transform duration-500 group-hover:scale-105"
                        />
                        <span className="absolute top-2.5 left-2.5 font-mono text-[10px] font-semibold tracking-[0.2em] text-[#F3D77D] bg-[#1E040A]/75 px-2 py-0.5 border-l-2 border-[#C9A24B]">
                          0{idx + 1}
                        </span>
                      </div>
                    )}
                    <div className="space-y-1 flex-1">
                      {!preview && (
                        <span className="font-mono text-[10px] font-semibold tracking-[0.18em] text-[#B8922E]">
                          0{idx + 1}
                        </span>
                      )}
                      <h3 className="font-serif text-base font-bold text-[#2D0A11] group-hover:text-[#7A1438] transition-colors">
                        {cluster.region}
                      </h3>
                      <p className="text-xs text-neutral-700 leading-relaxed">{cluster.craft}</p>
                      <p className="text-[11px] text-neutral-500 pt-0.5">{cluster.note}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7A1438] pt-1">
                      <span>Explore craft</span>
                      <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                </CinematicStaggerItem>
              );
            })}
          </CinematicStagger>
        </section>
      </CinematicReveal>

      {/* 5. Flagship Showcase Rail */}
      {flagshipProducts.length > 0 && (
        <CinematicReveal className="space-y-6">
          <CinematicAmbientDivider />
          <ProductCarousel
            eyebrow="From Our Partner Ateliers"
            title="Curated Flagship Masterpieces"
            subtitle="Explore celebrated pieces crafted across VYORA's partner guilds."
            products={flagshipProducts}
            onViewAll={() => openCategoryPage('all', null)}
            viewAllLabel="Browse Full Catalog"
            bgVariant="ivory"
          />
        </CinematicReveal>
      )}
    </div>
  );
};

