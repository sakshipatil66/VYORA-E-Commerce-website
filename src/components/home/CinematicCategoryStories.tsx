import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { CategoryId, Product } from '../../types';
import { useStore } from '../../context/StoreContext';
import { ProductImage } from '../common/ProductImage';
import { CinematicAtmosphere, AtmospherePreset } from '../common/CinematicAtmosphere';
import {
  CinematicKenBurnsFrame,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';
import {
  CinematicVideoBackground,
  VYORA_VIDEO_ASSETS
} from '../common/CinematicVideoBackground';

interface DepartmentStorySpec {
  id: string;
  label: string;
  mood: string;
  tagline: string;
  categories: CategoryId[];
  primaryCategory: CategoryId;
  cardClass: string;
  labelClass: string;
  titleClass: string;
  descClass: string;
  ctaClass: string;
  imageFrameClass: string;
  spanClass: string;
  dark: boolean;
  atmospherePreset?: AtmospherePreset;
}

const DEPARTMENT_STORIES: DepartmentStorySpec[] = [
  {
    id: 'story-fashion',
    label: 'Fashion · Runway Editorial',
    mood: 'Luxury Runway',
    tagline: 'Pure Katan silks, sherwanis & festive drapes framed like a couture lookbook.',
    categories: ['fashion'],
    primaryCategory: 'fashion',
    cardClass: 'vyora-bg-wine border-[#D4AF37]/40 text-white',
    labelClass: 'text-[#F3D77D]',
    titleClass: 'text-white',
    descClass: 'text-rose-100/82',
    ctaClass: 'text-[#F3D77D]',
    imageFrameClass: 'aspect-[4/3] sm:aspect-[16/10] lg:aspect-[4/5] rounded-xl border border-[#D4AF37]/35',
    spanClass: 'sm:col-span-2 lg:col-span-4 lg:row-span-2',
    dark: true,
    atmospherePreset: 'fashion'
  },
  {
    id: 'story-jewellery',
    label: 'Jewellery · Vault Light',
    mood: 'Champagne & Obsidian',
    tagline: 'Polki, emeralds & 925 silver illuminated against deep dramatic tones.',
    categories: ['jewellery'],
    primaryCategory: 'jewellery',
    cardClass: 'bg-gradient-to-br from-[#19050E] via-[#2F0A1B] to-[#1A040A] border-[#D4AF37]/45 text-white',
    labelClass: 'text-[#E8C96A]',
    titleClass: 'text-white',
    descClass: 'text-rose-100/78',
    ctaClass: 'text-[#E8C96A]',
    imageFrameClass: 'aspect-[16/10] rounded-xl border border-[#C9A24B]/45',
    spanClass: 'lg:col-span-4',
    dark: true,
    atmospherePreset: 'jewellery'
  },
  {
    id: 'story-beauty',
    label: 'Beauty · Soft Studio',
    mood: 'Ivory & Rose',
    tagline: 'Saffron elixirs, rose mists & niche oudh bathed in diffused daylight.',
    categories: ['beauty'],
    primaryCategory: 'beauty',
    cardClass: 'vyora-bg-rose border-[#DFC4C8] text-[#2D0A11]',
    labelClass: 'text-[#8F2848]',
    titleClass: 'text-[#2D0A11]',
    descClass: 'text-[#5C454B]',
    ctaClass: 'text-[#7A1438]',
    imageFrameClass: 'aspect-[16/10] rounded-xl border border-white/80 shadow-sm',
    spanClass: 'lg:col-span-4',
    dark: false,
    atmospherePreset: 'beauty'
  },
  {
    id: 'story-electronics',
    label: 'Electronics · Modern Cinema',
    mood: 'Studio Precision',
    tagline: 'Teakwood acoustics, AMOLED chronographs & sculpted desk audio.',
    categories: ['electronics'],
    primaryCategory: 'electronics',
    cardClass: 'bg-gradient-to-br from-[#18141C] via-[#2B1526] to-[#130D17] border-[#D4AF37]/30 text-white',
    labelClass: 'text-[#E5CE94]',
    titleClass: 'text-white',
    descClass: 'text-slate-200/80',
    ctaClass: 'text-[#E5CE94]',
    imageFrameClass: 'aspect-[16/10] rounded-xl border border-white/15',
    spanClass: 'lg:col-span-4',
    dark: true,
    atmospherePreset: 'electronics'
  },
  {
    id: 'story-home',
    label: 'Home & Living · Warm Editorial',
    mood: 'Sanctuary Living',
    tagline: 'Moradabad brassware & block-printed textiles styled for quiet luxury.',
    categories: ['home'],
    primaryCategory: 'home',
    cardClass: 'vyora-bg-cream border-[#E2D0BC] text-[#2D0A11]',
    labelClass: 'text-[#8B5E2E]',
    titleClass: 'text-[#2D0A11]',
    descClass: 'text-[#5D4B3E]',
    ctaClass: 'text-[#6B1A33]',
    imageFrameClass: 'aspect-[16/10] rounded-xl border border-[#DFCBB5]',
    spanClass: 'lg:col-span-4',
    dark: false,
    atmospherePreset: 'home'
  },
  {
    id: 'story-footwear',
    label: 'Footwear · Dynamic Edit',
    mood: 'Stride & Craft',
    tagline: 'Embroidered mojaris & leather block heels in crisp editorial framing.',
    categories: ['footwear'],
    primaryCategory: 'footwear',
    cardClass: 'bg-gradient-to-br from-[#FBF6F0] to-[#EFE2D5] border-[#DBC7B3] text-[#2D0A11]',
    labelClass: 'text-[#7A1438]',
    titleClass: 'text-[#2D0A11]',
    descClass: 'text-[#5E4D43]',
    ctaClass: 'text-[#7A1438]',
    imageFrameClass: 'aspect-[16/10] rounded-xl border border-[#D4AF37]/35 -rotate-[0.6deg] group-hover:rotate-0 transition-transform duration-500',
    spanClass: 'lg:col-span-3',
    dark: false
  },
  {
    id: 'story-bags',
    label: 'Bags · Campaign Style',
    mood: 'Atelier Carry',
    tagline: 'Full-grain duffles & zari potlis crafted as lasting statement pieces.',
    categories: ['bags'],
    primaryCategory: 'bags',
    cardClass: 'bg-gradient-to-br from-[#35111B] to-[#521B28] border-[#D4AF37]/30 text-white',
    labelClass: 'text-[#E8C96A]',
    titleClass: 'text-white',
    descClass: 'text-rose-100/80',
    ctaClass: 'text-[#E8C96A]',
    imageFrameClass: 'aspect-[16/10] rounded-xl border border-[#D4AF37]/30',
    spanClass: 'lg:col-span-3',
    dark: true
  },
  {
    id: 'story-toys-stationery',
    label: 'Toys & Stationery · Playful Polish',
    mood: 'Bright & Tactile',
    tagline: 'Channapatna heirlooms, chess sets & hand-bound khadi journals.',
    categories: ['toys', 'stationery'],
    primaryCategory: 'toys',
    cardClass: 'bg-gradient-to-br from-[#FFFDF9] to-[#F5E9DA] border-[#E3D1BA] text-[#2D0A11]',
    labelClass: 'text-[#9A5D1F]',
    titleClass: 'text-[#2D0A11]',
    descClass: 'text-[#5E4C3E]',
    ctaClass: 'text-[#7A1438]',
    imageFrameClass: 'aspect-[16/10] rounded-xl border border-[#E5D4BF]',
    spanClass: 'lg:col-span-3',
    dark: false
  },
  {
    id: 'story-fitness',
    label: 'Fitness · Clean Energy',
    mood: 'Mindful Motion',
    tagline: 'Organic cork gear & balanced wellness tools in sharp daylight.',
    categories: ['fitness'],
    primaryCategory: 'fitness',
    cardClass: 'bg-[#FFFDFB] border-[#DFD2C4] text-[#1C1917]',
    labelClass: 'text-[#2E6B5E]',
    titleClass: 'text-[#1C1917]',
    descClass: 'text-[#57534E]',
    ctaClass: 'text-[#4A0E17]',
    imageFrameClass: 'aspect-[16/10] rounded-xl border border-[#E2D9CE]',
    spanClass: 'lg:col-span-3',
    dark: false
  },
  {
    id: 'story-essentials',
    label: 'Essentials · Compact Edit',
    mood: 'Practical Pantry',
    tagline: 'Daily heritage staples, Mongra saffron & small-batch A2 wellness.',
    categories: ['essentials'],
    primaryCategory: 'essentials',
    cardClass: 'bg-[#FAF6F1] border-[#E2D5C6] text-[#1C1917]',
    labelClass: 'text-[#7A1438]',
    titleClass: 'text-[#1C1917]',
    descClass: 'text-[#5C4E45]',
    ctaClass: 'text-[#4A0E17]',
    imageFrameClass: 'aspect-[4/3] rounded-xl border border-[#E5D9CA]',
    spanClass: 'lg:col-span-5',
    dark: false
  },
  {
    id: 'story-gifting',
    label: 'Gifting · Festive Gold',
    mood: 'Royal Celebrations',
    tagline: 'Brass keepsake trunks & festive hampers styled with champagne warmth.',
    categories: ['gifting'],
    primaryCategory: 'gifting',
    cardClass: 'vyora-bg-wine border-[#D4AF37]/50 text-white',
    labelClass: 'text-[#F3D77D]',
    titleClass: 'text-white',
    descClass: 'text-rose-100/84',
    ctaClass: 'text-[#F3D77D]',
    imageFrameClass: 'aspect-[2/1] rounded-xl border border-[#C9A24B]/45',
    spanClass: 'sm:col-span-2 lg:col-span-7',
    dark: true,
    atmospherePreset: 'gifting'
  }
];

export const CinematicCategoryStories: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const { products, openCategoryPage } = useStore();

  const stories = useMemo(() => {
    const active = products.filter((p) => p.isActive !== false && p.primaryImage);
    return DEPARTMENT_STORIES.map((spec) => {
      const pool: Product[] = active.filter((p) => spec.categories.includes(p.category));
      return {
        ...spec,
        samples: pool.slice(0, spec.id === 'story-fashion' ? 1 : 2),
        count: pool.length
      };
    }).filter((s) => s.count > 0);
  }, [products]);

  if (stories.length === 0) return null;

  return (
    <section
      id="department-stories-section"
      className="relative scroll-mt-24 overflow-hidden overflow-x-clip vyora-bg-silk border-y border-[#E4D3C0] py-5 sm:py-6"
    >
      <CinematicAtmosphere preset="grid-minimal" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <CinematicReveal className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-3.5">
          <CinematicCounterTrackHeading
            shiftX={8}
            shiftY={6}
            className="space-y-1 max-w-2xl"
            eyebrow={
              <p className="inline-flex items-center gap-1.5 typo-eyebrow text-[#7A1438]">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Visual Stories by Department</span>
              </p>
            }
            heading={
              <h2 className="typo-h1 text-[#2D0A11]">
                <CinematicTextReveal text="Eleven Distinct Moods, One Maison" stagger={0.045} />
              </h2>
            }
            subtitle={
              <CinematicMaskLine delay={0.12} direction="up">
                <p className="typo-body-sm text-[#5C4E46]">
                  Each pavilion carries its own lighting, tone, and editorial framing — powered exclusively by live marketplace photography.
                </p>
              </CinematicMaskLine>
            }
          />
          <button
            type="button"
            onClick={() => openCategoryPage('all', null)}
            className="vyora-gold-underline inline-flex items-center gap-1.5 pb-1 typo-btn-sm text-[#5B112B] hover:text-[#380811] self-start md:self-auto shrink-0 cursor-pointer group"
          >
            <span>Open Complete Catalog</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
          </button>
        </CinematicReveal>
        <CinematicLightTrail className="mb-4" />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 sm:gap-4">
          {stories.map((story, idx) => {
            const entrance = prefersReducedMotion
              ? false
              : idx === 0
                ? { opacity: 0, y: 22, scale: 0.985 }
                : idx === 1
                  ? { opacity: 0, x: -14, y: 10 }
                  : idx === 2
                    ? { opacity: 0, x: 14, y: 10 }
                    : idx === 9
                      ? { opacity: 0, x: -12, y: 10 }
                      : idx === 10
                        ? { opacity: 0, x: 12, y: 10 }
                        : { opacity: 0, y: 14 + (idx % 2) * 4, scale: 0.988 };

            return (
            <motion.button
              key={story.id}
              type="button"
              onClick={() => openCategoryPage(story.primaryCategory, null)}
              initial={entrance}
              whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{
                duration: 0.5,
                delay: Math.min(idx % 4, 3) * 0.05,
                ease: VYORA_EASE
              }}
              className={`group relative overflow-hidden rounded-2xl border p-4 sm:p-5 text-left flex flex-col justify-between gap-3.5 transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${story.cardClass} ${story.spanClass}`}
            >
              {story.atmospherePreset && (
                <CinematicAtmosphere
                  preset={story.atmospherePreset}
                  variant={story.atmospherePreset === 'jewellery' ? 'plum' : undefined}
                  intensity={story.dark ? 'medium' : 'subtle'}
                />
              )}

              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${story.labelClass}`}>
                  {story.mood}
                </span>
                <span
                  className={`text-[11px] font-mono tabular-nums font-medium ${
                    story.dark ? 'text-[#F3D77D]/85' : 'text-[#5B112B]/80'
                  }`}
                >
                  {story.count} items
                </span>
              </div>

              {story.samples.length > 0 && (
                <div
                  className={`relative z-10 grid gap-2 ${
                    story.samples.length > 1 ? 'grid-cols-2' : 'grid-cols-1 flex-1'
                  }`}
                >
                  {story.samples.map((prod) => (
                    <div
                      key={prod.id}
                      className={`relative overflow-hidden bg-black/10 ${story.imageFrameClass}`}
                    >
                      {story.id === 'story-fashion' || story.id === 'story-gifting' ? (
                        <CinematicKenBurnsFrame
                          direction={story.id === 'story-fashion' ? 'drift-up' : 'pan-left'}
                          duration={story.id === 'story-fashion' ? 16 : 18}
                          className="w-full h-full"
                        >
                          <ProductImage
                            src={prod.primaryImage}
                            alt={prod.name}
                            category={prod.category}
                            compact
                            loading="lazy"
                            decoding="async"
                            className={`w-full h-full object-cover ${
                              prod.category === 'fashion' ? 'object-top' : 'object-center'
                            } transition-transform duration-700 ease-out group-hover:scale-106`}
                          />
                        </CinematicKenBurnsFrame>
                      ) : (
                        <ProductImage
                          src={prod.primaryImage}
                          alt={prod.name}
                          category={prod.category}
                          compact
                          loading="lazy"
                          decoding="async"
                          className={`w-full h-full object-cover ${
                            prod.category === 'fashion' ? 'object-top' : 'object-center'
                          } transition-transform duration-700 ease-out group-hover:scale-106`}
                        />
                      )}
                      {story.id === 'story-fashion' && (
                        <CinematicVideoBackground
                          src={VYORA_VIDEO_ASSETS.maisonSilk.editorial}
                          poster={prod.primaryImage}
                          lazy
                          preload="none"
                          objectPositionClass="object-center"
                          opacityClass="opacity-90"
                          exclusiveGroup="editorial-flow"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="relative z-10 space-y-1">
                <h3 className={`font-serif text-base sm:text-lg font-bold leading-snug ${story.titleClass}`}>
                  {story.label.split(' · ')[0]}
                </h3>
                <p className={`text-xs leading-relaxed line-clamp-2 ${story.descClass}`}>
                  {story.tagline}
                </p>
                <span className={`inline-flex items-center gap-1 pt-1 text-xs font-semibold ${story.ctaClass}`}>
                  <span>Explore Story</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                </span>
              </div>
            </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
