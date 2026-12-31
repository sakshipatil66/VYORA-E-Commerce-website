import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

export type SceneTransitionTone =
  | 'wine-to-ivory'
  | 'ivory-to-wine'
  | 'plum-to-cream'
  | 'cream-to-plum'
  | 'champagne-veil';

interface CinematicSceneTransitionProps {
  tone: SceneTransitionTone;
  chapterLabel?: string;
}

const GRADIENT_MAP: Record<SceneTransitionTone, string> = {
  'wine-to-ivory': 'linear-gradient(180deg, #24050D 0%, #4A1021 38%, #E7D5C4 78%, #FAF7F5 100%)',
  'ivory-to-wine': 'linear-gradient(180deg, #FAF7F5 0%, #E7D5C4 22%, #4A1021 62%, #24050D 100%)',
  'plum-to-cream': 'linear-gradient(180deg, #1E0714 0%, #3E122B 40%, #EDE0D2 80%, #FDF8F2 100%)',
  'cream-to-plum': 'linear-gradient(180deg, #FDF8F2 0%, #EDE0D2 20%, #3E122B 60%, #1E0714 100%)',
  'champagne-veil': 'linear-gradient(180deg, transparent 0%, rgba(201, 162, 75, 0.06) 50%, transparent 100%)'
};

const SceneTransitionMotion: React.FC<CinematicSceneTransitionProps> = ({
  tone,
  chapterLabel
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start']
  });
  const lineScale = useTransform(scrollYProgress, [0.08, 0.56], [0.08, 1]);
  const labelY = useTransform(scrollYProgress, [0, 1], [12, -12]);
  const isLightCenter = tone === 'champagne-veil';

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="relative w-full h-12 sm:h-16 overflow-hidden flex items-center justify-center pointer-events-none select-none"
      style={{ background: GRADIENT_MAP[tone] }}
    >
      <div className="relative z-10 w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center gap-3">
        <motion.div
          style={{ scaleX: lineScale, willChange: 'transform' }}
          className="h-px flex-1 origin-right bg-gradient-to-r from-transparent via-[#D4AF37]/65 to-[#D4AF37]/85"
        />

        <motion.div style={{ y: labelY, willChange: 'transform' }}>
          {chapterLabel ? (
            <span
              className={`block px-3 py-0.5 rounded-full text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.26em] border whitespace-nowrap ${
                isLightCenter
                  ? 'bg-[#FAF7F5]/90 text-[#6B1A33] border-[#D4AF37]/50'
                  : 'bg-[#1D040A]/75 text-[#F3D77D] border-[#D4AF37]/45 backdrop-blur-[2px]'
              }`}
            >
              {chapterLabel}
            </span>
          ) : (
            <span className="block h-1.5 w-1.5 rotate-45 bg-[#C9A24B] shrink-0" />
          )}
        </motion.div>

        <motion.div
          style={{ scaleX: lineScale, willChange: 'transform' }}
          className="h-px flex-1 origin-left bg-gradient-to-l from-transparent via-[#D4AF37]/65 to-[#D4AF37]/85"
        />
      </div>
    </div>
  );
};

/**
 * Film-style tonal bridge between dark burgundy/plum scenes and warm ivory/cream scenes.
 * Scroll-linked champagne hairline and chapter plaque create continuity between adjacent bands.
 */
export const CinematicSceneTransition: React.FC<CinematicSceneTransitionProps> = ({
  tone,
  chapterLabel
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isLightCenter = tone === 'champagne-veil';

  if (!prefersReducedMotion) {
    return <SceneTransitionMotion tone={tone} chapterLabel={chapterLabel} />;
  }

  return (
    <div
      aria-hidden="true"
      className="relative w-full h-10 sm:h-12 overflow-hidden flex items-center justify-center pointer-events-none select-none"
      style={{ background: GRADIENT_MAP[tone] }}
    >
      <div className="relative z-10 w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center gap-3">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D4AF37]/65 to-[#D4AF37]/80" />
        {chapterLabel ? (
          <span
            className={`px-3 py-0.5 rounded-full text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.26em] border whitespace-nowrap ${
              isLightCenter
                ? 'bg-[#FAF7F5]/90 text-[#6B1A33] border-[#D4AF37]/50'
                : 'bg-[#1D040A]/75 text-[#F3D77D] border-[#D4AF37]/45 backdrop-blur-[2px]'
            }`}
          >
            {chapterLabel}
          </span>
        ) : (
          <span className="h-1.5 w-1.5 rotate-45 bg-[#C9A24B] shrink-0" />
        )}
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D4AF37]/65 to-[#D4AF37]/80" />
      </div>
    </div>
  );
};
