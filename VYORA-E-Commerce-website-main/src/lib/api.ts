
import {
  Address,
  AdminAuditLogsResponse,
  CartItem,
  Coupon,
  Order,
  OrderStatus,
  Product,
  User
} from '../types';

const sessionStorageKey = 'vyora_session_token';
const readSessionToken = () => {
  try { return window.sessionStorage.getItem(sessionStorageKey) || ''; } catch { return ''; }
};
const writeSessionToken = (token?: string) => {
  try {
    if (token) window.sessionStorage.setItem(sessionStorageKey, token);
    else window.sessionStorage.removeItem(sessionStorageKey);
  } catch { /* Cookie authentication remains available if storage is disabled. */ }
};

const request = async <T>(
  path: string,
  init: RequestInit = {}
): Promise<T> => {
  const token = readSessionToken();
  const response = await fetch(`/api${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers
    }
  });

  const payload = await response.json().catch(() => ({})) as { error?: string } & T;

  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }

  return payload;
};

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body)
});

export interface AdminOverview {
  stats: {
    revenue: number;
    orders: number;
    customers: number;
    products: number;
    lowStock: number;
    pending: number;
  };
  monthlySales: {
    month: string;
    orders: number;
    revenue: number;
  }[];
  categories: {
    id: string;
    label: string;
    products: number;
  }[];
  customers: {
    id: string;
    name: string;
    email: string;
    phone: string;
    tier: string;
    joined: string;
    orders: number;
    spend: number;
    lastOrder: string | null;
  }[];
}

export interface AdminCategory {
  id: string;
  label: string;
  description: string;
  image: string;
}

export interface HomeBanner {
  id: string;
  kicker: string;
  edition: string;
  title: string;
  subtitle: string;
  image: string;
  category: string;
  ctaText: string;
  secondaryCta: string;
  secondaryCategory: string;
  active: boolean;
  startsAt?: string;
  endsAt?: string;
  imageAlt?: string;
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
export interface StoreCmsContent {
  about: {
    eyebrow: string;
    title: string;
    description: string;
    promiseTitle: string;
    promiseDescription: string;
  };
  contact: {
    eyebrow: string;
    title: string;
    description: string;
    email: string;
    hours: string;
    location: string;
    conciergeTitle: string;
    conciergeDescription: string;
  };
  faq: {
    eyebrow: string;
    title: string;
    description: string;
    items: { category: string; question: string; answer: string }[];
  };
  policies: {
    shipping: { title: string; summary: string; body: string };
    returns: { title: string; summary: string; body: string };
    privacy: { title: string; summary: string; body: string };
    terms: { title: string; summary: string; body: string };
  };
  footer: {
    description: string;
    email: string;
    newsletterTitle: string;
    newsletterDescription: string;
  };
  seo: {
    title: string;
    description: string;
    keywords: string;
    ogTitle: string;
    ogDescription: string;
  };
}

export interface AdminStoreCmsRecord {
  draft: StoreCmsContent;
  published: StoreCmsContent | null;
  updatedAt: string | null;
}

export interface AdminNotification {
  id: string; type: string; severity: 'critical' | 'warning' | 'success' | 'info';
  title: string; message: string; targetTab: string; entityId: string;
  isRead: boolean; createdAt: string;
}
export interface AdminStaffMember {
  id: string; name: string; email: string; phone: string; staffRole: string;
  permissions: string[]; isActive: boolean; lastLoginAt?: string;
  activityCount: number; lastActivityAt?: string; createdAt: string;
}
export interface AdminMediaAsset {
  id: string; filename: string; originalName: string; mimeType: string;
  sizeBytes: number; width: number; height: number; altText: string;
  url: string; createdAt: string; updatedAt: string; usage: string[];
}
export interface AdminInventoryLog {
  id: string; productId: string; sku: string; productName: string;
  previousQuantity: number; adjustedQuantity: number; newQuantity: number;
  reason: string; note?: string; adminName?: string; createdAt: string;
}
export interface AdminCouponUsage {
  id: string; couponCode: string; orderId: string; customerName: string;
  discountAmount: number; orderTotal: number; usedAt: string;
}
export interface BrandStory {
  title: string; introduction: string; mission: string; vision: string;
  values: string[];
  milestones: { id: string; year: string; title: string; description: string; image: string; imageAlt?: string }[];
}
export interface BrandStoryRecord { draft: BrandStory; published: BrandStory | null; updatedAt: string | null }
export interface AdminLoyaltyData {
  customers: { id:string; name:string; email:string; phone:string; tier:string; points:number; joined:string }[];
  ledger: { id:string; userId:string; customerName:string; customerEmail:string; delta:number; balanceAfter:number; reason:string; note:string; actorId:string; createdAt:string }[];
}
export interface AdminInsightData {
  insights: { generatedAt:string; source:string; metrics:{ allTimeRevenue:number; allTimeOrders:number; averageOrderValue:number; latestMonthRevenue:number; previousMonthRevenue:number; latestMonthOrders:number }; monthly:{ month:string; revenue:number; orders:number }[]; forecast:{ month:string; forecastRevenue:number }[]; observations:string[] };
  snapshots:{ id:string; granularity:'weekly'|'monthly'; metrics:unknown; createdBy:string; createdAt:string }[];
}
export interface AdminCampaignPerformance {
  campaigns:{ code:string; redemptions:number; discountGiven:number; attributedOrderValue:number; customers:number; lastUsedAt:string|null }[];
  summary:{ redemptions:number; discountGiven:number; attributedOrderValue:number; customers:number };
  attributionSource:string;
}
export interface AdminNotificationPreferences {
  preferences:{ orders:boolean; inventory:boolean; customers:boolean; returns:boolean; refunds:boolean; inquiries:boolean };
  updatedAt:string|null;
}
export interface AdminGeneralSettings { lowStockThreshold: number; updatedAt: string | null }
export interface AdminPublishingData {
  history:{ id:string; contentKey:string; action:'draft'|'publish'; actorId:string; createdAt:string }[];
  schedules:{ id:string; title:string; state:'paused'|'scheduled'|'expired'|'live'; startsAt:string|null; endsAt:string|null }[];
}
export interface AdminFulfillmentData {
  errors:string[];
  returns:{ id:string; orderId:string; customerName:string; status:string; reason:string; estimatedRefundAmount:number; createdAt:string; items:{productName:string;requestedQuantity:number;inspectionStatus:string}[] }[];
  refunds:{ id:string; orderId:string; customerName:string; status:string; method:string; amount:number; currency:string; createdAt:string; updatedAt:string }[];
  shipments:(Order & { shipment?:{ shipmentStatus:string; courierName:string; trackingNumber:string; estimatedDeliveryDate:string; shipmentHistory:{ shipmentStatus:string; createdAt:string; notes:string }[] } })[];
}
export const api = {
  // Store APIs
  products: () => request<Product[]>('/products'),
  categories: () => request<{ categories: AdminCategory[] }>('/categories'),
  createAdminCategory: (category: AdminCategory) => request<{ category: AdminCategory }>('/admin/categories', json(category)),
  updateAdminCategory: (id: string, category: Pick<AdminCategory, 'label' | 'description' | 'image'>) =>
    request<{ category: AdminCategory }>(`/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PUT', body: JSON.stringify(category)
    }),
  deleteAdminCategory: (id: string) => request<{ success: boolean }>(`/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  coupons: () =>
    request<{ coupons: Coupon[] }>('/coupons'),

  homeBanners: () =>
    request<{ banners: HomeBanner[] }>('/content/home-banners'),

  // Admin overview and homepage CMS
  adminOverview: () =>
    request<AdminOverview>('/admin/overview'),

  saveHomeBanners: (banners: HomeBanner[]) =>
    request<{ banners: HomeBanner[] }>('/admin/content/home-banners', {
      method: 'PUT',
      body: JSON.stringify({ banners })
    }),

  // Storefront CMS content
  cmsContent: () =>
    request<{ content: StoreCmsContent }>('/content/settings'),

  // Admin CMS content management
  adminCmsContent: () => request<AdminStoreCmsRecord>('/admin/content/settings'),
  saveCmsContent: (content: StoreCmsContent) =>
    request<{ content: StoreCmsContent }>('/admin/content/settings', {
      method: 'PUT',
      body: JSON.stringify({ content })
    }),
  adminBrandStory: () => request<BrandStoryRecord>('/admin/content/brand-story'),
  saveBrandStory: (story: BrandStory, publish = false) => request<BrandStoryRecord>('/admin/content/brand-story', { method: 'PUT', body: JSON.stringify({ story, publish }) }),
  submitContactInquiry: (data: { name: string; email: string; subject: string; message: string }) =>
    request<{ success: boolean; inquiryId: string }>('/contact/inquiries', json(data)),

  adminContactInquiries: () =>
    request<{ inquiries: ContactInquiry[] }>('/admin/contact-inquiries'),

  adminNotifications: () => request<{ notifications: AdminNotification[]; unreadCount: number }>('/admin/notifications'),
  adminSettings: () => request<AdminGeneralSettings>('/admin/settings'),
  saveAdminSettings: (settings: Pick<AdminGeneralSettings, 'lowStockThreshold'>) => request<AdminGeneralSettings>('/admin/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  adminNotificationPreferences: () => request<AdminNotificationPreferences>('/admin/notification-preferences'),
  saveAdminNotificationPreferences: (preferences: AdminNotificationPreferences['preferences']) => request<AdminNotificationPreferences>('/admin/notification-preferences', { method:'PUT', body:JSON.stringify({preferences}) }),
  markAdminNotificationRead: (id: string) => request<{ success: boolean }>(`/admin/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', body: JSON.stringify({}) }),
  markAllAdminNotificationsRead: () => request<{ success: boolean }>('/admin/notifications/read-all', json({})),
  adminStaff: () => request<{ staff: AdminStaffMember[]; roles: string[]; permissions: string[]; rolePermissions: Record<string, string[]> }>('/admin/staff'),
  createAdminStaff: (staff: { name: string; email: string; phone?: string; password: string; staffRole: string }) => request<{ staff: AdminStaffMember }>('/admin/staff', json(staff)),
  updateAdminStaff: (id: string, staff: Partial<Pick<AdminStaffMember, 'name' | 'email' | 'phone' | 'staffRole' | 'permissions' | 'isActive'>>) => request<{ staff: AdminStaffMember }>(`/admin/staff/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(staff) }),
  adminMedia: () => request<{ assets: AdminMediaAsset[] }>('/admin/media'),
  uploadAdminMedia: (file: File) => request<{ asset: AdminMediaAsset }>('/admin/media', { method: 'POST', body: file, headers: { 'Content-Type': file.type, 'X-Upload-Filename': encodeURIComponent(file.name) } }),
  updateAdminMediaAlt: (id: string, altText: string) => request<{ asset: AdminMediaAsset }>(`/admin/media/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ altText }) }),
  deleteAdminMedia: (id: string) => request<{ success: boolean }>(`/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminInventory: () => request<{ summary: { totalSkus: number; activeSkus: number; totalUnits: number; lowStockCount: number; outOfStockCount: number }; products: Product[]; logs: AdminInventoryLog[] }>('/admin/inventory'),
  adjustAdminInventory: (data: { productId: string; adjustment: number; reason: 'restock' | 'damaged' | 'returned' | 'correction' | 'manual'; note?: string }) => request<{ product: Product; log: AdminInventoryLog }>('/admin/inventory/adjust', json(data)),
  adminInventoryLogs: (params: { productId?: string; reason?: string; search?: string; limit?: number } = {}) => { const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])); return request<{ logs: AdminInventoryLog[] }>(`/admin/inventory/logs?${query}`); },
  adminCoupons: () => request<{ coupons: Coupon[]; stats: { totalCoupons: number; activeCoupons: number; totalRedemptions: number; totalDiscountGiven: number }; usages: AdminCouponUsage[] }>('/admin/coupons'),
  adminLoyalty: () => request<AdminLoyaltyData>('/admin/loyalty'),
  adjustAdminLoyalty: (data:{customerId:string;delta:number;reason:string;note?:string}) => request<{entry:AdminLoyaltyData['ledger'][number]}>('/admin/loyalty/adjust', json(data)),
  adminInsights: () => request<AdminInsightData>('/admin/insights'),
  saveAdminInsightSnapshot: (granularity:'weekly'|'monthly') => request<{snapshot:AdminInsightData['snapshots'][number]}>('/admin/insights/snapshots', json({granularity})),
  adminCampaignPerformance: () => request<AdminCampaignPerformance>('/admin/campaign-performance'),
  adminPublishing: () => request<AdminPublishingData>('/admin/content/publications'),
  adminFulfillment: async () => {
    const results = await Promise.allSettled([
      request<{returns:AdminFulfillmentData['returns']}>('/admin/returns'),
      request<{refunds:AdminFulfillmentData['refunds']}>('/admin/refunds'),
      request<{shipments:AdminFulfillmentData['shipments']}>('/admin/shipments')
    ]);
    return {
      returns:results[0].status==='fulfilled'?results[0].value.returns:[],
      refunds:results[1].status==='fulfilled'?results[1].value.refunds:[],
      shipments:results[2].status==='fulfilled'?results[2].value.shipments:[],
      errors:results.flatMap((result)=>result.status==='rejected'?[result.reason instanceof Error?result.reason.message:'A fulfillment request failed']:[])
    };
  },
  createAdminCoupon: (coupon: Coupon) => request<{ coupon: Coupon }>('/admin/coupons', json(coupon)),
  updateAdminCoupon: (code: string, coupon: Coupon) => request<{ coupon: Coupon }>(`/admin/coupons/${encodeURIComponent(code)}`, { method: 'PUT', body: JSON.stringify(coupon) }),
  setAdminCouponStatus: (code: string, isActive: boolean) => request<{ coupon: Coupon }>(`/admin/coupons/${encodeURIComponent(code)}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
  // Authentication
  me: () => request<{ user: User }>('/auth/me'),

  login: async (identity: string, password: string) => {
    const result = await request<{ user: User; sessionToken?: string }>('/auth/login', json({ identity, password }));
    writeSessionToken(result.sessionToken);
    return result;
  },

  signup: async (name: string, email: string, phone: string, password: string) => {
    const result = await request<{ user: User; sessionToken?: string }>('/auth/signup', json({ name, email, phone, password }));
    writeSessionToken(result.sessionToken);
    return result;
  },

  logout: async () => {
    try { return await request<{ success: boolean }>('/auth/logout', json({})); }
    finally { writeSessionToken(); }
  },

  updateProfile: (user: Pick<User, 'name' | 'phone' | 'addresses'>) =>
    request<{ user: User }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(user)
    }),

  // Cart
  cart: () => request<{ items: CartItem[] }>('/cart'),

  addCartItem: (productId: string, quantity: number, size?: string, color?: string) =>
    request<{ success: boolean }>('/cart/items', json({ productId, quantity, size, color })),

  updateCartItem: (id: string, quantity: number) =>
    request<{ success: boolean }>(`/cart/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity })
    }),

  removeCartItem: (id: string) =>
    request<{ success: boolean }>(`/cart/items/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  // Wishlist
  wishlist: () =>
    request<{ productIds: string[] }>('/wishlist'),

  saveWishlist: (productIds: string[]) =>
    request<{ productIds: string[] }>('/wishlist', {
      method: 'PUT',
      body: JSON.stringify({ productIds })
    }),

  // Orders
  orders: () =>
    request<{ orders: Order[] }>('/orders'),

  order: (orderId: string) =>
    request<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}`),

  createPaymentOrder: (data: {
    address: Address;
    paymentMethod: Exclude<Order['paymentMethod'], 'COD'>;
    deliverySpeed: 'standard' | 'express';
    couponCode?: string;
    giftWrap?: boolean;
  }) =>
    request<{
      razorpayOrderId: string;
      amount: number;
      currency: string;
      keyId: string;
    }>('/payments/razorpay/order', json(data)),

  createOrder: (data: {
    address: Address;
    paymentMethod: Order['paymentMethod'];
    deliverySpeed: 'standard' | 'express';
    couponCode?: string;
    giftWrap?: boolean;
    idempotencyKey: string;
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  }) =>
    request<{ order: Order }>('/orders', json(data)),

  updateOrderStatus: (orderId: string, status: OrderStatus) =>
    request<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),

  // Admin product management
  addProduct: (product: Omit<Product, 'id'>) =>
    request<{ product: Product }>('/admin/products', json(product)),

  updateProduct: (product: Product) =>
    request<{ product: Product }>(`/admin/products/${encodeURIComponent(product.id)}`, {
      method: 'PUT',
      body: JSON.stringify(product)
    }),

  deleteProduct: (productId: string) =>
    request<{ success: boolean }>(`/admin/products/${encodeURIComponent(productId)}`, {
      method: 'DELETE'
    }),

  // Admin coupon management
  addCoupon: (coupon: Coupon) =>
    request<{ coupon: Coupon }>('/admin/coupons', json(coupon)),
  // Admin activity log
  adminAuditLogs: (params: {
    page?: number;
    pageSize?: number;
    action?: string;
    entity?: string;
    actorId?: string;
  } = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') {
        query.set(key, String(value));
      }
    });
    const queryString = query.toString();
    return request<AdminAuditLogsResponse>(
      `/admin/audit-logs${queryString ? `?${queryString}` : ''}`
    );
  }
};



