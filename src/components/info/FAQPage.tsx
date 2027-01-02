import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, HelpCircle, ArrowRight } from 'lucide-react';
import { useCmsContent } from '../../hooks/useCmsContent';
import { useStore } from '../../context/StoreContext';
import { ProductImage } from '../common/ProductImage';
import {
  CinematicAmbientDivider,
  CinematicChapterParallax,
  CinematicReveal,
  CinematicScrollAperture,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';
import heroBrassLiving from '../../assets/images/hero_brass_living_1793694607275.jpg';
import heroBrassLivingWebp from '../../assets/images/hero_brass_living_1793694607275.webp';

interface FAQItem {
  question: string;
  answer: string;
  category: string;
}

const FAQS: FAQItem[] = [
  {
    category: 'Authenticity & Craft',
    question: 'How do I know my Banarasi Saree or Polki Jewellery is 100% authentic?',
    answer: 'Every pure silk creation comes accompanied by an authorized Silk Mark of India certificate tag. All our fine silver and gold jewelry is hallmarked according to Bureau of Indian Standards (BIS) specifications, stamped with 925 or 22K hallmarks.'
  },
  {
    category: 'Shipping & Transit',
    question: 'What are your delivery timelines for Pune, Maharashtra, India and other cities?',
    answer: 'Orders for our default location in Pune, Maharashtra, India qualify for Priority Pune Dispatch (1–2 business days). Major metros across India (Mumbai, Bengaluru, New Delhi, Hyderabad, Chennai, Kolkata, Jaipur, Ahmedabad, Kochi) receive insured deliveries within 2 to 4 business days.'
  },
  {
    category: 'Payments & COD',
    question: 'How does Cash on Delivery (COD) work on high-value orders?',
    answer: 'We provide Cash on Delivery for orders across India up to ₹25,000. For orders above ₹999, there is zero COD handling charge. You can pay cash or scan the courier agent’s dynamic UPI QR code right at your doorstep.'
  },
  {
    category: 'Returns & Exchanges',
    question: 'What is your 7-Day return policy and how does doorstep reverse pickup work?',
    answer: 'If you are unsatisfied with sizing, color, or silhouette, initiate a return within 7 days of delivery. Blue Dart will conduct a free doorstep reverse pickup from your home. Once inspected, full refunds are issued to your original payment mode or UPI within 24 hours.'
  },
  {
    category: 'Custom Bridal Orders',
    question: 'Can I order custom blouse stitching or customized lehenga hemlines?',
    answer: 'Yes! Select "Custom Fit" on eligible bridal lehengas and sherwanis or contact our WhatsApp Concierge. Our in-house master tailors will take your precise measurements over video consultation and stitch to your exact specifications.'
  }
];

export const FAQPage: React.FC = () => {
  const { setActivePage, openCategoryPage, products, categories } = useStore();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const prefersReducedMotion = useReducedMotion();
  const cmsContent = useCmsContent();
  const faqItems = cmsContent?.faq.items.length ? cmsContent.faq.items : FAQS;

  const faqCategories = useMemo(() => {
    const unique = Array.from(new Set(faqItems.map((item) => item.category).filter(Boolean)));
    return ['All', ...unique];
  }, [faqItems]);

  const filteredFaqs = useMemo(() => {
    if (selectedCategory === 'All') return faqItems;
    return faqItems.filter((item) => item.category === selectedCategory);
  }, [faqItems, selectedCategory]);

  const departmentPreviews = useMemo(() => {
    const seen = new Set<string>();
    const results: Array<{ id: string; label: string; image: string; title: string }> = [];
    for (const cat of categories) {
      if (cat.id === 'all' || seen.has(cat.id)) continue;
      const sample = products.find((p) => p.isActive !== false && p.category === cat.id && p.inStock && p.images?.[0]);
      if (sample) {
        seen.add(cat.id);
        results.push({
          id: cat.id,
          label: cat.label || cat.id,
          image: sample.images[0],
          title: sample.name
        });
      }
      if (results.length >= 6) break;
    }
    return results;
  }, [categories, products]);

  const toggle = (idx: number) => {
    setOpenIdx(openIdx === idx ? null : idx);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
      {/* 1. Distinct Calm Sunlit Ivory Split Editorial Header */}
      <section className="rounded-2xl border border-[#E5D8CA] bg-gradient-to-br from-[#FFFDF9] via-[#FAF4EC] to-[#F4E9DD] p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-center">
        <CinematicChapterParallax offsetY={18} className="md:col-span-7 space-y-2.5">
          <CinematicCounterTrackHeading
            shiftX={7}
            shiftY={5}
            className="space-y-2.5"
            eyebrow={
              <CinematicReveal immediate>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#7A1438]">
                  <HelpCircle className="w-4 h-4 text-[#B8922E]" />
                  <span>{cmsContent?.faq.eyebrow || 'Knowledge Sanctuary'}</span>
                </div>
              </CinematicReveal>
            }
            heading={
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#2D0A11] leading-tight">
                <CinematicTextReveal
                  text={cmsContent?.faq.title || 'Frequently Answered Questions'}
                  immediate
                  stagger={0.045}
                />
              </h1>
            }
            subtitle={
              <CinematicMaskLine immediate delay={0.14} direction="up">
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed max-w-lg font-light">
                  {cmsContent?.faq.description || 'Everything you need to know about our artisan guilds, purity stamps, delivery, and payments.'}
                </p>
              </CinematicMaskLine>
            }
          />
        </CinematicChapterParallax>

        <div className="md:col-span-5">
          <CinematicScrollAperture direction="right" zoomFrom={1.18} shiftY={28} shiftX={-14} className="rounded-xl aspect-[16/10] border border-[#DFD1C2] shadow-sm">
            <picture className="block w-full h-full">
              <source srcSet={heroBrassLivingWebp} type="image/webp" />
              <img
                src={heroBrassLiving}
                alt="Handcrafted brass living room sanctuary"
                className="w-full h-full object-cover"
              />
            </picture>
            <div className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#D4AF37]/35" />
          </CinematicScrollAperture>
        </div>
      </section>

      {/* 2. Topic Filter Tabs */}
      {faqCategories.length > 2 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {faqCategories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setOpenIdx(0);
                }}
                className={`py-2 px-4 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#4A0E17] text-white shadow-2xs'
                    : 'bg-white border border-[#E2D4C6] text-[#4A0E17] hover:bg-[#FAF2EB]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Accordion */}
      <CinematicReveal delay={0.05} immediate>
        <div className="space-y-3">
          {filteredFaqs.map((faq, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={`${faq.category}-${faq.question}`}
                className="bg-white rounded-xl border border-[#EBE4DD] overflow-hidden shadow-2xs transition-colors"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggle(idx)}
                  className="w-full text-left p-4 sm:p-5 flex items-center justify-between gap-3 sm:gap-4 hover:bg-[#FAF7F5] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C9A24B] cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold tracking-[0.16em] text-[#7A1438] block mb-1">
                      {faq.category}
                    </span>
                    <h3 className="font-serif text-sm sm:text-base font-bold text-neutral-900">
                      {faq.question}
                    </h3>
                  </div>
                  <motion.div
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.26, ease: VYORA_EASE }}
                    className="p-1.5 rounded-full bg-[#FAF7F5] text-neutral-600 shrink-0"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </motion.div>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key={`faq-panel-${idx}`}
                      initial={prefersReducedMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: VYORA_EASE }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-5 pt-3 text-xs sm:text-sm text-neutral-600 leading-relaxed font-light border-t border-[#F3ECE7]">
                        {faq.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </CinematicReveal>

      <CinematicAmbientDivider />

      {departmentPreviews.length > 0 && (
        <CinematicReveal>
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="typo-eyebrow text-[#7A1438]">Visual Directory</p>
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#2D0A11]">
                  Explore by Department
                </h2>
              </div>
              <button
                type="button"
                onClick={() => openCategoryPage('all', null)}
                className="vyora-gold-underline pb-0.5 text-xs font-semibold text-[#5B112B] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {departmentPreviews.map((dept) => (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => openCategoryPage(dept.id, null)}
                  className="group text-left rounded-xl bg-[#FFFDFB] border border-[#E5D7C9] hover:border-[#D4AF37] overflow-hidden shadow-2xs hover:shadow-sm transition-[border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                >
                  <div className="aspect-square w-full overflow-hidden bg-[#FCFBF9]">
                    <ProductImage
                      src={dept.image}
                      alt={dept.title}
                      category={dept.id}
                      className="w-full h-full object-contain object-center p-2 bg-[#FCFBF9] transition-opacity duration-300 group-hover:opacity-90"
                    />
                  </div>
                  <p className="px-2.5 py-2 text-[11px] font-semibold text-[#2D0A11] truncate group-hover:text-[#7A1438] transition-colors">
                    {dept.label}
                  </p>
                </button>
              ))}
            </div>
          </section>
        </CinematicReveal>
      )}

      {/* 4. Concierge & Policy Quick-Links */}
      <CinematicReveal>
        <div className="rounded-2xl bg-[#4A0E17] text-white p-5 sm:p-7 border border-[#D4AF37]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5">
          <div className="space-y-1.5 max-w-lg">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              Personal Assistance
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-bold">
              Still have a question for our Atelier Desk?
            </h2>
            <p className="text-xs sm:text-sm text-rose-100/80 font-light">
              Speak with our concierge team in Pune or review our shipping and returns policies anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActivePage('contact')}
              className="py-2.5 px-5 rounded-full bg-[#FAF7F5] hover:bg-[#D4AF37] text-[#2A070F] text-xs font-semibold transition-colors cursor-pointer"
            >
              Contact Concierge
            </button>
            <button
              type="button"
              onClick={() => openCategoryPage('all', null)}
              className="inline-flex items-center gap-1.5 py-2.5 px-5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>Shop Catalog</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </CinematicReveal>
    </div>
  );
};

