import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform
} from 'motion/react';

export const VYORA_EASE = [0.22, 1, 0.36, 1] as const;

type RevealVariant = 'fade-up' | 'fade-in' | 'scale-in' | 'slide-left' | 'slide-right';

interface CinematicRevealProps {
  children: React.ReactNode;
  variant?: RevealVariant;
  delay?: number;
  duration?: number;
  className?: string;
  immediate?: boolean;
}

const VARIANT_INITIAL: Record<RevealVariant, { opacity: number; x?: number; y?: number; scale?: number }> = {
  'fade-up': { opacity: 0, y: 40 },
  'fade-in': { opacity: 0, y: 14 },
  'scale-in': { opacity: 0, scale: 0.91, y: 18 },
  'slide-left': { opacity: 0, x: -48 },
  'slide-right': { opacity: 0, x: 48 }
};

export const CinematicReveal: React.FC<CinematicRevealProps> = ({
  children,
  variant = 'fade-up',
  delay = 0,
  duration = 0.68,
  className = '',
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initial = VARIANT_INITIAL[variant];
  const target = { opacity: 1, x: 0, y: 0, scale: 1 };

  if (immediate) {
    return (
      <motion.div
        initial={initial}
        animate={target}
        transition={{ duration, delay, ease: VYORA_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={initial}
      whileInView={target}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration, delay, ease: VYORA_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface CinematicStaggerProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  immediate?: boolean;
}

export const CinematicStagger: React.FC<CinematicStaggerProps> = ({
  children,
  className = '',
  staggerDelay = 0.08,
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const containerVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: staggerDelay
      }
    }
  };

  if (immediate) {
    return (
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 'some' }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface CinematicStaggerItemProps {
  children: React.ReactNode;
  className?: string;
  direction?: 'up' | 'left' | 'right';
}

export const CinematicStaggerItem: React.FC<CinematicStaggerItemProps> = ({
  children,
  className = '',
  direction = 'up'
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const hidden =
    direction === 'left'
      ? { opacity: 0, x: -38, y: 12 }
      : direction === 'right'
        ? { opacity: 0, x: 38, y: 12 }
        : { opacity: 0, y: 34, scale: 0.95 };

  return (
    <motion.div
      variants={{
        hidden,
        visible: {
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          transition: { duration: 0.64, ease: VYORA_EASE }
        }
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface CinematicParallaxProps {
  children: React.ReactNode;
  offset?: number;
  className?: string;
}

const CinematicParallaxMotion: React.FC<CinematicParallaxProps> = ({
  children,
  offset = 24,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);

  return (
    <div ref={ref} className={`overflow-hidden ${className}`}>
      <motion.div style={{ y, willChange: 'transform' }} className="w-full h-full scale-[1.14]">
        {children}
      </motion.div>
    </div>
  );
};

export const CinematicParallax: React.FC<CinematicParallaxProps> = ({
  children,
  offset = 48,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={`overflow-hidden ${className}`}>{children}</div>;
  }

  return (
    <CinematicParallaxMotion offset={offset} className={className}>
      {children}
    </CinematicParallaxMotion>
  );
};

interface CinematicScrollPanProps {
  children: React.ReactNode;
  offsetX?: number;
  className?: string;
}

const CinematicScrollPanMotion: React.FC<CinematicScrollPanProps> = ({
  children,
  offsetX = 44,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });
  const x = useTransform(scrollYProgress, [0, 1], [-offsetX, offsetX]);

  return (
    <div ref={ref} className={`overflow-x-clip ${className}`}>
      <motion.div style={{ x, willChange: 'transform' }}>
        {children}
      </motion.div>
    </div>
  );
};

export const CinematicScrollPan: React.FC<CinematicScrollPanProps> = ({
  children,
  offsetX = 44,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <CinematicScrollPanMotion offsetX={offsetX} className={className}>
      {children}
    </CinematicScrollPanMotion>
  );
};

interface CinematicGoldRuleProps {
  className?: string;
}

export const CinematicGoldRule: React.FC<CinematicGoldRuleProps> = ({ className = '' }) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        className={`h-px w-full bg-gradient-to-r from-transparent via-[#D4AF37]/45 to-transparent ${className}`}
      />
    );
  }

  return (
    <motion.div
      aria-hidden="true"
      initial={{ scaleX: 0, opacity: 0.25 }}
      whileInView={{ scaleX: 1, opacity: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.95, ease: VYORA_EASE }}
      className={`h-[1.5px] w-full origin-center bg-gradient-to-r from-transparent via-[#D4AF37]/85 to-transparent ${className}`}
    />
  );
};

/**
 * Returns true only on desktop/fine-pointer devices with hover capability
 * and when prefers-reduced-motion is not active.
 */
export function useCanHoverMotion(): boolean {
  const prefersReducedMotion = useReducedMotion();
  const [canHover, setCanHover] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setCanHover(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return canHover && !prefersReducedMotion;
}

interface CinematicMaskRevealProps {
  children: React.ReactNode;
  direction?: 'up' | 'left' | 'right';
  delay?: number;
  duration?: number;
  className?: string;
}

/**
 * Luxury gallery curtain reveal using clip-path inset + gentle scale settle.
 * Never leaves content permanently hidden (viewport amount: 'some' + reduced-motion fallback).
 */
export const CinematicMaskReveal: React.FC<CinematicMaskRevealProps> = ({
  children,
  direction = 'up',
  delay = 0,
  duration = 0.82,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initialClip =
    direction === 'left'
      ? 'inset(0% 100% 0% 0%)'
      : direction === 'right'
        ? 'inset(0% 0% 0% 100%)'
        : 'inset(10% 0% 0% 0%)';

  return (
    <motion.div
      initial={{ clipPath: initialClip, opacity: 0.72, scale: 1.03 }}
      whileInView={{ clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration, delay, ease: VYORA_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface CinematicTiltProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  liftY?: number;
  glare?: boolean;
  onPointerEnter?: React.PointerEventHandler<HTMLDivElement>;
  onPointerLeave?: React.PointerEventHandler<HTMLDivElement>;
  onMouseEnter?: React.MouseEventHandler<HTMLDivElement>;
  onMouseLeave?: React.MouseEventHandler<HTMLDivElement>;
  onTouchStart?: React.TouchEventHandler<HTMLDivElement>;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
}

/**
 * Spring-damped 3D perspective tilt wrapper using motion values (zero React re-renders per frame).
 * Automatically disabled on touch devices, coarse pointers, and prefers-reduced-motion.
 */
export const CinematicTiltSurface: React.FC<CinematicTiltProps> = ({
  children,
  className = '',
  maxTilt = 4.2,
  liftY = 5,
  glare = true,
  onPointerEnter,
  onPointerLeave,
  onMouseEnter,
  onMouseLeave,
  onTouchStart,
  onClick
}) => {
  const canHover = useCanHoverMotion();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lastTouchRef = useRef(0);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const active = useMotionValue(0);

  const springConfig = { stiffness: 260, damping: 24, mass: 0.55 };
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [maxTilt, -maxTilt]), springConfig);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-maxTilt, maxTilt]), springConfig);
  const y = useSpring(useTransform(active, [0, 1], [0, -liftY]), springConfig);
  void glare;

  const resetTilt = () => {
    mx.set(0);
    my.set(0);
    active.set(0);
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canHover || e.pointerType === 'touch' || Date.now() - lastTouchRef.current < 700) {
      return;
    }
    const el = wrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mx.set(Math.max(-0.5, Math.min(0.5, nx)));
    my.set(Math.max(-0.5, Math.min(0.5, ny)));
    active.set(1);
  };

  return (
    <div
      ref={wrapperRef}
      style={canHover ? { perspective: 950 } : undefined}
      className="h-full"
      onPointerMove={canHover ? handleMove : undefined}
      onPointerEnter={(e) => {
        if (canHover && e.pointerType !== 'touch' && Date.now() - lastTouchRef.current > 700) {
          active.set(1);
        }
        onPointerEnter?.(e);
      }}
      onPointerLeave={(e) => {
        resetTilt();
        onPointerLeave?.(e);
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={(e) => {
        resetTilt();
        onMouseLeave?.(e);
      }}
      onTouchStart={(e) => {
        lastTouchRef.current = Date.now();
        resetTilt();
        onTouchStart?.(e);
      }}
      onClick={onClick}
    >
      <motion.div
        style={
          canHover
            ? {
                rotateX,
                rotateY,
                y,
                transformStyle: 'preserve-3d',
                willChange: 'transform'
              }
            : undefined
        }
        className={`relative h-full ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
};

interface CinematicTextRevealProps {
  text: string;
  className?: string;
  wordClassName?: string;
  delay?: number;
  stagger?: number;
  immediate?: boolean;
}

/**
 * Staggered word-by-word masked reveal for editorial headlines.
 * Accessible (full text preserved for screen readers via aria-label / aria-hidden spans)
 * and safe under prefers-reduced-motion or slow scroll.
 */
export const CinematicTextReveal: React.FC<CinematicTextRevealProps> = ({
  text,
  className = '',
  wordClassName = '',
  delay = 0.02,
  stagger = 0.045,
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const isInView = useInView(wrapperRef, { once: true, amount: 'some' });
  const shouldReveal = immediate || isInView;
  const words = text.split(' ');

  if (prefersReducedMotion) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span ref={wrapperRef} aria-label={text} className={className}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          aria-hidden="true"
          className="inline-block overflow-hidden align-bottom pb-[0.08em] -mb-[0.08em]"
        >
          <motion.span
            className={`inline-block ${wordClassName}`}
            initial={{ y: '100%', opacity: 0 }}
            animate={shouldReveal ? { y: '0%', opacity: 1 } : { y: '100%', opacity: 0 }}
            transition={{
              duration: 0.48,
              delay: delay + Math.min(idx, 10) * stagger,
              ease: VYORA_EASE
            }}
          >
            {word}
            {idx < words.length - 1 ? '\u00A0' : ''}
          </motion.span>
        </span>
      ))}
    </span>
  );
};

/**
 * Hairline gold scroll-reading progress indicator driven by viewport scroll progress.
 * Zero target ref hydration risk; automatically hidden under prefers-reduced-motion.
 */
export const CinematicScrollProgress: React.FC<{ className?: string }> = ({ className = '' }) => {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  if (prefersReducedMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: '0% 50%' }}
      className={`pointer-events-none fixed top-0 left-0 right-0 z-50 h-[3px] bg-gradient-to-r from-[#5B112B] via-[#D4AF37] to-[#7A1438] shadow-[0_1px_6px_rgba(212,175,55,0.4)] ${className}`}
    />
  );
};

export type CameraDriftDirection =
  | 'push-left'
  | 'pull-right'
  | 'pan-left'
  | 'pan-right'
  | 'drift-up'
  | 'drift-down';

const DRIFT_CLASS_MAP: Record<CameraDriftDirection, string> = {
  'push-left': 'vyora-ken-burns-soft',
  'pull-right': 'vyora-ken-burns-reverse',
  'pan-left': 'vyora-editorial-pan-reverse',
  'pan-right': 'vyora-editorial-pan',
  'drift-up': 'vyora-editorial-drift-up',
  'drift-down': 'vyora-editorial-drift-down'
};

/**
 * Tracks whether a referenced node is near the viewport and the document tab is visible.
 * Uses IntersectionObserver + visibilitychange (zero scroll listeners, zero per-frame React state).
 */
export function useMotionActive(ref: React.RefObject<HTMLElement | null>): boolean {
  const [isVisible, setIsVisible] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [isTabActive, setIsTabActive] = useState(
    () => typeof document === 'undefined' || !document.hidden
  );

  useEffect(() => {
    const node = ref.current;
    if (node && typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        ([entry]) => setIsVisible(entry.isIntersecting),
        { rootMargin: '80px 0px', threshold: 0.01 }
      );
      io.observe(node);
      const onVisibility = () => setIsTabActive(!document.hidden);
      document.addEventListener('visibilitychange', onVisibility);
      return () => {
        io.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }

    const onVisibility = () => setIsTabActive(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [ref]);

  return isVisible && isTabActive;
}

interface CinematicKenBurnsFrameProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  maxScale?: number;
  direction?: CameraDriftDirection;
}

/**
 * Slow GPU-composited directional camera drift for large editorial photography.
 * Automatically pauses when scrolled offscreen or when document.hidden is true,
 * and renders a crisp static frame when prefers-reduced-motion is enabled.
 */
export const CinematicKenBurnsFrame: React.FC<CinematicKenBurnsFrameProps> = ({
  children,
  className = '',
  duration = 18,
  maxScale = 1.06,
  direction = 'push-left'
}) => {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const isActive = useMotionActive(containerRef);
  void maxScale;

  if (prefersReducedMotion) {
    return <div className={`overflow-hidden ${className}`}>{children}</div>;
  }

  return (
    <div
      ref={containerRef}
      data-vyora-motion={isActive ? 'running' : 'paused'}
      className={`overflow-hidden ${className}`}
    >
      <div
        style={{
          animationDuration: `${duration}s`,
          animationPlayState: isActive ? 'running' : 'paused'
        }}
        className={`w-full h-full ${DRIFT_CLASS_MAP[direction]}`}
      >
        {children}
      </div>
    </div>
  );
};

/**
 * Refined hairline gold rule with a subtle centered diamond motif to pace editorial sections.
 */
export const CinematicAmbientDivider: React.FC<{ className?: string }> = ({ className = '' }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div aria-hidden="true" className={`flex items-center justify-center gap-3 ${className}`}>
      {prefersReducedMotion ? (
        <div className="h-[1.5px] flex-1 bg-gradient-to-r from-transparent to-[#C8A464]/75" />
      ) : (
        <motion.div
          initial={{ scaleX: 0, opacity: 0.2 }}
          whileInView={{ scaleX: 1, opacity: 1 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.9, ease: VYORA_EASE }}
          className="h-[1.5px] flex-1 origin-right bg-gradient-to-r from-transparent to-[#C8A464]/80"
        />
      )}
      {prefersReducedMotion ? (
        <span className="h-2 w-2 rotate-45 bg-[#D4AF37] shrink-0" />
      ) : (
        <motion.span
          initial={{ scale: 0, rotate: -45, opacity: 0 }}
          whileInView={{ scale: 1, rotate: 45, opacity: 1 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.52, delay: 0.12, ease: VYORA_EASE }}
          className="h-2 w-2 bg-[#D4AF37] shrink-0"
        />
      )}
      {prefersReducedMotion ? (
        <div className="h-[1.5px] flex-1 bg-gradient-to-l from-transparent to-[#C8A464]/75" />
      ) : (
        <motion.div
          initial={{ scaleX: 0, opacity: 0.2 }}
          whileInView={{ scaleX: 1, opacity: 1 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.9, ease: VYORA_EASE }}
          className="h-[1.5px] flex-1 origin-left bg-gradient-to-l from-transparent to-[#C8A464]/80"
        />
      )}
    </div>
  );
};

interface CinematicEditorialSplitProps {
  media: React.ReactNode;
  content: React.ReactNode;
  reverse?: boolean;
  className?: string;
}

/**
 * Asymmetric editorial split container with gentle opposing reveal choreography.
 */
export const CinematicEditorialSplit: React.FC<CinematicEditorialSplitProps> = ({
  media,
  content,
  reverse = false,
  className = ''
}) => {
  return (
    <div className={`grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center ${className}`}>
      <CinematicReveal
        variant={reverse ? 'slide-right' : 'slide-left'}
        className={`lg:col-span-6 ${reverse ? 'lg:order-2' : 'lg:order-1'}`}
      >
        {media}
      </CinematicReveal>
      <CinematicReveal
        variant={reverse ? 'slide-left' : 'slide-right'}
        delay={0.08}
        className={`lg:col-span-6 ${reverse ? 'lg:order-1' : 'lg:order-2'}`}
      >
        {content}
      </CinematicReveal>
    </div>
  );
};

interface CinematicDepthRevealProps {
  children: React.ReactNode;
  tiltAxis?: 'x' | 'y';
  direction?: 'left' | 'right';
  delay?: number;
  duration?: number;
  className?: string;
  immediate?: boolean;
}

/**
 * Controlled 3D perspective entrance for flagship cards, carousels, and showcase panels.
 * Uses GPU-only transforms with a gentle settle and full prefers-reduced-motion fallback.
 */
export const CinematicDepthReveal: React.FC<CinematicDepthRevealProps> = ({
  children,
  tiltAxis = 'x',
  direction = 'left',
  delay = 0,
  duration = 0.72,
  className = '',
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initial =
    tiltAxis === 'y'
      ? {
          opacity: 0,
          rotateY: direction === 'left' ? 7 : -7,
          x: direction === 'left' ? -18 : 18,
          scale: 0.972
        }
      : {
          opacity: 0,
          rotateX: 7,
          y: 24,
          scale: 0.974
        };

  const animateProps = immediate
    ? { animate: { opacity: 1, rotateX: 0, rotateY: 0, x: 0, y: 0, scale: 1 } }
    : {
        whileInView: { opacity: 1, rotateX: 0, rotateY: 0, x: 0, y: 0, scale: 1 },
        viewport: { once: true, amount: 'some' as const }
      };

  return (
    <div style={{ perspective: '1150px' }} className={className}>
      <motion.div
        initial={initial}
        {...animateProps}
        transition={{ duration, delay, ease: VYORA_EASE }}
        style={{ transformOrigin: tiltAxis === 'y' ? 'center center' : 'center top' }}
      >
        {children}
      </motion.div>
    </div>
  );
};

interface CinematicZoomRevealProps {
  children: React.ReactNode;
  direction?: 'in' | 'out';
  delay?: number;
  duration?: number;
  className?: string;
  immediate?: boolean;
}

/**
 * Film-lens aperture zoom-in or zoom-out reveal for banners, lookbooks, and editorial panels.
 */
export const CinematicZoomReveal: React.FC<CinematicZoomRevealProps> = ({
  children,
  direction = 'out',
  delay = 0,
  duration = 0.78,
  className = '',
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initialScale = direction === 'in' ? 0.955 : 1.035;
  const animateProps = immediate
    ? { animate: { opacity: 1, scale: 1, y: 0 } }
    : {
        whileInView: { opacity: 1, scale: 1, y: 0 },
        viewport: { once: true, amount: 'some' as const }
      };

  return (
    <div className={`overflow-x-clip ${className}`}>
      <motion.div
        initial={{ opacity: 0, scale: initialScale, y: direction === 'in' ? 14 : 8 }}
        {...animateProps}
        transition={{ duration, delay, ease: VYORA_EASE }}
      >
        {children}
      </motion.div>
    </div>
  );
};

interface CinematicLightTrailProps {
  className?: string;
  delay?: number;
}

/**
 * Scroll-triggered gold hairline draw with a single refined champagne glint sweep.
 * Respects prefers-reduced-motion by rendering a crisp static gold divider.
 */
export const CinematicLightTrail: React.FC<CinematicLightTrailProps> = ({
  className = '',
  delay = 0.04
}) => {
  const prefersReducedMotion = useReducedMotion();
  const hasExplicitPosition = /(?:^|\s)(?:absolute|fixed|sticky|relative)(?:\s|$)/.test(className);
  const positionClass = hasExplicitPosition ? '' : 'relative';

  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none h-[1.5px] w-full bg-gradient-to-r from-[#C9A24B]/15 via-[#D4AF37]/65 to-[#C9A24B]/15 ${positionClass} ${className}`.trim()}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none h-[1.5px] w-full overflow-hidden ${positionClass} ${className}`.trim()}
    >
      <motion.div
        initial={{ scaleX: 0, opacity: 0.25 }}
        whileInView={{ scaleX: 1, opacity: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.9, delay, ease: VYORA_EASE }}
        className="relative h-full w-full origin-left bg-gradient-to-r from-[#C9A24B]/20 via-[#D4AF37]/80 to-[#C9A24B]/25"
      >
        <motion.span
          initial={{ x: '-35%', opacity: 0 }}
          whileInView={{ x: '135%', opacity: [0, 1, 0.85, 0] }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 1.15, delay: delay + 0.16, ease: VYORA_EASE }}
          className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#F6DF98] to-transparent"
        />
      </motion.div>
    </div>
  );
};

interface CinematicFocusRevealProps {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  blurPx?: number;
  y?: number;
  className?: string;
  immediate?: boolean;
}

/**
 * Cinema lens rack-focus pull entrance: gentle defocus-to-sharp settle with minimal scale drift.
 * GPU-safe, zero layout shift, full prefers-reduced-motion compliance.
 */
export const CinematicFocusReveal: React.FC<CinematicFocusRevealProps> = ({
  children,
  delay = 0,
  duration = 0.68,
  blurPx = 6,
  y = 12,
  className = '',
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initial = {
    opacity: 0,
    y,
    scale: 0.988,
    filter: `blur(${blurPx}px)`
  };
  const target = {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)'
  };

  if (immediate) {
    return (
      <motion.div
        initial={initial}
        animate={target}
        transition={{ duration, delay, ease: VYORA_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={initial}
      whileInView={target}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration, delay, ease: VYORA_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface CinematicCurtainFrameProps {
  children: React.ReactNode;
  direction?: 'left' | 'right' | 'up';
  delay?: number;
  duration?: number;
  className?: string;
}

/**
 * Gallery shutter reveal using clip-path and GPU scale settle (no light streak/glint).
 */
export const CinematicCurtainFrame: React.FC<CinematicCurtainFrameProps> = ({
  children,
  direction = 'left',
  delay = 0,
  duration = 0.82,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();
  const hasExplicitPosition = /(?:^|\s)(?:absolute|fixed|sticky|relative)(?:\s|$)/.test(className);
  const positionClass = hasExplicitPosition ? '' : 'relative';

  if (prefersReducedMotion) {
    return <div className={`${positionClass} overflow-hidden ${className}`.trim()}>{children}</div>;
  }

  const initialClip =
    direction === 'left'
      ? 'inset(0% 100% 0% 0%)'
      : direction === 'right'
        ? 'inset(0% 0% 0% 100%)'
        : 'inset(100% 0% 0% 0%)';

  return (
    <div className={`${positionClass} overflow-hidden ${className}`.trim()}>
      <motion.div
        initial={{ clipPath: initialClip, scale: 1.07 }}
        whileInView={{ clipPath: 'inset(0% 0% 0% 0%)', scale: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration, delay, ease: VYORA_EASE }}
        className="w-full h-full will-change-[clip-path,transform]"
      >
        {children}
      </motion.div>
    </div>
  );
};

interface CinematicScrollApertureProps {
  children: React.ReactNode;
  direction?: 'left' | 'right' | 'center' | 'up';
  zoomFrom?: number;
  shiftY?: number;
  shiftX?: number;
  className?: string;
}

const CinematicScrollApertureMotion: React.FC<CinematicScrollApertureProps> = ({
  children,
  direction = 'center',
  zoomFrom = 1.18,
  shiftY = 34,
  shiftX = 0,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });

  const uncropped = zoomFrom <= 1 && shiftX === 0 && shiftY === 0;
  const clipFrom =
    direction === 'left'
      ? 'inset(0% 20% 0% 0%)'
      : direction === 'right'
        ? 'inset(0% 0% 0% 20%)'
        : direction === 'up'
          ? 'inset(16% 0% 0% 0%)'
          : 'inset(9% 9% 9% 9%)';

  const safeEndScale = 1.04 + Math.min(0.16, (Math.abs(shiftX) + Math.abs(shiftY)) / 240);
  const clipPath = useTransform(scrollYProgress, [0, 0.36, 0.72, 1], [
    clipFrom,
    'inset(0% 0% 0% 0%)',
    'inset(0% 0% 0% 0%)',
    direction === 'center' ? 'inset(4% 4% 4% 4%)' : 'inset(0% 0% 0% 0%)'
  ]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [Math.max(zoomFrom, safeEndScale + 0.08), safeEndScale + 0.02, safeEndScale]);
  const y = useTransform(scrollYProgress, [0, 1], [-shiftY, shiftY]);
  const x = useTransform(scrollYProgress, [0, 1], [-shiftX, shiftX]);

  if (uncropped) {
    return (
      <div ref={ref} className={`relative overflow-hidden ${className}`}>
        <motion.div
          initial={{ opacity: 0.78 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.55, ease: VYORA_EASE }}
          className="w-full h-full"
        >
          {children}
        </motion.div>
      </div>
    );
  }

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      <motion.div
        style={{ clipPath, scale, y, ...(shiftX !== 0 ? { x } : {}), willChange: 'clip-path, transform' }}
        className="w-full h-full"
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Scroll-progress-linked directional image mask + optical zoom + lateral/vertical camera sweep.
 * Continuously responds to scroll position without trapping or layout shift.
 */
export const CinematicScrollAperture: React.FC<CinematicScrollApertureProps> = ({
  children,
  direction = 'center',
  zoomFrom = 1.18,
  shiftY = 34,
  shiftX = 0,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={`relative overflow-hidden ${className}`}>{children}</div>;
  }

  return (
    <CinematicScrollApertureMotion
      direction={direction}
      zoomFrom={zoomFrom}
      shiftY={shiftY}
      shiftX={shiftX}
      className={className}
    >
      {children}
    </CinematicScrollApertureMotion>
  );
};

interface CinematicParallaxSplitProps {
  media: React.ReactNode;
  content: React.ReactNode;
  reverse?: boolean;
  mediaOffset?: number;
  contentOffset?: number;
  className?: string;
}

const CinematicParallaxSplitMotion: React.FC<CinematicParallaxSplitProps> = ({
  media,
  content,
  reverse = false,
  mediaOffset = 40,
  contentOffset = -26,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });

  const mediaY = useTransform(scrollYProgress, [0, 1], [-mediaOffset, mediaOffset]);
  const contentY = useTransform(scrollYProgress, [0, 1], [-contentOffset, contentOffset]);
  const mediaScale = useTransform(scrollYProgress, [0, 0.5, 1], [1.05, 1.0, 1.035]);

  return (
    <div
      ref={ref}
      className={`grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center ${className}`}
    >
      <motion.div
        style={{ y: mediaY, scale: mediaScale, willChange: 'transform' }}
        className={`lg:col-span-6 ${reverse ? 'lg:order-2' : 'lg:order-1'}`}
      >
        {media}
      </motion.div>
      <motion.div
        style={{ y: contentY, willChange: 'transform' }}
        className={`lg:col-span-6 ${reverse ? 'lg:order-1' : 'lg:order-2'}`}
      >
        {content}
      </motion.div>
    </div>
  );
};

/**
 * Synchronized counter-directional parallax split for paired editorial media and text.
 */
export const CinematicParallaxSplit: React.FC<CinematicParallaxSplitProps> = ({
  media,
  content,
  reverse = false,
  mediaOffset = 40,
  contentOffset = -26,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center ${className}`}>
        <div className={`lg:col-span-6 ${reverse ? 'lg:order-2' : 'lg:order-1'}`}>{media}</div>
        <div className={`lg:col-span-6 ${reverse ? 'lg:order-1' : 'lg:order-2'}`}>{content}</div>
      </div>
    );
  }

  return (
    <CinematicParallaxSplitMotion
      media={media}
      content={content}
      reverse={reverse}
      mediaOffset={mediaOffset}
      contentOffset={contentOffset}
      className={className}
    />
  );
};

interface CinematicPinnedStoryFrameProps {
  media: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  mediaClassName?: string;
  contentClassName?: string;
  reverse?: boolean;
}

const CinematicPinnedStoryFrameMotion: React.FC<CinematicPinnedStoryFrameProps> = ({
  media,
  children,
  className = '',
  mediaClassName = '',
  contentClassName = '',
  reverse = false
}) => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 85%', 'end 20%']
  });

  const mediaScale = useTransform(scrollYProgress, [0, 0.5, 1], [1.15, 1.06, 1.13]);
  const mediaClip = useTransform(scrollYProgress, [0, 0.28, 1], [
    reverse ? 'inset(0% 0% 0% 14%)' : 'inset(0% 14% 0% 0%)',
    'inset(0% 0% 0% 0%)',
    'inset(0% 0% 0% 0%)'
  ]);
  const mediaY = useTransform(scrollYProgress, [0, 1], [24, -24]);
  const progressScale = useTransform(scrollYProgress, [0, 1], [0.05, 1]);

  return (
    <div
      ref={sectionRef}
      className={`grid grid-cols-1 lg:grid-cols-12 items-stretch ${className}`}
    >
      <div
        className={`${reverse ? 'lg:order-2' : 'lg:order-1'} lg:col-span-5 relative ${mediaClassName}`}
      >
        <div className="lg:sticky lg:top-32 h-full lg:h-[min(560px,calc(100vh-9.5rem))] overflow-hidden">
          <motion.div
            style={{ scale: mediaScale, clipPath: mediaClip, y: mediaY, willChange: 'clip-path, transform' }}
            className="w-full h-full"
          >
            {media}
          </motion.div>
          <div
            aria-hidden="true"
            className="pointer-events-none hidden lg:block absolute inset-x-0 bottom-0 h-[2px] bg-white/15"
          >
            <motion.div
              style={{ scaleX: progressScale }}
              className="h-full w-full origin-left bg-[#D4AF37]"
            />
          </div>
        </div>
      </div>

      <div
        className={`${reverse ? 'lg:order-1' : 'lg:order-2'} lg:col-span-7 ${contentClassName}`}
      >
        {children}
      </div>
    </div>
  );
};

/**
 * Controlled desktop-pinned storytelling layout: media stays sticky on lg+ screens with
 * scroll-linked scale, crop aperture, and hairline progress rule while copy flows naturally.
 * Mobile and reduced-motion devices render a natural unpinned stack with zero scroll trapping.
 */
export const CinematicPinnedStoryFrame: React.FC<CinematicPinnedStoryFrameProps> = ({
  media,
  children,
  className = '',
  mediaClassName = '',
  contentClassName = '',
  reverse = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <div className={`grid grid-cols-1 lg:grid-cols-12 items-stretch ${className}`}>
        <div className={`${reverse ? 'lg:order-2' : 'lg:order-1'} lg:col-span-5 relative overflow-hidden ${mediaClassName}`}>
          {media}
        </div>
        <div className={`${reverse ? 'lg:order-1' : 'lg:order-2'} lg:col-span-7 ${contentClassName}`}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <CinematicPinnedStoryFrameMotion
      media={media}
      className={className}
      mediaClassName={mediaClassName}
      contentClassName={contentClassName}
      reverse={reverse}
    >
      {children}
    </CinematicPinnedStoryFrameMotion>
  );
};

/**
 * Seamless overlapping transition seam connecting adjacent editorial bands cleanly
 * without blank vertical space or layout collisions.
 */
export const CinematicSectionOverlap: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`relative z-10 -mt-3 sm:-mt-5 ${className}`}>{children}</div>
);

interface CinematicDollyFrameProps {
  children: React.ReactNode;
  mode?: 'in' | 'out' | 'push-settle' | 'pull-settle';
  panX?: number;
  panY?: number;
  tiltDeg?: number;
  className?: string;
}

const CinematicDollyFrameMotion: React.FC<CinematicDollyFrameProps> = ({
  children,
  mode = 'out',
  panX = 0,
  panY = 18,
  tiltDeg = 0,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });

  // Maintain enough scale overscan so horizontal/vertical tracking and perspective tilt never expose edges.
  const overscan = Math.min(0.26, (Math.abs(panX) + Math.abs(panY)) / 185 + Math.abs(tiltDeg) * 0.022);
  const baseScale = 1.06 + overscan;
  const peakScale = baseScale + 0.125;

  const scale = useTransform(
    scrollYProgress,
    mode === 'push-settle' || mode === 'pull-settle' ? [0, 0.5, 1] : [0, 1],
    mode === 'in'
      ? [baseScale, peakScale]
      : mode === 'push-settle'
        ? [peakScale, baseScale + 0.015, peakScale - 0.025]
        : mode === 'pull-settle'
          ? [baseScale, peakScale - 0.01, baseScale + 0.02]
          : [peakScale, baseScale]
  );
  const x = useTransform(scrollYProgress, [0, 1], [-panX, panX]);
  const y = useTransform(scrollYProgress, [0, 1], [panY, -panY]);
  const rotateY = useTransform(scrollYProgress, [0, 1], [-tiltDeg, tiltDeg]);

  return (
    <div
      ref={ref}
      style={tiltDeg !== 0 ? { perspective: 1200 } : undefined}
      className={`relative overflow-hidden ${className}`}
    >
      <motion.div
        style={{
          scale,
          x,
          y,
          ...(tiltDeg !== 0 ? { rotateY } : {}),
          willChange: 'transform'
        }}
        className="w-full h-full"
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Scroll-linked controlled camera dolly (in / out / push-settle / pull-settle) with optional
 * horizontal/vertical tracking and subtle perspective sweep. Automatically overscans scale to prevent edge gaps.
 */
export const CinematicDollyFrame: React.FC<CinematicDollyFrameProps> = ({
  children,
  mode = 'out',
  panX = 0,
  panY = 18,
  tiltDeg = 0,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={`relative overflow-hidden ${className}`}>{children}</div>;
  }

  return (
    <CinematicDollyFrameMotion
      mode={mode}
      panX={panX}
      panY={panY}
      tiltDeg={tiltDeg}
      className={className}
    >
      {children}
    </CinematicDollyFrameMotion>
  );
};

interface CinematicSplitImageRevealProps {
  children: React.ReactNode;
  orientation?: 'horizontal' | 'vertical';
  tone?: 'wine' | 'ivory';
  delay?: number;
  duration?: number;
  className?: string;
}

/**
 * Luxury editorial split-shutter reveal using two parting matte blades (no glow or shimmer)
 * synchronized with a gentle optical scale settle on the underlying photograph.
 */
export const CinematicSplitImageReveal: React.FC<CinematicSplitImageRevealProps> = ({
  children,
  orientation = 'vertical',
  tone = 'wine',
  delay = 0.04,
  duration = 0.92,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();
  const hasExplicitPosition = /(?:^|\s)(?:absolute|fixed|sticky|relative)(?:\s|$)/.test(className);
  const positionClass = hasExplicitPosition ? '' : 'relative';

  if (prefersReducedMotion) {
    return <div className={`${positionClass} overflow-hidden ${className}`.trim()}>{children}</div>;
  }

  const bladeBg = tone === 'ivory' ? 'bg-[#FAF7F5]' : 'bg-[#22050B]';
  const isVertical = orientation === 'vertical';

  return (
    <div className={`${positionClass} overflow-hidden ${className}`.trim()}>
      <motion.div
        initial={{ scale: 1.16, opacity: 0.88 }}
        whileInView={{ scale: 1, opacity: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration, delay, ease: VYORA_EASE }}
        className="w-full h-full will-change-transform"
      >
        {children}
      </motion.div>

      <motion.div
        aria-hidden="true"
        initial={isVertical ? { x: '0%' } : { y: '0%' }}
        whileInView={isVertical ? { x: '-102%' } : { y: '-102%' }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: duration * 0.88, delay, ease: VYORA_EASE }}
        className={`pointer-events-none absolute z-10 ${bladeBg} ${
          isVertical
            ? 'inset-y-0 left-0 w-1/2 border-r border-[#C9A24B]/55'
            : 'inset-x-0 top-0 h-1/2 border-b border-[#C9A24B]/55'
        }`}
      />
      <motion.div
        aria-hidden="true"
        initial={isVertical ? { x: '0%' } : { y: '0%' }}
        whileInView={isVertical ? { x: '102%' } : { y: '102%' }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: duration * 0.88, delay, ease: VYORA_EASE }}
        className={`pointer-events-none absolute z-10 ${bladeBg} ${
          isVertical
            ? 'inset-y-0 right-0 w-1/2 border-l border-[#C9A24B]/55'
            : 'inset-x-0 bottom-0 h-1/2 border-t border-[#C9A24B]/55'
        }`}
      />
    </div>
  );
};

interface CinematicChapterParallaxProps {
  children: React.ReactNode;
  offsetY?: number;
  offsetX?: number;
  className?: string;
}

const CinematicChapterParallaxMotion: React.FC<CinematicChapterParallaxProps> = ({
  children,
  offsetY = 24,
  offsetX = 0,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });
  const y = useTransform(scrollYProgress, [0, 1], [offsetY, -offsetY]);
  const x = useTransform(scrollYProgress, [0, 1], [-offsetX, offsetX]);

  return (
    <div ref={ref} className={`overflow-x-clip ${className}`}>
      <motion.div style={{ y, x, willChange: 'transform' }}>
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Scroll-linked optical depth plane for typography and editorial copy paired beside imagery.
 * Drives GPU transforms directly via MotionValues (zero React re-renders per scroll frame).
 */
export const CinematicChapterParallax: React.FC<CinematicChapterParallaxProps> = ({
  children,
  offsetY = 24,
  offsetX = 0,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <CinematicChapterParallaxMotion offsetY={offsetY} offsetX={offsetX} className={className}>
      {children}
    </CinematicChapterParallaxMotion>
  );
};
