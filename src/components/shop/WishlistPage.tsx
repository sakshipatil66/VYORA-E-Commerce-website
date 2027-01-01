import React, { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Heart, Sparkles, ArrowRight } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../common/ProductCard';
import { ProductCarousel } from '../common/ProductCarousel';
import { ProductImage } from '../common/ProductImage';
import { getCuratedShowcaseTier } from '../../data/categories';
import {
  CinematicAmbientDivider,
  CinematicChapterParallax,
  CinematicLightTrail,
  CinematicReveal,
  CinematicScrollAperture,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';

export const WishlistPage: React.FC = () => {
  const { wishlist, products, openCategoryPage, openProductDetail } = useStore();
  const prefersReducedMotion = useReducedMotion();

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
      .filter((p) => p.isActive !== false && !wishlist.includes(p.id) && p.inStock)
      .sort(
        (a, b) =>
          getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category) ||
          b.rating - a.rating ||
          b.reviewCount - a.reviewCount
      )
      .slice(0, 12);
  }, [products, wishlist]);

  const mosaicProducts = useMemo(() => {
    const chosen = [...wishlistedProducts];
    const seen = new Set(chosen.map((item) => item.id));
    for (const candidate of suggestedEdit) {
      if (chosen.length >= 4) break;
      if (candidate.isActive !== false && !seen.has(candidate.id) && candidate.images?.[0]) {
        chosen.push(candidate);
        seen.add(candidate.id);
      }
    }
    return chosen.slice(0, 4);
  }, [wishlistedProducts, suggestedEdit]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
      {/* Distinct Compact Editorial Vault Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-[#E4D6C8] bg-gradient-to-br from-[#FFFDF9] via-[#FAF3EA] to-[#F3E7DA] grid grid-cols-1 md:grid-cols-12 items-center shadow-xs">
        <CinematicLightTrail className="absolute inset-x-0 top-0" delay={0.12} />
        <CinematicChapterParallax offsetY={18} className="md:col-span-8 p-5 sm:p-6 space-y-2.5">
          <CinematicCounterTrackHeading
            shiftX={7}
            shiftY={5}
            className="space-y-2.5"
            eyebrow={
              <CinematicReveal immediate>
                <p className="typo-eyebrow text-[#7A1438] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#B8922E]" />
                  <span>Private Curated Vault</span>
                </p>
              </CinematicReveal>
            }
            heading={
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11] leading-tight">
                <CinematicTextReveal
                  key={wishlistedProducts.length}
                  text={`My Saved Curations (${wishlistedProducts.length})`}
                  immediate
                  stagger={0.04}
                />
              </h1>
            }
            subtitle={
              <CinematicMaskLine immediate delay={0.12} direction="up">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#6A584E]">
                  <span>
                    {wishlistedProducts.length === 0
                      ? 'Bookmark your favorite creations across any department to build your private shortlist.'
                      : `${wishlistedProducts.length} saved ${wishlistedProducts.length === 1 ? 'treasure' : 'treasures'} awaiting your collection.`}
                  </span>
                  {wishlistedProducts.length > 0 && (
                    <motion.span
                      key={vaultValue}
                      initial={prefersReducedMotion ? false : { opacity: 0.4, y: -2 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: VYORA_EASE }}
                      className="font-mono tabular-nums font-bold text-[#4A0E17] inline-block"
                    >
                      Vault Value: ₹{vaultValue.toLocaleString('en-IN')}
                    </motion.span>
                  )}
                </div>
              </CinematicMaskLine>
            }
          />
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {wishlistedProducts.length === 0
              ? 'Your wishlist is empty.'
              : `${wishlistedProducts.length} ${wishlistedProducts.length === 1 ? 'item' : 'items'} saved in your wishlist.`}
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openCategoryPage('all', null)}
              className="vyora-gold-underline pb-0.5 text-xs font-semibold text-[#5B112B] inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] rounded cursor-pointer"
            >
              <span>Discover More Treasures</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </CinematicChapterParallax>

        <div className="md:col-span-4 p-4 sm:p-5">
          <CinematicScrollAperture direction="center" zoomFrom={1.18} shiftY={26} shiftX={14} className="rounded-xl border border-[#DCCBB8] bg-[#FFFDFB] p-1.5 shadow-xs">
            <div className="grid grid-cols-2 gap-1.5">
              {mosaicProducts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openProductDetail(item.id)}
                  className="group relative aspect-square rounded-lg overflow-hidden bg-[#F5EDE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                  aria-label={`View ${item.name}`}
                >
                  <ProductImage
                    src={item.images?.[0]}
                    alt={item.name}
                    category={item.category}
                    className={`w-full h-full ${
                      item.category === 'fashion'
                        ? 'object-cover object-top'
                        : 'object-contain object-center p-1.5 bg-[#FCFBF9]'
                    } transition-transform duration-500 group-hover:scale-105`}
                  />
                </button>
              ))}
            </div>
            <div className="pointer-events-none absolute inset-1.5 rounded-lg border border-[#D4AF37]/25" />
          </CinematicScrollAperture>
        </div>
      </section>

      {/* Grid or Empty State */}
      {wishlistedProducts.length === 0 ? (
        <CinematicReveal immediate>
          <div className="bg-[#FFFDFB] p-6 sm:p-8 rounded-2xl border border-[#E5D9CE] text-center space-y-4 max-w-xl mx-auto shadow-2xs">
            <div className="w-14 h-14 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center mx-auto border border-[#E5D7C9]">
              <Heart className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="typo-h3 text-neutral-900">Your vault is currently empty</h2>
              <p className="typo-caption text-neutral-500 leading-relaxed max-w-md mx-auto">
                Save handcrafted sarees, polki jewels, acoustic pieces, and brass accents to revisit anytime.
              </p>
            </div>
            {suggestedEdit.length > 0 && (
              <div className="flex items-center justify-center gap-2.5 pt-1">
                {suggestedEdit.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openProductDetail(item.id)}
                    className="group w-14 h-14 rounded-lg overflow-hidden border border-[#E5D7C9] bg-[#F5EDE4] hover:border-[#D4AF37] transition-colors cursor-pointer"
                    title={item.name}
                  >
                    <ProductImage
                      src={item.images?.[0]}
                      alt={item.name}
                      category={item.category}
                      className={`w-full h-full ${
                        item.category === 'fashion'
                          ? 'object-cover object-top'
                          : 'object-contain object-center p-1 bg-[#FCFBF9]'
                      } transition-transform duration-500 group-hover:scale-105`}
                    />
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => openCategoryPage('all', null)}
              className="vyora-btn-press py-2.5 px-6 typo-btn-sm text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
            >
              Explore Masterpiece Catalog
            </button>
          </div>
        </CinematicReveal>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          <AnimatePresence mode="popLayout" initial={false}>
            {wishlistedProducts.map((prod, idx) => (
              <motion.div
                key={prod.id}
                layout={!prefersReducedMotion}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.94, y: 10, transition: { duration: 0.24, ease: VYORA_EASE } }
                }
                className="h-full"
              >
                <CinematicReveal
                  variant="fade-up"
                  delay={Math.min(idx % 5, 4) * 0.035}
                  duration={0.38}
                  immediate
                  className="h-full"
                >
                  <ProductCard product={prod} compact />
                </CinematicReveal>
              </motion.div>
            ))}
          </AnimatePresence>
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
            density="dense"
          />
        </CinematicReveal>
      )}
    </div>
  );
};

