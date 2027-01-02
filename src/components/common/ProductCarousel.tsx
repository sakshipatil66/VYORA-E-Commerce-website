import React, { useRef, useState, useEffect, useCallback } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, ArrowRight, Sparkles } from 'lucide-react';
import { Product } from '../../types';
import { ProductCard } from './ProductCard';
import { AnimatedNumber } from './AnimatedNumber';
import {
  CinematicLightTrail,
  CinematicTextReveal,
  VYORA_EASE
} from './CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from './CinematicTypography';

interface ProductCarouselProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  products: Product[];
  onViewAll?: () => void;
  viewAllLabel?: string;
  headerRightExtra?: React.ReactNode;
  stackedHeader?: boolean;
  compactHeader?: boolean;
  bgVariant?: 'transparent' | 'ivory' | 'card' | 'dark';
  density?: 'standard' | 'dense';
  tone?: 'light' | 'dark';
  /** Continuous horizontal glide speed in pixels per second. */
  autoScrollSpeedPx?: number;
}

interface ProductCarouselInnerProps extends ProductCarouselProps {
  activeProducts: Product[];
}

export const ProductCarousel: React.FC<ProductCarouselProps> = (props) => {
  const activeProducts = (props.products || []).filter((p) => p.isActive !== false);
  if (activeProducts.length === 0) return null;
  return <ProductCarouselInner {...props} activeProducts={activeProducts} />;
};

const ProductCarouselInner: React.FC<ProductCarouselInnerProps> = ({
  eyebrow,
  title,
  subtitle,
  activeProducts,
  onViewAll,
  viewAllLabel = 'View All',
  headerRightExtra,
  stackedHeader = false,
  compactHeader = false,
  bgVariant = 'transparent',
  density = 'standard',
  tone = 'light',
  autoScrollSpeedPx = 36
}) => {
  const isDark = tone === 'dark' || bgVariant === 'dark';
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sectionRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const primarySetRef = useRef<HTMLDivElement>(null);
  const cloneSetRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const floatPosRef = useRef(0);
  const loopWidthRef = useRef(0);
  const isDraggingRef = useRef(false);
  const didDragMoveRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef(0);
  const dragStartScrollRef = useRef(0);
  const resumeTimerRef = useRef<number | null>(null);
  const tweenRafRef = useRef<number | null>(null);
  const autoRafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  const [activeSlide, setActiveSlide] = useState(0);
  const [totalSlides, setTotalSlides] = useState(1);
  const [canOverflow, setCanOverflow] = useState(false);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [isUserInteracting, setIsUserInteracting] = useState(false);
  const [isDraggingUI, setIsDraggingUI] = useState(false);
  const [isInViewport, setIsInViewport] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );

  const isCarouselTrack = activeProducts.length > 4;
  const shouldLoop = isCarouselTrack && canOverflow && !prefersReducedMotion;

  const scheduleResume = useCallback((delayMs = 2000) => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    setIsUserInteracting(true);
    resumeTimerRef.current = window.setTimeout(() => {
      setIsUserInteracting(false);
      resumeTimerRef.current = null;
    }, delayMs);
  }, []);

  const cancelTween = useCallback(() => {
    if (tweenRafRef.current !== null) {
      window.cancelAnimationFrame(tweenRafRef.current);
      tweenRafRef.current = null;
    }
  }, []);

  const syncProgressVisual = useCallback((rawScrollLeft: number) => {
    const el = trackRef.current;
    const bar = progressBarRef.current;
    if (!el) return;
    const loopW = loopWidthRef.current;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);

    let progress = 0;
    if (shouldLoop && loopW > 0) {
      const normalized = ((rawScrollLeft % loopW) + loopW) % loopW;
      progress = Math.min(1, Math.max(0, normalized / loopW));
    } else if (maxScroll > 0) {
      progress = Math.min(1, Math.max(0, rawScrollLeft / maxScroll));
    }

    if (bar) {
      bar.style.transform = `scaleX(${Math.max(0.04, progress)})`;
    }
  }, [shouldLoop]);

  const recalculateMetrics = useCallback(() => {
    const el = trackRef.current;
    const primary = primarySetRef.current;
    const clone = cloneSetRef.current;
    if (!el || !primary) return;

    const clientWidth = el.clientWidth;
    const primaryRectWidth = primary.scrollWidth;
    const gapPx = clone
      ? Math.max(0, clone.offsetLeft - primary.offsetLeft - primaryRectWidth)
      : density === 'dense'
        ? 14
        : 20;
    const exactLoopWidth = clone
      ? clone.offsetLeft - primary.offsetLeft
      : primaryRectWidth + gapPx;

    loopWidthRef.current = primaryRectWidth > 0 ? exactLoopWidth : 0;

    const overflows = primaryRectWidth > clientWidth + 6;
    setCanOverflow(overflows);

    const computedSlides =
      clientWidth > 0 ? Math.max(1, Math.ceil((primaryRectWidth - 8) / clientWidth)) : 1;
    setTotalSlides(overflows ? Math.max(2, computedSlides) : 1);

    if (!overflows) {
      setActiveSlide(0);
      setCanScrollPrev(false);
      setCanScrollNext(false);
      syncProgressVisual(0);
      return;
    }

    const effectiveScroll = shouldLoop && loopWidthRef.current > 0
      ? ((el.scrollLeft % loopWidthRef.current) + loopWidthRef.current) % loopWidthRef.current
      : el.scrollLeft;

    const maxNonLoop = Math.max(0, el.scrollWidth - clientWidth);
    const progress = shouldLoop && loopWidthRef.current > 0
      ? effectiveScroll / loopWidthRef.current
      : maxNonLoop > 0
        ? effectiveScroll / maxNonLoop
        : 0;

    const nextIdx = Math.min(
      Math.max(1, computedSlides) - 1,
      Math.round(progress * Math.max(0, computedSlides - 1))
    );
    setActiveSlide(nextIdx);
    setCanScrollPrev(shouldLoop || el.scrollLeft > 8);
    setCanScrollNext(shouldLoop || el.scrollLeft < maxNonLoop - 8);
    syncProgressVisual(el.scrollLeft);
  }, [density, shouldLoop, syncProgressVisual]);

  const productSignature = activeProducts.map((p) => p.id).join('|');
  useEffect(() => {
    cancelTween();
    const el = trackRef.current;
    if (el) {
      el.scrollLeft = 0;
    }
    floatPosRef.current = 0;
    const timer = window.setTimeout(recalculateMetrics, 60);
    return () => window.clearTimeout(timer);
  }, [productSignature, cancelTween, recalculateMetrics]);

  // Ensure inert is applied on cloned track for strict keyboard/screen-reader isolation
  useEffect(() => {
    const clone = cloneSetRef.current;
    if (clone) {
      clone.setAttribute('inert', '');
    }
  }, [shouldLoop, productSignature]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    recalculateMetrics();
    const onScroll = () => {
      if (!isDraggingRef.current && autoRafRef.current === null && tweenRafRef.current === null) {
        floatPosRef.current = el.scrollLeft;
      }
      recalculateMetrics();
    };
    el.addEventListener('scroll', onScroll, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => recalculateMetrics());
      observer.observe(el);
      if (primarySetRef.current) observer.observe(primarySetRef.current);
    } else {
      window.addEventListener('resize', onScroll);
    }

    return () => {
      el.removeEventListener('scroll', onScroll);
      if (observer) observer.disconnect();
      else window.removeEventListener('resize', onScroll);
    };
  }, [recalculateMetrics]);

  // Viewport visibility check so off-screen carousels consume zero animation frames
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsInViewport(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => setIsInViewport(entry.isIntersecting),
      { rootMargin: '120px 0px', threshold: 0.04 }
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  // Tab visibility & timer cleanup
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      setIsTabHidden(document.hidden);
      lastFrameTimeRef.current = 0;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
      cancelTween();
    };
  }, [cancelTween]);

  // Smooth rAF tween helper for arrow/dot jumps (cancels cleanly on any user drag/wheel)
  const animateScrollTo = useCallback(
    (targetLeft: number, durationMs = 460) => {
      const el = trackRef.current;
      if (!el) return;
      cancelTween();

      if (prefersReducedMotion) {
        const loopW = loopWidthRef.current;
        const wrapped = shouldLoop && loopW > 0 ? ((targetLeft % loopW) + loopW) % loopW : targetLeft;
        el.scrollLeft = wrapped;
        floatPosRef.current = wrapped;
        recalculateMetrics();
        return;
      }

      const startLeft = floatPosRef.current || el.scrollLeft;
      const delta = targetLeft - startLeft;
      const startTime = performance.now();

      const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        let next = startLeft + delta * easeOutCubic(t);
        const loopW = loopWidthRef.current;

        if (shouldLoop && loopW > 0) {
          if (next >= loopW) next -= loopW;
          else if (next < 0) next += loopW;
        }

        el.scrollLeft = next;
        floatPosRef.current = next;
        syncProgressVisual(next);

        if (t < 1) {
          tweenRafRef.current = window.requestAnimationFrame(step);
        } else {
          tweenRafRef.current = null;
          recalculateMetrics();
        }
      };

      tweenRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelTween, prefersReducedMotion, recalculateMetrics, shouldLoop, syncProgressVisual]
  );

  // Continuous silky 60fps horizontal glide (seamless looping, zero abrupt jumps)
  useEffect(() => {
    if (
      !shouldLoop ||
      prefersReducedMotion ||
      isPaused ||
      isUserInteracting ||
      isDraggingUI ||
      !isInViewport ||
      isTabHidden
    ) {
      if (autoRafRef.current !== null) {
        window.cancelAnimationFrame(autoRafRef.current);
        autoRafRef.current = null;
      }
      lastFrameTimeRef.current = 0;
      return;
    }

    const el = trackRef.current;
    if (!el) return;

    floatPosRef.current = el.scrollLeft;
    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      const node = trackRef.current;
      const loopW = loopWidthRef.current;
      if (!node || loopW <= 0) {
        autoRafRef.current = window.requestAnimationFrame(tick);
        return;
      }

      if (tweenRafRef.current === null && !isDraggingRef.current) {
        const deltaMs = Math.min(64, Math.max(0, now - lastFrameTimeRef.current));
        lastFrameTimeRef.current = now;

        const isMobile = node.clientWidth < 640;
        const speed = isMobile ? Math.max(24, autoScrollSpeedPx * 0.78) : autoScrollSpeedPx;
        let next = floatPosRef.current + (speed * deltaMs) / 1000;

        if (next >= loopW) {
          next -= loopW;
        } else if (next < 0) {
          next += loopW;
        }

        floatPosRef.current = next;
        node.scrollLeft = next;
        syncProgressVisual(next);
      } else {
        lastFrameTimeRef.current = now;
      }

      autoRafRef.current = window.requestAnimationFrame(tick);
    };

    autoRafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (autoRafRef.current !== null) {
        window.cancelAnimationFrame(autoRafRef.current);
        autoRafRef.current = null;
      }
    };
  }, [
    shouldLoop,
    prefersReducedMotion,
    isPaused,
    isUserInteracting,
    isDraggingUI,
    isInViewport,
    isTabHidden,
    autoScrollSpeedPx,
    syncProgressVisual
  ]);

  const scrollBySlide = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    scheduleResume(2400);
    const step = Math.max(240, el.clientWidth * 0.85);
    const current = el.scrollLeft;
    const loopW = loopWidthRef.current;

    if (shouldLoop && loopW > 0) {
      let base = current;
      if (direction === -1 && base - step < 0) {
        // Wrap seamlessly before tweening backward
        base += loopW;
        el.scrollLeft = base;
        floatPosRef.current = base;
      }
      animateScrollTo(base + direction * step);
    } else {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const target = Math.max(0, Math.min(maxScroll, current + direction * step));
      animateScrollTo(target);
    }
  };

  const scrollToSlideIndex = (index: number) => {
    const el = trackRef.current;
    if (!el || totalSlides <= 1) return;
    scheduleResume(2400);
    const loopW = loopWidthRef.current;
    if (shouldLoop && loopW > 0) {
      const targetLeft = (index / totalSlides) * loopW;
      animateScrollTo(targetLeft);
    } else {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const targetLeft = (index / (totalSlides - 1)) * maxScroll;
      animateScrollTo(targetLeft);
    }
  };

  // Mouse drag handlers (never intercepts touch, vertical page scroll, or interactive card controls)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canOverflow || e.pointerType !== 'mouse' || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
    const el = trackRef.current;
    if (!el) return;

    cancelTween();
    isDraggingRef.current = true;
    didDragMoveRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    dragStartScrollRef.current = el.scrollLeft;
    floatPosRef.current = el.scrollLeft;
    setIsDraggingUI(true);
    setIsUserInteracting(true);
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!isDraggingUI) return;

    const handleMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const el = trackRef.current;
      if (!el) return;
      const dx = e.clientX - dragStartXRef.current;
      if (!didDragMoveRef.current && Math.abs(dx) > 6) {
        didDragMoveRef.current = true;
      }
      if (Math.abs(dx) > 4) {
        e.preventDefault();
        let next = dragStartScrollRef.current - dx;
        const loopW = loopWidthRef.current;
        if (shouldLoop && loopW > 0) {
          next = ((next % loopW) + loopW) % loopW;
        }
        el.scrollLeft = next;
        floatPosRef.current = next;
        syncProgressVisual(next);
      }
    };

    const handleUp = () => {
      isDraggingRef.current = false;
      setIsDraggingUI(false);
      scheduleResume(2000);
      if (didDragMoveRef.current) {
        // Keep flag true through the immediate synthetic click event
        window.setTimeout(() => {
          didDragMoveRef.current = false;
        }, 80);
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [isDraggingUI, shouldLoop, scheduleResume, syncProgressVisual]);

  const handleTrackClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didDragMoveRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Trackpad horizontal wheel support (vertical page scrolling is completely untouched)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!canOverflow) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    const el = trackRef.current;
    if (!el) return;
    cancelTween();
    scheduleResume(2200);
    let next = el.scrollLeft + e.deltaX;
    const loopW = loopWidthRef.current;
    if (shouldLoop && loopW > 0) {
      next = ((next % loopW) + loopW) % loopW;
      el.scrollLeft = next;
    }
    floatPosRef.current = el.scrollLeft;
    syncProgressVisual(el.scrollLeft);
  };

  const wrapperClasses =
    bgVariant === 'dark'
      ? 'vyora-bg-wine rounded-2xl border border-[#D4AF37]/30 p-5 sm:p-6 shadow-md text-white'
      : bgVariant === 'card'
        ? 'bg-[#FFFDFB] rounded-2xl border border-[#EAE0D6] p-4 sm:p-6 shadow-2xs'
        : bgVariant === 'ivory'
          ? 'bg-[#F6EFE9]/80 rounded-2xl border border-[#EAE0D6] p-4 sm:p-6'
          : '';
  const arrowClasses = isDark
    ? 'border-[#D4AF37]/40 bg-white/10 hover:bg-[#D4AF37] text-white hover:text-[#22050B]'
    : 'border-[#DFD2C5] bg-white hover:bg-[#4A0E17] text-[#380811] hover:text-white';
  const ctaClasses = isDark
    ? 'bg-[#FAF7F5] hover:bg-[#D4AF37] text-[#22050B]'
    : 'bg-[#4A0E17] hover:bg-[#7A1438] text-[#FAF7F5]';

  const carouselActions = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {canOverflow && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollBySlide(-1)}
            disabled={!canScrollPrev}
            aria-label={`Previous slide in ${title}`}
            className={`vyora-btn-press w-8 h-8 sm:w-9 sm:h-9 rounded-full border disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center shadow-2xs cursor-pointer ${arrowClasses}`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollBySlide(1)}
            disabled={!canScrollNext}
            aria-label={`Next slide in ${title}`}
            className={`vyora-btn-press w-8 h-8 sm:w-9 sm:h-9 rounded-full border disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center shadow-2xs cursor-pointer ${arrowClasses}`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {onViewAll && (
        <button
          type="button"
          onClick={onViewAll}
          className={`vyora-btn-press inline-flex items-center gap-1.5 py-2 px-4 rounded-full typo-btn-sm shadow-2xs cursor-pointer whitespace-nowrap ${ctaClasses}`}
        >
          <span>{viewAllLabel}</span>
          <ArrowRight className={`w-3.5 h-3.5 ${isDark ? 'text-[#7A1438]' : 'text-[#D4AF37]'}`} />
        </button>
      )}
    </div>
  );

  const cardSlotClass =
    density === 'dense'
      ? 'w-[46.5vw] max-w-[240px] sm:w-[232px] sm:max-w-none md:w-[228px] lg:w-[238px] xl:w-[232px] shrink-0'
      : 'w-[48vw] max-w-[260px] sm:w-[280px] sm:max-w-none md:w-[286px] lg:w-[288px] xl:w-[292px] shrink-0';

  const gapClass = density === 'dense' ? 'gap-3 sm:gap-3.5' : 'gap-4 sm:gap-5';

  return (
    <div
      ref={sectionRef}
      className={`${wrapperClasses} min-w-0 w-full`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
      onTouchStart={() => {
        cancelTween();
        if (resumeTimerRef.current !== null) {
          window.clearTimeout(resumeTimerRef.current);
          resumeTimerRef.current = null;
        }
        setIsUserInteracting(true);
      }}
      onTouchEnd={() => {
        scheduleResume(2200);
      }}
    >
      {/* Carousel Header */}
      <div
        className={`mb-3.5 sm:mb-4 min-w-0 ${
          stackedHeader
            ? 'flex flex-col gap-3.5'
            : 'flex flex-col lg:flex-row lg:items-end justify-between gap-4'
        }`}
      >
        <CinematicCounterTrackHeading
          shiftX={6}
          shiftY={4}
          className={`min-w-0 space-y-1 ${stackedHeader ? 'w-full max-w-3xl' : 'max-w-2xl'}`}
          eyebrow={
            eyebrow ? (
              <div className={`flex items-center gap-1.5 typo-eyebrow ${isDark ? 'text-[#E5CE94]' : 'text-[#7A1438]'}`}>
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span>{eyebrow}</span>
              </div>
            ) : (
              <span className="sr-only">{title}</span>
            )
          }
          heading={
            <h2
              className={`font-serif font-bold leading-tight ${isDark ? 'text-white' : 'text-neutral-900'} ${
                compactHeader ? 'text-xl sm:text-2xl' : 'typo-h2'
              }`}
            >
              <CinematicTextReveal text={title} stagger={0.038} />
            </h2>
          }
          subtitle={
            subtitle ? (
              <CinematicMaskLine delay={0.08} duration={0.46} direction="up">
                <p className={`typo-body-sm font-light ${isDark ? 'text-rose-100/80' : 'text-neutral-600'}`}>
                  {subtitle}
                </p>
              </CinematicMaskLine>
            ) : undefined
          }
        />

        {stackedHeader ? (
          <div className="flex min-w-0 flex-col gap-3">
            {headerRightExtra && <div className="w-full min-w-0">{headerRightExtra}</div>}
            <div className={`flex items-center ${headerRightExtra ? 'justify-end' : 'justify-start'}`}>
              {carouselActions}
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 lg:justify-end lg:shrink-0">
            {headerRightExtra}
            {carouselActions}
          </div>
        )}
      </div>

      <CinematicLightTrail className="mb-3.5 sm:mb-4" delay={0.06} />

      {/* Continuous Smooth Horizontal Product Slider (or Static Grid for <=4 items) */}
      {!isCarouselTrack ? (
        <div
          className={`grid min-w-0 ${
            activeProducts.length === 1
              ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl'
              : activeProducts.length === 2
              ? 'grid-cols-2'
              : activeProducts.length === 3
              ? 'grid-cols-2 sm:grid-cols-3'
              : 'grid-cols-2 md:grid-cols-4'
          } ${density === 'dense' ? 'gap-3 sm:gap-4' : 'gap-4 sm:gap-5'} pb-2`}
        >
          {activeProducts.map((prod, idx) => (
            <motion.div
              key={prod.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{
                duration: 0.52,
                delay: Math.min(idx, 4) * 0.06,
                ease: VYORA_EASE
              }}
              className="h-full min-w-0"
            >
              <ProductCard product={prod} compact={density === 'dense'} />
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="relative">
          <div
            ref={trackRef}
            tabIndex={0}
            role="region"
            aria-roledescription="carousel"
            aria-label={title}
            onPointerDown={handlePointerDown}
            onDragStart={(e) => e.preventDefault()}
            onClickCapture={handleTrackClickCapture}
            onWheel={handleWheel}
            onKeyDown={(e) => {
              if (!canOverflow) return;
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                scrollBySlide(1);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                scrollBySlide(-1);
              }
            }}
            className={`flex min-w-0 items-stretch overflow-x-auto [touch-action:pan-x_pan-y_pinch-zoom] [&_img]:[-webkit-user-drag:none] pb-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B]/60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              isDraggingUI ? 'cursor-grabbing select-none' : 'cursor-grab'
            } ${gapClass}`}
          >
            {/* Primary unique product set */}
            <div ref={primarySetRef} className={`flex shrink-0 items-stretch ${gapClass}`}>
              {activeProducts.map((prod) => (
                <div key={prod.id} className={cardSlotClass}>
                  <ProductCard product={prod} compact={density === 'dense'} />
                </div>
              ))}
            </div>

            {/* Seamless visual loop clone (strictly hidden from AT & keyboard focus) */}
            {shouldLoop && (
              <div
                ref={cloneSetRef}
                aria-hidden="true"
                className={`flex shrink-0 items-stretch ${gapClass}`}
              >
                {activeProducts.map((prod) => (
                  <div key={`loop-${prod.id}`} className={cardSlotClass}>
                    <ProductCard product={prod} compact={density === 'dense'} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {canOverflow && (
            <div
              aria-hidden="true"
              className={`mt-2 h-[2px] w-full rounded-full overflow-hidden ${
                isDark ? 'bg-white/20' : 'bg-[#E5D9CE]/80'
              }`}
            >
              <div
                ref={progressBarRef}
                style={{ transform: 'scaleX(0.04)' }}
                className={`h-full w-full origin-left will-change-transform ${
                  isDark ? 'bg-[#C9A24B]' : 'bg-[#5B112B]'
                }`}
              />
            </div>
          )}
        </div>
      )}

      {/* Interactive Pagination Dots & Animated Slide Counter */}
      {isCarouselTrack && canOverflow && totalSlides > 1 && (
        <div className="mt-4 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div
            role="tablist"
            aria-label={`${title} carousel pagination`}
            className="flex max-w-full items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {Array.from({ length: totalSlides }, (_, idx) => {
              const isCurrent = idx === activeSlide;
              return (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  aria-label={`Go to slide ${idx + 1} of ${totalSlides}`}
                  onClick={() => scrollToSlideIndex(idx)}
                  className="shrink-0 py-2 px-0.5 flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer group/dot"
                >
                  <span
                    className={`block h-2 rounded-full transition-[width,background-color] duration-300 ${
                      isCurrent
                        ? isDark
                          ? 'w-7 bg-[#C9A24B]'
                          : 'w-7 bg-[#5B112B]'
                        : isDark
                          ? 'w-2 bg-white/30 group-hover/dot:bg-[#E5CE94]/80'
                          : 'w-2 bg-[#D8C7B8] group-hover/dot:bg-[#8C6D58]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className={`flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums ${isDark ? 'text-rose-100/75' : 'text-neutral-500'}`}>
            <span>
              Slide {activeSlide + 1} / {totalSlides} ·{' '}
              <AnimatedNumber value={activeProducts.length} mode="live" /> items
            </span>
            {onViewAll && (
              <button
                type="button"
                onClick={onViewAll}
                className={`font-sans font-semibold hover:underline cursor-pointer whitespace-nowrap ${isDark ? 'text-[#E5CE94]' : 'text-[#7A1438]'}`}
              >
                {viewAllLabel} →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
