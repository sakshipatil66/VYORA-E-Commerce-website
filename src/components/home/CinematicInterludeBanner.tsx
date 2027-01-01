import React from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Product } from '../../types';
import { ProductImage } from '../common/ProductImage';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';
import {
  CinematicChapterParallax,
  CinematicCurtainFrame,
  CinematicDollyFrame,
  CinematicKenBurnsFrame,
  CinematicLightTrail,
  CinematicReveal,
  CinematicSplitImageReveal,
  CinematicTextReveal
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicLetterReveal,
  CinematicMaskLine
} from '../common/CinematicTypography';
import { CinematicVideoBackground } from '../common/CinematicVideoBackground';

export type InterludeVariant = 'burgundy' | 'plum' | 'ivory' | 'champagne';
export type InterludeLayout =
  | 'split'
  | 'editorial'
  | 'spotlight'
  | 'widescreen'
  | 'triptych'
  | 'showcase';

interface CinematicInterludeBannerProps {
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  onCta: () => void;
  image: string;
  webp?: string;
  imageAlt: string;
  videoSrc?: string;
  mobileVideoSrc?: string;
  videoPoster?: string;
  videoObjectPositionClass?: string;
  exclusiveGroup?: string;
  variant?: InterludeVariant;
  layout?: InterludeLayout;
  reverse?: boolean;
  products?: Product[];
  onProductClick?: (productId: string) => void;
}

const VARIANT_CLASSES: Record<
  InterludeVariant,
  {
    container: string;
    eyebrow: string;
    title: string;
    body: string;
    btn: string;
    atmosphere: 'wine' | 'plum' | 'champagne' | 'ivory';
    thumbCard: string;
    thumbName: string;
    thumbPrice: string;
    isDark: boolean;
  }
> = {
  burgundy: {
    container: 'vyora-bg-wine text-white border-[#D4AF37]/35',
    eyebrow: 'text-[#F3D77D]',
    title: 'text-white',
    body: 'text-rose-100/84',
    btn: 'bg-[#FAF7F5] hover:bg-[#D4AF37] text-[#22050B]',
    atmosphere: 'wine',
    thumbCard: 'bg-white/10 border-white/18 hover:border-[#D4AF37]/70 hover:bg-white/16',
    thumbName: 'text-white',
    thumbPrice: 'text-[#F3D77D]',
    isDark: true
  },
  plum: {
    container: 'vyora-bg-plum text-white border-[#D4AF37]/32',
    eyebrow: 'text-[#E8C96A]',
    title: 'text-white',
    body: 'text-rose-100/82',
    btn: 'bg-[#D4AF37] hover:bg-[#FAF7F5] text-[#1E0714]',
    atmosphere: 'plum',
    thumbCard: 'bg-white/10 border-white/18 hover:border-[#D4AF37]/70 hover:bg-white/16',
    thumbName: 'text-white',
    thumbPrice: 'text-[#E8C96A]',
    isDark: true
  },
  ivory: {
    container: 'vyora-bg-cream text-[#1C1917] border-[#DFCFC0]',
    eyebrow: 'text-[#7A1438]',
    title: 'text-[#2D0A11]',
    body: 'text-[#5C4E46]',
    btn: 'bg-[#4A0E17] hover:bg-[#7A1438] text-[#FAF7F5]',
    atmosphere: 'ivory',
    thumbCard: 'bg-[#FFFDFB] border-[#E5D9CE] hover:border-[#D4AF37]',
    thumbName: 'text-[#1C1917]',
    thumbPrice: 'text-[#7A1438]',
    isDark: false
  },
  champagne: {
    container: 'vyora-bg-silk text-[#1C1917] border-[#D9C3A8]',
    eyebrow: 'text-[#7A1438]',
    title: 'text-[#2D0A11]',
    body: 'text-[#5A4B42]',
    btn: 'bg-[#4A0E17] hover:bg-[#2E0710] text-[#FAF7F5]',
    atmosphere: 'champagne',
    thumbCard: 'bg-white/92 border-[#E2D2C0] hover:border-[#7A1438]/55',
    thumbName: 'text-[#1C1917]',
    thumbPrice: 'text-[#4A0E17]',
    isDark: false
  }
};

export const CinematicInterludeBanner: React.FC<CinematicInterludeBannerProps> = ({
  eyebrow,
  title,
  description,
  ctaLabel,
  onCta,
  image,
  webp,
  imageAlt,
  videoSrc,
  mobileVideoSrc,
  videoPoster,
  videoObjectPositionClass = 'object-center',
  exclusiveGroup = 'editorial-flow',
  variant = 'burgundy',
  layout = 'split',
  reverse = false,
  products = [],
  onProductClick
}) => {
  const styles = VARIANT_CLASSES[variant];
  const validProducts = products.filter((p) => p.isActive !== false && p.primaryImage).slice(0, 3);

  const renderProductStrip = (maxWidthClass = 'max-w-lg') =>
    validProducts.length > 0 && onProductClick ? (
      <div className={`grid grid-cols-3 gap-1.5 sm:gap-2 ${maxWidthClass}`}>
        {validProducts.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onProductClick(item.id)}
            className={`group flex flex-col sm:flex-row items-center gap-1 sm:gap-2 rounded-lg border p-1 sm:p-1.5 text-left transition-colors cursor-pointer ${styles.thumbCard}`}
          >
            <ProductImage
              src={item.primaryImage}
              alt={item.name}
              category={item.category}
              compact
              loading="lazy"
              decoding="async"
              className={`w-full sm:w-10 h-14 sm:h-11 rounded-md shrink-0 ${
                item.category === 'fashion'
                  ? 'object-cover object-[50%_18%]'
                  : 'object-contain object-center p-0.5 bg-[#FCFBF9]'
              }`}
            />
            <div className="min-w-0 w-full flex-1 text-center sm:text-left">
              <p className={`text-[10px] sm:text-[11px] font-semibold truncate ${styles.thumbName}`}>
                {item.name}
              </p>
              <p className={`text-[10px] font-mono tabular-nums font-bold ${styles.thumbPrice}`}>
                ₹{item.discountPrice.toLocaleString('en-IN')}
              </p>
            </div>
          </button>
        ))}
      </div>
    ) : null;

  const renderHeading = (sizeClass = 'text-xl sm:text-2xl lg:text-[1.85rem]') => (
    <CinematicCounterTrackHeading
      shiftX={8}
      shiftY={6}
      className="space-y-1.5 max-w-xl"
      eyebrow={
        <p className={`inline-flex items-center gap-1.5 typo-eyebrow ${styles.eyebrow}`}>
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{eyebrow}</span>
        </p>
      }
      heading={
        <h2 className={`font-serif ${sizeClass} font-bold leading-tight ${styles.title}`}>
          {title.length <= 32 ? (
            <CinematicLetterReveal text={title} stagger={0.02} duration={0.44} />
          ) : (
            <CinematicTextReveal text={title} stagger={0.04} />
          )}
        </h2>
      }
      subtitle={
        <CinematicMaskLine direction="up" delay={0.14} duration={0.54}>
          <p className={`text-xs sm:text-sm leading-relaxed font-light ${styles.body}`}>
            {description}
          </p>
        </CinematicMaskLine>
      }
    />
  );

  const renderCta = () => (
    <div>
      <button
        type="button"
        onClick={onCta}
        className={`vyora-btn-press inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold shadow-sm cursor-pointer ${styles.btn}`}
      >
        <span>{ctaLabel}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  // Layout: Widescreen cinema band with parallax backdrop image and lower-third scrim
  if (layout === 'widescreen') {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-4">
        <CinematicReveal variant="scale-in" duration={0.62}>
          <div className={`relative overflow-hidden rounded-2xl border shadow-md min-h-[290px] sm:min-h-[340px] lg:min-h-[400px] ${styles.container}`}>
            <CinematicDollyFrame mode="out" panX={26} panY={22} tiltDeg={1.6} className="absolute inset-0 w-full h-full">
              <picture className="block w-full h-full">
                {webp && <source srcSet={webp} type="image/webp" />}
                <img
                  src={image}
                  alt={imageAlt}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-center"
                />
              </picture>
            </CinematicDollyFrame>
            {videoSrc && (
              <CinematicVideoBackground
                src={videoSrc}
                mobileSrc={mobileVideoSrc}
                poster={videoPoster || webp || image}
                lazy
                preload="none"
                objectPositionClass={videoObjectPositionClass}
                opacityClass="opacity-85"
                exclusiveGroup={exclusiveGroup}
              />
            )}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ${
                styles.isDark
                  ? 'bg-gradient-to-r from-[#1A0308]/92 via-[#24060E]/68 to-transparent'
                  : 'bg-gradient-to-r from-[#FDF8F2]/96 via-[#FDF8F2]/86 to-[#FDF8F2]/25'
              }`}
            />
            <CinematicAtmosphere
              preset={styles.isDark ? 'fashion' : 'home'}
              variant={styles.atmosphere}
              intensity="medium"
              velvet={styles.isDark}
              interactive
            />
            <CinematicLightTrail className="absolute inset-x-0 top-0 z-10" delay={0.08} />
            <div className="relative z-10 p-5 sm:p-6 lg:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <CinematicChapterParallax offsetY={20} className="space-y-3.5">
                {renderHeading('text-2xl sm:text-3xl lg:text-[2.1rem]')}
                {renderCta()}
              </CinematicChapterParallax>
              {renderProductStrip('w-full lg:w-[420px] shrink-0')}
            </div>
          </div>
        </CinematicReveal>
      </section>
    );
  }

  // Layout: Triptych — centered editorial header flanked by 3 tall catalog frames
  if (layout === 'triptych') {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-4">
        <CinematicReveal variant="fade-up" duration={0.6}>
          <div className={`relative overflow-hidden rounded-2xl border shadow-sm p-5 sm:p-7 ${styles.container}`}>
            <CinematicAtmosphere
              preset={styles.isDark ? 'jewellery' : 'home'}
              variant={styles.atmosphere}
              intensity="medium"
              glassRefraction={styles.isDark}
              interactive
            />
            <CinematicLightTrail className="absolute inset-x-0 top-0 z-10" delay={0.08} />
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <CinematicReveal variant={reverse ? 'slide-right' : 'slide-left'} duration={0.62} className={`lg:col-span-5 space-y-3.5 ${reverse ? 'lg:order-2' : 'lg:order-1'}`}>
                {renderHeading('text-2xl sm:text-3xl')}
                {renderCta()}
              </CinematicReveal>
              <CinematicReveal variant={reverse ? 'slide-left' : 'slide-right'} delay={0.1} duration={0.64} className={`lg:col-span-7 grid grid-cols-3 gap-2.5 sm:gap-3 ${reverse ? 'lg:order-1' : 'lg:order-2'}`}>
                {validProducts.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onProductClick?.(item.id)}
                    className={`group relative overflow-hidden rounded-xl border p-1.5 text-left transition-all hover:-translate-y-0.5 cursor-pointer ${styles.thumbCard} ${
                      idx === 1 ? 'sm:-translate-y-2' : ''
                    }`}
                  >
                    <div className="relative aspect-[4/5] w-full rounded-lg overflow-hidden bg-black/5">
                      <ProductImage
                        src={item.primaryImage}
                        alt={item.name}
                        category={item.category}
                        compact
                        loading="lazy"
                        decoding="async"
                        className={`w-full h-full object-cover ${
                          item.category === 'fashion' ? 'object-[50%_18%]' : 'object-center'
                        } transition-transform duration-700 group-hover:scale-106`}
                      />
                    </div>
                    <p className={`mt-1.5 text-[10px] sm:text-[11px] font-semibold truncate px-0.5 ${styles.thumbName}`}>
                      {item.name}
                    </p>
                    <p className={`text-[10px] font-mono tabular-nums font-bold px-0.5 ${styles.thumbPrice}`}>
                      ₹{item.discountPrice.toLocaleString('en-IN')}
                    </p>
                  </button>
                ))}
              </CinematicReveal>
            </div>
          </div>
        </CinematicReveal>
      </section>
    );
  }

  // Layout: Spotlight — centered dramatic film plaque with framed halo portrait
  if (layout === 'spotlight') {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-4">
        <CinematicReveal variant="scale-in" duration={0.62}>
          <div className={`relative overflow-hidden rounded-2xl border shadow-md p-5 sm:p-6 ${styles.container}`}>
            <CinematicAtmosphere
              preset={styles.isDark ? 'fashion' : 'home'}
              variant={styles.atmosphere}
              intensity="dramatic"
              velvet={styles.isDark}
              interactive
            />
            <CinematicLightTrail className="absolute inset-x-0 bottom-0 z-10" delay={0.12} />
            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-4 flex justify-center">
                <CinematicSplitImageReveal
                  orientation="vertical"
                  tone={styles.isDark ? 'wine' : 'ivory'}
                  duration={0.86}
                  className="w-full max-w-[280px] aspect-[4/3] md:aspect-square rounded-2xl border border-[#C9A24B]/45 shadow-md"
                >
                  <picture className="block w-full h-full">
                    {webp && <source srcSet={webp} type="image/webp" />}
                    <img
                      src={image}
                      alt={imageAlt}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-center"
                    />
                  </picture>
                </CinematicSplitImageReveal>
              </div>
              <div className="md:col-span-8 space-y-4">
                {renderHeading('text-2xl sm:text-3xl')}
                {renderProductStrip()}
                {renderCta()}
              </div>
            </div>
          </div>
        </CinematicReveal>
      </section>
    );
  }

  // Layout: Editorial / Showcase / Split (distinct proportions & ornament)
  const isShowcase = layout === 'showcase';
  const isEditorial = layout === 'editorial';

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-4">
      <CinematicReveal variant={isEditorial ? 'slide-left' : 'scale-in'} duration={0.58}>
        <div
          className={`relative overflow-hidden rounded-2xl border shadow-sm ${styles.container} ${
            isShowcase ? 'border-[#D4AF37]/50 shadow-xl' : ''
          }`}
        >
          <CinematicAtmosphere
            preset={isShowcase ? 'hero' : styles.isDark ? 'fashion' : 'beauty'}
            variant={styles.atmosphere}
            intensity={styles.isDark ? 'dramatic' : 'medium'}
            silk={isShowcase}
            velvet={styles.isDark}
            interactive
          />
          <CinematicLightTrail className="absolute inset-x-0 top-0 z-10" delay={0.1} />

          <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div
              className={`${isShowcase ? 'md:col-span-6 h-[215px] sm:h-[250px] md:h-auto md:min-h-[265px] md:max-h-[340px]' : 'md:col-span-5 h-[205px] sm:h-[235px] md:h-auto md:min-h-[245px] md:max-h-[320px]'} relative overflow-hidden ${
                reverse ? 'md:order-2' : 'md:order-1'
              }`}
            >
              <div className="absolute inset-0">
                <CinematicCurtainFrame
                  direction={reverse ? 'right' : 'left'}
                  duration={0.72}
                  className="w-full h-full"
                >
                  <CinematicKenBurnsFrame
                    direction={isEditorial ? 'pan-left' : isShowcase ? 'drift-down' : reverse ? 'pull-right' : 'push-left'}
                    duration={isShowcase ? 16 : isEditorial ? 18 : 15}
                    className="w-full h-full"
                  >
                    <picture className="block w-full h-full">
                      {webp && <source srcSet={webp} type="image/webp" />}
                      <img
                        src={image}
                        alt={imageAlt}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-center"
                      />
                    </picture>
                  </CinematicKenBurnsFrame>
                </CinematicCurtainFrame>
              </div>
              {videoSrc && (
                <CinematicVideoBackground
                  src={videoSrc}
                  mobileSrc={mobileVideoSrc}
                  poster={videoPoster || webp || image}
                  lazy
                  preload="none"
                  objectPositionClass={videoObjectPositionClass}
                  opacityClass="opacity-92"
                  exclusiveGroup={exclusiveGroup}
                />
              )}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 ${
                  styles.isDark
                    ? 'bg-gradient-to-t md:bg-gradient-to-r from-black/38 via-transparent to-transparent'
                    : 'bg-gradient-to-t from-black/14 via-transparent to-transparent'
                }`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-2.5 rounded-xl border ${
                  isShowcase ? 'border-[#D4AF37]/50' : 'border-[#D4AF37]/30'
                }`}
              />
            </div>

            <div
              className={`${isShowcase ? 'md:col-span-6' : 'md:col-span-7'} p-4 sm:p-6 flex flex-col justify-center gap-3 ${
                reverse ? 'md:order-1' : 'md:order-2'
              }`}
            >
              <CinematicChapterParallax offsetY={18} className="flex flex-col gap-3.5">
                {renderHeading(isShowcase ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl lg:text-[1.85rem]')}
                {renderProductStrip()}
                {renderCta()}
              </CinematicChapterParallax>
            </div>
          </div>
        </div>
      </CinematicReveal>
    </section>
  );
};
