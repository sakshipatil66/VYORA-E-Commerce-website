import React, { useEffect, useRef, useState } from 'react';
import { animate, useInView, useReducedMotion } from 'motion/react';
import { VYORA_EASE } from './CinematicMotion';

export interface AnimatedNumberProps {
  value: number;
  /** Decimal places to display (e.g. 2 for 4.92 ratings). Defaults to 0. */
  decimals?: number;
  /** Text rendered immediately before the formatted number. */
  prefix?: string;
  /** Text rendered immediately after the formatted number (e.g. '+', '%'). */
  suffix?: string;
  /** Locale used for thousands grouping (defaults to 'en-IN'). Set false to disable grouping. */
  locale?: string | false;
  /** Duration of the count animation in seconds. */
  duration?: number;
  /**
   * 'reveal' (default): animates from 0 to value once when entering the viewport.
   * 'live': renders the real initial value immediately on mount and smoothly
   * transitions whenever the underlying value changes (ideal for cart/wishlist badges
   * and live filter result counts).
   */
  mode?: 'reveal' | 'live';
  className?: string;
}

const formatAnimatedValue = (
  val: number,
  decimals: number,
  locale: string | false
): string => {
  const safeVal = Number.isFinite(val) ? val : 0;
  const fixed = decimals > 0 ? safeVal : Math.round(safeVal);
  if (locale === false) {
    return fixed.toFixed(decimals);
  }
  return fixed.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
};

/**
 * Accessible, compositor-friendly counting numeral using Motion's imperative animate().
 * - Animates from 0 once on viewport entry in 'reveal' mode (never restarts on scroll).
 * - Immediately reflects initial data and smoothly interpolates updates in 'live' mode.
 * - Preserves exact final value for screen readers and prefers-reduced-motion users.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  locale = 'en-IN',
  duration = 0.95,
  mode = 'reveal',
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, amount: 'some' });
  const safeTarget = Number.isFinite(value) ? value : 0;

  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion || mode === 'live' ? safeTarget : 0
  );
  const hasRevealedRef = useRef(mode === 'live');
  const currentValueRef = useRef<number>(
    prefersReducedMotion || mode === 'live' ? safeTarget : 0
  );

  useEffect(() => {
    if (prefersReducedMotion) {
      currentValueRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    if (mode === 'reveal' && !hasRevealedRef.current) {
      if (!isInView) return;
      hasRevealedRef.current = true;
      const startFrom = 0;
      currentValueRef.current = startFrom;
      const controls = animate(startFrom, safeTarget, {
        duration,
        ease: VYORA_EASE,
        onUpdate: (latest) => {
          currentValueRef.current = latest;
          setDisplayValue(latest);
        },
        onComplete: () => {
          currentValueRef.current = safeTarget;
          setDisplayValue(safeTarget);
        }
      });
      return () => controls.stop();
    }

    // Either live mode or subsequent update after initial reveal
    const from = currentValueRef.current;
    if (Math.abs(from - safeTarget) < 0.0001) {
      setDisplayValue(safeTarget);
      return;
    }
    const controls = animate(from, safeTarget, {
      duration: mode === 'live' ? Math.min(duration, 0.38) : Math.min(duration, 0.55),
      ease: VYORA_EASE,
      onUpdate: (latest) => {
        currentValueRef.current = latest;
        setDisplayValue(latest);
      },
      onComplete: () => {
        currentValueRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    });
    return () => controls.stop();
  }, [safeTarget, isInView, prefersReducedMotion, mode, duration]);

  const exactLabel = `${prefix}${formatAnimatedValue(safeTarget, decimals, locale)}${suffix}`;
  const visibleText = `${prefix}${formatAnimatedValue(
    prefersReducedMotion ? safeTarget : displayValue,
    decimals,
    locale
  )}${suffix}`;

  return (
    <span ref={ref} className={`tabular-nums ${className}`} aria-label={exactLabel}>
      <span aria-hidden="true">{visibleText}</span>
    </span>
  );
};
