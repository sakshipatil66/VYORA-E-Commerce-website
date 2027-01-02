import React, { useEffect, useRef, useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { getWhatsAppConfig } from '../../lib/whatsapp';

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.88 11.88 0 0 0 5.73 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.44-8.42ZM12.07 21.8h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.87 9.87 0 0 1-1.51-5.26C2.15 6.45 6.6 2 12.06 2c2.65 0 5.14 1.03 7.01 2.91a9.84 9.84 0 0 1 2.9 7c0 5.45-4.44 9.89-9.9 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.48-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
  </svg>
);

export const WhatsAppFloatButton: React.FC = () => {
  const { activePage, setActivePage } = useStore();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const config = getWhatsAppConfig();

  useEffect(() => {
    if (!noticeOpen) {
      if (wasOpenRef.current) {
        triggerRef.current?.focus();
        wasOpenRef.current = false;
      }
      return;
    }
    wasOpenRef.current = true;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNoticeOpen(false);
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setNoticeOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [noticeOpen]);

  const isPdp = activePage === 'pdp';
  const positionClass = isPdp
    ? 'fixed bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+64px)] right-[52px] z-40 flex flex-col items-end gap-2.5 md:bottom-[56px] md:right-1 min-[1400px]:bottom-[68px] min-[1400px]:right-4'
    : 'fixed bottom-[58px] right-1.5 z-40 flex flex-col items-end gap-2.5 sm:bottom-[68px] sm:right-3 min-[1560px]:bottom-[84px]! min-[1560px]:right-6!';

  const buttonClass = isPdp
    ? 'group inline-flex h-9 w-9 min-[1400px]:h-10 min-[1400px]:w-10 items-center justify-center gap-2 rounded-full border border-[#D4AF37]/80 bg-[#125C43] p-0 text-xs font-semibold text-white shadow-[0_10px_28px_rgba(18,92,67,0.32)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#0E4A36] hover:shadow-[0_14px_32px_rgba(18,92,67,0.4)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] cursor-pointer'
    : 'group inline-flex h-9 w-9 sm:h-11 sm:w-11 min-[1560px]:h-auto! min-[1560px]:w-auto! items-center justify-center gap-2 rounded-full border border-[#D4AF37]/80 bg-[#125C43] p-0 min-[1560px]:px-3.5! min-[1560px]:py-2.5! text-xs font-semibold text-white shadow-[0_10px_28px_rgba(18,92,67,0.32)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#0E4A36] hover:shadow-[0_14px_32px_rgba(18,92,67,0.4)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] cursor-pointer';

  return (
    <div ref={containerRef} className={positionClass}>
      {!config.isConfigured && noticeOpen && (
        <div
          role="dialog"
          aria-label="WhatsApp Concierge notice"
          className={`w-[min(92vw,300px)] rounded-2xl border border-[#D4AF37]/60 bg-[#FAF7F5] p-4 text-xs text-[#3b2a26] shadow-[0_18px_45px_rgba(44,7,16,0.28)] ${
            isPdp ? '-mr-[42px] md:mr-0' : ''
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#125C43] text-white">
                <WhatsAppIcon className="h-3.5 w-3.5" />
              </span>
              <h4 className="font-serif text-sm font-bold text-[#4A0E17]">
                WhatsApp Concierge
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setNoticeOpen(false)}
              aria-label="Close WhatsApp notice"
              className="rounded-full p-1 text-neutral-500 transition-colors hover:bg-[#EFE7E0] hover:text-[#4A0E17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2.5 leading-relaxed text-neutral-600">
            The official VYORA WhatsApp business number is not configured yet. Please reach our concierge team directly using the contact form while WhatsApp Click-to-Chat is being enabled.
          </p>
          <p className="mt-2 rounded-lg border border-[#E8DDD5] bg-white px-2.5 py-2 font-mono text-[11px] text-[#5B112B]">
            Ready message: &ldquo;{config.message}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => {
              setNoticeOpen(false);
              setActivePage('contact');
            }}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#4A0E17] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#64172f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
          >
            <span>Open Contact Concierge</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37]" />
          </button>
        </div>
      )}

      {config.isConfigured && config.url ? (
        <a
          href={config.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with VYORA on WhatsApp"
          title="Chat with VYORA on WhatsApp"
          className={buttonClass}
        >
          <WhatsAppIcon className="h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0 text-white" />
          <span className={isPdp ? 'hidden tracking-wide' : 'hidden min-[1560px]:inline tracking-wide whitespace-nowrap'}>WhatsApp</span>
        </a>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setNoticeOpen((open) => !open)}
          aria-expanded={noticeOpen}
          aria-label="VYORA WhatsApp Concierge"
          title="VYORA WhatsApp Concierge"
          className={buttonClass}
        >
          <WhatsAppIcon className="h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0 text-white" />
          <span className={isPdp ? 'hidden tracking-wide' : 'hidden min-[1560px]:inline tracking-wide whitespace-nowrap'}>WhatsApp</span>
        </button>
      )}
    </div>
  );
};
