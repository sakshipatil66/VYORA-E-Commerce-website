export const DEFAULT_WHATSAPP_MESSAGE = 'Hello VYORA, I need help with my order.';

export interface WhatsAppConfig {
  isConfigured: boolean;
  phoneNumber: string;
  message: string;
  url: string | null;
}

/**
 * Strips non-digit characters and leading international "00" prefix,
 * returning an E.164-compatible digits-only phone number (10–15 digits)
 * or an empty string if invalid/unconfigured.
 */
export function normalizeWhatsAppNumber(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (!/^\d{10,15}$/.test(digits)) {
    return '';
  }
  return digits;
}

/**
 * Builds a standard WhatsApp Click-to-Chat URL (https://wa.me/<digits>?text=<encoded>)
 * or returns null if the phone number is missing or invalid.
 */
export function buildWhatsAppClickToChatUrl(
  rawNumber?: string | null,
  message: string = DEFAULT_WHATSAPP_MESSAGE
): string | null {
  const digits = normalizeWhatsAppNumber(rawNumber);
  if (!digits) return null;
  const trimmedMessage = message.trim() || DEFAULT_WHATSAPP_MESSAGE;
  return `https://wa.me/${digits}?text=${encodeURIComponent(trimmedMessage)}`;
}

/**
 * Reads the official VYORA WhatsApp business number from client env config.
 * Never invents or falls back to a placeholder number.
 */
export function getWhatsAppConfig(
  message: string = DEFAULT_WHATSAPP_MESSAGE
): WhatsAppConfig {
  const envRecord =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : {};
  const rawNumber = envRecord.VITE_WHATSAPP_BUSINESS_NUMBER || '';
  const phoneNumber = normalizeWhatsAppNumber(rawNumber);
  const url = buildWhatsAppClickToChatUrl(phoneNumber, message);
  return {
    isConfigured: Boolean(url),
    phoneNumber,
    message: message.trim() || DEFAULT_WHATSAPP_MESSAGE,
    url,
  };
}
