import React from 'react';
import { CinematicEditorialMarquee } from '../common/CinematicTypography';

interface MarqueeBannerProps {
  variant?: 'dark' | 'light';
  items?: string[];
  reverse?: boolean;
  speed?: 'slow' | 'normal' | 'brisk';
}

const DEFAULT_ITEMS = [
  'Every Creation Tells A Story',
  'Handloomed Banarasi & Chanderi Couture',
  'Hallmarked 925 & 22K Vermeil Jewels',
  'Cold-Pressed Ayurvedic Elixirs & Oudh',
  'Handcrafted Teak Audio & Smart Timepieces',
  'Jodhpur Leather Mojaris & Weekender Duffles',
  'Moradabad Solid Brass Sanctuary Decor',
  'Insured Pan-India Express Air Delivery'
];

const SPEED_SECONDS: Record<NonNullable<MarqueeBannerProps['speed']>, number> = {
  slow: 50,
  normal: 38,
  brisk: 28
};

export const MarqueeBanner: React.FC<MarqueeBannerProps> = ({
  variant = 'dark',
  items = DEFAULT_ITEMS,
  reverse = false,
  speed = 'normal'
}) => (
  <CinematicEditorialMarquee
    items={items}
    variant={variant === 'dark' ? 'wine' : 'ivory'}
    reverse={reverse}
    speedSeconds={SPEED_SECONDS[speed]}
    ariaLabel="Marketplace craftsmanship highlights"
  />
);

