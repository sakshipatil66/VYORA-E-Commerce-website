import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { CinematicMaskReveal, CinematicTextReveal, VYORA_EASE } from '../common/CinematicMotion';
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
    cta: 'Shop Couture Edit',
    spanClass: 'lg:col-span-7 lg:row-span-2 min-h-[380px] lg:min-h-[520px]'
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
    cta: 'Explore Tech Atelier',
    spanClass: 'lg:col-span-5 min-h-[250px]'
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
    cta: 'Explore Apothecary',
    spanClass: 'lg:col-span-5 min-h-[250px]'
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
    cta: 'Shop Living & Gifting',
    spanClass: 'lg:col-span-12 min-h-[260px]'
  }
];

export const FeaturedCollections: React.FC = () => {
  const { openCategoryPage } = useStore();

  const handleOpenWorld = (
    cat: CategoryId,
    sub: string | null = null,
    preset?: Parameters<typeof openCategoryPage>[2]
  ) => {
    openCategoryPage(cat, sub, preset);
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.55, ease: VYORA_EASE }}
        className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10"
      >
        <div>
          <div className="flex items-center gap-2 typo-eyebrow text-[#7A1438]">
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Signature Lookbooks</span>
            <span aria-hidden="true">·</span>
            <span>Multi-Category Worlds</span>
          </div>
          <h2 className="typo-h1 text-neutral-900 mt-1.5">
            <CinematicTextReveal text="Featured Marketplace Collections" stagger={0.05} />
          </h2>
        </div>

        <button
          type="button"
          onClick={() => handleOpenWorld('all')}
          className="vyora-gold-underline inline-flex items-center gap-1.5 pb-1 typo-btn-sm text-[#5B112B] hover:text-[#380811] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] rounded group cursor-pointer"
        >
          <span>Explore All Collections</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
        </button>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {WORLDS.map((world, idx) => (
          <motion.button
            key={world.id}
            type="button"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.55, delay: idx * 0.07, ease: VYORA_EASE }}
            onClick={() => handleOpenWorld(world.category)}
            className={`vyora-luxury-card group relative rounded-2xl overflow-hidden border border-[#E5D9CE] hover:border-[#D4AF37] shadow-sm cursor-pointer flex items-end text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${world.spanClass}`}
          >
            <CinematicMaskReveal
              direction={idx % 2 === 0 ? 'up' : 'left'}
              delay={idx * 0.06}
              duration={0.85}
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
                  className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                />
              </picture>
            </CinematicMaskReveal>
            <div className="absolute inset-0 bg-gradient-to-t from-[#1E040A]/92 via-[#1E040A]/45 to-transparent" />
            <div className="absolute inset-3 rounded-xl border border-[#D4AF37]/0 group-hover:border-[#D4AF37]/40 transition-colors duration-300 pointer-events-none" />

            <div className="relative z-10 p-6 sm:p-8 max-w-2xl space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                {world.eyebrow}
              </p>
              <h3 className="font-serif text-xl sm:text-2xl lg:text-3xl font-bold text-white leading-tight">
                {world.title}
              </h3>
              <p className="text-xs sm:text-sm text-rose-100/85 leading-relaxed line-clamp-2 max-w-xl">
                {world.description}
              </p>
              <div className="pt-2">
                <span className="inline-flex items-center gap-2 py-2 px-4 rounded-full bg-white/95 group-hover:bg-[#D4AF37] text-[#2A070F] text-xs font-semibold transition-colors shadow-xs">
                  <span>{world.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          </motion.button>
        ))}
      </div>

      {/* Seasonal & Festive Curations Bar */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            tag: 'Seasonal Wedding Edit',
            title: 'Shagun Boxes & Bridal Trousseau',
            desc: 'Curated brass hampers, Kanjivaram drapes, and velvet bridal juttis.',
            cta: 'Shop Gifting & Hampers',
            onClick: () => handleOpenWorld('gifting')
          },
          {
            tag: 'Everyday Heritage',
            title: 'Women’s Handloom & Chanderi',
            desc: 'Breathable weaves, Sanganer cotton kurtis, and signature zari co-ords.',
            cta: 'Browse Women’s Edit',
            onClick: () => handleOpenWorld('fashion', '__women__')
          },
          {
            tag: 'Festive Vault Privileges',
            title: '30%+ Off Guild Allocations',
            desc: 'Limited seasonal markdowns across certified handloom and artisan pieces.',
            cta: 'View Vault Markdowns',
            onClick: () => handleOpenWorld('all', null, { sortBy: 'discount-desc', collectionFilter: 'deals', minDiscount: 30 })
          }
        ].map((item, idx) => (
          <motion.button
            key={item.title}
            type="button"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.48, delay: idx * 0.07, ease: VYORA_EASE }}
            onClick={item.onClick}
            className="vyora-luxury-card text-left rounded-xl bg-white hover:bg-[#FAF3EC] border border-[#E5D9CE] hover:border-[#D4AF37] p-5 shadow-2xs flex flex-col justify-between gap-3 cursor-pointer group hover:-translate-y-0.5"
          >
            <div className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7A1438]">
                {item.tag}
              </span>
              <h3 className="font-serif text-lg font-bold text-neutral-900 group-hover:text-[#5B112B] transition-colors">
                {item.title}
              </h3>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {item.desc}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B112B]">
              <span>{item.cta}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37] transition-transform group-hover:translate-x-1" />
            </span>
          </motion.button>
        ))}
      </div>
    </section>
  );
};
