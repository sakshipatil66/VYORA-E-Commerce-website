import React from 'react';
import { ArrowRight, Award, MapPin, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { pageToPath, useStore } from '../../context/StoreContext';
import { ProductImage } from '../common/ProductImage';
import {
  CinematicChapterParallax,
  CinematicDepthReveal,
  CinematicDollyFrame,
  CinematicKenBurnsFrame,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine,
  CinematicScrollTrackText
} from '../common/CinematicTypography';
import aboutArtisanHands from '../../assets/images/about_artisan_hands_1793694632158.jpg';
import aboutArtisanHandsWebp from '../../assets/images/about_artisan_hands_1793694632158.webp';

const CRAFT_CLUSTERS = [
  { region: 'Varanasi, Uttar Pradesh', craft: 'Katan silk brocades & antique kadhua zari', category: 'fashion' },
  { region: 'Jaipur, Rajasthan', craft: 'Uncut Polki jewellery & Sanganer block prints', category: 'jewellery' },
  { region: 'Moradabad, Uttar Pradesh', craft: 'Hand-hammered solid peetal homeware & urlis', category: 'home' },
  { region: 'Kannauj, Uttar Pradesh', craft: 'Copper-distilled Damask rose & aged oudh attars', category: 'beauty' },
  { region: 'Chanderi, Madhya Pradesh', craft: 'Gossamer silk-cotton weaves & festive kurtas', category: 'fashion' },
  { region: 'Jodhpur, Rajasthan', craft: 'Vegetable-tanned leather duffles & mojaris', category: 'footwear' }
];

const ASSURANCE_LINKS = [
  {
    icon: Award,
    title: 'Certified Authenticity',
    desc: 'Silk Mark India, BIS 925 silver hallmarking, and Ayush GMP verification across partner guilds.',
    label: 'Read Our Story',
    page: 'about'
  },
  {
    icon: Truck,
    title: 'Insured Express Shipping',
    desc: 'Dispatched from Pune, Maharashtra, India with complimentary insured shipping on orders ₹999+.',
    label: 'Shipping Policy',
    page: 'shipping'
  },
  {
    icon: RotateCcw,
    title: '7-Day Reverse Pickup',
    desc: 'Effortless doorstep pickup and swift refunds for eligible unused creations with tags intact.',
    label: 'Returns Policy',
    page: 'returns'
  },
  {
    icon: ShieldCheck,
    title: 'Authenticity & Buyer Guide',
    desc: 'Transparent answers on care instructions, sizing consultations, payments, and delivery windows.',
    label: 'Visit FAQ',
    page: 'faq'
  }
];

export const AtelierPromiseSection: React.FC = () => {
  const { setActivePage, openCategoryPage, products } = useStore();

  const go = (page: string) => {
    setActivePage(page);
    if (typeof window !== 'undefined') {
      const targetUrl = pageToPath(page);
      const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
      if (currentPath !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const usedClusterProductIds = new Set<string>();

  return (
    <section
      id="craft-clusters-section"
      className="scroll-mt-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5"
    >
      {/* Top Editorial Split: Regional Craft Clusters + Parallax Image */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
        <CinematicReveal variant="slide-left" className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#E5D9CE] min-h-[220px] sm:min-h-[270px] bg-[#22050B] shadow-md">
          <CinematicDollyFrame mode="push-settle" panX={18} panY={20} tiltDeg={2.4} className="w-full h-full">
            <CinematicKenBurnsFrame direction="pan-right" duration={17} className="w-full h-full">
              <picture className="block w-full h-full">
                <source srcSet={aboutArtisanHandsWebp} type="image/webp" />
                <img
                  src={aboutArtisanHands}
                  alt="Master Indian artisan hands detailing handcrafted work"
                  width={1376}
                  height={768}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </picture>
            </CinematicKenBurnsFrame>
          </CinematicDollyFrame>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1E040A]/88 via-[#1E040A]/25 to-transparent" />
          <CinematicScrollTrackText offsetX={8} offsetY={6} className="absolute bottom-5 left-5 right-5 text-white space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
              Direct from Indian Ateliers
            </p>
            <p className="font-serif text-lg sm:text-xl font-bold leading-snug">
              Six Iconic Craft Capitals, One Curated Marketplace
            </p>
          </CinematicScrollTrackText>
        </CinematicReveal>

        <CinematicReveal variant="fade-up" className="lg:col-span-7 flex flex-col justify-between gap-5">
          <CinematicChapterParallax offsetY={18}>
            <CinematicCounterTrackHeading
              shiftX={8}
              shiftY={5}
              className="space-y-1.5"
              eyebrow={
                <p className="typo-eyebrow text-[#7A1438]">
                  Provenance &amp; Heritage Map
                </p>
              }
              heading={
                <h2 className="typo-h1 text-neutral-900">
                  <CinematicTextReveal text="Where Every VYORA Creation Begins" stagger={0.045} />
                </h2>
              }
              subtitle={
                <CinematicMaskLine delay={0.12} direction="up">
                  <p className="typo-body-sm text-neutral-600 max-w-2xl">
                    Explore authentic regional craft lineages behind our sarees, jewellery, brassware, fragrances, and handcrafted leather companions.
                  </p>
                </CinematicMaskLine>
              }
            />
          </CinematicChapterParallax>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CRAFT_CLUSTERS.map((cluster, idx) => {
              const matchedProduct =
                products.find(
                  (p) =>
                    p.isActive !== false &&
                    p.category === cluster.category &&
                    !usedClusterProductIds.has(p.id) &&
                    p.images?.[0]
                ) ||
                products.find(
                  (p) =>
                    p.isActive !== false &&
                    !usedClusterProductIds.has(p.id) &&
                    p.images?.[0]
                );
              if (matchedProduct) {
                usedClusterProductIds.add(matchedProduct.id);
              }
              return (
                <CinematicReveal
                  key={cluster.region}
                  variant={idx % 2 === 0 ? 'slide-left' : 'slide-right'}
                  delay={(idx % 6) * 0.05}
                  duration={0.48}
                >
                  <button
                    type="button"
                    onClick={() => openCategoryPage(cluster.category, null)}
                    className="group vyora-luxury-card w-full h-full text-left p-3.5 rounded-xl bg-[#FFFDFB] border border-[#E6D9CC] hover:border-[#D4AF37]/80 transition-colors flex items-center gap-3 cursor-pointer"
                  >
                    {matchedProduct ? (
                      <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#E5D7C9] bg-[#FCFBF9] shrink-0">
                        <ProductImage
                          src={matchedProduct.images[0]}
                          alt={`${cluster.region} - ${matchedProduct.name}`}
                          category={matchedProduct.category}
                          compact
                          className="w-full h-full object-contain object-center p-0.5 bg-[#FCFBF9] transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xs sm:text-sm font-semibold text-neutral-900 group-hover:text-[#5B112B] transition-colors inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#B8922E] shrink-0" />
                        <span className="truncate">{cluster.region}</span>
                      </h3>
                      <p className="text-[11px] sm:text-xs text-neutral-600 mt-0.5 leading-snug line-clamp-2">
                        {cluster.craft}
                      </p>
                    </div>
                  </button>
                </CinematicReveal>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => go('about')}
              className="vyora-btn-press inline-flex items-center gap-2 py-2.5 px-5 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white typo-btn-sm cursor-pointer"
            >
              <span>Discover Our Maker Story</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
            </button>
            <button
              type="button"
              onClick={() => openCategoryPage('all', null)}
              className="vyora-btn-press inline-flex items-center gap-1.5 py-2.5 px-5 rounded-full bg-white hover:bg-[#FAF2EB] text-[#4A0E17] border border-[#D8C7B8] typo-btn-sm cursor-pointer"
            >
              <span>Shop All Creations</span>
            </button>
          </div>
        </CinematicReveal>
      </div>

      <CinematicLightTrail />

      {/* Bottom 4 Assurance Cards with Direct Policy Links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ASSURANCE_LINKS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <CinematicDepthReveal key={item.title} tiltAxis="x" delay={idx * 0.065} className="h-full">
              <button
                type="button"
                onClick={() => go(item.page)}
                className="group w-full h-full text-left p-5 rounded-2xl bg-[#FAF5EF] hover:bg-white border border-[#E5D7C9] hover:border-[#D4AF37] shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#4A0E17] text-[#D4AF37] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-serif text-base font-bold text-neutral-900 group-hover:text-[#5B112B] transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#7A1438]">
                  <span>{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </button>
            </CinematicDepthReveal>
          );
        })}
      </div>
    </section>
  );
};
