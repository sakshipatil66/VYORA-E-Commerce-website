import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Star, ShieldCheck, Quote, ArrowUpRight } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { AnimatedNumber } from '../common/AnimatedNumber';
import {
  CinematicDepthReveal,
  CinematicLightTrail,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';

interface ReviewItem {
  id: string;
  name: string;
  city: string;
  department: string;
  productId: string;
  itemPurchased: string;
  rating: number;
  quote: string;
}

const REVIEWS: ReviewItem[] = [
  {
    id: 'rev-01',
    name: 'Radhika Sen-Gupta',
    city: 'Mumbai, Maharashtra, India',
    department: 'Fine Jewellery',
    productId: 'vyo-jewel-01',
    itemPurchased: 'Padmavati Royal Polki Choker Set',
    rating: 5,
    quote:
      'The uncut polki setting and emerald drops look indistinguishable from bespoke heirloom pieces in Jaipur. Arrived in a velvet-lined box within 48 hours.'
  },
  {
    id: 'rev-02',
    name: 'Vikram & Sunaina Oberoi',
    city: 'New Delhi, Delhi, India',
    department: 'Couture & Sarees',
    productId: 'vyo-fash-07',
    itemPurchased: 'Kashi Pure Katan Silk Banarasi Saree',
    rating: 5,
    quote:
      'The weight of the pure mulberry Katan silk, crisp kadhua zari weave, and official Silk Mark hologram exceeded every expectation for our reception.'
  },
  {
    id: 'rev-03',
    name: 'Dr. Ananya Nair',
    city: 'Bengaluru, Karnataka, India',
    department: 'Ayurveda & Beauty',
    productId: 'vyo-beauty-01',
    itemPurchased: 'Kumkumadi Tailam Saffron Glow Elixir',
    rating: 5,
    quote:
      'Authentic cold-pressed Ayurvedic formulation with real Pampore saffron strands and zero synthetic perfume. My skin luminosity transformed in two weeks.'
  },
  {
    id: 'rev-04',
    name: 'Rohan Deshmukh',
    city: 'Pune, Maharashtra, India',
    department: 'Electronics & Audio',
    productId: 'vyo-elec-01',
    itemPurchased: 'Acoustic Soul Teak Bluetooth Speaker',
    rating: 5,
    quote:
      'Rarely does an audio product double as architectural furniture. Warm, room-filling analog bass paired with tactile brass controls and seamless Bluetooth 5.3.'
  },
  {
    id: 'rev-05',
    name: 'Meenakshi Iyer',
    city: 'Chennai, Tamil Nadu, India',
    department: 'Living & Decor',
    productId: 'vyo-home-01',
    itemPurchased: 'Moradabad Hand-Hammered Brass Urli',
    rating: 5,
    quote:
      'Substantial, gleaming solid brass with intricate floral etchings. Filled with water and floating jasmine at our foyer, every guest asks where we found it.'
  },
  {
    id: 'rev-06',
    name: 'Kabir Malhotra',
    city: 'Hyderabad, Telangana, India',
    department: 'Footwear & Leather',
    productId: 'vyo-bags-01',
    itemPurchased: 'Royal Bengal Leather Duffle Bag',
    rating: 5,
    quote:
      'Supple full-grain vegetable-tanned leather and heavy solid brass zippers. Fits effortlessly in cabin overhead bins and ages beautifully with every trip.'
  }
];

export const CustomerReviews: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const { openProductDetail } = useStore();

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
      <div className="text-center max-w-2xl mx-auto mb-4">
        <CinematicCounterTrackHeading
          shiftX={6}
          shiftY={4}
          eyebrow={
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#7A1438]">
              Patron Voices · <AnimatedNumber value={4.92} decimals={2} /> / 5.0 Average Rating
            </p>
          }
          heading={
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-neutral-900 mt-1">
              <CinematicTextReveal text="Cherished Across All Twelve Pavilions" stagger={0.045} />
            </h2>
          }
          subtitle={
            <CinematicMaskLine delay={0.08} direction="up">
              <p className="text-xs sm:text-sm text-neutral-600 mt-1.5">
                Verified reflections from over <AnimatedNumber value={48000} locale="en-IN" /> patrons across <AnimatedNumber value={180} /> Indian cities experiencing VYORA’s multi-category marketplace.
              </p>
            </CinematicMaskLine>
          }
        />
        <CinematicLightTrail className="max-w-xs mx-auto mt-3.5" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {REVIEWS.map((review, idx) => (
          <CinematicDepthReveal
            key={review.id}
            tiltAxis={idx % 2 === 0 ? 'x' : 'y'}
            direction={idx % 3 === 2 ? 'right' : 'left'}
            delay={(idx % 3) * 0.06}
            duration={0.58}
            className="h-full"
          >
          <article
            className="vyora-luxury-card group h-full p-6 bg-white rounded-2xl border border-[#E8DDD3] hover:border-[#D4AF37]/60 shadow-2xs hover:shadow-lg flex flex-col justify-between relative overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#C9A24B] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-out"
            />
            <motion.div
              aria-hidden="true"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.85 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.48, delay: (idx % 3) * 0.06 + 0.12, ease: VYORA_EASE }}
              className="absolute top-5 right-5 pointer-events-none"
            >
              <Quote className="w-8 h-8 text-[#5B112B]/12" />
            </motion.div>

            <div className="space-y-3.5">
              {/* Rating & Verified Mark */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                  {[...Array(review.rating)].map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                  ))}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-emerald-800 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified Patron</span>
                </div>
              </div>

              {/* Department Kicker */}
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8C6D58]">
                {review.department}
              </p>

              {/* Testimonial Quote */}
              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                “{review.quote}”
              </p>
            </div>

            {/* Patron Attribution & Linked Product */}
            <div className="pt-4 mt-5 border-t border-[#F3ECE7] flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-neutral-900">
                  {review.name}{' '}
                  <span className="font-normal text-neutral-500">· {review.city}</span>
                </p>
                <button
                  onClick={() => openProductDetail(review.productId)}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#7A1438] hover:text-[#380811] transition-colors truncate max-w-full cursor-pointer"
                >
                  <span className="truncate underline underline-offset-2">
                    {review.itemPurchased}
                  </span>
                  <ArrowUpRight className="w-3 h-3 shrink-0" />
                </button>
              </div>
            </div>
          </article>
          </CinematicDepthReveal>
        ))}
      </div>
    </section>
  );
};
