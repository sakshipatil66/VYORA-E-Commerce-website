import { Coupon } from '../types';

export const INITIAL_COUPONS: Coupon[] = [
  {
    code: 'FIRST500',
    description: 'Welcome Privilege — Flat ₹500 Off Your First Atelier Order',
    discountType: 'fixed',
    discountValue: 500,
    minOrderValue: 2000
  },
  {
    code: 'ROYAL1000',
    description: 'Grand Season Privilege — Flat ₹1,000 Off Orders Above ₹7,500',
    discountType: 'fixed',
    discountValue: 1000,
    minOrderValue: 7500
  },
  {
    code: 'VYORA10',
    description: 'Curated Marketplace Privilege — 10% Off Up to ₹1,500',
    discountType: 'percentage',
    discountValue: 10,
    minOrderValue: 1999,
    maxDiscount: 1500
  },
  {
    code: 'HERITAGE15',
    description: 'Artisan Heritage Edit — 15% Off Up to ₹2,500 on Orders Above ₹4,999',
    discountType: 'percentage',
    discountValue: 15,
    minOrderValue: 4999,
    maxDiscount: 2500
  },
  {
    code: 'FESTIVE20',
    description: 'Bridal & Festive Vault — 20% Off Up to ₹3,000 on Orders Above ₹9,999',
    discountType: 'percentage',
    discountValue: 20,
    minOrderValue: 9999,
    maxDiscount: 3000
  },
  {
    code: 'SILK750',
    description: 'Handloom & Jewellery Credit — Flat ₹750 Off Orders Above ₹3,999',
    discountType: 'fixed',
    discountValue: 750,
    minOrderValue: 3999
  }
];
