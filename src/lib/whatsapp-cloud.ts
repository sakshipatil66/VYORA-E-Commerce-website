import { createHmac, timingSafeEqual } from 'node:crypto';

export type WhatsAppTemplateEvent =
  | 'order_confirmed'
  | 'order_status_updated'
  | 'shipment_updated'
  | 'inquiry_received'
  | 'admin_new_order'
  | 'admin_new_inquiry'
  | 'return_requested'
  | 'return_approved'
  | 'return_rejected'
  | 'return_received'
  | 'return_inspected'
  | 'refund_initiated'
  | 'refund_successful'
  | 'refund_failed'
  | 'refund_delayed'
  | 'admin_new_return'
  | 'admin_inspection_completed'
  | 'admin_refund_failed'
  | 'admin_refund_reconciliation';

export interface WhatsAppTemplateParameterSpec {
  index: number;
  name: string;
  example: string;
}

export interface WhatsAppTemplateContract {
  event: WhatsAppTemplateEvent;
  envVar: string;
  audience: 'customer' | 'admin';
  placeholderCount: number;
  parameters: readonly WhatsAppTemplateParameterSpec[];
  recommendedBody: string;
}

export interface WhatsAppTemplateContext {
  orderId?: string;
  returnId?: string;
  refundId?: string;
  entityId?: string;
  amount?: number | null;
  status?: string;
  courierName?: string;
  trackingNumber?: string;
  estimatedDeliveryDate?: string;
  inquirySubject?: string;
  inquiryName?: string;
}

export const WHATSAPP_TEMPLATE_CONTRACTS: Readonly<Record<WhatsAppTemplateEvent, WhatsAppTemplateContract>> = {
  order_confirmed: {
    event: 'order_confirmed',
    envVar: 'WHATSAPP_TEMPLATE_ORDER_CONFIRMED',
    audience: 'customer',
    placeholderCount: 3,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'order_total', example: 'INR 4950.00' },
      { index: 3, name: 'status', example: 'confirmed' }
    ],
    recommendedBody: 'Thank you for your VYORA order {{1}}. Total: {{2}}. Status: {{3}}.'
  },
  order_status_updated: {
    event: 'order_status_updated',
    envVar: 'WHATSAPP_TEMPLATE_ORDER_STATUS_UPDATED',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'status', example: 'shipped' },
      { index: 3, name: 'courier_name', example: 'VYORA Courier Partner' },
      { index: 4, name: 'tracking_number', example: 'AWB123456' }
    ],
    recommendedBody: 'Your VYORA order {{1}} status is now {{2}}. Courier: {{3}}. Tracking: {{4}}.'
  },
  shipment_updated: {
    event: 'shipment_updated',
    envVar: 'WHATSAPP_TEMPLATE_SHIPMENT_UPDATED',
    audience: 'customer',
    placeholderCount: 5,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'courier_name', example: 'VYORA Courier Partner' },
      { index: 3, name: 'tracking_number', example: 'AWB123456' },
      { index: 4, name: 'estimated_delivery', example: 'To be confirmed' },
      { index: 5, name: 'shipment_status', example: 'in_transit' }
    ],
    recommendedBody: 'Shipment update for VYORA order {{1}}. Courier: {{2}}, Tracking: {{3}}, ETA: {{4}}, Status: {{5}}.'
  },
  inquiry_received: {
    event: 'inquiry_received',
    envVar: 'WHATSAPP_TEMPLATE_INQUIRY_RECEIVED',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'inquiry_id', example: 'INQ-1001' },
      { index: 2, name: 'subject', example: 'Order assistance' },
      { index: 3, name: 'patron_name', example: 'VYORA Patron' },
      { index: 4, name: 'status', example: 'new' }
    ],
    recommendedBody: 'VYORA received inquiry {{1}} ({{2}}) from {{3}}. Status: {{4}}. Our concierge will respond shortly.'
  },
  return_requested: {
    event: 'return_requested',
    envVar: 'WHATSAPP_TEMPLATE_RETURN_REQUESTED',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'return_id', example: 'RET-1001' },
      { index: 3, name: 'refund_estimate', example: 'Not applicable' },
      { index: 4, name: 'status', example: 'requested' }
    ],
    recommendedBody: 'We received return request {{2}} for VYORA order {{1}}. Estimated refund: {{3}}. Status: {{4}}.'
  },
  return_approved: {
    event: 'return_approved',
    envVar: 'WHATSAPP_TEMPLATE_RETURN_APPROVED',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'return_id', example: 'RET-1001' },
      { index: 3, name: 'refund_estimate', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'approved' }
    ],
    recommendedBody: 'Your return request {{2}} for VYORA order {{1}} is approved. Estimated refund: {{3}}. Status: {{4}}.'
  },
  return_rejected: {
    event: 'return_rejected',
    envVar: 'WHATSAPP_TEMPLATE_RETURN_REJECTED',
    audience: 'customer',
    placeholderCount: 3,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'return_id', example: 'RET-1001' },
      { index: 3, name: 'status', example: 'rejected' }
    ],
    recommendedBody: 'Update on return request {{2}} for VYORA order {{1}}. Current status: {{3}}. Contact concierge for details.'
  },
  return_received: {
    event: 'return_received',
    envVar: 'WHATSAPP_TEMPLATE_RETURN_RECEIVED',
    audience: 'customer',
    placeholderCount: 3,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'return_id', example: 'RET-1001' },
      { index: 3, name: 'status', example: 'received' }
    ],
    recommendedBody: 'We received your returned item for VYORA order {{1}} (return {{2}}). Status: {{3}}.'
  },
  return_inspected: {
    event: 'return_inspected',
    envVar: 'WHATSAPP_TEMPLATE_RETURN_INSPECTED',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'return_id', example: 'RET-1001' },
      { index: 3, name: 'refund_estimate', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'inspected' }
    ],
    recommendedBody: 'Inspection is complete for return {{2}} (VYORA order {{1}}). Refund amount: {{3}}. Status: {{4}}.'
  },
  refund_initiated: {
    event: 'refund_initiated',
    envVar: 'WHATSAPP_TEMPLATE_REFUND_INITIATED',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'refund_id', example: 'REF-1001' },
      { index: 3, name: 'refund_amount', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'initiated' }
    ],
    recommendedBody: 'Refund {{2}} of {{3}} for VYORA order {{1}} has been initiated. Status: {{4}}.'
  },
  refund_successful: {
    event: 'refund_successful',
    envVar: 'WHATSAPP_TEMPLATE_REFUND_SUCCESSFUL',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'refund_id', example: 'REF-1001' },
      { index: 3, name: 'refund_amount', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'successful' }
    ],
    recommendedBody: 'Refund {{2}} of {{3}} for VYORA order {{1}} succeeded. Status: {{4}}.'
  },
  refund_failed: {
    event: 'refund_failed',
    envVar: 'WHATSAPP_TEMPLATE_REFUND_FAILED',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'refund_id', example: 'REF-1001' },
      { index: 3, name: 'refund_amount', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'failed' }
    ],
    recommendedBody: 'Refund {{2}} of {{3}} for VYORA order {{1}} could not be completed. Status: {{4}}. Our team is reviewing.'
  },
  refund_delayed: {
    event: 'refund_delayed',
    envVar: 'WHATSAPP_TEMPLATE_REFUND_DELAYED',
    audience: 'customer',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'refund_id', example: 'REF-1001' },
      { index: 3, name: 'refund_amount', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'reconciling' }
    ],
    recommendedBody: 'Refund {{2}} of {{3}} for VYORA order {{1}} is delayed and under reconciliation. Status: {{4}}.'
  },
  admin_new_order: {
    event: 'admin_new_order',
    envVar: 'WHATSAPP_TEMPLATE_ADMIN_NEW_ORDER',
    audience: 'admin',
    placeholderCount: 3,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'order_total', example: 'INR 4950.00' },
      { index: 3, name: 'status', example: 'confirmed' }
    ],
    recommendedBody: 'VYORA Admin: New order {{1}} placed for {{2}}. Status: {{3}}.'
  },
  admin_new_inquiry: {
    event: 'admin_new_inquiry',
    envVar: 'WHATSAPP_TEMPLATE_ADMIN_NEW_INQUIRY',
    audience: 'admin',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'inquiry_id', example: 'INQ-1001' },
      { index: 2, name: 'subject', example: 'Order assistance' },
      { index: 3, name: 'patron_name', example: 'VYORA Patron' },
      { index: 4, name: 'status', example: 'new' }
    ],
    recommendedBody: 'VYORA Admin: New inquiry {{1}} ({{2}}) from {{3}}. Status: {{4}}.'
  },
  admin_new_return: {
    event: 'admin_new_return',
    envVar: 'WHATSAPP_TEMPLATE_ADMIN_NEW_RETURN',
    audience: 'admin',
    placeholderCount: 3,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'return_id', example: 'RET-1001' },
      { index: 3, name: 'status', example: 'requested' }
    ],
    recommendedBody: 'VYORA Admin: New return request {{2}} for order {{1}}. Status: {{3}}.'
  },
  admin_inspection_completed: {
    event: 'admin_inspection_completed',
    envVar: 'WHATSAPP_TEMPLATE_ADMIN_INSPECTION_COMPLETED',
    audience: 'admin',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'return_id', example: 'RET-1001' },
      { index: 3, name: 'refund_estimate', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'inspected' }
    ],
    recommendedBody: 'VYORA Admin: Inspection completed for return {{2}} (order {{1}}). Amount: {{3}}. Status: {{4}}.'
  },
  admin_refund_failed: {
    event: 'admin_refund_failed',
    envVar: 'WHATSAPP_TEMPLATE_ADMIN_REFUND_FAILED',
    audience: 'admin',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'refund_id', example: 'REF-1001' },
      { index: 3, name: 'refund_amount', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'failed' }
    ],
    recommendedBody: 'VYORA Admin Alert: Refund {{2}} of {{3}} for order {{1}} failed. Status: {{4}}.'
  },
  admin_refund_reconciliation: {
    event: 'admin_refund_reconciliation',
    envVar: 'WHATSAPP_TEMPLATE_ADMIN_REFUND_RECONCILIATION',
    audience: 'admin',
    placeholderCount: 4,
    parameters: [
      { index: 1, name: 'order_id', example: 'VYO-1001' },
      { index: 2, name: 'refund_id', example: 'REF-1001' },
      { index: 3, name: 'refund_amount', example: 'INR 4950.00' },
      { index: 4, name: 'status', example: 'reconciling' }
    ],
    recommendedBody: 'VYORA Admin Alert: Refund {{2}} of {{3}} for order {{1}} requires reconciliation. Status: {{4}}.'
  }
};

export const WHATSAPP_TEMPLATE_EVENTS = Object.keys(WHATSAPP_TEMPLATE_CONTRACTS) as WhatsAppTemplateEvent[];

export const WHATSAPP_TEMPLATE_ENV_MAP: Partial<Record<string, string>> = Object.fromEntries(
  WHATSAPP_TEMPLATE_EVENTS.map((event) => [event, WHATSAPP_TEMPLATE_CONTRACTS[event].envVar])
);

/**
 * Meta rejects template parameters containing newlines, tabs, consecutive 4+ spaces,
 * or empty strings. Sanitize every parameter to a bounded, non-empty single-line value.
 */
export const sanitizeTemplateParameter = (value: unknown, fallback = 'N/A', maxLength = 120): string => {
  const cleaned = String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const safe = cleaned || fallback;
  return safe.length > maxLength ? `${safe.slice(0, maxLength - 1).trimEnd()}…` : safe;
};

const formatAmount = (amount: number | null | undefined, fallback = 'Not applicable'): string => {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return fallback;
  return `INR ${amount.toFixed(2)}`;
};

/**
 * Builds an exact, fixed-length array of WhatsApp template body parameters for each
 * of the 19 supported events so Meta never rejects a send due to dynamic placeholder counts.
 */
export const buildWhatsAppTemplateParameters = (
  eventType: WhatsAppTemplateEvent,
  context: WhatsAppTemplateContext
): Array<{ type: 'text'; text: string }> => {
  const orderId = sanitizeTemplateParameter(context.orderId || context.entityId, 'Pending');
  const returnId = sanitizeTemplateParameter(context.returnId || context.entityId, 'Pending');
  const refundId = sanitizeTemplateParameter(context.refundId || context.entityId, 'Pending');
  const inquiryId = sanitizeTemplateParameter(context.entityId, 'Pending');
  const status = sanitizeTemplateParameter(context.status, eventType.replaceAll('_', ' '));
  const amount = formatAmount(context.amount);
  const courier = sanitizeTemplateParameter(context.courierName, 'Pending assignment');
  const tracking = sanitizeTemplateParameter(context.trackingNumber, 'Pending');
  const eta = sanitizeTemplateParameter(context.estimatedDeliveryDate, 'To be confirmed');
  const subject = sanitizeTemplateParameter(context.inquirySubject, 'Concierge inquiry');
  const patronName = sanitizeTemplateParameter(context.inquiryName, 'VYORA Patron');

  let values: string[];
  switch (eventType) {
    case 'order_confirmed':
    case 'admin_new_order':
      values = [orderId, amount, status];
      break;
    case 'order_status_updated':
      values = [orderId, status, courier, tracking];
      break;
    case 'shipment_updated':
      values = [orderId, courier, tracking, eta, status];
      break;
    case 'inquiry_received':
    case 'admin_new_inquiry':
      values = [inquiryId, subject, patronName, status];
      break;
    case 'return_requested':
    case 'return_approved':
    case 'return_inspected':
    case 'admin_inspection_completed':
      values = [orderId, returnId, amount, status];
      break;
    case 'return_rejected':
    case 'return_received':
    case 'admin_new_return':
      values = [orderId, returnId, status];
      break;
    case 'refund_initiated':
    case 'refund_successful':
    case 'refund_failed':
    case 'refund_delayed':
    case 'admin_refund_failed':
    case 'admin_refund_reconciliation':
      values = [orderId, refundId, amount, status];
      break;
  }

  const contract = WHATSAPP_TEMPLATE_CONTRACTS[eventType];
  if (values.length !== contract.placeholderCount) {
    throw new Error(
      `WhatsApp template parameter count mismatch for ${eventType}: expected ${contract.placeholderCount}, got ${values.length}.`
    );
  }
  return values.map((text) => ({ type: 'text', text }));
};

export const normalizeDefaultCountryCode = (raw?: string | null): string => {
  if (typeof raw !== 'string') return '';
  const digits = raw.trim().replace(/^\+/, '').replace(/\D/g, '');
  if (!digits || !/^\d{1,3}$/.test(digits) || digits.startsWith('0')) return '';
  return digits;
};

export type WhatsAppPhoneNormalizationResult =
  | { ok: true; digits: string; usedDefaultCountryCode: boolean }
  | { ok: false; reason: 'empty' | 'missing_country_code' | 'invalid_length'; digits: '' };

/**
 * Safely normalizes an international phone number for WhatsApp Cloud API delivery.
 * Never silently guesses a country code: 10-digit local numbers are accepted ONLY
 * when an explicit defaultCountryCode (e.g. "91" via WHATSAPP_DEFAULT_COUNTRY_CODE)
 * is configured, or when the number already carries an explicit country prefix (+ / 00 / 11-15 digits).
 */
export const normalizeWhatsAppRecipientPhone = (
  rawPhone?: string | null,
  defaultCountryCode?: string | null
): WhatsAppPhoneNormalizationResult => {
  if (typeof rawPhone !== 'string') {
    return { ok: false, reason: 'empty', digits: '' };
  }
  const trimmed = rawPhone.trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty', digits: '' };
  }
  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  const hasExplicitDoubleZero = !hasExplicitPlus && digits.startsWith('00');
  if (hasExplicitDoubleZero) {
    digits = digits.slice(2);
  }
  if (!digits) {
    return { ok: false, reason: 'empty', digits: '' };
  }
  if (digits.length > 15 || digits.length < 10) {
    return { ok: false, reason: 'invalid_length', digits: '' };
  }
  if (hasExplicitPlus || hasExplicitDoubleZero) {
    if (digits.startsWith('0')) {
      return { ok: false, reason: 'invalid_length', digits: '' };
    }
    return { ok: true, digits, usedDefaultCountryCode: false };
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return { ok: true, digits, usedDefaultCountryCode: false };
  }
  // Exactly 10 digits without an explicit country prefix.
  const cc = normalizeDefaultCountryCode(defaultCountryCode);
  if (!cc) {
    return { ok: false, reason: 'missing_country_code', digits: '' };
  }
  const combined = `${cc}${digits}`;
  if (combined.length > 15 || combined.length < 11) {
    return { ok: false, reason: 'invalid_length', digits: '' };
  }
  return { ok: true, digits: combined, usedDefaultCountryCode: true };
};

/**
 * Produces candidate database lookup keys for matching an inbound Meta `from` digits value
 * (e.g. "919876543210") to stored `users.phone` rows ("919876543210" or legacy local "9876543210"
 * when WHATSAPP_DEFAULT_COUNTRY_CODE matches).
 */
export const buildPhoneLookupCandidates = (
  inboundDigits: string,
  defaultCountryCode?: string | null
): string[] => {
  const digits = String(inboundDigits || '').replace(/\D/g, '');
  if (!digits) return [];
  const candidates = new Set<string>([digits]);
  const cc = normalizeDefaultCountryCode(defaultCountryCode);
  if (cc && digits.startsWith(cc) && digits.length - cc.length === 10) {
    candidates.add(digits.slice(cc.length));
  }
  return Array.from(candidates);
};

export const isValidWhatsAppApiVersion = (raw?: string | null): boolean =>
  typeof raw === 'string' && /^v\d{1,2}\.\d{1,2}$/.test(raw.trim());

export const isValidWhatsAppPhoneNumberId = (raw?: string | null): boolean =>
  typeof raw === 'string' && /^\d{6,24}$/.test(raw.trim());

export const verifyWebhookVerifyToken = (provided: unknown, expected: string): boolean => {
  if (typeof provided !== 'string' || !expected || !provided) return false;
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  return providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf);
};

export const verifyWebhookSignature = (
  rawBody: Buffer | undefined,
  signatureHeader: string,
  appSecret: string
): boolean => {
  if (!appSecret || !rawBody || !/^sha256=[a-f0-9]{64}$/i.test(signatureHeader)) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  const received = Buffer.from(signatureHeader.slice(7), 'hex');
  return received.length === expected.length && timingSafeEqual(expected, received);
};

export const WHATSAPP_OPT_OUT_KEYWORDS = new Set([
  'STOP',
  'STOP ALL',
  'STOPALL',
  'UNSUBSCRIBE',
  'CANCEL',
  'END',
  'QUIT',
  'OPTOUT',
  'OPT OUT'
]);

/**
 * Matches standalone opt-out keywords (ignoring case and surrounding punctuation).
 * Deliberately does NOT trigger on full conversational sentences containing words like "cancel".
 */
export const isWhatsAppOptOutMessage = (rawText: unknown): boolean => {
  if (typeof rawText !== 'string') return false;
  const normalized = rawText
    .trim()
    .toUpperCase()
    .replace(/[.,!?;:"'()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized || normalized.length > 24) return false;
  return WHATSAPP_OPT_OUT_KEYWORDS.has(normalized);
};

export interface InboundWhatsAppOptOut {
  fromDigits: string;
  keyword: string;
  messageId: string;
}

/**
 * Extracts verified opt-out commands from a Meta WhatsApp webhook payload.
 * Never persists or returns arbitrary customer message text.
 */
export const extractInboundWhatsAppOptOuts = (payload: unknown): InboundWhatsAppOptOut[] => {
  if (!payload || typeof payload !== 'object') return [];
  const entries = (payload as { entry?: unknown }).entry;
  if (!Array.isArray(entries)) return [];
  const optOuts: InboundWhatsAppOptOut[] = [];
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const messages = (change as { value?: { messages?: unknown } })?.value?.messages;
      if (!Array.isArray(messages)) continue;
      for (const msg of messages) {
        if (!msg || typeof msg !== 'object') continue;
        const messageRecord = msg as {
          from?: unknown;
          id?: unknown;
          type?: unknown;
          text?: { body?: unknown };
          button?: { text?: unknown; payload?: unknown };
          interactive?: { button_reply?: { id?: unknown; title?: unknown } };
        };
        const fromDigits = typeof messageRecord.from === 'string' ? messageRecord.from.replace(/\D/g, '') : '';
        if (fromDigits.length < 10 || fromDigits.length > 15) continue;
        const candidateText =
          messageRecord.type === 'text'
            ? messageRecord.text?.body
            : messageRecord.type === 'button'
              ? messageRecord.button?.text ?? messageRecord.button?.payload
              : messageRecord.type === 'interactive'
                ? messageRecord.interactive?.button_reply?.title ?? messageRecord.interactive?.button_reply?.id
                : undefined;
        if (!isWhatsAppOptOutMessage(candidateText)) continue;
        optOuts.push({
          fromDigits,
          keyword: String(candidateText).trim().toUpperCase().slice(0, 24),
          messageId: typeof messageRecord.id === 'string' ? messageRecord.id.slice(0, 128) : ''
        });
      }
    }
  }
  return optOuts;
};

export type WhatsAppWebhookStatus = 'sent' | 'delivered' | 'read' | 'failed';

/**
 * Pure transition guard matching the database webhook status update rules:
 * - 'read' and 'failed' are terminal.
 * - 'delivered' can only advance to 'read' (never regress to 'sent' or 'failed').
 * - 'sent' can advance to 'delivered', 'read', or 'failed'.
 */
export const computeWhatsAppStatusTransition = (
  currentStatus: WhatsAppWebhookStatus,
  incomingStatus: WhatsAppWebhookStatus,
  currentLastError: string,
  incomingError: string
): { shouldUpdate: boolean; nextStatus: WhatsAppWebhookStatus; nextLastError: string } => {
  if (currentStatus === 'read' || currentStatus === 'failed') {
    return { shouldUpdate: false, nextStatus: currentStatus, nextLastError: currentLastError };
  }
  if (currentStatus === 'delivered') {
    if (incomingStatus === 'read') {
      return { shouldUpdate: true, nextStatus: 'read', nextLastError: '' };
    }
    return { shouldUpdate: false, nextStatus: currentStatus, nextLastError: currentLastError };
  }
  // currentStatus === 'sent'
  if (incomingStatus === 'delivered') {
    return { shouldUpdate: true, nextStatus: 'delivered', nextLastError: '' };
  }
  if (incomingStatus === 'read') {
    return { shouldUpdate: true, nextStatus: 'read', nextLastError: '' };
  }
  if (incomingStatus === 'failed') {
    return { shouldUpdate: true, nextStatus: 'failed', nextLastError: incomingError };
  }
  return { shouldUpdate: false, nextStatus: currentStatus, nextLastError: currentLastError };
};
