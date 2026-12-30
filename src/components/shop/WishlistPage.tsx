import React, { useMemo } from 'react';
import { Heart, Sparkles, ArrowRight } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../common/ProductCard';
import { ProductCarousel } from '../common/ProductCarousel';
import { getCuratedShowcaseTier } from '../../data/categories';
import {
  CinematicAmbientDivider,
  CinematicDepthReveal,
  CinematicLightTrail,
  CinematicMaskReveal,
  CinematicReveal,
  CinematicTextReveal
} from '../common/CinematicMotion';
import heroAcoustic from '../../assets/images/hero_acoustic_tech_1793696284624.jpg';
import heroAcousticWebp from '../../assets/images/hero_acoustic_tech_1793696284624.webp';

export const WishlistPage: React.FC = () => {
  const { wishlist, products, openCategoryPage } = useStore();

  const wishlistedProducts = useMemo(
    () => products.filter((p) => wishlist.includes(p.id)),
    [products, wishlist]
  );

  const vaultValue = useMemo(
    () => wishlistedProducts.reduce((sum, item) => sum + item.discountPrice, 0),
    [wishlistedProducts]
  );

  const suggestedEdit = useMemo(() => {
    return products
      .filter((p) => !wishlist.includes(p.id) && p.inStock)
      .sort(
        (a, b) =>
          getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category) ||
          b.rating - a.rating ||
          b.reviewCount - a.reviewCount
      )
      .slice(0, 12);
  }, [products, wishlist]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Distinct Compact Editorial Vault Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-[#E4D6C8] bg-gradient-to-br from-[#FFFDF9] via-[#FAF3EA] to-[#F3E7DA] grid grid-cols-1 md:grid-cols-12 items-center shadow-xs">
        <CinematicLightTrail className="absolute inset-x-0 top-0" delay={0.12} />
        <div className="md:col-span-8 p-6 sm:p-9 space-y-3">
          <CinematicReveal immediate>
            <p className="typo-eyebrow text-[#7A1438] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#B8922E]" />
              <span>Private Curated Vault</span>
            </p>
          </CinematicReveal>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#2D0A11] leading-tight">
            <CinematicTextReveal
              key={wishlistedProducts.length}
              text={`My Saved Curations (${wishlistedProducts.length})`}
              immediate
              stagger={0.04}
            />
          </h1>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#6A584E]">
            <span>
              {wishlistedProducts.length === 0
                ? 'Bookmark your favorite creations across any department to build your private shortlist.'
                : `${wishlistedProducts.length} saved ${wishlistedProducts.length === 1 ? 'treasure' : 'treasures'} awaiting your collection.`}
            </span>
            {wishlistedProducts.length > 0 && (
              <span className="font-mono tabular-nums font-bold text-[#4A0E17]">
                Vault Value: ₹{vaultValue.toLocaleString('en-IN')}
              </span>
            )}
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openCategoryPage('all', null)}
              className="vyora-gold-underline pb-0.5 text-xs font-semibold text-[#5B112B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Discover More Treasures</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="md:col-span-4 p-4 sm:p-5">
          <CinematicMaskReveal className="relative rounded-xl overflow-hidden aspect-[16/10] md:aspect-[4/3] border border-[#DCCBB8] shadow-xs">
            <picture className="block w-full h-full">
              <source srcSet={heroAcousticWebp} type="image/webp" />
              <img
                src={heroAcoustic}
                alt="Curated lifestyle vault"
                className="w-full h-full object-cover"
              />
            </picture>
            <div className="pointer-events-none absolute inset-2 rounded-lg border border-[#D4AF37]/30" />
          </CinematicMaskReveal>
        </div>
      </section>

      {/* Grid or Empty State */}
      {wishlistedProducts.length === 0 ? (
        <CinematicReveal immediate>
          <div className="bg-white p-10 sm:p-14 rounded-2xl border border-[#EBE4DD] text-center space-y-4 max-w-lg mx-auto shadow-2xs">
            <div className="w-16 h-16 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center mx-auto">
              <Heart className="w-8 h-8" />
            </div>
            <h2 className="typo-h3 text-neutral-900">Your vault is currently empty</h2>
            <p className="typo-caption text-neutral-500 leading-relaxed">
              Save handcrafted sarees, polki jewels, acoustic pieces, and brass accents to revisit anytime.
            </p>
            <button
              type="button"
              onClick={() => openCategoryPage('all', null)}
              className="vyora-btn-press py-2.5 px-6 typo-btn-sm text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-full cursor-pointer"
            >
              Explore Masterpiece Catalog
            </button>
          </div>
        </CinematicReveal>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {wishlistedProducts.map((prod, idx) => (
            <CinematicDepthReveal
              key={prod.id}
              tiltAxis="y"
              direction={idx % 2 === 0 ? 'left' : 'right'}
              delay={Math.min(idx % 4, 3) * 0.05}
              duration={0.56}
              immediate
            >
              <ProductCard product={prod} />
            </CinematicDepthReveal>
          ))}
        </div>
      )}

      {/* Complete Your Edit Real Product Carousel */}
      {suggestedEdit.length > 0 && (
        <CinematicReveal className="space-y-6">
          <CinematicAmbientDivider />
          <ProductCarousel
            eyebrow="Curated For You"
            title="Complete Your Private Edit"
            subtitle="Explore celebrated creations handpicked across our luxury departments."
            products={suggestedEdit}
            onViewAll={() => openCategoryPage('all', null, { sortBy: 'rating-desc' })}
            viewAllLabel="Browse All Creations"
            bgVariant="ivory"
          />
        </CinematicReveal>
      )}
    </div>
  );
};

