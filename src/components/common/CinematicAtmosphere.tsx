import React from 'react';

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

/**
 * Artificial lighting, spotlight, beam, aurora, particle, and pointer-light overlays
 * have been intentionally disabled to preserve natural photography colors and a clean
 * editorial luxury aesthetic. Exported types and props remain intact for compatibility.
 */
export const CinematicAtmosphere: React.FC<CinematicAtmosphereProps> = () => null;
