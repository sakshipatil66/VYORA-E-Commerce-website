import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Mail, MapPin, Clock, Send, CheckCircle2, Truck, ArrowRight } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatLocationLabel } from '../../data/locations';
import { api } from '../../lib/api';
import { useCmsContent } from '../../hooks/useCmsContent';
import { getWhatsAppConfig } from '../../lib/whatsapp';
import { WhatsAppIcon } from '../common/WhatsAppFloatButton';
import { ProductImage } from '../common/ProductImage';
import {
  CinematicAmbientDivider,
  CinematicChapterParallax,
  CinematicKenBurnsFrame,
  CinematicReveal,
  CinematicScrollAperture,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import {
  CinematicCounterTrackHeading,
  CinematicMaskLine
} from '../common/CinematicTypography';
import heroAyurveda from '../../assets/images/hero_ayurveda_atelier_1793696297589.jpg';
import heroAyurvedaWebp from '../../assets/images/hero_ayurveda_atelier_1793696297589.webp';

export const ContactPage: React.FC = () => {
  const {
    addToast,
    selectedLocation,
    requestLocationPicker,
    currentUser,
    setIsAuthModalOpen,
    setAuthReturnPage,
    products,
    openProductDetail,
    openCategoryPage
  } = useStore();
  const cmsContent = useCmsContent();
  const prefersReducedMotion = useReducedMotion();

  const atelierPicks = useMemo(() => {
    const picks: typeof products = [];
    const seenCats = new Set<string>();
    const preferred = ['fashion', 'jewellery', 'home', 'beauty'];
    for (const cat of preferred) {
      const match = products.find((p) => p.isActive !== false && p.category === cat && p.inStock && p.images?.[0]);
      if (match) {
        picks.push(match);
        seenCats.add(cat);
      }
    }
    for (const p of products) {
      if (picks.length >= 4) break;
      if (p.isActive !== false && p.inStock && p.images?.[0] && !seenCats.has(p.category)) {
        picks.push(p);
        seenCats.add(p.category);
      }
    }
    return picks.slice(0, 4);
  }, [products]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('Product / Order Assistance');
  const [message, setMessage] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setAuthReturnPage('contact');
      setIsAuthModalOpen(true);
      addToast('Sign in to submit an inquiry to the VYORA Concierge', 'info');
      return;
    }
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setSubmitError('Please enter your name (between 2 and 100 characters).');
      return;
    }
    if (!trimmedEmail || trimmedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setSubmitError('Please enter a valid email address.');
      return;
    }
    if (!trimmedSubject) {
      setSubmitError('Please select an inquiry subject.');
      return;
    }
    if (trimmedMessage.length < 10 || trimmedMessage.length > 5000) {
      setSubmitError('Please enter a message of at least 10 characters so our team can assist you.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');
    try {
      await api.submitContactInquiry({
        name: trimmedName,
        email: trimmedEmail,
        subject: trimmedSubject,
        message: trimmedMessage
      });
      setName(trimmedName);
      setEmail(trimmedEmail);
      setIsSent(true);
      addToast('Your inquiry has been submitted to the VYORA Concierge.');
    } catch (error) {
      const text = (error as Error).message || 'Please try again.';
      setSubmitError(`We could not send your inquiry. ${text}`);
      addToast(`Inquiry could not be sent: ${text}`, 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartAnotherMessage = () => {
    setIsSent(false);
    setName('');
    setEmail('');
    setSubject('Product / Order Assistance');
    setMessage('');
    setSubmitError('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
      {/* Distinct Editorial Concierge Split Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center rounded-2xl overflow-hidden bg-gradient-to-br from-[#2B0A12] via-[#3F101A] to-[#23060C] text-white border border-[#D4AF37]/30 shadow-lg p-5 sm:p-6">
        <CinematicChapterParallax offsetY={18} className="lg:col-span-7 space-y-3">
          <CinematicCounterTrackHeading
            shiftX={7}
            shiftY={5}
            className="space-y-2.5"
            eyebrow={
              <CinematicReveal immediate>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  {cmsContent?.contact.eyebrow || 'Atelier Concierge'}
                </p>
              </CinematicReveal>
            }
            heading={
              <h1 className="font-serif text-3xl sm:text-4xl font-bold text-white leading-[1.1]">
                <CinematicTextReveal
                  text={cmsContent?.contact.title || 'We Are Here to Assist You'}
                  immediate
                  stagger={0.04}
                />
              </h1>
            }
            subtitle={
              <CinematicMaskLine immediate delay={0.14} direction="up">
                <p className="text-xs sm:text-sm text-rose-100/85 leading-relaxed max-w-xl font-light">
                  {cmsContent?.contact.description || 'From bespoke multi-category consultations to consignment dispatch updates from Pune, Maharashtra, India, our concierge team is at your service.'}
                </p>
              </CinematicMaskLine>
            }
          />
          <CinematicReveal immediate delay={0.2}>
            <div className="pt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-[#E6D5B8] border-t border-white/15">
              <span>Hub: {cmsContent?.contact.location || 'Pune, Maharashtra, India'}</span>
              <span>Hours: {cmsContent?.contact.hours || 'Mon – Sun · 9:00 AM – 9:00 PM IST'}</span>
            </div>
          </CinematicReveal>
        </CinematicChapterParallax>

        <div className="lg:col-span-5">
          <CinematicScrollAperture direction="up" zoomFrom={1.18} shiftY={28} shiftX={14} className="rounded-xl aspect-[16/10] border border-[#D4AF37]/35 shadow-md">
            <CinematicKenBurnsFrame direction="pan-right" duration={15} maxScale={1.06} className="w-full h-full">
              <picture className="block w-full h-full">
                <source srcSet={heroAyurvedaWebp} type="image/webp" />
                <img
                  src={heroAyurveda}
                  alt="VYORA concierge atelier desk"
                  className="w-full h-full object-cover"
                />
              </picture>
            </CinematicKenBurnsFrame>
          </CinematicScrollAperture>
        </div>
      </section>

      <CinematicAmbientDivider />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Contact Information (5 cols) */}
        <CinematicReveal variant="slide-left" className="lg:col-span-5 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-[#EBE4DD] shadow-2xs space-y-6">
            <h3 className="font-serif text-lg font-bold text-neutral-900">
              Concierge &amp; Location Details
            </h3>

            <div className="space-y-5 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-neutral-900">Primary Marketplace Location</h4>
                  <p className="text-[#4A0E17] font-semibold mt-0.5">
                    {cmsContent?.contact.location || 'Pune, Maharashtra, India'}
                  </p>
                  <p className="text-neutral-500 mt-0.5 leading-relaxed">
                    Default shopping &amp; priority dispatch center serving patrons across India.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4 text-emerald-700" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-neutral-900">Your Active Delivery Location</h4>
                  <p className="text-neutral-700 font-medium mt-0.5">
                    {formatLocationLabel(selectedLocation)}
                  </p>
                  <button
                    type="button"
                    onClick={requestLocationPicker}
                    className="text-[11px] font-semibold text-[#7A1438] hover:underline mt-1 cursor-pointer"
                  >
                    Change Delivery Location →
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-neutral-900">Patron Care Email</h4>
                  <p className="text-neutral-500 mt-0.5">
                    Order assistance, returns &amp; wedding collaborations
                  </p>
                  <p className="text-[#5B112B] font-mono font-semibold mt-1 break-all">{cmsContent?.contact.email || 'concierge@vyora.in'}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-50 text-[#125C43] flex items-center justify-center shrink-0">
                  <WhatsAppIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-neutral-900">WhatsApp Concierge</h4>
                  {(() => {
                    const whatsapp = getWhatsAppConfig();
                    if (whatsapp.isConfigured && whatsapp.url) {
                      return (
                        <>
                          <p className="text-neutral-500 mt-0.5">
                            Instant Click-to-Chat assistance for orders &amp; styling
                          </p>
                          <a
                            href={whatsapp.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 mt-2 rounded-full border border-[#D4AF37]/80 bg-[#125C43] px-3.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0E4A36]"
                          >
                            <WhatsAppIcon className="w-3.5 h-3.5" />
                            <span>Chat on WhatsApp</span>
                          </a>
                        </>
                      );
                    }
                    return (
                      <p className="text-neutral-500 mt-0.5">
                        Official WhatsApp number not yet configured. Please use our email or inquiry form on this page for order assistance.
                      </p>
                    );
                  })()}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-neutral-900">Concierge Hours</h4>
                  <p className="text-neutral-600 mt-0.5">
                    {cmsContent?.contact.hours || 'Monday – Sunday · 9:00 AM to 9:00 PM IST'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#4A0E17] text-white p-6 rounded-2xl border border-[#7A1438] space-y-2 text-xs">
            <h4 className="font-serif text-base font-bold text-[#D4AF37]">
              {cmsContent?.contact.conciergeTitle || 'Bridal, Festive & Corporate Gifting Concierge'}
            </h4>
            <p className="text-rose-100/80 leading-relaxed font-light">
              {cmsContent?.contact.conciergeDescription || 'Planning bespoke wedding favors, handloom couture ensembles, or luxury corporate hampers? Submit an inquiry and our curation desk in Pune, Maharashtra, India will prepare a tailored proposal.'}
            </p>
          </div>
        </CinematicReveal>

        {/* Message Form (7 cols) */}
        <CinematicReveal variant="slide-right" delay={0.08} className="lg:col-span-7 bg-white p-6 sm:p-8 rounded-2xl border border-[#EBE4DD] shadow-2xs">
          {isSent ? (
            <div className="text-center py-8 space-y-3.5">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="font-serif text-2xl font-bold text-neutral-900">Inquiry Received</h3>
              <p className="text-xs text-neutral-600 max-w-sm mx-auto">
                Thank you, {name}. A member of our atelier team in Pune, Maharashtra, India will respond to {email} within 2 business hours.
              </p>
              <button
                type="button"
                onClick={handleStartAnotherMessage}
                className="py-2 px-5 text-xs font-semibold text-[#5B112B] bg-[#FAF2EB] rounded-md cursor-pointer"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {!currentUser && (
                <div className="rounded-xl border border-[#E5D9CE] bg-[#FAF2EB] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4A0E17]">
                  <span>Sign in to your VYORA customer account to send an inquiry to our Concierge desk.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthReturnPage('contact');
                      setIsAuthModalOpen(true);
                    }}
                    className="rounded-full bg-[#5B112B] hover:bg-[#430C1F] px-3.5 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer shrink-0"
                  >
                    Sign In to Continue
                  </button>
                </div>
              )}
              {submitError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{submitError}</p>}
              <h3 className="font-serif text-lg font-bold text-neutral-900 mb-2">
                Send an Inquiry to the Atelier
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (submitError) setSubmitError('');
                    }}
                    placeholder="e.g. Meera Kapadia"
                    className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (submitError) setSubmitError('');
                    }}
                    placeholder="meera@example.com"
                    className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-neutral-700 block mb-1">
                  Inquiry Subject
                </label>
                <select
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    if (submitError) setSubmitError('');
                  }}
                  className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                >
                  <option value="Product / Order Assistance">Product / Order Assistance</option>
                  <option value="Bridal & Custom Sizing Consultation">
                    Bridal &amp; Custom Sizing Consultation
                  </option>
                  <option value="Artisan Guild Sourcing Partnership">
                    Artisan Guild Sourcing Partnership
                  </option>
                  <option value="Returns & Exchanges">Returns &amp; Exchanges</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-neutral-700 block mb-1">
                  Your Message *
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (submitError) setSubmitError('');
                  }}
                  placeholder="Tell us how we can assist you (minimum 10 characters)..."
                  className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto py-3 px-6 text-xs font-semibold text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Sending inquiry…' : 'Submit Inquiry'}</span>
              </button>
            </form>
          )}
        </CinematicReveal>
      </div>

      {atelierPicks.length > 0 && (
        <CinematicReveal className="space-y-5">
          <CinematicAmbientDivider />
          <section className="rounded-2xl border border-[#E5D8CA] bg-gradient-to-br from-[#FFFDF9] via-[#FAF4EC] to-[#F3E7DA] p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="typo-eyebrow text-[#7A1438]">While You Connect</p>
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#2D0A11] mt-0.5">
                  Featured Atelier Picks
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openCategoryPage('all', null)}
                className="vyora-gold-underline pb-0.5 text-xs font-semibold text-[#5B112B] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Browse All Creations</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {atelierPicks.map((item, idx) => (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{
                    duration: prefersReducedMotion ? 0.1 : 0.36,
                    delay: prefersReducedMotion ? 0 : idx * 0.055,
                    ease: VYORA_EASE
                  }}
                  onClick={() => openProductDetail(item.id)}
                  className="group text-left rounded-xl bg-[#FFFDFB] border border-[#E5D7C9] hover:border-[#D4AF37] overflow-hidden shadow-2xs hover:shadow-md transition-[border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#FCFBF9]">
                    <ProductImage
                      src={item.images?.[0]}
                      alt={item.name}
                      category={item.category}
                      className="w-full h-full object-contain object-center p-1.5 bg-[#FCFBF9] transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-3 space-y-0.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7A1438] truncate">
                      {item.brand}
                    </p>
                    <p className="font-serif text-xs sm:text-sm font-bold text-[#2D0A11] line-clamp-1 group-hover:text-[#5B112B] transition-colors">
                      {item.name}
                    </p>
                    <p className="font-mono text-xs font-semibold text-neutral-700 tabular-nums pt-0.5">
                      ₹{item.discountPrice.toLocaleString('en-IN')}
                    </p>
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
        </CinematicReveal>
      )}
    </div>
  );
};
