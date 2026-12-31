import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

export type SceneTransitionTone =
  | 'wine-to-ivory'
  | 'ivory-to-wine'
  | 'plum-to-cream'
  | 'cream-to-plum'
  | 'champagne-veil';

export type SceneTransitionVariant = 'bridge' | 'aperture-curtain' | 'editorial-rule';

interface CinematicSceneTransitionProps {
  tone: SceneTransitionTone;
  chapterLabel?: string;
  chapterIndex?: string;
  variant?: SceneTransitionVariant;
}

const GRADIENT_MAP: Record<SceneTransitionTone, string> = {
  'wine-to-ivory': 'linear-gradient(180deg, #24050D 0%, #4A1021 38%, #E7D5C4 78%, #FAF7F5 100%)',
  'ivory-to-wine': 'linear-gradient(180deg, #FAF7F5 0%, #E7D5C4 22%, #4A1021 62%, #24050D 100%)',
  'plum-to-cream': 'linear-gradient(180deg, #1E0714 0%, #3E122B 40%, #EDE0D2 80%, #FDF8F2 100%)',
  'cream-to-plum': 'linear-gradient(180deg, #FDF8F2 0%, #EDE0D2 20%, #3E122B 60%, #1E0714 100%)',
  'champagne-veil': 'linear-gradient(180deg, transparent 0%, rgba(201, 162, 75, 0.08) 50%, transparent 100%)'
};

const CURTAIN_BLADE_COLOR: Record<SceneTransitionTone, string> = {
  'wine-to-ivory': '#1D040A',
  'ivory-to-wine': '#FAF7F5',
  'plum-to-cream': '#1A0512',
  'cream-to-plum': '#FDF8F2',
  'champagne-veil': '#24050D'
};

const SceneTransitionMotion: React.FC<CinematicSceneTransitionProps> = ({
  tone,
  chapterLabel,
  chapterIndex,
  variant = 'bridge'
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });
  const lineScale = useTransform(scrollYProgress, [0.06, 0.56], [0.06, 1]);
  const secondaryLineScale = useTransform(scrollYProgress, [0.14, 0.68], [0, 0.72]);
  const labelY = useTransform(scrollYProgress, [0, 1], [10, -10]);
  const labelX = useTransform(scrollYProgress, [0.1, 0.9], [-8, 8]);
  const leftBladeX = useTransform(scrollYProgress, [0.05, 0.62], ['0%', '-102%']);
  const rightBladeX = useTransform(scrollYProgress, [0.05, 0.62], ['0%', '102%']);
  const apertureScale = useTransform(scrollYProgress, [0.08, 0.6], [0.94, 1]);
  const isLightCenter = tone === 'champagne-veil';

  const labelToneClass = isLightCenter
    ? 'text-[#5B112B]'
    : 'text-[#F3D77D]';
  const indexToneClass = isLightCenter
    ? 'text-[#9A7426]'
    : 'text-[#C9A24B]';

  const heightClass =
    variant === 'editorial-rule'
      ? 'h-8 sm:h-9'
      : variant === 'aperture-curtain'
        ? 'h-10 sm:h-12'
        : 'h-9 sm:h-11';

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`relative w-full ${heightClass} overflow-hidden flex items-center justify-center pointer-events-none select-none`}
      style={{ background: GRADIENT_MAP[tone] }}
    >
      {/* Dual-layer parting aperture blades (compositor transform only, zero glow/blur) */}
      {variant === 'aperture-curtain' && (
        <>
          <motion.div
            style={{
              x: leftBladeX,
              backgroundColor: CURTAIN_BLADE_COLOR[tone],
              willChange: 'transform'
            }}
            className="absolute inset-y-0 left-0 w-1/2 opacity-30 border-r border-[#C9A24B]/40"
          />
          <motion.div
            style={{
              x: rightBladeX,
              backgroundColor: CURTAIN_BLADE_COLOR[tone],
              willChange: 'transform'
            }}
            className="absolute inset-y-0 right-0 w-1/2 opacity-30 border-l border-[#C9A24B]/40"
          />
        </>
      )}

      <motion.div
        style={{ scale: variant === 'aperture-curtain' ? apertureScale : 1, willChange: 'transform' }}
        className="relative z-10 w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col items-center justify-center gap-1.5"
      >
        <div className="w-full flex items-center gap-4">
          <motion.div
            style={{ scaleX: lineScale, willChange: 'transform' }}
            className="h-px flex-1 origin-right bg-gradient-to-r from-transparent via-[#C9A24B]/65 to-[#C9A24B]"
          />

          <motion.div
            style={{ y: labelY, x: variant === 'editorial-rule' ? labelX : 0, willChange: 'transform' }}
            className="flex items-center gap-2.5 shrink-0"
          >
            {chapterIndex && (
              <span
                className={`font-mono text-[9px] sm:text-[10px] tracking-[0.22em] uppercase tabular-nums ${indexToneClass}`}
              >
                {chapterIndex}
              </span>
            )}
            {chapterIndex && chapterLabel && (
              <span className="h-1 w-1 rotate-45 bg-[#C9A24B] shrink-0" />
            )}
            {chapterLabel ? (
              <span
                className={`block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.3em] whitespace-nowrap ${labelToneClass}`}
              >
                {chapterLabel}
              </span>
            ) : (
              <span className="block h-1.5 w-1.5 rotate-45 bg-[#C9A24B] shrink-0" />
            )}
          </motion.div>

          <motion.div
            style={{ scaleX: lineScale, willChange: 'transform' }}
            className="h-px flex-1 origin-left bg-gradient-to-l from-transparent via-[#C9A24B]/65 to-[#C9A24B]"
          />
        </div>

        {/* Counter-scaled matte gold sub-hairline for editorial depth */}
        {variant !== 'editorial-rule' && (
          <motion.div
            style={{ scaleX: secondaryLineScale, willChange: 'transform' }}
            className="h-px w-48 sm:w-72 origin-center bg-gradient-to-r from-transparent via-[#C9A24B]/45 to-transparent"
          />
        )}
      </motion.div>
    </div>
  );
};

/**
 * Film-style tonal bridge between dark burgundy/plum scenes and warm ivory/cream scenes.
 * Supports smooth gradient bridge, parting aperture-curtain blades, and editorial-rule hairlines.
 */
export const CinematicSceneTransition: React.FC<CinematicSceneTransitionProps> = ({
  tone,
  chapterLabel,
  chapterIndex,
  variant = 'bridge'
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isLightCenter = tone === 'champagne-veil';

  if (!prefersReducedMotion) {
    return (
      <SceneTransitionMotion
        tone={tone}
        chapterLabel={chapterLabel}
        chapterIndex={chapterIndex}
        variant={variant}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`relative w-full ${variant === 'editorial-rule' ? 'h-7 sm:h-8' : 'h-8 sm:h-10'} overflow-hidden flex items-center justify-center pointer-events-none select-none`}
      style={{ background: GRADIENT_MAP[tone] }}
    >
      <div className="relative z-10 w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center gap-4">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#C9A24B]/65 to-[#C9A24B]/85" />
        <div className="flex items-center gap-2.5 shrink-0">
          {chapterIndex && (
            <span
              className={`font-mono text-[9px] sm:text-[10px] tracking-[0.22em] uppercase tabular-nums ${
                isLightCenter ? 'text-[#9A7426]' : 'text-[#C9A24B]'
              }`}
            >
              {chapterIndex}
            </span>
          )}
          {chapterIndex && chapterLabel && (
            <span className="h-1 w-1 rotate-45 bg-[#C9A24B] shrink-0" />
          )}
          {chapterLabel ? (
            <span
              className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.3em] whitespace-nowrap ${
                isLightCenter ? 'text-[#5B112B]' : 'text-[#F3D77D]'
              }`}
            >
              {chapterLabel}
            </span>
          ) : (
            <span className="h-1.5 w-1.5 rotate-45 bg-[#C9A24B] shrink-0" />
          )}
        </div>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#C9A24B]/65 to-[#C9A24B]/85" />
      </div>
    </div>
  );
};

