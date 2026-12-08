import React, { useState } from 'react';
import { Mail, MapPin, Clock, Send, CheckCircle2, Truck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatLocationLabel } from '../../data/locations';
import { api } from '../../lib/api';
import { useCmsContent } from '../../hooks/useCmsContent';

export const ContactPage: React.FC = () => {
  const { addToast, selectedLocation, requestLocationPicker } = useStore();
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
    if (!name || !email || !message) return;
    setIsSubmitting(true);
    setSubmitError('');
    try {
      await api.submitContactInquiry({ name, email, subject, message });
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

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto mb-12">
        <p className="typo-eyebrow text-[#7A1438]">
          {cmsContent?.contact.eyebrow || 'Atelier Concierge'}
        </p>
        <h1 className="typo-h1 text-neutral-900 mt-1.5">
          {cmsContent?.contact.title || 'We Are Here to Assist You'}
        </h1>
        <p className="typo-body-sm text-neutral-500 mt-2">
          {cmsContent?.contact.description || 'From bespoke multi-category consultations to consignment dispatch updates from Pune, Maharashtra, India, our concierge team is at your service.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Contact Information (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#EBE4DD] shadow-2xs space-y-6">
            <h2 className="typo-h3 text-neutral-900">
              Concierge &amp; Location Details
            </h2>

            <div className="space-y-5 typo-caption">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="typo-h5 text-neutral-900">Primary Marketplace Location</h3>
                  <p className="typo-body-sm text-[#4A0E17] font-semibold mt-0.5">
                    {cmsContent?.contact.location || 'Pune, Maharashtra, India'}
                  </p>
                  <p className="text-neutral-500 mt-0.5">
                    Default shopping &amp; priority dispatch center serving patrons across India.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4 text-emerald-700" />
                </div>
                <div className="min-w-0">
                  <h3 className="typo-h5 text-neutral-900">Your Active Delivery Location</h3>
                  <p className="typo-body-sm text-neutral-700 font-medium mt-0.5">
                    {formatLocationLabel(selectedLocation)}
                  </p>
                  <button
                    type="button"
                    onClick={requestLocationPicker}
                    className="typo-btn-sm text-[#7A1438] hover:underline mt-1 cursor-pointer"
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
                  <h3 className="typo-h5 text-neutral-900">Patron Care Email</h3>
                  <p className="text-neutral-500 mt-0.5">
                    Order assistance, returns &amp; wedding collaborations
                  </p>
                  <p className="typo-body-sm text-[#5B112B] font-mono font-semibold mt-1 break-all">{cmsContent?.contact.email || 'concierge@vyora.in'}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="typo-h5 text-neutral-900">Concierge Hours</h3>
                  <p className="typo-body-sm text-neutral-600 mt-0.5">
                    {cmsContent?.contact.hours || 'Monday – Sunday · 9:00 AM to 9:00 PM IST'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#4A0E17] text-white p-6 rounded-2xl border border-[#7A1438] space-y-2">
            <h2 className="typo-h3 text-[#D4AF37]">
              {cmsContent?.contact.conciergeTitle || 'Bridal, Festive & Corporate Gifting Concierge'}
            </h2>
            <p className="typo-body-sm text-rose-100/85 font-light">
              {cmsContent?.contact.conciergeDescription || 'Planning bespoke wedding favors, handloom couture ensembles, or luxury corporate hampers? Submit an inquiry and our curation desk in Pune, Maharashtra, India will prepare a tailored proposal.'}
            </p>
          </div>
        </div>

        {/* Message Form (7 cols) */}
        <div className="lg:col-span-7 bg-white p-5 sm:p-8 rounded-2xl border border-[#EBE4DD] shadow-2xs">
          {isSent ? (
            <div className="text-center py-12 space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="typo-h2 text-neutral-900">Inquiry Received</h2>
              <p className="typo-body-sm text-neutral-600 max-w-sm mx-auto">
                Thank you, {name}. A member of our atelier team in Pune, Maharashtra, India will respond to {email} within 2 business hours.
              </p>
              <button
                onClick={() => setIsSent(false)}
                className="typo-btn py-2 px-5 text-[#5B112B] bg-[#FAF2EB] hover:bg-[#F3ECE7] rounded-md cursor-pointer transition-colors"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {submitError && <p role="alert" className="typo-caption rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">{submitError}</p>}
              <h2 className="typo-h3 text-neutral-900 mb-2">
                Send an Inquiry to the Atelier
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="typo-label text-neutral-700 block mb-1.5">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Meera Kapadia"
                    className="typo-input w-full p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                  />
                </div>
                <div>
                  <label className="typo-label text-neutral-700 block mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="meera@example.com"
                    className="typo-input w-full p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                  />
                </div>
              </div>

              <div>
                <label className="typo-label text-neutral-700 block mb-1.5">
                  Inquiry Subject
                </label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="typo-input w-full p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                >
                  <option value="Product / Order Assistance">Product / Order Assistance</option>
                  <option value="Bridal & Custom Sizing Consultation">
                    Bridal & Custom Sizing Consultation
                  </option>
                  <option value="Artisan Guild Sourcing Partnership">
                    Artisan Guild Sourcing Partnership
                  </option>
                  <option value="Returns & Exchanges">Returns & Exchanges</option>
                </select>
              </div>

              <div>
                <label className="typo-label text-neutral-700 block mb-1.5">
                  Your Message *
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us how we can assist you..."
                  className="typo-input w-full p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="typo-btn w-full sm:w-auto py-3 px-6 text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Sending inquiry…' : 'Submit Inquiry'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
