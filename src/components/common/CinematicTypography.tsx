import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform
} from 'motion/react';
import { VYORA_EASE } from './CinematicMotion';

/**
 * Film-paced letter-by-letter masked reveal for short display headlines and eyebrows.
 * Preserves screen-reader text via aria-label and falls back cleanly under prefers-reduced-motion.
 */
export const CinematicLetterReveal: React.FC<{
  text: string;
  className?: string;
  charClassName?: string;
  delay?: number;
  stagger?: number;
  duration?: number;
  direction?: 'up' | 'left' | 'right';
  immediate?: boolean;
}> = ({
  text,
  className = '',
  charClassName = '',
  delay = 0.02,
  stagger = 0.022,
  duration = 0.42,
  direction = 'up',
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <span className={className}>{text}</span>;
  }

  const charInitial =
    direction === 'left'
      ? { x: '65%', y: '0%', opacity: 0 }
      : direction === 'right'
        ? { x: '-65%', y: '0%', opacity: 0 }
        : { y: '88%', x: '0%', opacity: 0 };
  const charTarget = { x: '0%', y: '0%', opacity: 1 };

  const words = text.split(' ');
  let globalCharIndex = 0;

  return (
    <span aria-label={text} className={className}>
      {words.map((word, wIdx) => {
        const chars = Array.from(word);
        return (
          <React.Fragment key={`${word}-${wIdx}`}>
            <span aria-hidden="true" className="inline-block whitespace-nowrap">
              {chars.map((char, cIdx) => {
                const idx = globalCharIndex++;
                const charDelay = delay + Math.min(idx, 36) * stagger;
                return (
                  <span
                    key={`${wIdx}-${cIdx}`}
                    className="inline-block overflow-hidden align-bottom pb-[0.06em] -mb-[0.06em]"
                  >
                    <motion.span
                      className={`inline-block will-change-transform ${charClassName}`}
                      initial={charInitial}
                      {...(immediate
                        ? { animate: charTarget }
                        : {
                            whileInView: charTarget,
                            viewport: { once: true, amount: 'some' }
                          })}
                      transition={{ duration, delay: charDelay, ease: VYORA_EASE }}
                    >
                      {char}
                    </motion.span>
                  </span>
                );
              })}
            </span>
            {wIdx < words.length - 1 ? ' ' : null}
          </React.Fragment>
        );
      })}
    </span>
  );
};

/**
 * Mask-based line reveal using clip-path + gentle vertical settle (zero glow/blur).
 * Ideal for subtitles, body statements, and film scene captions.
 */
export const CinematicMaskLine: React.FC<{
  children: React.ReactNode;
  direction?: 'up' | 'left' | 'right';
  delay?: number;
  duration?: number;
  className?: string;
  immediate?: boolean;
}> = ({
  children,
  direction = 'up',
  delay = 0.08,
  duration = 0.56,
  className = '',
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initial =
    direction === 'left'
      ? { clipPath: 'inset(0% 100% 0% 0%)', x: -10, opacity: 0.35 }
      : direction === 'right'
        ? { clipPath: 'inset(0% 0% 0% 100%)', x: 10, opacity: 0.35 }
        : { clipPath: 'inset(0% 0% 100% 0%)', y: 12, opacity: 0.35 };

  const target = { clipPath: 'inset(0% 0% 0% 0%)', x: 0, y: 0, opacity: 1 };

  return (
    <motion.div
      initial={initial}
      {...(immediate
        ? { animate: target }
        : {
            whileInView: target,
            viewport: { once: true, amount: 'some' }
          })}
      transition={{ duration, delay, ease: VYORA_EASE }}
      className={`will-change-[clip-path,transform,opacity] ${className}`}
    >
      {children}
    </motion.div>
  );
};

interface ScrollTrackTextProps {
  children: React.ReactNode;
  offsetX?: number;
  offsetY?: number;
  className?: string;
}

const CinematicScrollTrackTextMotion: React.FC<ScrollTrackTextProps> = ({
  children,
  offsetX = 0,
  offsetY = 14,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });
  const x = useTransform(scrollYProgress, [0, 1], [-offsetX, offsetX]);
  const y = useTransform(scrollYProgress, [0, 1], [offsetY, -offsetY]);

  return (
    <div ref={ref} className={`overflow-x-clip ${className}`}>
      <motion.div style={{ x, y, willChange: 'transform' }}>
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Scroll-synchronized horizontal and vertical typography tracking.
 * Uses MotionValues directly so zero React re-renders occur on scroll.
 */
export const CinematicScrollTrackText: React.FC<ScrollTrackTextProps> = ({
  children,
  offsetX = 0,
  offsetY = 14,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <CinematicScrollTrackTextMotion offsetX={offsetX} offsetY={offsetY} className={className}>
      {children}
    </CinematicScrollTrackTextMotion>
  );
};

/**
 * Subtle vertical + horizontal counter-tracking for paired eyebrow and heading blocks.
 * Gives editorial headers film-credit parallax depth without hurting readability.
 */
export const CinematicCounterTrackHeading: React.FC<{
  eyebrow: React.ReactNode;
  heading: React.ReactNode;
  subtitle?: React.ReactNode;
  shiftX?: number;
  shiftY?: number;
  className?: string;
}> = ({
  eyebrow,
  heading,
  subtitle,
  shiftX = 10,
  shiftY = 8,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <div className={className}>
        {eyebrow}
        {heading}
        {subtitle}
      </div>
    );
  }

  return (
    <div className={`overflow-x-clip ${className}`}>
      <CinematicScrollTrackTextMotion offsetX={-shiftX} offsetY={-shiftY * 0.5}>
        {eyebrow}
      </CinematicScrollTrackTextMotion>
      <CinematicScrollTrackTextMotion offsetX={shiftX * 0.5} offsetY={shiftY}>
        {heading}
      </CinematicScrollTrackTextMotion>
      {subtitle && (
        <CinematicScrollTrackTextMotion offsetX={-shiftX * 0.3} offsetY={shiftY * 0.4}>
          {subtitle}
        </CinematicScrollTrackTextMotion>
      )}
    </div>
  );
};

/**
 * Continuous horizontal editorial text track in VYORA's matte wine, ivory, and static gold palette.
 * Pauses automatically on hover, offscreen, or document.hidden, and renders statically under reduced motion.
 */
export const CinematicEditorialMarquee: React.FC<{
  items: string[];
  variant?: 'wine' | 'ivory' | 'gold-hairline';
  reverse?: boolean;
  speedSeconds?: number;
  ariaLabel?: string;
  className?: string;
}> = ({
  items,
  variant = 'wine',
  reverse = false,
  speedSeconds = 42,
  ariaLabel = 'Editorial chapter ribbon',
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [isTabActive, setIsTabActive] = useState(
    () => typeof document === 'undefined' || !document.hidden
  );

  useEffect(() => {
    const node = trackRef.current;
    const onVisibility = () => setIsTabActive(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    if (node && typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        ([entry]) => setIsVisible(entry.isIntersecting),
        { rootMargin: '60px 0px', threshold: 0.01 }
      );
      io.observe(node);
      return () => {
        io.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }

    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  if (items.length === 0) return null;

  const isRunning = !prefersReducedMotion && isVisible && isTabActive;
  const surfaceClasses =
    variant === 'ivory'
      ? 'bg-[#F6EFE6] border-y border-[#E2D4C5] text-[#4A0E17]'
      : variant === 'gold-hairline'
        ? 'bg-[#1D0409] border-y border-[#C9A24B]/35 text-[#E8C96A]'
        : 'bg-[#2A070F] border-y border-[#C9A24B]/28 text-[#FAF6F2]';

  const sepColor =
    variant === 'ivory' ? 'text-[#9A7426]' : 'text-[#C9A24B]';

  const renderGroup = (ariaHidden: boolean) => (
    <div aria-hidden={ariaHidden || undefined} className="flex items-center shrink-0">
      {items.map((item, idx) => (
        <div key={`${item}-${idx}`} className="flex items-center shrink-0">
          <span className="px-6 text-[11px] sm:text-xs font-medium uppercase tracking-[0.22em] whitespace-nowrap">
            {item}
          </span>
          <span aria-hidden="true" className={`w-1 h-1 rotate-45 bg-current opacity-80 shrink-0 ${sepColor}`} />
        </div>
      ))}
    </div>
  );

  return (
    <div
      ref={trackRef}
      role="region"
      aria-label={ariaLabel}
      className={`w-full overflow-hidden py-3 ${surfaceClasses} ${className}`}
    >
      <div className="vyora-marquee-mask w-full overflow-hidden">
        <div
          className={reverse ? 'animate-vyora-marquee-reverse' : 'animate-vyora-marquee'}
          style={{
            ['--vyora-marquee-duration' as string]: `${speedSeconds}s`,
            animationPlayState: isRunning ? 'running' : 'paused'
          }}
        >
          {renderGroup(false)}
          {renderGroup(true)}
        </div>
      </div>
    </div>
  );
};

/**
 * Synchronized title/subtitle/CTA transition block for video-backed scenes.
 * Gives each typographic layer independent entrance timing when a scene switches.
 */
export const CinematicFilmSceneText: React.FC<{
  sceneKey: string | number;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  cta?: React.ReactNode;
  className?: string;
}> = ({
  sceneKey,
  eyebrow,
  title,
  subtitle,
  cta,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={sceneKey}
        initial={prefersReducedMotion ? false : { opacity: 1 }}
        animate={{ opacity: 1 }}
        exit={
          prefersReducedMotion
            ? { opacity: 0, transition: { duration: 0.1 } }
            : { opacity: 0, y: -6, transition: { duration: 0.18, ease: VYORA_EASE } }
        }
        className={className}
      >
        {eyebrow && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.34, delay: 0.02, ease: VYORA_EASE }}
          >
            {eyebrow}
          </motion.div>
        )}
        <motion.div
          initial={prefersReducedMotion ? false : { clipPath: 'inset(0% 100% 0% 0%)', x: -6 }}
          animate={{ clipPath: 'inset(0% 0% 0% 0%)', x: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.52, delay: 0.06, ease: VYORA_EASE }}
          className="will-change-[clip-path,transform]"
        >
          {title}
        </motion.div>
        {subtitle && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.44, delay: 0.18, ease: VYORA_EASE }}
          >
            {subtitle}
          </motion.div>
        )}
        {cta && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.38, delay: 0.28, ease: VYORA_EASE }}
          >
            {cta}
          </motion.div>
        )}
      </motion.div>
    </AnimatePresence>
  );
};

interface ScrollScaleHeadlineProps {
  children: React.ReactNode;
  scaleFrom?: number;
  scaleTo?: number;
  driftX?: number;
  className?: string;
}

const ScrollScaleHeadlineMotion: React.FC<ScrollScaleHeadlineProps> = ({
  children,
  scaleFrom = 0.96,
  scaleTo = 1.015,
  driftX = 12,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'center center']
  });
  const scale = useTransform(scrollYProgress, [0, 1], [scaleFrom, scaleTo]);
  const x = useTransform(scrollYProgress, [0, 1], [-driftX, 0]);
  const opacity = useTransform(scrollYProgress, [0, 0.35, 1], [0.72, 0.95, 1]);

  return (
    <div ref={ref} className={`overflow-x-clip ${className}`}>
      <motion.div
        style={{
          scale,
          x,
          opacity,
          transformOrigin: 'left center',
          willChange: 'transform, opacity'
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Scroll-linked optical headline settle driven purely by MotionValues (zero scroll React state).
 * Falls back cleanly to static markup under prefers-reduced-motion.
 */
export const CinematicScrollScaleHeadline: React.FC<ScrollScaleHeadlineProps> = ({
  children,
  scaleFrom = 0.96,
  scaleTo = 1.015,
  driftX = 12,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <ScrollScaleHeadlineMotion
      scaleFrom={scaleFrom}
      scaleTo={scaleTo}
      driftX={driftX}
      className={className}
    >
      {children}
    </ScrollScaleHeadlineMotion>
  );
};

