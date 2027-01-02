import React from 'react';
import { ArrowRight, Sparkles, Award } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductImage } from '../common/ProductImage';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicChapterParallax,
  CinematicDepthReveal,
  CinematicDollyFrame,
  CinematicKenBurnsFrame,
  CinematicLightTrail,
  CinematicPinnedStoryFrame,
  CinematicTextReveal
} from '../common/CinematicMotion';
import { CinematicVideoBackground, VYORA_VIDEO_ASSETS } from '../common/CinematicVideoBackground';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';
import editorialSilkLoom from '../../assets/images/editorial_silk_loom_1793694607835.jpg';
import editorialSilkLoomWebp from '../../assets/images/editorial_silk_loom_1793694607835.webp';
import aboutArtisanHands from '../../assets/images/about_artisan_hands_1793694632158.jpg';
import aboutArtisanHandsWebp from '../../assets/images/about_artisan_hands_1793694632158.webp';

const MILESTONES: Array<{ value: number; suffix?: string; label: string }> = [
  { value: 12, label: 'Curated Lifestyle Pavilions' },
  { value: 180, suffix: '+', label: 'Indian Craft & Design Guilds' },
  { value: 48000, suffix: '+', label: 'Verified Patrons Nationwide' },
  { value: 100, suffix: '%', label: 'Direct-from-Maker Provenance' }
];

export const EditorialSection: React.FC = () => {
  const { products, setActivePage, setSelectedCategory, setSelectedSubCategory, openProductDetail } = useStore();

  const handleShopAll = () => {
    setSelectedCategory('all');
    setSelectedSubCategory(null);
    setActivePage('shop');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReadStory = () => {
    setActivePage('about');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showcaseThumbs = ['fashion', 'jewellery', 'home']
    .map((cat) => products.find((p) => p.isActive !== false && p.category === cat && p.primaryImage))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const pinnedMedia = (
    <div className="relative w-full h-full min-h-[240px] sm:min-h-[280px] lg:min-h-[340px] bg-[#22050B] overflow-hidden rounded-t-2xl lg:rounded-t-none lg:rounded-l-2xl">
      <CinematicKenBurnsFrame direction="drift-up" duration={17} className="absolute inset-0 w-full h-full">
        <picture className="block w-full h-full">
          <source srcSet={editorialSilkLoomWebp} type="image/webp" />
          <img
            src={editorialSilkLoom}
            alt="Master Indian craftsperson weaving silk brocade"
            width={896}
            height={1200}
            decoding="async"
            referrerPolicy="no-referrer"
            loading="lazy"
            className="w-full h-full object-cover object-[50%_22%]"
          />
        </picture>
      </CinematicKenBurnsFrame>
      <CinematicVideoBackground
        src={VYORA_VIDEO_ASSETS.maisonSilk.editorial}
        poster={editorialSilkLoomWebp}
        lazy
        preload="none"
        objectPositionClass="object-center"
        exclusiveGroup="editorial-flow"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#22050B]/90 via-transparent to-transparent" />

      {/* Bottom Responsive Provenance & Craft Inset Row */}
      <div className="absolute inset-x-3 bottom-3 sm:inset-x-4 sm:bottom-4 flex items-end justify-between gap-2.5 sm:gap-3 pointer-events-none">
        <CinematicMaskLine
          direction="left"
          delay={0.14}
          duration={0.52}
          className="min-w-0 flex-1 max-w-[215px] lg:max-w-[195px] xl:max-w-[225px]"
        >
          <div className="bg-black/55 backdrop-blur-xs px-3 py-2 rounded-lg text-[11px] sm:text-xs text-rose-100 border border-white/15 leading-snug">
            <span className="font-semibold text-[#D4AF37] block">Living Provenance</span>
            Varanasi · Jaipur · Moradabad · Kannauj · Bengaluru
          </div>
        </CinematicMaskLine>

        <div className="hidden sm:block w-36 xl:w-40 shrink-0 rounded-xl overflow-hidden border-2 border-[#C9A24B]/60 shadow-2xl bg-[#22050B]">
          <CinematicDollyFrame mode="in" panX={14} panY={14} tiltDeg={1.6} className="w-full h-22 xl:h-24">
            <picture className="block w-full h-full">
              <source srcSet={aboutArtisanHandsWebp} type="image/webp" />
              <img
                src={aboutArtisanHands}
                alt="Fine metalwork and detail craftsmanship"
                width={1376}
                height={768}
                decoding="async"
                referrerPolicy="no-referrer"
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </picture>
          </CinematicDollyFrame>
          <div className="relative z-10 px-2.5 py-1.5 bg-[#22050B]/95 text-[10px] text-rose-100/90 leading-snug">
            <span className="text-[#D4AF37] font-semibold block">Zero Middlemen</span>
            Direct from 180+ ateliers
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
      <div className="relative vyora-bg-wine text-white rounded-2xl shadow-2xl border border-[#D4AF37]/35 overflow-x-clip">
        <CinematicAtmosphere preset="fashion" intensity="dramatic" />
        <CinematicPinnedStoryFrame
          media={pinnedMedia}
          className="relative z-10"
          contentClassName="p-5 sm:p-6 lg:p-8 flex flex-col justify-between gap-4"
        >
            <div className="space-y-4">
              <CinematicChapterParallax offsetY={20} className="space-y-4">
                <CinematicCounterTrackHeading
                  shiftX={10}
                  shiftY={6}
                  className="space-y-3"
                  eyebrow={
                    <div className="flex items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>The Maison Philosophy</span>
                      <span aria-hidden="true">·</span>
                      <span>Every Creation Tells A Story</span>
                    </div>
                  }
                  heading={
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-white leading-[1.15]">
                      <CinematicTextReveal text="Crafted Across India, Curated For Modern Connoisseurs" stagger={0.045} />
                    </h2>
                  }
                  subtitle={
                    <div className="space-y-3">
                      <CinematicLightTrail className="w-28" delay={0.18} />
                      <CinematicMaskLine direction="up" delay={0.16} duration={0.58}>
                        <p className="text-sm sm:text-[15px] text-rose-100/85 leading-relaxed font-light">
                          VYORA brings together India’s finest master guilds and contemporary design studios under one roof—spanning Silk Mark Banarasi couture, Johari Bazaar fine jewellery, Kottakkal Ayurvedic elixirs, teakwood acoustic engineering, Jodhpur leather footwear, and solid Moradabad brassware.
                        </p>
                      </CinematicMaskLine>
                    </div>
                  }
                />
              </CinematicChapterParallax>

              {/* 4 Quantitative Marketplace Counters */}
              <div className="pt-1 grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                {MILESTONES.map((item, idx) => (
                  <CinematicDepthReveal
                    key={item.label}
                    tiltAxis="y"
                    direction={idx % 2 === 0 ? 'left' : 'right'}
                    delay={idx * 0.06}
                    duration={0.55}
                  >
                    <div className="p-3 h-full bg-[#4D0F21]/65 rounded-xl border border-[#D4AF37]/25 hover:border-[#D4AF37]/55 transition-colors">
                      <span className="block font-serif text-xl sm:text-2xl font-bold text-[#D4AF37]">
                        <AnimatedNumber value={item.value} suffix={item.suffix} />
                      </span>
                      <span className="block text-[11px] text-rose-100/80 mt-0.5 leading-snug">
                        {item.label}
                      </span>
                    </div>
                  </CinematicDepthReveal>
                ))}
              </div>

              {/* Authentic Catalog Showcase Strip */}
              {showcaseThumbs.length > 0 && (
                <div className="grid grid-cols-3 gap-2 sm:gap-2.5 pt-1">
                  {showcaseThumbs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openProductDetail(item.id)}
                      className="group flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 hover:border-[#D4AF37]/50 p-1.5 sm:p-2 text-center sm:text-left transition-colors cursor-pointer min-w-0"
                    >
                      <ProductImage
                        src={item.primaryImage}
                        alt={item.name}
                        category={item.category}
                        compact
                        className="w-full aspect-[4/3] sm:w-10 sm:h-11 sm:aspect-auto rounded-lg shrink-0 object-contain object-center p-0.5 bg-[#FCFBF9]"
                      />
                      <div className="min-w-0 px-0.5 sm:px-0">
                        <p className="text-[10px] sm:text-[11px] font-semibold text-white group-hover:text-[#F3D77D] truncate leading-tight">
                          {item.name}
                        </p>
                        <p className="text-[10px] font-mono tabular-nums text-[#D4AF37] leading-tight mt-0.5">
                          ₹{item.discountPrice.toLocaleString('en-IN')}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-3.5">
              <button
                onClick={handleReadStory}
                className="vyora-btn-press h-11 px-6 typo-btn text-[#2A070F] bg-[#FAF7F5] hover:bg-[#D4AF37] rounded-full inline-flex items-center gap-2 shadow-md hover:shadow-lg hover:-translate-y-0.5 whitespace-nowrap cursor-pointer group/story"
              >
                <span>Read Our Marketplace Story</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover/story:translate-x-1" />
              </button>

              <button
                onClick={handleShopAll}
                className="vyora-btn-press h-11 px-6 typo-btn text-white bg-white/10 hover:bg-white/20 border border-white/25 rounded-full inline-flex items-center whitespace-nowrap cursor-pointer"
              >
                Explore All 12 Departments
              </button>

              <div className="hidden xl:flex items-center gap-1.5 text-xs text-rose-200/80 ml-auto">
                <Award className="w-4 h-4 text-[#D4AF37]" />
                <span>GI, Silk Mark & Hallmarked Certified</span>
              </div>
            </div>
        </CinematicPinnedStoryFrame>
      </div>
    </section>
  );
};
