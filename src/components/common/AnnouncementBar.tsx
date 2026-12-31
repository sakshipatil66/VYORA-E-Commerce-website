import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { X, Sparkles, MapPin } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatLocationLabel } from '../../data/locations';
import { VYORA_EASE } from './CinematicMotion';

export const AnnouncementBar: React.FC = () => {
  const [isVisible, setIsVisible] = useState(true);
  const prefersReducedMotion = useReducedMotion();
  const { setActivePage, applyCoupon, selectedLocation, requestLocationPicker } = useStore();

  if (!isVisible) return null;

  return (
    <motion.aside
      aria-label="Special promotions"
      initial={prefersReducedMotion ? false : { opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: VYORA_EASE }}
      className="relative overflow-hidden bg-[#380811] text-[#FAF6F2] text-[11px] sm:text-xs py-1 px-4 border-b border-[#D4AF37]/20 transition-all duration-200"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="hidden lg:flex items-center gap-3 text-[11px] text-rose-200/85 shrink-0">
          <button
            type="button"
            onClick={requestLocationPicker}
            title="Change delivery location"
            className="inline-flex items-center gap-1 text-[#D4AF37] hover:text-white font-semibold transition-colors cursor-pointer"
          >
            <MapPin className="w-3 h-3" />
            <span>{formatLocationLabel(selectedLocation)}</span>
          </button>
          <span aria-hidden="true">·</span>
          <button
            onClick={() => setActivePage('my_orders')}
            className="hover:text-[#D4AF37] transition-colors cursor-pointer"
          >
            Track Order
          </button>
        </div>

        <div className="flex-1 min-w-0 flex items-center justify-center gap-2.5 text-center truncate">
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
          <span className="font-medium tracking-wide truncate">
            Complimentary Express Shipping Above ₹999 Across All 12 Departments
          </span>
          <span className="hidden md:inline text-rose-200/40" aria-hidden="true">
            ·
          </span>
          <span className="hidden md:inline text-rose-100/90 shrink-0">
            Code{' '}
            <button
              onClick={() => applyCoupon('FIRST500')}
              className="font-semibold text-[#D4AF37] underline underline-offset-2 hover:text-white transition-colors cursor-pointer"
            >
              FIRST500
            </button>{' '}
            for ₹500 Off
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setActivePage('offers')}
            className="inline-flex min-h-[36px] items-center px-2 text-[11px] uppercase tracking-wider text-[#D4AF37] hover:text-white font-semibold transition-colors cursor-pointer"
          >
            Privileges
          </button>
          <button
            onClick={() => setIsVisible(false)}
            aria-label="Dismiss announcement"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center text-rose-300/80 hover:text-white rounded transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.aside>
  );
};
