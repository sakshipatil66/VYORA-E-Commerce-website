import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { VYORA_EASE } from './CinematicMotion';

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
  'champagne-veil': 'linear-gradient(180deg, transparent 0%, rgba(212, 175, 55, 0.18) 50%, transparent 100%)'
};

/**
 * Film-style tonal bridge between dark burgundy/plum scenes and warm ivory/cream scenes.
 * Zero layout bloat (40-56px tall), GPU-only animated champagne hairline divider.
 */
export const CinematicSceneTransition: React.FC<CinematicSceneTransitionProps> = ({
  tone,
  chapterLabel
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isLightCenter = tone === 'champagne-veil';

  return (
    <div
      aria-hidden="true"
      className="relative w-full h-10 sm:h-12 overflow-hidden flex items-center justify-center pointer-events-none select-none"
      style={{ background: GRADIENT_MAP[tone] }}
    >
      <div className="relative z-10 w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center gap-3">
        {prefersReducedMotion ? (
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D4AF37]/65 to-[#D4AF37]/80" />
        ) : (
          <motion.div
            initial={{ scaleX: 0, opacity: 0.25 }}
            whileInView={{ scaleX: 1, opacity: 1 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.78, ease: VYORA_EASE }}
            className="h-px flex-1 origin-right bg-gradient-to-r from-transparent via-[#D4AF37]/65 to-[#D4AF37]/85"
          />
        )}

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
          <span className="h-1.5 w-1.5 rotate-45 bg-[#D4AF37] shadow-[0_0_8px_rgba(212,175,55,0.75)] shrink-0" />
        )}

        {prefersReducedMotion ? (
          <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D4AF37]/65 to-[#D4AF37]/80" />
        ) : (
          <motion.div
            initial={{ scaleX: 0, opacity: 0.25 }}
            whileInView={{ scaleX: 1, opacity: 1 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.78, ease: VYORA_EASE }}
            className="h-px flex-1 origin-left bg-gradient-to-l from-transparent via-[#D4AF37]/65 to-[#D4AF37]/85"
          />
        )}
      </div>
    </div>
  );
};
