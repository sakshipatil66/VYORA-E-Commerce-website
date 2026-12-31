import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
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
  'fade-up': { opacity: 0, y: 30 },
  'fade-in': { opacity: 0, y: 10 },
  'scale-in': { opacity: 0, scale: 0.94, y: 12 },
  'slide-left': { opacity: 0, x: -38 },
  'slide-right': { opacity: 0, x: 38 }
};

export const CinematicReveal: React.FC<CinematicRevealProps> = ({
  children,
  variant = 'fade-up',
  delay = 0,
  duration = 0.56,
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
  staggerDelay = 0.05,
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
      ? { opacity: 0, x: -28, y: 8 }
      : direction === 'right'
        ? { opacity: 0, x: 28, y: 8 }
        : { opacity: 0, y: 24, scale: 0.98 };

  return (
    <motion.div
      variants={{
        hidden,
        visible: {
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          transition: { duration: 0.56, ease: VYORA_EASE }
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
      <motion.div style={{ y, willChange: 'transform' }} className="w-full h-full scale-[1.08]">
        {children}
      </motion.div>
    </div>
  );
};

export const CinematicParallax: React.FC<CinematicParallaxProps> = ({
  children,
  offset = 24,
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
  offsetX = 28,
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
  offsetX = 28,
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
      initial={{ scaleX: 0, opacity: 0.3 }}
      whileInView={{ scaleX: 1, opacity: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.85, ease: VYORA_EASE }}
      className={`h-px w-full origin-center bg-gradient-to-r from-transparent via-[#D4AF37]/50 to-transparent ${className}`}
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
  delay = 0.04,
  stagger = 0.045,
  immediate = false
}) => {
  const prefersReducedMotion = useReducedMotion();
  const words = text.split(' ');

  if (prefersReducedMotion) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span aria-label={text} className={className}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          aria-hidden="true"
          className="inline-block overflow-hidden align-bottom pb-[0.06em] -mb-[0.06em]"
        >
          <motion.span
            className={`inline-block ${wordClassName}`}
            initial={{ y: '72%', opacity: 0.25 }}
            {...(immediate
              ? { animate: { y: '0%', opacity: 1 } }
              : {
                  whileInView: { y: '0%', opacity: 1 },
                  viewport: { once: true, amount: 'some' }
                })}
            transition={{
              duration: 0.48,
              delay: delay + idx * stagger,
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
      className={`pointer-events-none fixed top-0 left-0 right-0 z-50 h-[2px] bg-gradient-to-r from-[#5B112B] via-[#D4AF37] to-[#7A1438] ${className}`}
    />
  );
};

interface CinematicKenBurnsFrameProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  maxScale?: number;
}

/**
 * Slow GPU-composited Ken Burns drift for editorial hero photography (no video required).
 * Renders a crisp static frame when prefers-reduced-motion is enabled.
 */
export const CinematicKenBurnsFrame: React.FC<CinematicKenBurnsFrameProps> = ({
  children,
  className = '',
  duration = 18,
  maxScale = 1.06
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={`overflow-hidden ${className}`}>{children}</div>;
  }

  return (
    <div className={`overflow-hidden ${className}`}>
      <motion.div
        className="w-full h-full will-change-transform"
        initial={{ scale: 1.01, x: '0%', y: '0%' }}
        animate={{
          scale: [1.01, maxScale, 1.02],
          x: ['0%', '-1.2%', '0.6%', '0%'],
          y: ['0%', '-0.8%', '0.4%', '0%']
        }}
        transition={{
          duration,
          repeat: Infinity,
          ease: 'easeInOut'
        }}
      >
        {children}
      </motion.div>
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
        <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#C8A464]/55" />
      ) : (
        <motion.div
          initial={{ scaleX: 0, opacity: 0.25 }}
          whileInView={{ scaleX: 1, opacity: 1 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.72, ease: VYORA_EASE }}
          className="h-px flex-1 origin-right bg-gradient-to-r from-transparent to-[#C8A464]/55"
        />
      )}
      <span className="h-1.5 w-1.5 rotate-45 bg-[#D4AF37]/80 shrink-0" />
      {prefersReducedMotion ? (
        <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#C8A464]/55" />
      ) : (
        <motion.div
          initial={{ scaleX: 0, opacity: 0.25 }}
          whileInView={{ scaleX: 1, opacity: 1 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.72, ease: VYORA_EASE }}
          className="h-px flex-1 origin-left bg-gradient-to-l from-transparent to-[#C8A464]/55"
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
 * Thin static gold brand accent rule (luminous streak animation removed).
 */
export const CinematicLightTrail: React.FC<CinematicLightTrailProps> = ({
  className = ''
}) => {
  const hasExplicitPosition = /(?:^|\s)(?:absolute|fixed|sticky|relative)(?:\s|$)/.test(className);
  const positionClass = hasExplicitPosition ? '' : 'relative';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none h-px w-full bg-[#C9A24B]/30 ${positionClass} ${className}`.trim()}
    />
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
  className?: string;
}

const CinematicScrollApertureMotion: React.FC<CinematicScrollApertureProps> = ({
  children,
  direction = 'center',
  zoomFrom = 1.12,
  shiftY = 24,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });

  const clipFrom =
    direction === 'left'
      ? 'inset(0% 14% 0% 0%)'
      : direction === 'right'
        ? 'inset(0% 0% 0% 14%)'
        : direction === 'up'
          ? 'inset(12% 0% 0% 0%)'
          : 'inset(6% 6% 6% 6%)';

  const clipPath = useTransform(scrollYProgress, [0, 0.38, 0.72, 1], [
    clipFrom,
    'inset(0% 0% 0% 0%)',
    'inset(0% 0% 0% 0%)',
    direction === 'center' ? 'inset(3% 3% 3% 3%)' : 'inset(0% 0% 0% 0%)'
  ]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [zoomFrom, 1.02, 1.0]);
  const y = useTransform(scrollYProgress, [0, 1], [-shiftY, shiftY]);

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      <motion.div
        style={{ clipPath, scale, y, willChange: 'clip-path, transform' }}
        className="w-full h-full"
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Scroll-progress-linked directional image mask + scale/crop transition.
 * Continuously responds to scroll position without trapping or layout shift.
 */
export const CinematicScrollAperture: React.FC<CinematicScrollApertureProps> = ({
  children,
  direction = 'center',
  zoomFrom = 1.12,
  shiftY = 24,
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
  mediaOffset = 28,
  contentOffset = -18,
  className = ''
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });

  const mediaY = useTransform(scrollYProgress, [0, 1], [-mediaOffset, mediaOffset]);
  const contentY = useTransform(scrollYProgress, [0, 1], [-contentOffset, contentOffset]);

  return (
    <div
      ref={ref}
      className={`grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center ${className}`}
    >
      <motion.div
        style={{ y: mediaY, willChange: 'transform' }}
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
  mediaOffset = 28,
  contentOffset = -18,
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

  const mediaScale = useTransform(scrollYProgress, [0, 0.5, 1], [1.08, 1.0, 1.04]);
  const mediaClip = useTransform(scrollYProgress, [0, 0.25, 1], [
    reverse ? 'inset(0% 0% 0% 8%)' : 'inset(0% 8% 0% 0%)',
    'inset(0% 0% 0% 0%)',
    'inset(0% 0% 0% 0%)'
  ]);
  const mediaY = useTransform(scrollYProgress, [0, 1], [16, -16]);
  const progressScale = useTransform(scrollYProgress, [0, 1], [0.05, 1]);

  return (
    <div
      ref={sectionRef}
      className={`grid grid-cols-1 lg:grid-cols-12 items-stretch ${className}`}
    >
      <div
        className={`${reverse ? 'lg:order-2' : 'lg:order-1'} lg:col-span-5 relative ${mediaClassName}`}
      >
        <div className="lg:sticky lg:top-24 h-full lg:h-[min(560px,calc(100vh-7.5rem))] overflow-hidden">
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


