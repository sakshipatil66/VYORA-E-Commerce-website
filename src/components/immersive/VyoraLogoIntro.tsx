import React, { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { getPrefersReducedMotion } from './webglUtils';

export type VyoraIntroVariant = 'public' | 'admin';

interface VyoraLogoIntroProps {
  open: boolean;
  variant: VyoraIntroVariant;
  onComplete: () => void;
}

export const VyoraLogoIntro: React.FC<VyoraLogoIntroProps> = ({
  open,
  variant,
  onComplete
}) => {
  const [phase, setPhase] = useState<'entering' | 'reveal' | 'fading'>('entering');
  const reducedMotion = getPrefersReducedMotion();

  useEffect(() => {
    if (!open) return;

    setPhase('entering');
    const revealTimer = window.setTimeout(
      () => setPhase('reveal'),
      reducedMotion ? 40 : 180
    );
    const fadeTimer = window.setTimeout(
      () => setPhase('fading'),
      reducedMotion ? 320 : 1220
    );
    const doneTimer = window.setTimeout(
      () => onComplete(),
      reducedMotion ? 480 : 1680
    );

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [open, onComplete, reducedMotion]);

  if (!open) return null;

  const isAdmin = variant === 'admin';

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={isAdmin ? 'VYORA Administrator Workspace Intro' : 'VYORA Brand Intro'}
      data-testid={isAdmin ? 'vyora-admin-intro' : 'vyora-public-intro'}
      className={`pointer-events-none fixed inset-0 z-[85] overflow-hidden bg-gradient-to-b from-[#170308] via-[#2A060F] to-[#120205] transition-all duration-500 ease-out ${
        phase === 'fading' ? 'opacity-0 scale-[1.03]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Signature silk-burgundy and antique-gold ambient light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-12 vyora-silk-sheen"
        style={{
          background:
            'radial-gradient(ellipse 68% 54% at 32% 36%, rgba(122, 20, 56, 0.56) 0%, transparent 66%), radial-gradient(ellipse 60% 52% at 70% 64%, rgba(212, 175, 55, 0.16) 0%, transparent 65%)'
        }}
      />

      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          phase === 'reveal' ? 'opacity-100' : 'opacity-60'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(243, 215, 125, 0.22) 0%, rgba(212, 175, 55, 0.08) 34%, transparent 66%)'
        }}
      />

      {/* Centered VYORA emblem & wordmark */}
      <div className="relative z-10 h-full w-full flex flex-col items-center justify-between px-4 py-8 sm:py-12 text-center pointer-events-none">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#22050B]/85 px-4 py-1.5 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#E4C986] shadow-md">
          {isAdmin ? (
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
          )}
          <span>{isAdmin ? 'VYORA · Executive Console' : 'VYORA · Indian Luxury Maison'}</span>
        </div>

        <div
          className={`vyora-crest-reveal relative max-w-md w-full space-y-4 px-6 py-8 sm:px-9 sm:py-10 rounded-3xl overflow-hidden border border-[#D4AF37]/30 bg-[#1B0409]/65 backdrop-blur-sm shadow-[0_24px_80px_rgba(0,0,0,0.55)] vyora-gold-sweep transition-all duration-500 ease-out ${
            phase === 'fading'
              ? 'opacity-0 scale-105'
              : phase === 'reveal'
                ? 'opacity-100 scale-100'
                : 'opacity-95 scale-[0.98]'
          }`}
        >
          <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-[#5B112B] via-[#4A0E17] to-[#380811] border-2 border-[#D4AF37]/80 flex items-center justify-center text-[#F3D77D] font-serif text-3xl sm:text-4xl font-bold shadow-[0_0_48px_rgba(212,175,55,0.4)]">
            V
          </div>
          <p className="font-serif text-4xl sm:text-5xl font-bold tracking-[0.18em] text-white drop-shadow-[0_4px_24px_rgba(212,175,55,0.28)]">
            VYORA
          </p>
          <div className="mx-auto w-24 h-px bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
          <p className="text-[11px] sm:text-xs text-[#F3D77D]/95 uppercase tracking-[0.26em] font-medium">
            {isAdmin ? 'Maison Operations & Governance' : 'Indian Luxury Marketplace'}
          </p>
        </div>

        <div className="pointer-events-auto">
          <button
            type="button"
            data-testid={isAdmin ? 'skip-admin-intro' : 'skip-public-intro'}
            onClick={onComplete}
            className="vyora-btn-press inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/65 bg-[#2A0710]/90 hover:bg-[#D4AF37] text-[#FAF7F5] hover:text-[#1E040A] px-5 py-2.5 text-xs font-semibold tracking-wide shadow-lg whitespace-nowrap cursor-pointer"
          >
            <span>{isAdmin ? 'Enter Admin Console' : 'Skip Intro'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
