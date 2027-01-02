import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Tag, Sparkles, Copy, Check, ArrowDown } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductCarousel } from '../common/ProductCarousel';
import { ProductImage } from '../common/ProductImage';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicAmbientDivider,
  CinematicChapterParallax,
  CinematicKenBurnsFrame,
  CinematicParallaxSplit,
  CinematicReveal,
  CinematicScrollAperture,
  CinematicStagger,
  CinematicStaggerItem,
  CinematicTextReveal,
  CinematicTiltSurface
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';
import {
  CinematicVideoBackground,
  VYORA_VIDEO_ASSETS
} from '../common/CinematicVideoBackground';
import heroPolkiJewels from '../../assets/images/hero_polki_jewels_1793694605573.jpg';
import heroPolkiJewelsWebp from '../../assets/images/hero_polki_jewels_1793694605573.webp';
import heroRoyalCouture from '../../assets/images/hero_royal_couture_1793694603599.jpg';
import heroRoyalCoutureWebp from '../../assets/images/hero_royal_couture_1793694603599.webp';
import heroBrassLiving from '../../assets/images/hero_brass_living_1793694607275.jpg';
import heroBrassLivingWebp from '../../assets/images/hero_brass_living_1793694607275.webp';

export const OffersPage: React.FC = () => {
  const { coupons, categories, products, applyCoupon, addToast, openCategoryPage, openProductDetail } = useStore();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const markCopied = (code: string) => {
    setCopiedCode(code);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedCode(null);
      copyTimerRef.current = null;
    }, 1600);
  };

  const categoryLabelMap = new Map(categories.map((cat) => [cat.id, cat.label || cat.id]));

  const highPrivilegeDeals = useMemo(() => {
    return products
      .filter((p) => p.isActive !== false && (p.discountPercent >= 25 || p.isFlashSale))
      .sort((a, b) => b.discountPercent - a.discountPercent || b.rating - a.rating)
      .slice(0, 12);
  }, [products]);

  const under2kFinds = useMemo(() => {
    return products
      .filter((p) => p.isActive !== false && p.discountPrice < 2000 && p.inStock)
      .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
      .slice(0, 12);
  }, [products]);

  const handleApplyAndCopy = async (code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    await applyCoupon(code);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6">
      {/* 1. Distinct Deep Garnet Campaign Diptych Hero */}
      <section className="relative rounded-2xl overflow-hidden vyora-bg-wine text-white border border-[#D4AF37]/35 shadow-xl">
        <CinematicAtmosphere preset="fashion" variant="wine" intensity="dramatic" />
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <CinematicChapterParallax offsetY={20} className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-center space-y-3">
            <CinematicCounterTrackHeading
              shiftX={8}
              shiftY={6}
              className="space-y-3.5"
              eyebrow={
                <CinematicReveal immediate>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Curated Privileges &amp; Seasonal Vault</span>
                  </div>
                </CinematicReveal>
              }
              heading={
                <h1 className="font-serif text-3xl sm:text-4xl font-bold text-white leading-[1.1]">
                  <CinematicTextReveal text="Festive Privileges & Promo Vouchers" immediate stagger={0.04} />
                </h1>
              }
              subtitle={
                <CinematicMaskLine immediate delay={0.14} direction="up">
                  <p className="text-xs sm:text-sm text-rose-100/85 leading-relaxed max-w-xl font-light">
                    Apply curated atelier codes at bag review or checkout, paired with bank privileges and real collector markdowns across our departments.
                  </p>
                </CinematicMaskLine>
              }
            />
            <CinematicReveal immediate delay={0.2}>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="#active-vouchers"
                  className="inline-flex items-center gap-2 py-2.5 px-6 rounded-full bg-[#FAF7F5] hover:bg-[#D4AF37] text-[#2A070F] text-xs font-semibold transition-colors shadow-sm"
                >
                  <span>View Active Codes (<AnimatedNumber value={coupons.length} mode="live" />)</span>
                  <ArrowDown className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => openCategoryPage('all', null, { minDiscount: 20, sortBy: 'discount-desc' })}
                  className="py-2.5 px-6 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Shop 20%+ Off
                </button>
              </div>
            </CinematicReveal>
          </CinematicChapterParallax>

          {/* Right Paired Editorial Diptych */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-1 bg-[#1A0307] p-1 h-[175px] sm:h-[210px] lg:h-[235px] lg:self-center lg:rounded-l-xl lg:my-4 lg:mr-4 lg:rounded-xl overflow-hidden">
            <div className="relative h-full overflow-hidden rounded-l-lg">
              <div className="absolute inset-0">
                <CinematicScrollAperture direction="left" zoomFrom={1.04} shiftY={8} shiftX={0} className="w-full h-full">
                  <CinematicKenBurnsFrame direction="drift-up" duration={14} maxScale={1.06} className="relative w-full h-full">
                    <picture className="block w-full h-full">
                      <source srcSet={heroPolkiJewelsWebp} type="image/webp" />
                      <img
                        src={heroPolkiJewels}
                        alt="Festive polki jewellery privileges"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                      />
                    </picture>
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1A0307]/60 to-transparent" />
                  </CinematicKenBurnsFrame>
                </CinematicScrollAperture>
              </div>
            </div>
            <div className="relative h-full overflow-hidden rounded-r-lg">
              <div className="absolute inset-0">
                <CinematicScrollAperture direction="right" zoomFrom={1.04} shiftY={8} shiftX={0} className="w-full h-full">
                  <CinematicKenBurnsFrame direction="pan-left" duration={17} maxScale={1.06} className="relative w-full h-full">
                    <picture className="block w-full h-full">
                      <source srcSet={heroRoyalCoutureWebp} type="image/webp" />
                      <img
                        src={heroRoyalCouture}
                        alt="Royal couture festive edit"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-[78%_10%]"
                      />
                    </picture>
                    <CinematicVideoBackground
                      src={VYORA_VIDEO_ASSETS.maisonSilk.editorial}
                      poster={heroRoyalCoutureWebp}
                      lazy={false}
                      preload="metadata"
                      objectPositionClass="object-center"
                      opacityClass="opacity-92"
                      exclusiveGroup="editorial-flow"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1A0307]/60 to-transparent" />
                  </CinematicKenBurnsFrame>
                </CinematicScrollAperture>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Active Coupons Grid */}
      <section id="active-vouchers" className="relative overflow-hidden rounded-3xl vyora-bg-cream border border-[#E6D6C4] p-5 sm:p-6 scroll-mt-32 space-y-4">
        <CinematicAtmosphere preset="grid-minimal" variant="champagne" />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="typo-eyebrow text-[#7A1438]">Redeemable Folio</p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11]">
              Active Privilege Vouchers
            </h2>
          </div>
        </div>

        {coupons.length === 0 ? (
          <div className="rounded-2xl border border-[#DFD2C6] bg-gradient-to-br from-[#FFFDFB] to-[#F6EDE3] p-8 sm:p-10 text-center space-y-4">
            <div className="space-y-1.5">
              <p className="font-serif text-lg font-semibold text-neutral-800">
                No active promotional codes right now
              </p>
              <p className="text-xs text-neutral-500">
                Explore seasonal collector markdowns below while we prepare upcoming voucher privileges.
              </p>
            </div>
            {highPrivilegeDeals.length > 0 && (
              <div className="flex items-center justify-center gap-2.5 pt-1">
                {highPrivilegeDeals.slice(0, 3).map((deal) => (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() => openProductDetail(deal.id)}
                    aria-label={`View ${deal.name}`}
                    title={deal.name}
                    className="group w-14 h-14 rounded-lg overflow-hidden border border-[#E2D4C6] hover:border-[#D4AF37] bg-[#FCFBF9] transition-colors cursor-pointer"
                  >
                    <ProductImage
                      src={deal.images?.[0]}
                      alt={deal.name}
                      category={deal.category}
                      compact
                      className="w-full h-full object-contain object-center p-0.5 bg-[#FCFBF9] transition-transform duration-500 group-hover:scale-105"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <CinematicStagger className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {coupons.map((coupon, cIdx) => {
              const categoryNames = (coupon.applicableCategories || [])
                .map((catId) => categoryLabelMap.get(catId) || catId);
              const remainingUses =
                coupon.usageLimit !== null && coupon.usageLimit !== undefined
                  ? Math.max(0, coupon.usageLimit - (coupon.usedCount ?? 0))
                  : null;

              return (
                <CinematicStaggerItem key={coupon.code} direction={cIdx % 2 === 0 ? 'left' : 'right'}>
                  <CinematicTiltSurface maxTilt={2.5} liftY={3} className="h-full rounded-2xl">
                  <div className="group h-full p-4 sm:p-5 rounded-2xl border border-[#D9C3AE] border-l-4 border-l-[#7A1438] bg-gradient-to-br from-[#FFFDFB] via-[#FAF5EF] to-[#F4E9DF] shadow-2xs hover:shadow-md relative overflow-hidden flex flex-col justify-between transition-[box-shadow,border-color]">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#C9A24B] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-out"
                    />
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="font-mono text-base font-bold text-[#7A1438] bg-rose-50 px-3 py-1 rounded-md border border-rose-200">
                          {coupon.code}
                        </span>
                        <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded font-mono tabular-nums">
                          {coupon.discountType === 'percentage'
                            ? `${coupon.discountValue ?? 0}% OFF`
                            : `₹${(coupon.discountValue ?? 0).toLocaleString('en-IN')} OFF`}
                        </span>
                      </div>
                      <h3 className="font-serif text-base font-bold text-neutral-900">
                        {coupon.description}
                      </h3>
                      <p className="text-xs text-neutral-500 mt-2 font-mono tabular-nums">
                        Valid on minimum order of ₹{(coupon.minOrderValue ?? 0).toLocaleString('en-IN')}
                        {coupon.maxDiscount ? ` · Max savings ₹${coupon.maxDiscount.toLocaleString('en-IN')}` : ''}
                      </p>
                      {(categoryNames.length > 0 || coupon.expiresAt || remainingUses !== null) && (
                        <p className="text-[11px] text-[#7A6A62] mt-1.5">
                          {[
                            categoryNames.length > 0 ? `Applies to: ${categoryNames.join(', ')}` : '',
                            coupon.expiresAt
                              ? `Valid until ${new Date(coupon.expiresAt).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric'
                                })}`
                              : '',
                            remainingUses !== null ? `${remainingUses} redemptions left` : ''
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="pt-3.5 mt-3 border-t border-[#F3ECE7] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleApplyAndCopy(coupon.code)}
                        className="vyora-btn-press py-2 px-4 text-xs font-semibold text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors flex items-center gap-1.5 shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>Apply to Bag</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (navigator.clipboard) {
                            navigator.clipboard.writeText(coupon.code).catch(() => {});
                          }
                          markCopied(coupon.code);
                          addToast(`Copied ${coupon.code} to clipboard!`);
                        }}
                        className={`text-xs font-medium flex items-center gap-1 rounded px-1.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                          copiedCode === coupon.code
                            ? 'text-emerald-700 font-semibold'
                            : 'text-neutral-600 hover:text-black'
                        }`}
                      >
                        {copiedCode === coupon.code ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Code</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  </CinematicTiltSurface>
                </CinematicStaggerItem>
              );
            })}
          </CinematicStagger>
        )}
      </section>

      {/* 3. Split-Screen Banking & Partner Privileges */}
      <section className="rounded-3xl border border-[#E5D7C9] bg-gradient-to-br from-[#FFFDF9] to-[#F5ECE2] p-5 sm:p-6 overflow-x-clip">
        <CinematicParallaxSplit
          mediaOffset={24}
          contentOffset={-16}
          media={
            <CinematicScrollAperture
              direction="left"
              zoomFrom={1.12}
              shiftY={18}
              className="rounded-2xl aspect-[4/3] bg-[#2D0A11] border border-[#DFD1C2] shadow-md"
            >
              <CinematicKenBurnsFrame direction="drift-up" duration={18} maxScale={1.05} className="w-full h-full">
                <picture className="block w-full h-full">
                  <source srcSet={heroBrassLivingWebp} type="image/webp" />
                  <img
                    src={heroBrassLiving}
                    alt="Curated Indian home living and gifting sanctuary"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center"
                  />
                </picture>
              </CinematicKenBurnsFrame>
              <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#C9A24B]/35" />
            </CinematicScrollAperture>
          }
          content={
            <div className="space-y-5">
              <CinematicCounterTrackHeading
                shiftX={6}
                shiftY={4}
                className="space-y-1.5"
                eyebrow={<p className="typo-eyebrow text-[#7A1438]">Seamless Privileges</p>}
                heading={
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11]">
                    Bank &amp; Payment Privileges
                  </h3>
                }
                subtitle={
                  <CinematicMaskLine delay={0.08} direction="up">
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed max-w-md">
                      Pair active voucher codes with eligible bank cards or zero-cost doorstep Cash on Delivery across India.
                    </p>
                  </CinematicMaskLine>
                }
              />
              <div className="space-y-3 text-xs">
                <div className="p-4 bg-[#FFFDFB] rounded-xl border border-[#E2D3C4] border-l-2 border-l-[#C9A24B] shadow-2xs space-y-1">
                  <p className="font-serif text-sm font-bold text-[#2D0A11]">HDFC Bank Credit Cards</p>
                  <p className="text-neutral-600 leading-relaxed">10% Instant Discount up to ₹1,500 on EMI transactions above ₹7,500.</p>
                </div>
                <div className="p-4 bg-[#FFFDFB] rounded-xl border border-[#E2D3C4] border-l-2 border-l-[#7A1438] shadow-2xs space-y-1">
                  <p className="font-serif text-sm font-bold text-[#2D0A11]">ICICI Bank RuPay Cards</p>
                  <p className="text-neutral-600 leading-relaxed">Flat ₹750 cashback on orders above ₹4,000 using UPI on RuPay credit.</p>
                </div>
                <div className="p-4 bg-[#FFFDFB] rounded-xl border border-[#E2D3C4] border-l-2 border-l-[#C9A24B] shadow-2xs space-y-1">
                  <p className="font-serif text-sm font-bold text-[#2D0A11]">Zero-Cost Doorstep COD</p>
                  <p className="text-neutral-600 leading-relaxed">Free Cash on Delivery on all orders above ₹999 with zero processing fee.</p>
                </div>
              </div>
            </div>
          }
        />
      </section>

      {/* 4. Real Shoppable Privilege Deal Carousels */}
      {highPrivilegeDeals.length > 0 && (
        <CinematicReveal className="space-y-6">
          <CinematicAmbientDivider />
          <ProductCarousel
            eyebrow="25%+ Collector Privileges"
            title="Vault Markdowns Worth Discovering"
            subtitle="Authenticated creations currently offered at elevated seasonal savings."
            products={highPrivilegeDeals}
            onViewAll={() => openCategoryPage('all', null, { minDiscount: 25, sortBy: 'discount-desc' })}
            viewAllLabel="View All Markdowns"
            bgVariant="card"
          />
        </CinematicReveal>
      )}

      {under2kFinds.length > 0 && (
        <CinematicReveal className="space-y-6">
          <CinematicAmbientDivider />
          <ProductCarousel
            eyebrow="Accessible Luxury"
            title="Artisanal Finds Under ₹2,000"
            subtitle="Thoughtful gifts, home accents, and daily rituals from our Pune curation desk."
            products={under2kFinds}
            onViewAll={() => openCategoryPage('all', null, { priceRange: 'under2k', sortBy: 'rating-desc' })}
            viewAllLabel="Explore Under ₹2,000"
            bgVariant="ivory"
          />
        </CinematicReveal>
      )}
    </div>
  );
};

