import React, { useState } from 'react';
import { Mail, MapPin, Clock, Send, CheckCircle2, Truck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatLocationLabel } from '../../data/locations';
import { api } from '../../lib/api';
import { useCmsContent } from '../../hooks/useCmsContent';
import { getWhatsAppConfig } from '../../lib/whatsapp';
import { WhatsAppIcon } from '../common/WhatsAppFloatButton';
import {
  CinematicAmbientDivider,
  CinematicKenBurnsFrame,
  CinematicMaskReveal,
  CinematicReveal,
  CinematicTextReveal
} from '../common/CinematicMotion';
import heroAyurveda from '../../assets/images/hero_ayurveda_atelier_1793696297589.jpg';
import heroAyurvedaWebp from '../../assets/images/hero_ayurveda_atelier_1793696297589.webp';

export const ContactPage: React.FC = () => {
  const { addToast, selectedLocation, requestLocationPicker, currentUser, setIsAuthModalOpen, setAuthReturnPage } = useStore();
  const cmsContent = useCmsContent();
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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
      {/* Distinct Editorial Concierge Split Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-2xl overflow-hidden bg-gradient-to-br from-[#2B0A12] via-[#3F101A] to-[#23060C] text-white border border-[#D4AF37]/30 shadow-lg p-6 sm:p-10">
        <div className="lg:col-span-7 space-y-3.5">
          <CinematicReveal immediate>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              {cmsContent?.contact.eyebrow || 'Atelier Concierge'}
            </p>
          </CinematicReveal>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-white leading-[1.08]">
            <CinematicTextReveal
              text={cmsContent?.contact.title || 'We Are Here to Assist You'}
              immediate
              stagger={0.04}
            />
          </h1>
          <CinematicReveal immediate delay={0.14}>
            <p className="text-xs sm:text-sm text-rose-100/85 leading-relaxed max-w-xl font-light">
              {cmsContent?.contact.description || 'From bespoke multi-category consultations to consignment dispatch updates from Pune, Maharashtra, India, our concierge team is at your service.'}
            </p>
          </CinematicReveal>
          <CinematicReveal immediate delay={0.2}>
            <div className="pt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-[#E6D5B8] border-t border-white/15">
              <span>Hub: {cmsContent?.contact.location || 'Pune, Maharashtra, India'}</span>
              <span>Hours: {cmsContent?.contact.hours || 'Mon – Sun · 9:00 AM – 9:00 PM IST'}</span>
            </div>
          </CinematicReveal>
        </div>

        <div className="lg:col-span-5">
          <CinematicMaskReveal className="relative rounded-xl overflow-hidden aspect-[16/10] border border-[#D4AF37]/35 shadow-md">
            <CinematicKenBurnsFrame duration={21} maxScale={1.06} className="w-full h-full">
              <picture className="block w-full h-full">
                <source srcSet={heroAyurvedaWebp} type="image/webp" />
                <img
                  src={heroAyurveda}
                  alt="VYORA concierge atelier desk"
                  className="w-full h-full object-cover"
                />
              </picture>
            </CinematicKenBurnsFrame>
          </CinematicMaskReveal>
        </div>
      </section>

      <CinematicAmbientDivider />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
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
            <div className="text-center py-12 space-y-4">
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
    </div>
  );
};
