import React from 'react';

interface SilkShaderBackdropProps {
  className?: string;
  intensity?: number;
}

/**
 * Static deep-wine editorial backdrop replacing the animated WebGL gold light shader
 * and radial sheen overlay.
 */
export const SilkShaderBackdrop: React.FC<SilkShaderBackdropProps> = ({
  className = ''
}) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-br from-[#22050B] via-[#3A0A16] to-[#1C0308] ${className}`}
  />
);
