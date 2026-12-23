import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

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
  'fade-up': { opacity: 0, y: 20 },
  'fade-in': { opacity: 0 },
  'scale-in': { opacity: 0, scale: 0.97 },
  'slide-left': { opacity: 0, x: -20 },
  'slide-right': { opacity: 0, x: 20 }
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
}

export const CinematicStaggerItem: React.FC<CinematicStaggerItemProps> = ({
  children,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.45, ease: VYORA_EASE }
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

export const CinematicParallax: React.FC<CinematicParallaxProps> = ({
  children,
  offset = 24,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);

  if (prefersReducedMotion) {
    return <div className={`overflow-hidden ${className}`}>{children}</div>;
  }

  return (
    <div ref={ref} className={`overflow-hidden ${className}`}>
      <motion.div style={{ y, willChange: 'transform' }} className="w-full h-full scale-[1.08]">
        {children}
      </motion.div>
    </div>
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
