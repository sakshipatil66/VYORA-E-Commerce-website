import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Compass,
  Crown,
  Gem,
  MessageSquare,
  Sparkles
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api, BrandStoryContent } from '../../lib/api';
import { CategoryId } from '../../types';
import { ProductImage } from '../common/ProductImage';
import { SilkShaderBackdrop } from '../immersive/SilkShaderBackdrop';
import { CinematicVideoBackground, VYORA_VIDEO_ASSETS } from '../common/CinematicVideoBackground';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicKenBurnsFrame,
  CinematicLightTrail,
  CinematicReveal,
  CinematicScrollAperture,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import { CinematicFilmSceneText } from '../common/CinematicTypography';
import heroRoyalCouture from '../../assets/images/hero_royal_couture_1793694603599.jpg';
import heroRoyalCoutureWebp from '../../assets/images/hero_royal_couture_1793694603599.webp';
import heroPolkiJewels from '../../assets/images/hero_polki_jewels_1793694605573.jpg';
import heroPolkiJewelsWebp from '../../assets/images/hero_polki_jewels_1793694605573.webp';
import editorialSilkLoom from '../../assets/images/editorial_silk_loom_1793694607835.jpg';
import editorialSilkLoomWebp from '../../assets/images/editorial_silk_loom_1793694607835.webp';
import heroBrassLiving from '../../assets/images/hero_brass_living_1793694607275.jpg';
import heroBrassLivingWebp from '../../assets/images/hero_brass_living_1793694607275.webp';

type StoryChapterId =
  | 'heritage'
  | 'bridal'
  | 'lookbook'
  | 'journal'
  | 'prive';

interface MaisonStoryShowcaseProps {
  onReplayEntrance?: () => void;
}

const CHAPTERS: {
  id: StoryChapterId;
  label: string;
  eyebrow: string;
  title: string;
  summary: string;
  craftDetail: string;
  image: string;
  webp: string;
  imageAlt: string;
  targetCategory: CategoryId;
  ctaLabel: string;
  highlights: { label: string; category: CategoryId }[];
}[] = [
  {
    id: 'heritage',
    label: 'Heritage & Artisans',
    eyebrow: 'Indian Provenance · Master Guilds',
    title: 'Living Craft Traditions Preserved Across Regional Ateliers',
    summary:
      'Every piece in the VYORA catalogue is traced directly to its regional craft cluster—from Varanasi Katan silk looms and Jaipur Johari Polki setters to Moradabad brass foundries and Kannauj copper stills.',
    craftDetail:
      'Silk Mark India certification, BIS 925 silver hallmarking, and Ayush GMP verification ensure heirloom authenticity without intermediary markups.',
    image: editorialSilkLoom,
    webp: editorialSilkLoomWebp,
    imageAlt: 'Master weaver working a traditional Indian silk loom',
    targetCategory: 'fashion',
    ctaLabel: 'Explore Handloom Couture',
    highlights: [
      { label: 'Varanasi Katan Looms', category: 'fashion' },
      { label: 'Jaipur Polki Atelier', category: 'jewellery' },
      { label: 'Moradabad Peetal Guild', category: 'home' }
    ]
  },
  {
    id: 'bridal',
    label: 'Bridal & Festive Edits',
    eyebrow: 'Ceremonial Wardrobe · Trousseau Curation',
    title: 'Curated Ensembles for Weddings, Muhurats & Milestone Celebrations',
    summary:
      'Harmonize pure crimson Katan sarees, raw-silk sherwanis, uncut Polki chokers, zardozi velvet juttis, and bridal potlis tailored across coordinated shades and finishes.',
    craftDetail:
      'Explore coordinated colorways and Complete-the-Ensemble pairings directly inside every creation page.',
    image: heroRoyalCouture,
    webp: heroRoyalCoutureWebp,
    imageAlt: 'VYORA bridal couture editorial portrait',
    targetCategory: 'jewellery',
    ctaLabel: 'Shop Bridal Jewellery & Couture',
    highlights: [
      { label: 'Bridal Sarees & Lehengas', category: 'fashion' },
      { label: 'Polki & Kundan Vault', category: 'jewellery' },
      { label: 'Zardozi Juttis & Potlis', category: 'footwear' }
    ]
  },
  {
    id: 'lookbook',
    label: 'Editorial Lookbook',
    eyebrow: 'Visual Archive · Multi-Sensory Living',
    title: 'Where Architectural Brass Meets Warm Teak Acoustics & Pure Silk',
    summary:
      'Step inside VYORA’s multi-category aesthetic combining heirloom textiles, contemporary sculpted teak audio engineering, and serene hand-hammered home sanctuary accents.',
    craftDetail:
      'Inspect multi-angle photography, finish swatches, and studio details across every flagship piece.',
    image: heroPolkiJewels,
    webp: heroPolkiJewelsWebp,
    imageAlt: 'Editorial close-up of uncut Polki jewellery and emerald drops',
    targetCategory: 'home',
    ctaLabel: 'Explore Lookbook Creations',
    highlights: [
      { label: 'Fine Jewellery', category: 'jewellery' },
      { label: 'Teak & Brass Audio', category: 'electronics' },
      { label: 'Brass Living & Decor', category: 'home' }
    ]
  },
  {
    id: 'journal',
    label: 'Styling Journal',
    eyebrow: 'Connoisseur Notes · Care & Styling',
    title: 'How to Layer Silk, Gold Vermeil, Oudh & Artisanal Home Accents',
    summary:
      'Discover curator notes on pairing uncut emerald Polki with ivory Chanderi, layering Kannauj rose mist beneath aged Assam oudh, and preserving pure zari heirloom weaves in muslin.',
    craftDetail:
      'Each product page includes verified preservation & care protocols straight from our partner ateliers.',
    image: heroBrassLiving,
    webp: heroBrassLivingWebp,
    imageAlt: 'Curated brass urli and textured Indian living sanctuary',
    targetCategory: 'beauty',
    ctaLabel: 'Explore Ayurveda & Parfum',
    highlights: [
      { label: 'Ayurveda Rituals', category: 'beauty' },
      { label: 'Leather Travel Craft', category: 'bags' },
      { label: 'Royal Gift Hampers', category: 'gifting' }
    ]
  },
  {
    id: 'prive',
    label: 'VYORA Privé & Concierge',
    eyebrow: 'Patron Circle · Dedicated Assistance',
    title: 'Tailored Patron Privileges & Direct Styling Concierge',
    summary:
      'Earn redeemable Vyora Loyalty Points (1 Point = ₹1) on verified purchases across Silver, Gold, and Platinum tiers, and connect with our Pune concierge desk for custom gifting or styling.',
    craftDetail:
      'Priority metro dispatch, 7-day reverse pickup assurance, and direct concierge inquiry support.',
    image: heroRoyalCouture,
    webp: heroRoyalCoutureWebp,
    imageAlt: 'VYORA Privé patron atelier styling showcase',
    targetCategory: 'gifting',
    ctaLabel: 'Explore Royal Gifting',
    highlights: [
      { label: 'Festive Gift Trunks', category: 'gifting' },
      { label: 'Privilege Coupons', category: 'all' }
    ]
  }
];

export const MaisonStoryShowcase: React.FC<MaisonStoryShowcaseProps> = ({
  onReplayEntrance
}) => {
  const {
    products,
    categories,
    currentUser,
    openCategoryPage,
    openProductDetail,
    setActivePage
  } = useStore();

  const prefersReducedMotion = useReducedMotion();
  const [activeChapterId, setActiveChapterId] = useState<StoryChapterId>('heritage');
  const [cmsBrandStory, setCmsBrandStory] = useState<BrandStoryContent | null>(null);

  useEffect(() => {
    let active = true;
    api
      .publicBrandStory()
      .then((res) => {
        if (active && res.story) {
          setCmsBrandStory(res.story);
        }
      })
      .catch(() => {
        // Silent fallback to curated editorial chapters when CMS story is unset
      });
    return () => {
      active = false;
    };
  }, []);

  const activeChapter =
    CHAPTERS.find((c) => c.id === activeChapterId) || CHAPTERS[0];

  const featuredSampleProducts = useMemo(() => {
    const byCategory = products.filter(
      (p) => p.isActive !== false && p.category === activeChapter.targetCategory
    );
    const pool = byCategory.length >= 2 ? byCategory : products.filter((p) => p.isActive !== false);
    return pool.slice(0, 3);
  }, [products, activeChapter.targetCategory]);

  const handleOpenCategory = (cat: CategoryId) => {
    openCategoryPage(cat, null);
  };

  return (
    <section
      aria-label="VYORA Maison Storytelling Showcase"
      className="scroll-mt-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6"
    >
      <CinematicReveal variant="scale-in">
      <div className="relative rounded-3xl overflow-hidden border border-[#D4AF37]/35 bg-[#22050B] text-white shadow-[0_24px_60px_rgba(34,5,11,0.22)]">
        {/* Flowing Three.js Banarasi Silk Shader Backdrop (fallback & subtle ambient layer) */}
        <SilkShaderBackdrop intensity={1.15} />
        {/* Trimmed & right-cropped Banarasi silk studio film (opening AI lettering removed) */}
        <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden" aria-hidden="true">
          <CinematicVideoBackground
            src={VYORA_VIDEO_ASSETS.maisonSilk.desktop}
            poster={VYORA_VIDEO_ASSETS.maisonSilk.poster}
            lazy
            preload="none"
            objectPositionClass="object-[80%_center] md:object-right"
            opacityClass="opacity-62"
            exclusiveGroup="editorial-flow"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#22050B]/80 via-[#22050B]/58 to-[#22050B]/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#22050B]/76 via-transparent to-[#22050B]/38" />
        </div>
        <CinematicAtmosphere
          preset="fashion"
          intensity="dramatic"
          interactive={true}
          className="z-[2]"
        />

        <div className="relative z-10 p-4 sm:p-6 lg:p-7 space-y-4">
          {/* Header + Replay 3D Entrance action */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 border-b border-white/15 pb-3.5">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>The Maison Experience</span>
                <span aria-hidden="true" className="text-rose-200/40">·</span>
                <span>{categories.length} Pavilions · {products.length} Curated Creations</span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-white">
                <CinematicTextReveal
                  text={cmsBrandStory?.title || 'An Immersive Journey Through Indian Craft'}
                  stagger={0.04}
                />
              </h2>
              {cmsBrandStory?.introduction && (
                <p className="text-xs sm:text-sm text-rose-100/80 font-light line-clamp-2">
                  {cmsBrandStory.introduction}
                </p>
              )}
            </div>

            {onReplayEntrance && (
              <button
                type="button"
                onClick={onReplayEntrance}
                className="inline-flex items-center gap-2 self-start lg:self-auto rounded-full border border-[#D4AF37]/50 bg-[#2E0710]/90 hover:bg-[#D4AF37] text-[#F3D77D] hover:text-[#1E040A] px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Replay 3D Royal Entrance</span>
              </button>
            )}
          </div>
          <CinematicLightTrail className="-mt-2" />

          {/* Interactive Chapter Selector Tabs */}
          <div
            role="tablist"
            aria-label="Maison storytelling chapters"
            className="flex flex-nowrap lg:flex-wrap items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {CHAPTERS.map((chap) => {
              const selected = chap.id === activeChapterId;
              return (
                <button
                  key={chap.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveChapterId(chap.id)}
                  className={`relative px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                    selected
                      ? 'text-[#1E040A] border-[#D4AF37] shadow-sm'
                      : 'bg-white/8 text-rose-100/85 border-white/15 hover:bg-white/15 hover:border-[#D4AF37]/45'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="vyora-maison-chapter-pill"
                      transition={{ duration: 0.32, ease: VYORA_EASE }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-[#D4AF37]"
                    />
                  )}
                  <span className="relative z-10">{chap.label}</span>
                </button>
              );
            })}
          </div>

          {/* Main Chapter Editorial Panel */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeChapter.id}
              initial={prefersReducedMotion ? false : { opacity: 0.35, y: 10, clipPath: 'inset(2% 0% 0% 0%)' }}
              animate={{ opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)' }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0.15, y: -8, clipPath: 'inset(0% 0% 2% 0%)' }}
              transition={{ duration: prefersReducedMotion ? 0.12 : 0.38, ease: VYORA_EASE }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch"
            >
              {/* Left Visual Portrait with continuous scroll-linked aperture crop */}
              <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#D4AF37]/30 aspect-[4/3] sm:aspect-[5/4] lg:aspect-auto lg:min-h-[320px] lg:max-h-[400px] bg-[#160307]">
                <div className="absolute inset-0">
                  <CinematicScrollAperture direction="left" zoomFrom={1.1} shiftY={16} className="w-full h-full">
                    <CinematicKenBurnsFrame
                      direction={
                        activeChapter.id === 'heritage'
                          ? 'drift-up'
                          : activeChapter.id === 'bridal'
                            ? 'pan-right'
                            : activeChapter.id === 'lookbook'
                              ? 'pull-right'
                              : activeChapter.id === 'journal'
                                ? 'pan-left'
                                : 'drift-down'
                      }
                      duration={22}
                      className="w-full h-full"
                    >
                      <picture className="block w-full h-full">
                        <source srcSet={activeChapter.webp} type="image/webp" />
                        <img
                          src={activeChapter.image}
                          alt={activeChapter.imageAlt}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover object-[50%_20%] transition-transform duration-700 hover:scale-105"
                        />
                      </picture>
                    </CinematicKenBurnsFrame>
                  </CinematicScrollAperture>
                </div>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#160307]/90 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 flex flex-wrap gap-1.5">
                  {activeChapter.highlights.map((hl) => (
                    <button
                      key={hl.label}
                      type="button"
                      onClick={() => handleOpenCategory(hl.category)}
                      className="vyora-btn-press inline-flex items-center gap-1 rounded-full bg-[#1C0308]/90 hover:bg-[#D4AF37] text-rose-100 hover:text-[#1C0308] border border-[#D4AF37]/40 px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Gem className="w-3 h-3 text-[#D4AF37]" />
                      <span>{hl.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Right Story Copy & Live Curated Pieces */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-4">
                <motion.div
                  key={`maison-rule-${activeChapter.id}`}
                  aria-hidden="true"
                  initial={prefersReducedMotion ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.48, ease: VYORA_EASE }}
                  className="h-px w-full origin-left bg-gradient-to-r from-[#C9A24B] via-[#C9A24B]/50 to-transparent"
                />
                <CinematicFilmSceneText
                  sceneKey={`maison-copy-${activeChapter.id}`}
                  className="space-y-4"
                  eyebrow={
                    <div className="flex items-center gap-2 typo-eyebrow text-[#E4C986]">
                      <BookOpen className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>{activeChapter.eyebrow}</span>
                    </div>
                  }
                  title={
                    <h3 className="typo-h2 text-white leading-tight">
                      {activeChapter.title}
                    </h3>
                  }
                  subtitle={
                    <p className="typo-body-sm text-rose-100/85 font-light">
                      {activeChapter.summary}
                    </p>
                  }
                  cta={
                    <div className="rounded-xl border border-white/15 bg-black/25 px-4 py-3 text-xs text-[#F3D77D]/90 leading-relaxed flex items-start gap-2.5">
                      <Award className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                      <span>{activeChapter.craftDetail}</span>
                    </div>
                  }
                />

              {/* Live Catalog Picks Linked to this Chapter (Real Products Only) */}
              {featuredSampleProducts.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-200/70">
                    Live Catalog Highlights
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {featuredSampleProducts.map((item, idx) => (
                      <motion.button
                        key={item.id}
                        type="button"
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.38, delay: 0.08 + idx * 0.06, ease: VYORA_EASE }}
                        onClick={() => openProductDetail(item.id)}
                        className="group flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/8 hover:bg-white/15 hover:border-[#D4AF37]/50 p-2 text-left transition-colors cursor-pointer"
                      >
                        <ProductImage
                          src={item.primaryImage}
                          alt={item.name}
                          category={item.category}
                          compact
                          className={`w-11 h-12 rounded-lg shrink-0 ${
                            item.category === 'fashion'
                              ? 'object-cover object-top bg-[#2E0710]'
                              : 'object-contain object-center p-0.5 bg-[#FCFBF9]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-white group-hover:text-[#F3D77D] truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#D4AF37] mt-0.5">
                            ₹{item.discountPrice.toLocaleString('en-IN')}
                          </p>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {/* Functional Chapter CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenCategory(activeChapter.targetCategory)}
                  className="inline-flex items-center gap-2 rounded-full bg-[#FAF7F5] hover:bg-[#D4AF37] text-[#22050B] px-5 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-md"
                >
                  <span>{activeChapter.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {activeChapter.id === 'prive' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePage('profile');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/45 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>
                        {currentUser
                          ? `${currentUser.clubTier} Tier · ${currentUser.clubPoints} Pts`
                          : 'View Privé Benefits'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePage('contact');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-transparent hover:bg-white/10 text-rose-100 px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Patron Concierge Desk</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('about');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/8 hover:bg-white/18 text-white px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Read Full Maison Provenance</span>
                  </button>
                )}
              </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      </CinematicReveal>
    </section>
  );
};
