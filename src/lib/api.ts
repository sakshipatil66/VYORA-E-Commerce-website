import {
  Address,
  AdminAnalyticsData,
  AdminCouponSummary,
  AdminCustomer,
  AdminCustomerDetail,
  AdminInventorySummary,
  AdminRefundSummary,
  AdminReturnSummary,
  AdminReviewSummary,
  AdminShipmentSummary,
  AdminNotificationSummary,
  AdminAuditLogResponse,
  AuditLogEntry,
  CmsPermission,
  StaffMember,
  AnalyticsGranularity,
  AnalyticsRange,
  CartItem,
  Coupon,
  InventoryAdjustmentReason,
  InventoryLog,
  Order,
  OrderShipmentInfo,
  OrderStatus,
  Product,
  RefundMethod,
  RefundRecord,
  RefundStatus,
  ReturnReason,
  ReturnRequest,
  ReturnStatus,
  Review,
  ReviewModerationStatus,
  RollbackRefundRecord,
  StoreCategory,
  User
} from '../types';

export interface HomeBanner {
  id: string;
  kicker: string;
  edition: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt?: string;
  category: string;
  ctaText: string;
  secondaryCta: string;
  secondaryCategory: string;
  active: boolean;
  startsAt?: string;
  endsAt?: string;
  _demoSeed?: { demoSeed?: boolean; dataset?: string };
}

export interface BrandStoryMilestone {
  id: string;
  year: string;
  title: string;
  description: string;
  image: string;
  imageAlt?: string;
}

export interface BrandStoryContent {
  title: string;
  introduction: string;
  mission: string;
  vision: string;
  values: string[];
  milestones: BrandStoryMilestone[];
}

export interface AdminBrandStory {
  draft: BrandStoryContent;
  published: BrandStoryContent | null;
  updatedAt: string | null;
}

export interface StoreCmsContent {
  about: { eyebrow: string; title: string; description: string; promiseTitle: string; promiseDescription: string };
  contact: { eyebrow: string; title: string; description: string; email: string; hours: string; location: string; conciergeTitle: string; conciergeDescription: string };
  faq: { eyebrow: string; title: string; description: string; items: { category: string; question: string; answer: string }[] };
  policies: Record<'shipping' | 'returns' | 'privacy' | 'terms', { title: string; summary: string; body: string }>;
  footer: { description: string; email: string; newsletterTitle: string; newsletterDescription: string };
  seo: { title: string; description: string; keywords: string; ogTitle: string; ogDescription: string };
  storySections: StorefrontStorySection[];
}

export interface AdminStoreCmsContent {
  draft: StoreCmsContent;
  published: StoreCmsContent | null;
  updatedAt: string | null;
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

export type StorefrontStorySectionKind = 'featured-collections' | 'category-highlights' | 'editorial' | 'promotion' | 'featured-products' | 'testimonial';
export interface StorefrontStorySection {
  id: string;
  kind: StorefrontStorySectionKind;
  eyebrow: string;
  heading: string;
  description: string;
  image: string;
  imageAlt?: string;
  ctaLabel: string;
  category: string;
  active: boolean;
}

export interface AdminMediaAsset {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  altText: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  usage: string[];
}

export interface AdminLoyaltyData {
  customers: { id: string; name: string; email: string; phone: string; tier: string; points: number; joined: string }[];
  ledger: { id: string; userId: string; customerName: string; customerEmail: string; delta: number; balanceAfter: number; reason: string; note: string; actorId: string; createdAt: string }[];
}
export interface AdminInsightReport {
  generatedAt: string;
  source: string;
  metrics: { allTimeRevenue: number; allTimeOrders: number; averageOrderValue: number; latestMonthRevenue: number; previousMonthRevenue: number; latestMonthOrders: number };
  monthly: { month: string; revenue: number; orders: number }[];
  forecast: { month: string; forecastRevenue: number }[];
  observations: string[];
}
export interface AdminInsightData {
  insights: AdminInsightReport;
  snapshots: { id: string; granularity: 'weekly' | 'monthly'; metrics: unknown; createdBy: string; createdAt: string }[];
  dataScope?: 'all_records' | 'genuine_only';
  genuineMetrics?: {
    insights: AdminInsightReport;
    snapshots: { id: string; granularity: 'weekly' | 'monthly'; metrics: unknown; createdBy: string; createdAt: string }[];
  };
  demoMetrics?: {
    insights: AdminInsightReport;
    snapshots: { id: string; granularity: 'weekly' | 'monthly'; metrics: unknown; createdBy: string; createdAt: string }[];
  };
}
export interface AdminCampaignPerformanceRow {
  code: string; redemptions: number; discountGiven: number; attributedOrderValue: number; customers: number; lastUsedAt: string | null;
}
export interface AdminCampaignPerformanceSummary {
  redemptions: number; discountGiven: number; attributedOrderValue: number; customers: number;
}
export interface AdminCampaignPerformance {
  campaigns: AdminCampaignPerformanceRow[];
  summary: AdminCampaignPerformanceSummary;
  attributionSource: string;
  dataScope?: 'all_records' | 'genuine_only';
  genuineMetrics?: {
    campaigns: AdminCampaignPerformanceRow[];
    summary: AdminCampaignPerformanceSummary;
  };
  demoMetrics?: {
    campaigns: AdminCampaignPerformanceRow[];
    summary: AdminCampaignPerformanceSummary;
  };
}
export interface AdminNotificationPreferences {
  preferences: { orders: boolean; inventory: boolean; customers: boolean; returns: boolean; refunds: boolean; inquiries: boolean };
  updatedAt: string | null;
}
export type DeliveryNotificationEvent =
  | 'account_welcome'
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
export interface AdminChannelNotificationSettings {
  emailEnabled: boolean;
  whatsappEnabled: boolean;
  events: Record<DeliveryNotificationEvent, boolean>;
}
export interface NotificationDelivery {
  id: string; eventKey: string; eventType: DeliveryNotificationEvent; entityType: 'user' | 'return' | 'refund' | 'order' | 'shipment' | 'inquiry'; entityId: string;
  orderId: string; returnId: string; refundAmount: number | null; audience: 'customer' | 'admin'; recipient: string;
  channel: 'email' | 'whatsapp'; status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'unconfirmed' | 'not_configured' | 'disabled';
  providerMessageId: string; attemptCount: number; retryEligible?: boolean; nextRetryAt?: string; lastError: string; createdAt: string; updatedAt: string;
}
export interface AdminChannelNotificationResponse {
  settings: AdminChannelNotificationSettings;
  providers?: {
    emailConfigured: boolean;
    emailProvider?: 'resend' | 'brevo' | 'smtp' | 'test_capture' | 'none';
    smtpConfigured?: boolean;
    smtpSecure?: boolean;
    resendConfigured?: boolean;
    resendTestingMode?: boolean;
    brevoConfigured?: boolean;
    whatsappConfigured: boolean;
    whatsappWebhookConfigured?: boolean;
    whatsappWebhookPath?: string;
    whatsappApiVersionValid?: boolean;
    whatsappPhoneNumberIdValid?: boolean;
    whatsappDefaultCountryCode?: string;
    whatsappTemplateLanguage?: string;
    whatsappTemplates: Partial<Record<DeliveryNotificationEvent, boolean>>;
    whatsappTemplateContracts?: Partial<
      Record<
        DeliveryNotificationEvent,
        { envVar: string; audience: 'customer' | 'admin'; placeholderCount: number; configured: boolean }
      >
    >;
    whatsappConsentSummary?: {
      optedInCount: number;
      optedOutCount: number;
      notOptedInCount: number;
    };
  };
  updatedAt?: string;
}
export interface NotificationProviderTestResult {
  ok: boolean;
  configured: boolean;
  channel: 'email' | 'whatsapp';
  mode: 'verify' | 'send';
  provider?: 'resend' | 'brevo' | 'smtp' | 'test_capture' | 'none';
  providerMode?: 'live' | 'resend_testing' | 'test' | 'test_capture' | 'test_mock';
  testingMode?: boolean;
  messageId?: string;
  verifiedName?: string;
  displayPhoneNumber?: string;
  message?: string;
  error?: string;
}
export interface AdminGeneralSettings { lowStockThreshold: number; storeName: string; supportEmail: string; supportPhone: string; city: string; state: string; timezone: string; currency: 'INR'; updatedAt: string | null }
export interface AdminPublishingData {
  history: { id: string; contentKey: string; action: 'draft' | 'publish'; actorId: string; createdAt: string }[];
  schedules: { id: string; title: string; state: 'paused' | 'scheduled' | 'expired' | 'live'; startsAt: string | null; endsAt: string | null }[];
}
export interface AdminFulfillmentData {
  errors: string[];
  returns: { id: string; orderId: string; customerName: string; status: string; reason: string; estimatedRefundAmount: number; createdAt: string; items: { productName: string; requestedQuantity: number; inspectionStatus: string }[] }[];
  refunds: { id: string; orderId: string; customerName: string; status: string; method: string; amount: number; currency: string; createdAt: string; updatedAt: string }[];
  shipments: (Order & { shipment?: { shipmentStatus: string; courierName: string; trackingNumber: string; estimatedDeliveryDate: string; shipmentHistory: { shipmentStatus: string; createdAt: string; notes: string }[] } })[];
}

export interface AdminSetupStatus {
  setupRequired: boolean;
  setupTokenRequired: boolean;
  restrictedToConfiguredEmail: boolean;
}

export interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  userId: string | null;
  source: string;
  createdAt: string;
}

export interface NewsletterSubscribeResult {
  subscribed: boolean;
  duplicate: boolean;
  couponEligible?: boolean;
  couponCode?: string | null;
  message: string;
  subscriber?: {
    id: string;
    email: string;
    source: string;
    createdAt: string;
  };
}

const SESSION_TOKEN_STORAGE_KEY = 'vyora_session_token';
let memorySessionToken: string | null = null;
let authEpoch = 0;
type UnauthorizedSessionHandler = (path: string) => void;
let unauthorizedSessionHandler: UnauthorizedSessionHandler | null = null;

export const setUnauthorizedSessionHandler = (handler: UnauthorizedSessionHandler | null) => {
  unauthorizedSessionHandler = handler;
};

const isAuthLifecyclePath = (path: string): boolean => {
  const normalized = path.replace(/^\/api/, '');
  return [
    '/auth/login',
    '/auth/admin/login',
    '/auth/signup',
    '/auth/admin/setup',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/logout',
    '/auth/admin-setup-status'
  ].some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`) || normalized.startsWith(`${prefix}?`));
};

const getSessionToken = (): string | null => {
  if (memorySessionToken) return memorySessionToken;
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
    if (stored) {
      memorySessionToken = stored;
      return stored;
    }
  } catch {
    // Ignore storage access failures in restricted contexts
  }
  return null;
};

const setSessionToken = (token: string) => {
  authEpoch += 1;
  memorySessionToken = token;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage access failures in restricted contexts
  }
};

const clearSessionToken = (onlyIfMatching?: string | null) => {
  if (onlyIfMatching !== undefined && getSessionToken() !== onlyIfMatching) {
    return;
  }
  authEpoch += 1;
  memorySessionToken = null;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access failures in restricted contexts
  }
};

const uploadMediaFile = (path: string, file: File, onProgress?: (progress: number) => void): Promise<{ asset: AdminMediaAsset }> => new Promise((resolve, reject) => {
  const requestToken = getSessionToken();
  const requestEpoch = authEpoch;
  const xhr = new XMLHttpRequest();
  xhr.open(path.endsWith('/replace') ? 'PUT' : 'POST', path);
  xhr.withCredentials = true;
  if (requestToken) {
    xhr.setRequestHeader('Authorization', `Bearer ${requestToken}`);
  }
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const fallbackTypes: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif' };
  xhr.setRequestHeader('Content-Type', file.type || fallbackTypes[extension] || 'application/octet-stream');
  xhr.setRequestHeader('X-Upload-Filename', encodeURIComponent(file.name));
  xhr.upload.onprogress = (event) => {
    if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
  };
  xhr.onerror = () => reject(new Error('Image upload failed. Check your connection and try again.'));
  xhr.onload = () => {
    let payload: { asset?: AdminMediaAsset; error?: string } = {};
    try { payload = JSON.parse(xhr.responseText) as typeof payload; } catch { /* handled below */ }
    if (xhr.status === 401) {
      const sameEpoch = requestEpoch === authEpoch;
      clearSessionToken(requestToken);
      if (sameEpoch && !isAuthLifecyclePath(path)) {
        unauthorizedSessionHandler?.(path);
      }
    }
    if (xhr.status < 200 || xhr.status >= 300 || !payload.asset) reject(new Error(payload.error || `Upload failed (${xhr.status})`));
    else resolve({ asset: payload.asset });
  };
  xhr.send(file);
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const REQUEST_TIMEOUT_MS = 25_000;

const createTimeoutSignal = (parentSignal?: AbortSignal | null, timeoutMs = REQUEST_TIMEOUT_MS) => {
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    controller.abort(parentSignal?.reason);
  };
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort(parentSignal.reason);
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('Request timed out'));
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    }
  };
};

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const method = (init.method || 'GET').toUpperCase();
  const canRetry = method === 'GET';
  const maxAttempts = canRetry ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const requestToken = getSessionToken();
    const requestEpoch = authEpoch;
    const timeoutHandle = createTimeoutSignal(init.signal);
    let response: Response;
    try {
      response = await fetch(`/api${path}`, {
        ...init,
        signal: timeoutHandle.signal,
        credentials: 'same-origin',
        headers: {
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
          ...init.headers
        }
      });
    } catch (networkError) {
      const wasTimeout = timeoutHandle.didTimeout();
      timeoutHandle.cleanup();
      if (canRetry && !init.signal?.aborted && attempt < maxAttempts) {
        await sleep(1200 * attempt);
        continue;
      }
      if (wasTimeout) {
        throw new Error('Request timed out while contacting the store server. Please retry.');
      }
      throw networkError;
    }
    timeoutHandle.cleanup();

    if (canRetry && [502, 503, 504].includes(response.status) && attempt < maxAttempts) {
      await sleep(1200 * attempt);
      continue;
    }

    const payload = await response.json().catch(() => ({})) as { error?: string; message?: string; sessionToken?: string } & T;
    if (!response.ok) {
      if (response.status === 401) {
        const sameEpoch = requestEpoch === authEpoch;
        clearSessionToken(requestToken);
        if (sameEpoch && !isAuthLifecyclePath(path)) {
          unauthorizedSessionHandler?.(path);
        }
      }
      const serverDetail = payload.error || payload.message;
      if ([502, 503, 504].includes(response.status) && !serverDetail) {
        throw new Error(`Store backend is temporarily unavailable (${response.status}). Please retry in a moment.`);
      }
      throw new Error(serverDetail || `Request failed (${response.status})`);
    }
    if (typeof payload.sessionToken === 'string' && payload.sessionToken) {
      setSessionToken(payload.sessionToken);
    }
    return payload;
  }

  throw new Error('Request failed');
};

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const api = {
  products: () => request<Product[]>('/products'),
  adminMedia: () => request<{ assets: AdminMediaAsset[] }>('/admin/media'),
  uploadMedia: (file: File, onProgress?: (progress: number) => void) => uploadMediaFile('/api/admin/media', file, onProgress),
  replaceMedia: (id: string, file: File, onProgress?: (progress: number) => void) => uploadMediaFile(`/api/admin/media/${encodeURIComponent(id)}/replace`, file, onProgress),
  updateMediaAlt: (id: string, altText: string) => request<{ asset: AdminMediaAsset }>(`/admin/media/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ altText }) }),
  deleteMedia: (id: string) => request<{ success: boolean }>(`/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  publicHomeBanners: () => request<{ banners: HomeBanner[] }>('/content/home-banners'),
  homeBanners: () => request<{ banners: HomeBanner[] }>('/admin/content/home-banners'),
  saveHomeBanners: (banners: HomeBanner[]) => request<{ banners: HomeBanner[] }>('/admin/content/home-banners', {
    method: 'PUT', body: JSON.stringify({ banners })
  }),
  publicBrandStory: () => request<{ story: BrandStoryContent | null }>('/content/brand-story'),
  adminBrandStory: () => request<AdminBrandStory>('/admin/content/brand-story'),
  saveBrandStory: (story: BrandStoryContent, publish = false) => request<AdminBrandStory>('/admin/content/brand-story', {
    method: 'PUT', body: JSON.stringify({ story, publish })
  }),
  submitContactInquiry: (data: { name: string; email: string; subject: string; message: string }) =>
    request<{ success: boolean; inquiryId: string }>('/contact/inquiries', json(data)),
  adminContactInquiries: () => request<{ inquiries: ContactInquiry[] }>('/admin/contact-inquiries'),
  updateContactInquiry: (id: string, status: ContactInquiry['status']) => request<{ inquiry: ContactInquiry }>(`/admin/contact-inquiries/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  cmsContent: () => request<{ content: StoreCmsContent }>('/content/settings'),
  adminCmsContent: () => request<AdminStoreCmsContent>('/admin/content/settings'),
  saveCmsContent: (content: StoreCmsContent, publish = false) => request<{ content: StoreCmsContent; draft: StoreCmsContent; published: StoreCmsContent | null; updatedAt: string | null }>('/admin/content/settings', {
    method: 'PUT', body: JSON.stringify({ content, publish })
  }),
  subscribeNewsletter: async (email: string, source: 'homepage' | 'footer' = 'homepage'): Promise<NewsletterSubscribeResult> => {
    const requestToken = getSessionToken();
    const timeoutHandle = createTimeoutSignal();
    let response: Response;
    try {
      response = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        signal: timeoutHandle.signal,
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {})
        },
        body: JSON.stringify({ email, source })
      });
    } catch (error) {
      const wasTimeout = timeoutHandle.didTimeout();
      timeoutHandle.cleanup();
      if (wasTimeout) {
        throw new Error('Request timed out while subscribing. Please retry.');
      }
      throw error;
    }
    timeoutHandle.cleanup();
    const payload = await response.json().catch(() => ({})) as Partial<NewsletterSubscribeResult> & { error?: string };
    if (response.status === 409 && payload.duplicate) {
      return {
        subscribed: false,
        duplicate: true,
        message: payload.message || payload.error || 'This email address is already subscribed to the VYORA dispatch.'
      };
    }
    if (!response.ok) {
      throw new Error(payload.error || payload.message || `Subscription failed (${response.status})`);
    }
    return {
      subscribed: Boolean(payload.subscribed ?? true),
      duplicate: Boolean(payload.duplicate ?? false),
      couponEligible: payload.couponEligible,
      couponCode: payload.couponCode ?? null,
      message: payload.message || 'Welcome to The Vyora Inner Circle.',
      subscriber: payload.subscriber
    };
  },
  adminNewsletterSubscribers: () => request<{ subscribers: NewsletterSubscriberRecord[]; totalCount: number }>('/admin/newsletter/subscribers'),
  categories: () => request<{ categories: StoreCategory[] }>('/categories'),
  coupons: () => request<{ coupons: Coupon[] }>('/coupons'),
  validateCoupon: (code: string, items: { productId: string; quantity: number }[]) =>
    request<{ valid: boolean; coupon: Coupon; discountAmount: number; eligibleSubtotal: number }>(
      '/coupons/validate',
      json({ code, items })
    ),
  me: () => request<{ user: User }>('/auth/me'),
  adminSetupStatus: async (): Promise<AdminSetupStatus> => {
    const payload = await request<Partial<AdminSetupStatus>>('/auth/admin-setup-status');
    if (
      typeof payload.setupRequired !== 'boolean' ||
      typeof payload.setupTokenRequired !== 'boolean' ||
      typeof payload.restrictedToConfiguredEmail !== 'boolean'
    ) {
      throw new Error('Could not verify administrator setup status.');
    }
    return {
      setupRequired: payload.setupRequired,
      setupTokenRequired: payload.setupTokenRequired,
      restrictedToConfiguredEmail: payload.restrictedToConfiguredEmail
    };
  },
  adminSetup: (data: { name: string; email: string; phone?: string; password: string; setupToken?: string }) =>
    request<{ user: User }>('/auth/admin-setup', json(data)),
  login: (identity: string, password: string) =>
    request<{ user: User }>('/auth/login', json({ identity, password })),
  adminLogin: (identity: string, password: string) =>
    request<{ user: User }>('/auth/admin/login', json({ identity, password })),
  signup: (name: string, email: string, phone: string, password: string) =>
    request<{ user: User }>('/auth/signup', json({ name, email, phone, password })),
  logout: async () => {
    try {
      return await request<{ success: boolean }>('/auth/logout', json({}));
    } finally {
      clearSessionToken();
    }
  },
  forgotPassword: (identity: string) =>
    request<{ success: boolean; message: string; expiresInMinutes?: number; simulatedVerificationCode?: string }>(
      '/auth/forgot-password',
      json({ identity })
    ),
  resetPassword: (identity: string, code: string, newPassword: string) =>
    request<{ success: boolean; user: User }>('/auth/reset-password', json({ identity, code, newPassword })),
  updateProfile: (user: Pick<User, 'name' | 'phone' | 'addresses'>) =>
    request<{ user: User }>('/auth/profile', { method: 'PATCH', body: JSON.stringify(user) }),
  updateWhatsAppConsent: (optIn: boolean) =>
    request<{ user: User }>('/auth/whatsapp-consent', { method: 'PUT', body: JSON.stringify({ optIn }) }),
  cart: () => request<{ items: CartItem[] }>('/cart'),
  addCartItem: (productId: string, quantity: number, size?: string, color?: string) =>
    request<{ success: boolean }>('/cart/items', json({ productId, quantity, size, color })),
  updateCartItem: (id: string, quantity: number) =>
    request<{ success: boolean }>(`/cart/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity })
    }),
  removeCartItem: (id: string) =>
    request<{ success: boolean }>(`/cart/items/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  wishlist: () => request<{ productIds: string[] }>('/wishlist'),
  saveWishlist: (productIds: string[]) =>
    request<{ productIds: string[] }>('/wishlist', { method: 'PUT', body: JSON.stringify({ productIds }) }),
  orders: () => request<{ orders: Order[] }>('/orders'),
  order: (orderId: string) => request<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}`),
  cancellationRequests: () => request<{ requests: { id: string; order_id: string; reason: string; status: string; admin_note: string; created_at: string }[] }>('/orders/cancellation-requests'),
  createCancellationRequest: (orderId: string, reason: string) => request<{ request: { id: string; orderId: string; reason: string; status: string; createdAt: string } }>(`/orders/${encodeURIComponent(orderId)}/cancellation-requests`, json({ reason })),
  adminCancellationRequests: () => request<{ requests: { id: string; order_id: string; reason: string; status: string; admin_note: string; created_at: string; customer_name?: string; customer_email?: string }[] }>('/admin/cancellation-requests'),
  decideCancellationRequest: (id: string, decision: 'approve' | 'reject', note?: string) => request<{ status: string; order: Order | null }>(`/admin/cancellation-requests/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ decision, note }) }),
  paymentConfig: () => request<{
    configured: boolean;
    mode: string;
    simulated?: boolean;
    simulationMode?: string;
    keyId: string | null;
    error?: string;
  }>('/payments/config'),
  createPaymentOrder: (data: {
    address: Address;
    paymentMethod: Exclude<Order['paymentMethod'], 'COD'>;
    deliverySpeed: 'standard' | 'express';
    couponCode?: string;
    giftWrap?: boolean;
  }) => request<{
    razorpayOrderId: string;
    amount: number;
    currency: string;
    keyId: string;
    simulated?: boolean;
    simulationMode?: string;
  }>(
    '/payments/razorpay/order',
    json(data)
  ),
  completeSimulatedPayment: (data: {
    razorpayOrderId: string;
    outcome: 'success' | 'failure' | 'pending';
    paymentMethod?: Exclude<Order['paymentMethod'], 'COD'>;
    failureReason?: string;
    idempotencyKey?: string;
  }) => request<
    | { outcome: 'success'; simulated: true; razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
    | { outcome: 'failure'; simulated: true; razorpayOrderId: string; paymentId: string; reason: string }
    | { outcome: 'pending'; simulated: true; order: Order }
  >('/payments/simulated/complete', json(data)),
  createOrder: (data: {
    address: Address;
    paymentMethod: Order['paymentMethod'];
    deliverySpeed: 'standard' | 'express';
    couponCode?: string;
    giftWrap?: boolean;
    whatsappOptIn?: boolean;
    idempotencyKey: string;
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  }) => request<{ order: Order }>('/orders', json(data)),
  simulateOrderPayment: (orderId: string, outcome: 'success' | 'failure') =>
    request<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}/payment/simulate`, json({ outcome })),
  updateOrderPaymentStatus: (orderId: string, paymentStatus: Order['paymentStatus'], note?: string) =>
    request<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}/payment-status`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus, ...(note ? { note } : {}) })
    }),
  updateOrderStatus: (orderId: string, status: OrderStatus, note?: string) =>
    request<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(note ? { note } : {}) })
    }),
  updateOrderShipment: (orderId: string, shipment: OrderShipmentInfo) =>
    request<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}/shipment`, {
      method: 'PATCH',
      body: JSON.stringify(shipment)
    }),
  returns: () => request<{ returns: ReturnRequest[]; rollbackRefunds?: RollbackRefundRecord[] }>('/returns'),
  returnDetail: (returnId: string) =>
    request<{ returnRequest: ReturnRequest }>(`/returns/${encodeURIComponent(returnId)}`),
  createReturn: (data: {
    orderId: string;
    reason: ReturnReason;
    description?: string;
    items: { productId: string; quantity: number }[];
  }) => request<{ returnRequest: ReturnRequest }>('/returns', json(data)),
  adminProducts: () => request<{ products: Product[] }>('/admin/products'),
  addProduct: (product: Omit<Product, 'id'>) =>
    request<{ product: Product }>('/admin/products', json(product)),
  updateProduct: (product: Product) =>
    request<{ product: Product }>(`/admin/products/${encodeURIComponent(product.id)}`, {
      method: 'PUT',
      body: JSON.stringify(product)
    }),
  toggleProductVisibility: (productId: string, isActive: boolean) =>
    request<{ product: Product }>(`/admin/products/${encodeURIComponent(productId)}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    }),
  updateProductSku: (productId: string, sku: string) =>
    request<{ product: Product }>(`/admin/products/${encodeURIComponent(productId)}/sku`, {
      method: 'PATCH',
      body: JSON.stringify({ sku })
    }),
  updateProductThreshold: (productId: string, lowStockThreshold: number) =>
    request<{ product: Product }>(`/admin/products/${encodeURIComponent(productId)}/threshold`, {
      method: 'PATCH',
      body: JSON.stringify({ lowStockThreshold })
    }),
  deleteProduct: (productId: string) =>
    request<{ success: boolean }>(`/admin/products/${encodeURIComponent(productId)}`, { method: 'DELETE' }),
  adminInventory: () => request<AdminInventorySummary>('/admin/inventory'),
  adjustInventory: (data: {
    productId: string;
    adjustment: number;
    reason: Exclude<InventoryAdjustmentReason, 'order_sale' | 'order_cancel_restock' | 'return_restock'>;
    note?: string;
  }) => request<{ product: Product; log: InventoryLog }>('/admin/inventory/adjust', json(data)),
  inventoryLogs: (params?: { productId?: string; reason?: string; search?: string; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.productId) query.set('productId', params.productId);
    if (params?.reason) query.set('reason', params.reason);
    if (params?.search) query.set('search', params.search);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request<{ logs: InventoryLog[] }>(`/admin/inventory/logs${qs ? `?${qs}` : ''}`);
  },
  adminCustomers: () =>
    request<{
      customers: AdminCustomer[];
      stats: {
        totalCustomers: number;
        activeCustomers: number;
        inactiveCustomers: number;
        totalLifetimeValue: number;
      };
    }>('/admin/customers'),
  adminCustomer: (customerId: string) =>
    request<AdminCustomerDetail>(`/admin/customers/${encodeURIComponent(customerId)}`),
  updateCustomerStatus: (customerId: string, isActive: boolean) =>
    request<{ customer: AdminCustomer }>(`/admin/customers/${encodeURIComponent(customerId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    }),
  adminCoupons: () => request<AdminCouponSummary>('/admin/coupons'),
  addCoupon: (coupon: Coupon) =>
    request<{ coupon: Coupon }>('/admin/coupons', json(coupon)),
  updateCoupon: (code: string, coupon: Coupon) =>
    request<{ coupon: Coupon }>(`/admin/coupons/${encodeURIComponent(code)}`, {
      method: 'PUT',
      body: JSON.stringify(coupon)
    }),
  toggleCouponStatus: (code: string, isActive: boolean) =>
    request<{ coupon: Coupon }>(`/admin/coupons/${encodeURIComponent(code)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    }),
  deleteCoupon: (code: string) =>
    request<{ success: boolean }>(`/admin/coupons/${encodeURIComponent(code)}`, { method: 'DELETE' }),
  adminReturns: () => request<AdminReturnSummary>('/admin/returns'),
  updateReturnStatus: (returnId: string, status: ReturnStatus, adminNotes?: string) =>
    request<{ returnRequest: ReturnRequest }>(`/admin/returns/${encodeURIComponent(returnId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(adminNotes ? { adminNotes } : {}) })
    }),
  inspectReturnItems: (
    returnId: string,
    items: {
      productId: string;
      receivedQuantity: number;
      restockableQuantity: number;
      damagedQuantity: number;
    }[],
    adminNotes?: string
  ) =>
    request<{ returnRequest: ReturnRequest }>(`/admin/returns/${encodeURIComponent(returnId)}/inspect`, {
      method: 'POST',
      body: JSON.stringify({ items, ...(adminNotes ? { adminNotes } : {}) })
    }),
  adminRefunds: () => request<AdminRefundSummary>('/admin/refunds'),
  processRefund: (data: {
    orderId: string;
    returnId?: string;
    mode: 'razorpay' | 'manual';
    method: RefundMethod;
    amount: number;
    idempotencyKey: string;
    referenceId?: string;
    notes?: string;
    markCompleted?: boolean;
    reconcileCodCollection?: boolean;
  }) => request<{ refund: RefundRecord; idempotent?: boolean }>('/admin/refunds', json(data)),
  updateRefund: (
    refundId: string,
    data: {
      status: Extract<RefundStatus, 'manually_completed' | 'failed'>;
      referenceId?: string;
      notes?: string;
    }
  ) =>
    request<{ refund: RefundRecord }>(`/admin/refunds/${encodeURIComponent(refundId)}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  syncRazorpayRefund: (
    refundId: string,
    options?: { verifyOnly?: boolean; simulateAdvance?: 'processed' | 'failed' }
  ) =>
    request<{ refund: RefundRecord; alreadySettled?: boolean; verifiedAbsent?: boolean }>(
      `/admin/refunds/${encodeURIComponent(refundId)}/sync`,
      json(options || {})
    ),
  reconcileRollbackRefund: (rollbackId: string) =>
    request<{ rollbackRefund: RollbackRefundRecord }>(`/admin/refunds/rollbacks/${encodeURIComponent(rollbackId)}/reconcile`, json({})),
  reconcileUnmatchedRefund: (
    gatewayRefundId: string,
    data: { refundId?: string; orderId?: string; returnId?: string }
  ) =>
    request<{ refund: RefundRecord; unmatchedGatewayRefunds: AdminRefundSummary['unmatchedGatewayRefunds'] }>(
      `/admin/refunds/unmatched/${encodeURIComponent(gatewayRefundId)}/reconcile`,
      json(data)
    ),
  adminShipments: () => request<AdminShipmentSummary>('/admin/shipments'),
  adminSummary: () => request<{
    customers: number;
    products: number;
    orders: number;
    revenue: number;
    recentOrders: Order[];
    lowStock: Product[];
    dataScope?: 'all_records' | 'genuine_only';
    paymentSummary?: {
      simulatedOrders: number;
      simulatedRevenue: number;
      liveOrders: number;
      liveRevenue: number;
    };
    genuineMetrics?: {
      customers: number;
      orders: number;
      revenue: number;
    };
    demoMetrics?: {
      customers: number;
      orders: number;
      revenue: number;
      activeRevenue: number;
      recentOrders: Order[];
    };
  }>('/admin/summary'),
  adminOverview: () => request<{
    stats: {
      revenue: number;
      orders: number;
      customers: number;
      products: number;
      lowStock: number;
      pending: number;
    };
    monthlySales: { month: string; orders: number; revenue: number }[];
    categories: { id: string; label: string; products: number }[];
    customers: {
      id: string;
      name: string;
      email: string;
      phone: string;
      tier: 'Silver' | 'Gold' | 'Platinum';
      joined: string;
      orders: number;
      spend: number;
      lastOrder: string | null;
    }[];
    dataScope?: 'all_records' | 'genuine_only';
    genuineMetrics?: {
      stats: {
        revenue: number;
        orders: number;
        customers: number;
        pending: number;
      };
      monthlySales: { month: string; orders: number; revenue: number }[];
      customers: {
        id: string;
        name: string;
        email: string;
        phone: string;
        tier: 'Silver' | 'Gold' | 'Platinum';
        joined: string;
        orders: number;
        spend: number;
        lastOrder: string | null;
      }[];
    };
    demoMetrics?: {
      stats: {
        revenue: number;
        orders: number;
        customers: number;
        pending: number;
      };
      monthlySales: { month: string; orders: number; revenue: number }[];
      customers: {
        id: string;
        name: string;
        email: string;
        phone: string;
        tier: 'Silver' | 'Gold' | 'Platinum';
        joined: string;
        orders: number;
        spend: number;
        lastOrder: string | null;
      }[];
    };
  }>('/admin/overview'),
  adminAnalytics: (params: {
    range: AnalyticsRange;
    granularity: AnalyticsGranularity;
    startDate?: string;
    endDate?: string;
  }) => {
    const query = new URLSearchParams({
      range: params.range,
      granularity: params.granularity,
      ...(params.startDate ? { startDate: params.startDate } : {}),
      ...(params.endDate ? { endDate: params.endDate } : {})
    });
    return request<AdminAnalyticsData>(`/admin/analytics?${query.toString()}`);
  },
  adminLoyalty: () => request<AdminLoyaltyData>('/admin/loyalty'),
  adjustAdminLoyalty: (data: { customerId: string; delta: number; reason: string; note?: string }) =>
    request<{ entry: AdminLoyaltyData['ledger'][number] }>('/admin/loyalty/adjust', json(data)),
  updateAdminLoyaltyTier: (customerId: string, tier: 'Silver' | 'Gold' | 'Platinum') =>
    request<{ customerId: string; tier: 'Silver' | 'Gold' | 'Platinum' }>(`/admin/loyalty/${encodeURIComponent(customerId)}/tier`, { method: 'PATCH', body: JSON.stringify({ tier }) }),
  adminInsights: () => request<AdminInsightData>('/admin/insights'),
  saveAdminInsightSnapshot: (granularity: 'weekly' | 'monthly') =>
    request<{ snapshot: AdminInsightData['snapshots'][number] }>('/admin/insights/snapshots', json({ granularity })),
  adminCampaignPerformance: () => request<AdminCampaignPerformance>('/admin/campaign-performance'),
  adminNotificationPreferences: () => request<AdminNotificationPreferences>('/admin/notification-preferences'),
  saveAdminNotificationPreferences: (preferences: AdminNotificationPreferences['preferences']) =>
    request<AdminNotificationPreferences>('/admin/notification-preferences', { method: 'PUT', body: JSON.stringify({ preferences }) }),
  adminChannelNotificationSettings: () => request<AdminChannelNotificationResponse>('/admin/notification-settings'),
  saveAdminChannelNotificationSettings: (settings: AdminChannelNotificationSettings) =>
    request<AdminChannelNotificationResponse>('/admin/notification-settings', { method: 'PUT', body: JSON.stringify({ settings }) }),
  adminNotificationDeliveries: () => request<{ deliveries: NotificationDelivery[] }>('/admin/notification-deliveries?limit=100'),
  retryAdminNotificationDelivery: (id: string) => request<{ queued: boolean }>(`/admin/notification-deliveries/${encodeURIComponent(id)}/retry`, json({})),
  testAdminNotificationChannel: (payload: { channel: 'email' | 'whatsapp'; mode: 'verify' | 'send'; recipient?: string; eventType?: DeliveryNotificationEvent }) =>
    request<NotificationProviderTestResult>('/admin/notification-test', json(payload)),
  adminSettings: () => request<AdminGeneralSettings>('/admin/settings'),
  saveAdminSettings: (settings: Omit<AdminGeneralSettings, 'updatedAt' | 'currency'>) =>
    request<AdminGeneralSettings>('/admin/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  adminPublishing: () => request<AdminPublishingData>('/admin/content/publications'),
  adminFulfillment: async (allowed: { returns?: boolean; refunds?: boolean; shipping?: boolean } = {}) => {
    const fetchReturns = allowed.returns ?? true;
    const fetchRefunds = allowed.refunds ?? true;
    const fetchShipping = allowed.shipping ?? true;
    const results = await Promise.allSettled([
      fetchReturns ? request<{ returns: AdminFulfillmentData['returns'] }>('/admin/returns') : Promise.resolve({ returns: [] as AdminFulfillmentData['returns'] }),
      fetchRefunds ? request<{ refunds: AdminFulfillmentData['refunds'] }>('/admin/refunds') : Promise.resolve({ refunds: [] as AdminFulfillmentData['refunds'] }),
      fetchShipping ? request<{ shipments: AdminFulfillmentData['shipments'] }>('/admin/shipments') : Promise.resolve({ shipments: [] as AdminFulfillmentData['shipments'] })
    ]);
    return {
      returns: results[0].status === 'fulfilled' ? results[0].value.returns : [],
      refunds: results[1].status === 'fulfilled' ? results[1].value.refunds : [],
      shipments: results[2].status === 'fulfilled' ? results[2].value.shipments : [],
      errors: results.flatMap((result) => result.status === 'rejected' ? [result.reason instanceof Error ? result.reason.message : 'A fulfillment request failed'] : [])
    };
  },
  adminStaff: () => request<{ staff: StaffMember[]; roles: string[]; permissions: CmsPermission[] }>('/admin/staff'),
  createAdminStaff: (data: { name: string; email: string; phone?: string; password: string; staffRole: StaffMember['staffRole'] }) =>
    request<{ staff: StaffMember }>('/admin/staff', json(data)),
  updateAdminStaff: (id: string, data: Partial<Pick<StaffMember, 'name' | 'email' | 'phone' | 'staffRole' | 'permissions' | 'isActive'>>) =>
    request<{ staff: StaffMember }>(`/admin/staff/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  adminNotifications: () => request<AdminNotificationSummary>('/admin/notifications'),
  markAdminNotificationRead: (id: string) => request<{ success: boolean }>(`/admin/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', body: JSON.stringify({}) }),
  markAllAdminNotificationsRead: () => request<{ success: boolean }>('/admin/notifications/read-all', json({})),
  adminAuditLogs: (
    pageOrParams: number | {
      page?: number;
      pageSize?: number;
      action?: string;
      entity?: string;
      actorId?: string;
      result?: 'all' | 'success' | 'failure';
      search?: string;
      from?: string;
      to?: string;
    } = 1,
    pageSizeArg = 30
  ) => {
    const opts = typeof pageOrParams === 'number'
      ? { page: pageOrParams, pageSize: pageSizeArg }
      : pageOrParams;
    const query = new URLSearchParams({
      page: String(opts.page ?? 1),
      pageSize: String(opts.pageSize ?? 30),
      ...(opts.action ? { action: opts.action } : {}),
      ...(opts.entity ? { entity: opts.entity } : {}),
      ...(opts.actorId ? { actorId: opts.actorId } : {}),
      ...(opts.result && opts.result !== 'all' ? { result: opts.result } : {}),
      ...(opts.search?.trim() ? { search: opts.search.trim() } : {}),
      ...(opts.from ? { from: opts.from } : {}),
      ...(opts.to ? { to: opts.to } : {})
    });
    return request<AdminAuditLogResponse>(`/admin/audit-logs?${query.toString()}`);
  },
  adminSearch: (query: string) => request<{ results: { type: string; id: string; label: string; detail?: string; targetTab: string }[] }>(`/admin/search?q=${encodeURIComponent(query)}`),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ success: boolean }>('/auth/password', json({ currentPassword, newPassword })),
  addCategory: (category: StoreCategory) =>
    request<{ category: StoreCategory }>('/admin/categories', json(category)),
  updateCategory: (category: StoreCategory) =>
    request<{ category: StoreCategory }>(`/admin/categories/${encodeURIComponent(category.id)}`, {
      method: 'PUT',
      body: JSON.stringify(category)
    }),
  deleteCategory: (categoryId: string) =>
    request<{ success: boolean }>(`/admin/categories/${encodeURIComponent(categoryId)}`, { method: 'DELETE' }),
  productReviews: (productId: string) =>
    request<{ reviews: Review[] }>(`/reviews?productId=${encodeURIComponent(productId)}`),
  createProductReview: (data: {
    productId: string;
    userName: string;
    userCity: string;
    rating: number;
    title: string;
    comment: string;
  }) => request<{ review: Review; moderationMessage: string }>('/reviews', json(data)),
  markReviewHelpful: (reviewId: string) =>
    request<{ reviewId: string; helpfulCount: number }>(`/reviews/${encodeURIComponent(reviewId)}/helpful`, json({})),
  adminReviews: () => request<AdminReviewSummary>('/admin/reviews'),
  updateAdminReview: (reviewId: string, data: { status: ReviewModerationStatus; adminNote?: string }) =>
    request<{ review: Review }>(`/admin/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  deleteAdminReview: (reviewId: string) =>
    request<{ success: boolean; reviewId: string }>(`/admin/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'DELETE'
    }),
  stage3PreflightDiagnostic: async (): Promise<{
    status: number;
    ok: boolean;
    cacheControl: string | null;
    rateLimitRemaining: string | null;
    payload: Record<string, unknown>;
  }> => {
    const requestToken = getSessionToken();
    const response = await fetch('/api/admin/diagnostics/stage3-preflight', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {})
      }
    });
    const text = await response.text();
    let payload: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>;
      } else {
        payload = { raw: parsed };
      }
    } catch {
      payload = { error: text || `HTTP ${response.status}` };
    }
    return {
      status: response.status,
      ok: response.ok,
      cacheControl: response.headers.get('cache-control'),
      rateLimitRemaining: response.headers.get('x-ratelimit-remaining'),
      payload
    };
  }
};

