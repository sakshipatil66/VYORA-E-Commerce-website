import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

export type AtmosphereVariant = 'wine' | 'plum' | 'champagne' | 'ivory';
export type AtmosphereIntensity = 'subtle' | 'medium' | 'dramatic';
export type AtmospherePreset =
  | 'hero'
  | 'trending'
  | 'fashion'
  | 'jewellery'
  | 'electronics'
  | 'home'
  | 'beauty'
  | 'gifting'
  | 'footer'
  | 'grid-minimal';
export type AtmosphereToneOverride = 'rose-aurora' | 'burgundy-aurora' | 'sunlight';

interface CinematicAtmosphereProps {
  preset?: AtmospherePreset;
  variant?: AtmosphereVariant;
  intensity?: AtmosphereIntensity;
  toneOverride?: AtmosphereToneOverride;
  className?: string;
  particles?: boolean;
  silk?: boolean;
  spotlights?: boolean;
  volumetric?: boolean;
  liquidGold?: boolean;
  velvet?: boolean;
  glassRefraction?: boolean;
  constellation?: boolean;
  aurora?: boolean;
  luminousLines?: boolean;
  sunlight?: boolean;
  interactive?: boolean;
  pointerHostRef?: React.RefObject<HTMLElement | null>;
  blendMode?: 'normal' | 'screen-lights';
}

interface PresetConfig {
  variant: AtmosphereVariant;
  intensity: AtmosphereIntensity;
  toneOverride?: AtmosphereToneOverride;
  silk: boolean;
  spotlights: boolean;
  volumetric: boolean;
  particles: boolean;
  liquidGold: boolean;
  velvet: boolean;
  glassRefraction: boolean;
  constellation: boolean;
  aurora: boolean;
  luminousLines: boolean;
  sunlight: boolean;
  interactive: boolean;
}

const PRESET_RECIPES: Record<AtmospherePreset, PresetConfig> = {
  // Hero: flowing silk + volumetric lighting + golden dust (Hero also layers GoldenParticlesLayer)
  hero: {
    variant: 'wine',
    intensity: 'dramatic',
    silk: true,
    spotlights: true,
    volumetric: true,
    particles: false,
    liquidGold: false,
    velvet: true,
    glassRefraction: false,
    constellation: false,
    aurora: false,
    luminousLines: false,
    sunlight: false,
    interactive: true
  },
  // Trending: subtle burgundy aurora + gold particles
  trending: {
    variant: 'ivory',
    intensity: 'medium',
    toneOverride: 'burgundy-aurora',
    silk: false,
    spotlights: false,
    volumetric: false,
    particles: true,
    liquidGold: false,
    velvet: false,
    glassRefraction: false,
    constellation: false,
    aurora: true,
    luminousLines: false,
    sunlight: false,
    interactive: true
  },
  // Fashion: velvet depth + cinematic spotlight
  fashion: {
    variant: 'wine',
    intensity: 'medium',
    silk: false,
    spotlights: true,
    volumetric: true,
    particles: false,
    liquidGold: false,
    velvet: true,
    glassRefraction: false,
    constellation: false,
    aurora: false,
    luminousLines: false,
    sunlight: false,
    interactive: true
  },
  // Jewellery: liquid gold + glass refraction
  jewellery: {
    variant: 'champagne',
    intensity: 'medium',
    silk: false,
    spotlights: false,
    volumetric: false,
    particles: true,
    liquidGold: true,
    velvet: false,
    glassRefraction: true,
    constellation: false,
    aurora: false,
    luminousLines: false,
    sunlight: false,
    interactive: true
  },
  // Electronics: dark plum + controlled luminous lines
  electronics: {
    variant: 'plum',
    intensity: 'medium',
    silk: false,
    spotlights: true,
    volumetric: false,
    particles: false,
    liquidGold: false,
    velvet: true,
    glassRefraction: false,
    constellation: true,
    aurora: false,
    luminousLines: true,
    sunlight: false,
    interactive: true
  },
  // Home & Living: warm cream + soft sunlight
  home: {
    variant: 'champagne',
    intensity: 'subtle',
    toneOverride: 'sunlight',
    silk: false,
    spotlights: true,
    volumetric: false,
    particles: false,
    liquidGold: false,
    velvet: false,
    glassRefraction: false,
    constellation: false,
    aurora: false,
    luminousLines: false,
    sunlight: true,
    interactive: false
  },
  // Beauty: ivory + rose aurora
  beauty: {
    variant: 'ivory',
    intensity: 'medium',
    toneOverride: 'rose-aurora',
    silk: false,
    spotlights: false,
    volumetric: false,
    particles: false,
    liquidGold: false,
    velvet: false,
    glassRefraction: false,
    constellation: false,
    aurora: true,
    luminousLines: false,
    sunlight: false,
    interactive: true
  },
  // Gifting: champagne glow + golden particles + subtle constellation
  gifting: {
    variant: 'champagne',
    intensity: 'dramatic',
    silk: false,
    spotlights: true,
    volumetric: true,
    particles: true,
    liquidGold: true,
    velvet: false,
    glassRefraction: false,
    constellation: true,
    aurora: false,
    luminousLines: false,
    sunlight: false,
    interactive: true
  },
  // Footer: deep burgundy + silk + gold atmosphere + subtle constellation
  footer: {
    variant: 'wine',
    intensity: 'dramatic',
    silk: true,
    spotlights: true,
    volumetric: true,
    particles: true,
    liquidGold: false,
    velvet: true,
    glassRefraction: false,
    constellation: true,
    aurora: false,
    luminousLines: false,
    sunlight: false,
    interactive: true
  },
  // Product grids: minimal neutral backdrop so product photography stays razor-sharp
  'grid-minimal': {
    variant: 'ivory',
    intensity: 'subtle',
    silk: false,
    spotlights: false,
    volumetric: false,
    particles: false,
    liquidGold: false,
    velvet: false,
    glassRefraction: false,
    constellation: false,
    aurora: false,
    luminousLines: false,
    sunlight: true,
    interactive: false
  }
};

interface ParticleSpec {
  left: string;
  top: string;
  sizePx: number;
  glowPx: number;
  dur: string;
  delay: string;
  drift: string;
  tier: 'fg' | 'mid' | 'bg';
  mobileVisible: boolean;
}

const PARTICLE_SPECS: ParticleSpec[] = [
  { left: '6%', top: '26%', sizePx: 6, glowPx: 14, dur: '7.4s', delay: '0s', drift: '14px', tier: 'fg', mobileVisible: true },
  { left: '14%', top: '74%', sizePx: 4, glowPx: 9, dur: '9.2s', delay: '-2.1s', drift: '-10px', tier: 'mid', mobileVisible: true },
  { left: '24%', top: '42%', sizePx: 9, glowPx: 22, dur: '11.4s', delay: '-4.2s', drift: '16px', tier: 'bg', mobileVisible: false },
  { left: '33%', top: '18%', sizePx: 5, glowPx: 12, dur: '8.1s', delay: '-1.3s', drift: '11px', tier: 'mid', mobileVisible: true },
  { left: '42%', top: '82%', sizePx: 7, glowPx: 18, dur: '9.8s', delay: '-3.5s', drift: '-15px', tier: 'fg', mobileVisible: false },
  { left: '51%', top: '34%', sizePx: 4, glowPx: 10, dur: '8.6s', delay: '-0.8s', drift: '13px', tier: 'mid', mobileVisible: true },
  { left: '59%', top: '66%', sizePx: 10, glowPx: 24, dur: '12.2s', delay: '-5.4s', drift: '-12px', tier: 'bg', mobileVisible: false },
  { left: '67%', top: '22%', sizePx: 6, glowPx: 15, dur: '7.8s', delay: '-2.7s', drift: '-14px', tier: 'fg', mobileVisible: true },
  { left: '74%', top: '78%', sizePx: 5, glowPx: 11, dur: '9.4s', delay: '-1.9s', drift: '12px', tier: 'mid', mobileVisible: false },
  { left: '82%', top: '38%', sizePx: 8, glowPx: 20, dur: '10.6s', delay: '-3.9s', drift: '-16px', tier: 'bg', mobileVisible: true },
  { left: '89%', top: '16%', sizePx: 5, glowPx: 13, dur: '7.2s', delay: '-0.5s', drift: '10px', tier: 'fg', mobileVisible: true },
  { left: '93%', top: '68%', sizePx: 6, glowPx: 15, dur: '8.9s', delay: '-4.6s', drift: '-13px', tier: 'mid', mobileVisible: true },
  { left: '19%', top: '88%', sizePx: 4, glowPx: 10, dur: '8.3s', delay: '-3.1s', drift: '12px', tier: 'mid', mobileVisible: false },
  { left: '47%', top: '12%', sizePx: 6, glowPx: 16, dur: '9.0s', delay: '-2.4s', drift: '-11px', tier: 'fg', mobileVisible: false }
];

const CONSTELLATION_NODES = [
  { x: 110, y: 95, r: 2.4 },
  { x: 245, y: 150, r: 1.9 },
  { x: 380, y: 82, r: 2.8 },
  { x: 525, y: 210, r: 2.0 },
  { x: 675, y: 118, r: 2.6 },
  { x: 830, y: 245, r: 2.1 },
  { x: 965, y: 92, r: 2.5 },
  { x: 1090, y: 185, r: 2.2 },
  { x: 310, y: 310, r: 1.8 },
  { x: 750, y: 320, r: 1.9 }
];

const CONSTELLATION_EDGES: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [1, 8],
  [2, 3],
  [3, 4],
  [4, 5],
  [4, 6],
  [5, 9],
  [6, 7],
  [5, 7]
];

const LUMINOUS_LINE_SPECS = [
  { top: '20%', width: '38%', delay: '0s' },
  { top: '46%', width: '30%', delay: '-2.8s' },
  { top: '74%', width: '44%', delay: '-5.4s' }
];

const INTENSITY_SCALE: Record<AtmosphereIntensity, number> = {
  subtle: 0.7,
  medium: 1.0,
  dramatic: 1.28
};

/**
 * VYORA Ultimate Cinematic Background Engine V2:
 * Reusable, GPU-only multi-effect atmosphere supporting flowing silk waves,
 * volumetric gold light, golden dust particles, liquid gold reflections,
 * velvet shadow depth, glass light refraction, golden constellations,
 * cinematic aurora, controlled luminous lines, soft sunlight, and desktop
 * fine-pointer interactive light tracking.
 *
 * Automatically pauses offscreen via IntersectionObserver, disables pointer
 * tracking on touch devices, and respects prefers-reduced-motion.
 */
export const CinematicAtmosphere: React.FC<CinematicAtmosphereProps> = ({
  preset,
  variant,
  intensity,
  toneOverride,
  className = '',
  particles,
  silk,
  spotlights,
  volumetric,
  liquidGold,
  velvet,
  glassRefraction,
  constellation,
  aurora,
  luminousLines,
  sunlight,
  interactive,
  pointerHostRef,
  blendMode = 'normal'
}) => {
  const prefersReducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const pointerLightRef = useRef<HTMLDivElement>(null);
  const isVisibleRef = useRef(true);
  const [isVisible, setIsVisible] = useState(true);

  const recipe = preset ? PRESET_RECIPES[preset] : null;
  const resolvedVariant: AtmosphereVariant = variant ?? recipe?.variant ?? 'wine';
  const resolvedIntensity: AtmosphereIntensity = intensity ?? recipe?.intensity ?? 'medium';
  const resolvedTone: AtmosphereToneOverride | undefined = toneOverride ?? recipe?.toneOverride;

  const showSilk = silk ?? recipe?.silk ?? true;
  const showSpotlights = spotlights ?? recipe?.spotlights ?? true;
  const showVolumetric = volumetric ?? recipe?.volumetric ?? false;
  const showParticles = particles ?? recipe?.particles ?? true;
  const showLiquidGold = liquidGold ?? recipe?.liquidGold ?? false;
  const showVelvet = velvet ?? recipe?.velvet ?? false;
  const showGlassRefraction = glassRefraction ?? recipe?.glassRefraction ?? false;
  const showConstellation = constellation ?? recipe?.constellation ?? false;
  const showAurora = aurora ?? recipe?.aurora ?? false;
  const showLuminousLines = luminousLines ?? recipe?.luminousLines ?? false;
  const showSunlight = sunlight ?? recipe?.sunlight ?? false;
  const enableInteractive = interactive ?? recipe?.interactive ?? false;

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          isVisibleRef.current = entry.isIntersecting;
          setIsVisible(entry.isIntersecting);
          if (!entry.isIntersecting && pointerLightRef.current) {
            pointerLightRef.current.style.setProperty('--vyora-m-active', '0');
          }
        }
      },
      { rootMargin: '160px 0px', threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Desktop fine-pointer light tracking (never activates on touch or reduced motion)
  useEffect(() => {
    if (!enableInteractive || prefersReducedMotion) return;
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!finePointer.matches) return;

    const rootEl = rootRef.current;
    const host = pointerHostRef?.current ?? rootEl?.parentElement;
    const lightEl = pointerLightRef.current;
    if (!host || !lightEl) return;

    let rafId = 0;
    let nextX = 50;
    let nextY = 40;

    const flush = () => {
      rafId = 0;
      lightEl.style.setProperty('--vyora-mx', `${nextX.toFixed(1)}%`);
      lightEl.style.setProperty('--vyora-my', `${nextY.toFixed(1)}%`);
    };

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !isVisibleRef.current) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      nextX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      nextY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      lightEl.style.setProperty('--vyora-m-active', '1');
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const handleLeave = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lightEl.style.setProperty('--vyora-m-active', '0');
    };

    host.addEventListener('pointermove', handleMove, { passive: true });
    host.addEventListener('pointerleave', handleLeave, { passive: true });
    host.addEventListener('pointercancel', handleLeave, { passive: true });
    return () => {
      host.removeEventListener('pointermove', handleMove);
      host.removeEventListener('pointerleave', handleLeave);
      host.removeEventListener('pointercancel', handleLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enableInteractive, prefersReducedMotion, pointerHostRef]);

  const isDark = resolvedVariant === 'wine' || resolvedVariant === 'plum';
  const mult = INTENSITY_SCALE[resolvedIntensity];
  const clampA = (a: number) => Math.min(0.92, +(a * mult).toFixed(3));
  const animate = !prefersReducedMotion;
  const pausedClass = animate && !isVisible ? 'vyora-cinema-paused' : '';

  // A. Flowing Silk Waves
  const silkGradient =
    resolvedVariant === 'wine'
      ? `linear-gradient(122deg, transparent 8%, rgba(168, 34, 78, ${clampA(0.32)}) 28%, rgba(226, 186, 86, ${clampA(0.22)}) 48%, rgba(122, 20, 56, ${clampA(0.28)}) 68%, transparent 92%)`
      : resolvedVariant === 'plum'
        ? `linear-gradient(128deg, transparent 10%, rgba(142, 28, 86, ${clampA(0.34)}) 32%, rgba(218, 178, 84, ${clampA(0.2)}) 52%, rgba(92, 20, 62, ${clampA(0.3)}) 74%, transparent 94%)`
        : resolvedVariant === 'champagne'
          ? `linear-gradient(122deg, transparent 8%, rgba(212, 175, 55, ${clampA(0.22)}) 34%, rgba(255, 244, 214, ${clampA(0.55)}) 52%, rgba(154, 48, 82, ${clampA(0.1)}) 72%, transparent 94%)`
          : `linear-gradient(126deg, transparent 10%, rgba(212, 175, 55, ${clampA(0.16)}) 34%, rgba(255, 250, 240, ${clampA(0.52)}) 54%, rgba(158, 92, 108, ${clampA(0.08)}) 76%, transparent 95%)`;

  const silkSecondaryGradient =
    isDark
      ? `linear-gradient(64deg, transparent 14%, rgba(224, 180, 74, ${clampA(0.16)}) 42%, rgba(138, 28, 66, ${clampA(0.24)}) 62%, transparent 88%)`
      : `linear-gradient(64deg, transparent 14%, rgba(212, 175, 55, ${clampA(0.14)}) 46%, rgba(255, 252, 244, ${clampA(0.4)}) 60%, transparent 88%)`;

  // B. Volumetric Gold Light & Spotlights
  const primarySpot = isDark
    ? resolvedVariant === 'plum'
      ? `radial-gradient(circle, rgba(164, 38, 98, ${clampA(0.44)}) 0%, rgba(96, 18, 56, ${clampA(0.2)}) 42%, transparent 72%)`
      : `radial-gradient(circle, rgba(186, 44, 86, ${clampA(0.44)}) 0%, rgba(112, 18, 48, ${clampA(0.2)}) 42%, transparent 72%)`
    : resolvedTone === 'sunlight'
      ? `radial-gradient(circle, rgba(255, 232, 174, ${clampA(0.48)}) 0%, rgba(232, 198, 114, ${clampA(0.18)}) 44%, transparent 72%)`
      : `radial-gradient(circle, rgba(226, 186, 86, ${clampA(0.28)}) 0%, rgba(212, 175, 55, ${clampA(0.12)}) 44%, transparent 72%)`;

  const secondarySpot = isDark
    ? `radial-gradient(circle, rgba(235, 198, 96, ${clampA(0.32)}) 0%, rgba(212, 175, 55, ${clampA(0.12)}) 42%, transparent 70%)`
    : `radial-gradient(circle, rgba(156, 52, 84, ${clampA(0.13)}) 0%, rgba(158, 98, 112, ${clampA(0.05)}) 45%, transparent 72%)`;

  const primaryRay = isDark
    ? `linear-gradient(90deg, transparent 0%, rgba(246, 222, 148, ${clampA(0.18)}) 38%, rgba(255, 242, 196, ${clampA(0.32)}) 50%, rgba(212, 175, 55, ${clampA(0.14)}) 64%, transparent 100%)`
    : `linear-gradient(90deg, transparent 0%, rgba(212, 175, 55, ${clampA(0.14)}) 36%, rgba(255, 244, 204, ${clampA(0.3)}) 50%, rgba(212, 175, 55, ${clampA(0.12)}) 66%, transparent 100%)`;

  const secondaryRay = isDark
    ? `linear-gradient(90deg, transparent 0%, rgba(235, 196, 98, ${clampA(0.15)}) 48%, rgba(255, 236, 178, ${clampA(0.22)}) 52%, transparent 100%)`
    : `linear-gradient(90deg, transparent 0%, rgba(176, 128, 42, ${clampA(0.09)}) 50%, transparent 100%)`;

  // D. Liquid Gold Reflection
  const liquidGoldGradient = isDark
    ? `linear-gradient(115deg, transparent 18%, rgba(196, 142, 34, ${clampA(0.18)}) 38%, rgba(255, 236, 168, ${clampA(0.34)}) 48%, rgba(218, 172, 62, ${clampA(0.26)}) 55%, rgba(140, 88, 22, ${clampA(0.14)}) 66%, transparent 84%)`
    : `linear-gradient(115deg, transparent 20%, rgba(212, 175, 55, ${clampA(0.16)}) 38%, rgba(255, 246, 206, ${clampA(0.42)}) 50%, rgba(198, 152, 46, ${clampA(0.18)}) 62%, transparent 82%)`;

  // E. Velvet Shadow Depth
  const velvetGradient =
    resolvedVariant === 'plum'
      ? `radial-gradient(ellipse 68% 58% at 22% 76%, rgba(12, 3, 10, ${clampA(0.56)}) 0%, transparent 66%), radial-gradient(ellipse 62% 52% at 84% 18%, rgba(102, 22, 68, ${clampA(0.36)}) 0%, transparent 68%)`
      : `radial-gradient(ellipse 70% 60% at 18% 80%, rgba(18, 2, 7, ${clampA(0.58)}) 0%, transparent 66%), radial-gradient(ellipse 64% 52% at 82% 20%, rgba(132, 24, 58, ${clampA(0.36)}) 0%, transparent 68%)`;

  // F. Glass Light Refraction
  const glassGradient = isDark
    ? `linear-gradient(108deg, transparent 24%, rgba(255, 250, 236, ${clampA(0.12)}) 38%, rgba(226, 198, 128, ${clampA(0.22)}) 44%, rgba(255, 255, 255, ${clampA(0.06)}) 49%, transparent 56%, rgba(235, 196, 120, ${clampA(0.14)}) 68%, transparent 78%)`
    : `linear-gradient(108deg, transparent 22%, rgba(255, 255, 255, ${clampA(0.42)}) 38%, rgba(235, 208, 148, ${clampA(0.24)}) 45%, rgba(255, 255, 255, ${clampA(0.18)}) 50%, transparent 58%, rgba(212, 175, 55, ${clampA(0.12)}) 70%, transparent 80%)`;

  // H. Cinematic Aurora
  const auroraPrimary =
    resolvedTone === 'rose-aurora'
      ? `radial-gradient(ellipse 64% 52% at 24% 26%, rgba(196, 114, 128, ${clampA(0.28)}) 0%, rgba(232, 184, 192, ${clampA(0.16)}) 44%, transparent 74%), radial-gradient(ellipse 58% 48% at 78% 72%, rgba(218, 178, 92, ${clampA(0.18)}) 0%, transparent 72%)`
      : resolvedTone === 'burgundy-aurora'
        ? `radial-gradient(ellipse 66% 54% at 18% 22%, rgba(122, 20, 56, ${clampA(0.22)}) 0%, rgba(168, 56, 88, ${clampA(0.1)}) 45%, transparent 74%), radial-gradient(ellipse 60% 50% at 84% 78%, rgba(212, 175, 55, ${clampA(0.2)}) 0%, transparent 70%)`
        : `radial-gradient(ellipse 68% 54% at 22% 28%, rgba(154, 30, 72, ${clampA(0.4)}) 0%, rgba(92, 18, 54, ${clampA(0.18)}) 46%, transparent 74%), radial-gradient(ellipse 60% 50% at 80% 70%, rgba(226, 186, 86, ${clampA(0.24)}) 0%, transparent 70%)`;

  const auroraSecondary =
    resolvedTone === 'rose-aurora'
      ? `radial-gradient(ellipse 60% 48% at 70% 24%, rgba(218, 152, 162, ${clampA(0.22)}) 0%, transparent 72%)`
      : resolvedTone === 'burgundy-aurora'
        ? `radial-gradient(ellipse 58% 46% at 68% 28%, rgba(146, 36, 72, ${clampA(0.14)}) 0%, transparent 70%)`
        : `radial-gradient(ellipse 62% 48% at 66% 24%, rgba(116, 26, 76, ${clampA(0.32)}) 0%, transparent 72%)`;

  const pointerGradient = isDark
    ? `radial-gradient(420px circle at var(--vyora-mx, 50%) var(--vyora-my, 40%), rgba(242, 206, 114, ${clampA(0.22)}) 0%, rgba(168, 42, 82, ${clampA(0.1)}) 42%, transparent 72%)`
    : `radial-gradient(380px circle at var(--vyora-mx, 50%) var(--vyora-my, 40%), rgba(212, 175, 55, ${clampA(0.16)}) 0%, rgba(255, 248, 224, ${clampA(0.22)}) 40%, transparent 72%)`;

  const constellationStroke = isDark ? 'rgba(236, 202, 114, 0.34)' : 'rgba(176, 134, 48, 0.24)';
  const constellationDot = isDark ? '#F5DE96' : '#C59B27';

  const luminousLayers = (
    <>
      {/* H. Cinematic Aurora waves */}
      {showAurora && (
        <>
          <div
            className={`absolute -inset-[16%] ${animate ? 'vyora-aurora-flow' : ''}`}
            style={{ background: auroraPrimary }}
          />
          <div
            className={`absolute -inset-[14%] ${animate ? 'vyora-aurora-flow-alt' : ''}`}
            style={{ background: auroraSecondary }}
          />
        </>
      )}

      {/* A. Layered Flowing Silk Waves */}
      {showSilk && (
        <>
          <div
            className={`absolute -inset-[18%] ${animate ? 'vyora-silk-flow' : ''}`}
            style={{ background: silkGradient }}
          />
          <div
            className={`absolute -inset-[16%] ${animate ? 'vyora-silk-wave-secondary' : ''}`}
            style={{ background: silkSecondaryGradient }}
          />
        </>
      )}

      {/* B. Drifting Luminous Cinema Spotlights */}
      {showSpotlights && (
        <>
          <div
            className={`absolute -top-24 -left-16 h-[320px] w-[320px] sm:h-[460px] sm:w-[460px] rounded-full ${
              animate ? 'vyora-spotlight-drift' : ''
            }`}
            style={{ background: primarySpot }}
          />
          <div
            className={`absolute -bottom-24 -right-12 h-[300px] w-[300px] sm:h-[440px] sm:w-[440px] rounded-full ${
              animate ? 'vyora-spotlight-drift-alt' : ''
            }`}
            style={{ background: secondarySpot }}
          />
        </>
      )}

      {/* Soft Sunlight beam (warm cream / Home & Living recipe) */}
      {showSunlight && (
        <div
          className={`absolute -top-1/3 left-[4%] h-[180%] w-[52%] sm:w-[44%] ${
            animate ? 'vyora-sunlight-beam' : ''
          }`}
          style={{
            background: `linear-gradient(90deg, transparent 0%, rgba(255, 240, 198, ${clampA(0.38)}) 40%, rgba(255, 250, 232, ${clampA(0.56)}) 52%, rgba(226, 192, 112, ${clampA(0.18)}) 66%, transparent 100%)`
          }}
        />
      )}

      {/* B2. Volumetric diagonal champagne light sweeps */}
      {showVolumetric && (
        <>
          <div
            className={`absolute -top-1/2 left-[10%] h-[210%] w-[36%] sm:w-[30%] ${
              animate ? 'vyora-ray-drift' : ''
            }`}
            style={{ background: primaryRay }}
          />
          <div
            className={`absolute -top-1/2 right-[8%] h-[210%] w-[18%] sm:w-[15%] ${
              animate ? 'vyora-ray-drift-secondary' : ''
            }`}
            style={{ background: secondaryRay }}
          />
        </>
      )}

      {/* D. Liquid Gold Reflections */}
      {showLiquidGold && (
        <div
          className={`absolute -inset-[20%] ${animate ? 'vyora-liquid-gold' : ''}`}
          style={{ background: liquidGoldGradient }}
        />
      )}

      {/* F. Glass Light Refraction */}
      {showGlassRefraction && (
        <div
          className={`absolute -top-[20%] -left-[10%] h-[140%] w-[70%] ${
            animate ? 'vyora-glass-refraction' : ''
          }`}
          style={{ background: glassGradient }}
        />
      )}

      {/* Interactive desktop fine-pointer light */}
      {enableInteractive && animate && (
        <div
          ref={pointerLightRef}
          className="vyora-pointer-light absolute inset-0"
          style={{ background: pointerGradient }}
        />
      )}
    </>
  );

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${pausedClass} ${className}`}
    >
      {/* E. Velvet Shadow Depth (always normal-blended so dark shadows remain visible) */}
      {showVelvet && (
        <div
          className={`absolute -inset-[10%] ${animate ? 'vyora-velvet-depth' : ''}`}
          style={{ background: velvetGradient }}
        />
      )}

      {/* Luminous layers (optionally screen-blended without washing out velvet/vignette) */}
      {blendMode === 'screen-lights' ? (
        <div className="pointer-events-none absolute inset-0 mix-blend-screen">
          {luminousLayers}
        </div>
      ) : (
        luminousLayers
      )}

      {/* G. Golden Constellation (lightweight SVG nodes + thin lines) */}
      {showConstellation && (
        <svg
          viewBox="0 0 1200 400"
          preserveAspectRatio="xMidYMid slice"
          className={`absolute inset-0 h-full w-full hidden sm:block ${
            animate ? 'vyora-constellation-drift' : ''
          }`}
        >
          {CONSTELLATION_EDGES.map(([a, b], idx) => {
            const p1 = CONSTELLATION_NODES[a];
            const p2 = CONSTELLATION_NODES[b];
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={constellationStroke}
                strokeWidth="0.9"
              />
            );
          })}
          {CONSTELLATION_NODES.map((n, idx) => (
            <g key={idx}>
              <circle
                cx={n.x}
                cy={n.y}
                r={n.r * 3.1}
                fill={constellationDot}
                opacity={isDark ? 0.16 : 0.12}
              />
              <circle cx={n.x} cy={n.y} r={n.r} fill={constellationDot} opacity={isDark ? 0.85 : 0.65} />
            </g>
          ))}
        </svg>
      )}

      {/* Controlled Luminous Lines (Electronics recipe) */}
      {showLuminousLines && (
        <div className="absolute inset-0 overflow-hidden">
          {LUMINOUS_LINE_SPECS.map((line, idx) => (
            <div
              key={idx}
              className={`absolute left-0 h-px ${animate ? 'vyora-luminous-line' : ''}`}
              style={
                {
                  top: line.top,
                  width: line.width,
                  background: isDark
                    ? 'linear-gradient(90deg, transparent 0%, rgba(235, 198, 96, 0.25) 28%, rgba(255, 240, 186, 0.78) 52%, rgba(196, 72, 128, 0.42) 76%, transparent 100%)'
                    : 'linear-gradient(90deg, transparent 0%, rgba(212, 175, 55, 0.55) 50%, transparent 100%)',
                  boxShadow: isDark ? '0 0 12px rgba(235, 198, 96, 0.35)' : undefined,
                  opacity: animate ? undefined : 0.35,
                  '--vyora-l-delay': line.delay
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Depth vignette framing (always normal-blended so edge shadows remain visible) */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 84% 74% at 50% 50%, transparent 38%, rgba(12, 2, 6, 0.48) 100%)'
            : 'radial-gradient(ellipse 84% 74% at 50% 50%, transparent 58%, rgba(114, 72, 52, 0.08) 100%)'
        }}
      />

      {/* Tactile film grain */}
      <div
        className={`vyora-film-grain absolute inset-0 ${
          isDark
            ? resolvedIntensity === 'dramatic'
              ? 'opacity-[0.085] mix-blend-screen'
              : 'opacity-[0.068] mix-blend-screen'
            : 'opacity-[0.032] mix-blend-multiply'
        }`}
      />

      {/* C. Layered floating champagne-gold particles with soft luminous halos */}
      {showParticles &&
        PARTICLE_SPECS.map((p, idx) => {
          const baseAlpha = p.tier === 'fg' ? 0.92 : p.tier === 'mid' ? 0.72 : 0.48;
          const color = isDark
            ? p.tier === 'fg'
              ? '#FFF0BE'
              : '#E8C96A'
            : p.tier === 'fg'
              ? '#B88928'
              : '#C9A24B';
          const halo = isDark
            ? `0 0 ${p.glowPx}px ${Math.round(p.glowPx / 3)}px rgba(235, 198, 96, ${clampA(p.tier === 'bg' ? 0.34 : 0.56)})`
            : `0 0 ${p.glowPx}px ${Math.round(p.glowPx / 4)}px rgba(212, 175, 55, ${clampA(0.32)})`;

          return (
            <span
              key={idx}
              className={`absolute rounded-full ${p.mobileVisible ? 'block' : 'hidden sm:block'} ${
                animate ? 'vyora-particle-float' : ''
              }`}
              style={
                {
                  left: p.left,
                  top: p.top,
                  width: `${p.sizePx}px`,
                  height: `${p.sizePx}px`,
                  background: `radial-gradient(circle, ${isDark ? '#FFF8DB' : '#E8C468'} 0%, ${color} 62%, transparent 100%)`,
                  boxShadow: halo,
                  opacity: animate ? undefined : baseAlpha * 0.55,
                  '--vyora-p-dur': p.dur,
                  '--vyora-p-delay': p.delay,
                  '--vyora-p-drift': p.drift
                } as React.CSSProperties
              }
            />
          );
        })}
    </div>
  );
};
