import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { VYORA_EASE } from '../common/CinematicMotion';
import { CinematicAtmosphere } from '../common/CinematicAtmosphere';

export type VyoraIntroVariant = 'public' | 'admin';

interface VyoraLogoIntroProps {
  open: boolean;
  variant: VyoraIntroVariant;
  onComplete: () => void;
}

const CREST_FRAME_PATH =
  'M 60 6 L 106 28 L 106 66 C 106 94 84 108 60 116 C 36 108 14 94 14 66 L 14 28 Z';
const CREST_INNER_PATH =
  'M 60 15 L 97 33 L 97 65 C 97 88 79 99 60 106 C 41 99 23 88 23 65 L 23 33 Z';
const MONOGRAM_V_LEFT = 'M 38 41 L 60 88';
const MONOGRAM_V_RIGHT = 'M 82 41 L 60 88';
const MONOGRAM_CROWN_DIAMOND = 'M 60 27 L 65 34 L 60 41 L 55 34 Z';

export const VyoraLogoIntro: React.FC<VyoraLogoIntroProps> = ({
  open,
  variant,
  onComplete
}) => {
  const [glowReady, setGlowReady] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const onCompleteRef = useRef(onComplete);
  const hasCompletedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const finishIntro = useCallback(() => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    if (!open) return;

    hasCompletedRef.current = false;
    setGlowReady(false);

    const glowTimer = window.setTimeout(
      () => setGlowReady(true),
      prefersReducedMotion ? 20 : 500
    );
    const completeTimer = window.setTimeout(
      finishIntro,
      prefersReducedMotion ? 240 : 1620
    );

    return () => {
      window.clearTimeout(glowTimer);
      window.clearTimeout(completeTimer);
    };
  }, [open, finishIntro, prefersReducedMotion]);

  const isAdmin = variant === 'admin';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key={`vyora-logo-intro-${variant}`}
          role="dialog"
          aria-modal="false"
          aria-label={isAdmin ? 'VYORA Administrator Workspace Intro' : 'VYORA Brand Intro'}
          data-testid={isAdmin ? 'vyora-admin-intro' : 'vyora-public-intro'}
          initial={{ opacity: 1, scale: 1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.025 }}
          transition={{ duration: prefersReducedMotion ? 0.16 : 0.44, ease: VYORA_EASE }}
          className="pointer-events-none fixed inset-0 z-[85] overflow-hidden bg-gradient-to-b from-[#170308] via-[#2A060F] to-[#120205]"
        >
          {/* Ambient silk-burgundy and antique-gold aura + atmospheric film layer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-12 vyora-silk-sheen"
            style={{
              background:
                'radial-gradient(ellipse 68% 54% at 32% 36%, rgba(152, 28, 72, 0.62) 0%, transparent 66%), radial-gradient(ellipse 60% 52% at 70% 64%, rgba(226, 186, 74, 0.24) 0%, transparent 65%)'
            }}
          />
          <CinematicAtmosphere preset="fashion" variant="wine" intensity="dramatic" silk={true} particles={true} />

          {/* Subtle golden radial bloom that swells once strokes complete */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: prefersReducedMotion ? 0.65 : 0.25, scale: 0.92 }}
            animate={{
              opacity: glowReady ? 1 : 0.35,
              scale: glowReady && !prefersReducedMotion ? 1.08 : 0.96
            }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.72, ease: VYORA_EASE }}
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(243, 215, 125, 0.28) 0%, rgba(212, 175, 55, 0.09) 34%, transparent 66%)'
            }}
          />

          {/* Centered emblem & wordmark */}
          <div className="relative z-10 h-full w-full flex flex-col items-center justify-between px-4 py-8 sm:py-12 text-center pointer-events-none">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: VYORA_EASE }}
              className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#22050B]/85 px-4 py-1.5 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#E4C986] shadow-md"
            >
              {isAdmin ? (
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              )}
              <span>{isAdmin ? 'VYORA · Executive Console' : 'VYORA · Indian Luxury Maison'}</span>
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0.92, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.55, ease: VYORA_EASE }}
              className="relative max-w-md w-full space-y-5 px-6 py-8 sm:px-9 sm:py-10 rounded-3xl overflow-hidden border border-[#D4AF37]/30 bg-[#1B0409]/65 backdrop-blur-sm shadow-[0_24px_80px_rgba(0,0,0,0.55)]"
            >
              {/* Single anamorphic cinema gold light sweep synchronized with monogram crest glow */}
              {!prefersReducedMotion && (
                <motion.div
                  aria-hidden="true"
                  data-testid="vyora-intro-gold-sweep"
                  initial={{ x: '-130%', opacity: 0 }}
                  animate={
                    glowReady
                      ? { x: '230%', opacity: [0, 0.72, 0] }
                      : { x: '-130%', opacity: 0 }
                  }
                  transition={
                    glowReady
                      ? { duration: 0.72, ease: VYORA_EASE, opacity: { duration: 0.72, times: [0, 0.35, 1], ease: 'easeOut' } }
                      : { duration: 0 }
                  }
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#FBE7A1]/25 to-transparent"
                />
              )}
              {/* Gold Stroke-Drawn Monogram Crest */}
              <div className="relative mx-auto w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
                <motion.div
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: glowReady ? 0.95 : 0.15 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.55, ease: VYORA_EASE }}
                  className="pointer-events-none absolute inset-0 rounded-full bg-[#D4AF37]/20 blur-xl"
                />
                {!prefersReducedMotion && (
                  <>
                    <div
                      aria-hidden="true"
                      className="vyora-diamond-flare pointer-events-none absolute top-[27.42%] left-1/2 -translate-x-1/2 -translate-y-1/2 h-px w-20 bg-gradient-to-r from-transparent via-[#FBE7A1] to-transparent"
                    />
                    <div
                      aria-hidden="true"
                      className="vyora-diamond-flare pointer-events-none absolute top-[27.42%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-px h-10 bg-gradient-to-b from-transparent via-[#FBE7A1]/80 to-transparent"
                    />
                  </>
                )}
                <svg
                  viewBox="0 0 120 124"
                  className="relative w-full h-full drop-shadow-[0_0_24px_rgba(212,175,55,0.42)]"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="vyora-intro-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FBE7A1" />
                      <stop offset="50%" stopColor="#D4AF37" />
                      <stop offset="100%" stopColor="#B8891E" />
                    </linearGradient>
                  </defs>

                  <motion.path
                    d={CREST_FRAME_PATH}
                    stroke="url(#vyora-intro-gold)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.4 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.72, ease: VYORA_EASE }}
                  />
                  <motion.path
                    d={CREST_INNER_PATH}
                    stroke="url(#vyora-intro-gold)"
                    strokeWidth="1.1"
                    strokeOpacity="0.55"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={prefersReducedMotion ? { pathLength: 1, opacity: 0.7 } : { pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 0.7 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.65, delay: prefersReducedMotion ? 0 : 0.14, ease: VYORA_EASE }}
                  />
                  <motion.path
                    d={MONOGRAM_CROWN_DIAMOND}
                    stroke="url(#vyora-intro-gold)"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                    fill={glowReady ? 'rgba(243, 215, 125, 0.75)' : 'rgba(243, 215, 125, 0)'}
                    initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.4, delay: prefersReducedMotion ? 0 : 0.42, ease: VYORA_EASE }}
                  />
                  <motion.path
                    d={MONOGRAM_V_LEFT}
                    stroke="url(#vyora-intro-gold)"
                    strokeWidth="4.6"
                    strokeLinecap="round"
                    initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.2 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.44, delay: prefersReducedMotion ? 0 : 0.28, ease: VYORA_EASE }}
                  />
                  <motion.path
                    d={MONOGRAM_V_RIGHT}
                    stroke="url(#vyora-intro-gold)"
                    strokeWidth="4.6"
                    strokeLinecap="round"
                    initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.2 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.44, delay: prefersReducedMotion ? 0 : 0.36, ease: VYORA_EASE }}
                  />
                </svg>
              </div>

              <div className="space-y-2.5">
                <motion.p
                  initial={prefersReducedMotion ? false : { opacity: 0, letterSpacing: '0.32em', y: 6 }}
                  animate={{ opacity: 1, letterSpacing: '0.2em', y: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.62, delay: prefersReducedMotion ? 0 : 0.42, ease: VYORA_EASE }}
                  className="font-serif text-4xl sm:text-5xl font-bold text-white drop-shadow-[0_4px_24px_rgba(212,175,55,0.3)] pl-[0.2em]"
                >
                  VYORA
                </motion.p>
                <motion.div
                  initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.55, delay: prefersReducedMotion ? 0 : 0.56, ease: VYORA_EASE }}
                  className="mx-auto w-24 h-px origin-center bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent"
                />
                <motion.p
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.45, delay: prefersReducedMotion ? 0 : 0.66, ease: VYORA_EASE }}
                  className="text-[11px] sm:text-xs text-[#F3D77D]/95 uppercase tracking-[0.26em] font-medium"
                >
                  {isAdmin ? 'Maison Operations & Governance' : 'Indian Luxury Marketplace'}
                </motion.p>
              </div>
            </motion.div>

            <div className={open ? 'pointer-events-auto' : 'pointer-events-none'}>
              <button
                type="button"
                disabled={!open}
                data-testid={isAdmin ? 'skip-admin-intro' : 'skip-public-intro'}
                onClick={finishIntro}
                className="vyora-btn-press inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/65 bg-[#2A0710]/90 hover:bg-[#D4AF37] text-[#FAF7F5] hover:text-[#1E040A] px-5 py-2.5 text-xs font-semibold tracking-wide shadow-lg whitespace-nowrap cursor-pointer disabled:cursor-default"
              >
                <span>{isAdmin ? 'Enter Admin Console' : 'Skip Intro'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
