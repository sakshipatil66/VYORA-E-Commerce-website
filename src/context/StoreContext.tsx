import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Product, CartItem, Order, OrderItem, User, Coupon, CategoryId, Address, OrderStatus, OrderShipmentInfo, StoreCategory, ReturnReason, ReturnRequest, RollbackRefundRecord } from '../types';
import { CATEGORY_METADATA, ORDERED_CATEGORIES } from '../data/categories';
import { api, setUnauthorizedSessionHandler } from '../lib/api';
import {
  enrichCartItemsWithLazyBaseline,
  enrichProductsWithLazyBaseline,
  needsBaselineEnrichment,
  normalizeCartItems,
  normalizeProductImages,
  resolveCanonicalCategoryLabel
} from '../lib/client-product-hydration';
import {
  DeliveryLocation,
  LocationLookupResult,
  DEFAULT_DELIVERY_LOCATION,
  SELECTABLE_INDIAN_LOCATIONS,
  formatLocationLabel,
  findLocationByCityOrState,
  resolveLocationDelivery
} from '../data/locations';

const DEFAULT_CATEGORIES_INITIAL: StoreCategory[] = ORDERED_CATEGORIES.map((meta) => ({
  id: meta.id,
  label: meta.label,
  description: meta.description,
  image: meta.bannerImage
}));

const LOCATION_STORAGE_KEY = 'vyora_location_v2';

interface Toast {
  id: string;
  message: string;
  type?: 'success' | 'info' | 'warning';
}

export type ShopSortOption =
  | 'popular'
  | 'newest'
  | 'price-asc'
  | 'price-desc'
  | 'featured'
  | 'rating-desc'
  | 'discount-desc';

export type ShopCollectionPreset =
  | 'all'
  | 'bestsellers'
  | 'new'
  | 'featured'
  | 'trending'
  | 'festival'
  | 'deals';

export type ShopPricePreset =
  | 'all'
  | 'under1k'
  | 'under2k'
  | '2k-5k'
  | '5k-15k'
  | 'above15k';

export interface ShopNavigationPreset {
  sortBy?: ShopSortOption;
  collectionFilter?: ShopCollectionPreset;
  priceRange?: ShopPricePreset;
  minDiscount?: number;
  signal?: number;
}

interface StoreContextType {
  products: Product[];
  isProductsLoading: boolean;
  categories: StoreCategory[];
  saveCategory: (category: StoreCategory, isNew: boolean) => Promise<boolean>;
  removeCategory: (id: string) => Promise<boolean>;
  activePage: string;
  setActivePage: (page: string) => void;
  selectedProductId: string | null;
  setSelectedProductId: (id: string | null) => void;
  openProductDetail: (id: string) => void;

  // Cart
  cart: CartItem[];
  savedForLater: CartItem[];
  addToCart: (product: Product, quantity?: number, size?: string, color?: string) => void;
  updateCartQuantity: (itemId: string, newQuantity: number) => void;
  removeFromCart: (itemId: string) => void;
  saveForLater: (itemId: string) => void;
  moveToCartFromSaved: (itemId: string) => void;
  removeSavedForLater: (itemId: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  cartDiscount: number;
  cartTotal: number;
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;

  // Wishlist
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  isInWishlist: (productId: string) => boolean;

  // Search & Category Navigation
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  submitSearch: (query: string) => void;
  selectedCategory: CategoryId;
  setSelectedCategory: (cat: CategoryId) => void;
  selectedSubCategory: string | null;
  setSelectedSubCategory: (sub: string | null) => void;
  shopPreset: ShopNavigationPreset | null;
  clearShopPreset: () => void;
  openCategoryPage: (
    cat: CategoryId,
    subCategory?: string | null,
    preset?: Omit<ShopNavigationPreset, 'signal'>
  ) => void;
  isSearchModalOpen: boolean;
  setIsSearchModalOpen: (open: boolean) => void;

  // Shopping Experience: Recently Viewed, Quick View, Compare
  recentlyViewedIds: string[];
  addToRecentlyViewed: (id: string) => void;
  quickViewProduct: Product | null;
  setQuickViewProduct: (prod: Product | null) => void;
  compareList: string[];
  toggleCompare: (productId: string) => void;
  isInCompare: (productId: string) => boolean;
  clearCompare: () => void;

  // Coupon
  appliedCoupon: Coupon | null;
  coupons: Coupon[];
  isCouponsLoading: boolean;
  couponDiscountAmount: number;
  refreshCoupons: () => Promise<void>;
  applyCoupon: (code: string) => Promise<{ success: boolean; message: string }>;
  removeCoupon: () => void;
  addCoupon: (coupon: Coupon) => Promise<boolean>;

  // Checkout & Orders
  orders: Order[];
  currentOrder: Order | null;
  refreshOrders: () => Promise<void>;
  refreshOrder: (orderId: string) => Promise<Order>;
  authReturnPage: string | null;
  setAuthReturnPage: (page: string | null) => void;
  createOrder: (orderData: {
    address: Address;
    paymentMethod: 'UPI' | 'Card' | 'Netbanking' | 'Wallet' | 'COD';
    deliverySpeed: 'standard' | 'express';
    idempotencyKey: string;
    couponCode?: string;
    giftWrap?: boolean;
    whatsappOptIn?: boolean;
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  }) => Promise<Order>;
  registerPlacedOrder: (order: Order, shippingAddress?: Address) => void;
  simulateOrderPayment: (orderId: string, outcome: 'success' | 'failure') => Promise<Order | null>;
  updateOrderPaymentStatus: (orderId: string, paymentStatus: Order['paymentStatus'], note?: string) => Promise<boolean>;
  trackOrder: (orderId: string) => Promise<void>;
  updateOrderStatus: (orderId: string, status: OrderStatus, note?: string) => Promise<boolean>;
  updateOrderShipment: (orderId: string, shipment: OrderShipmentInfo) => Promise<boolean>;

  // Customer Returns
  returns: ReturnRequest[];
  rollbackRefunds: RollbackRefundRecord[];
  refreshReturns: () => Promise<void>;
  createReturnRequest: (data: {
    orderId: string;
    reason: ReturnReason;
    description?: string;
    items: { productId: string; quantity: number }[];
  }) => Promise<ReturnRequest | null>;

  // User & Auth
  currentUser: User | null;
  isAuthLoading: boolean;
  setCurrentUser: (user: User | null) => void;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  authenticateUser: (mode: 'signin' | 'signup' | 'admin_signin' | 'admin_setup', values: {
    name?: string; identity: string; email?: string; phone?: string; password: string; setupToken?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  updateUserAddresses: (addresses: Address[]) => Promise<boolean>;
  updateWhatsAppConsent: (optIn: boolean) => Promise<boolean>;

  // Pune, Maharashtra, India Default Delivery Location
  selectedLocation: DeliveryLocation;
  setSelectedLocation: (loc: DeliveryLocation) => void;
  selectLocationByQuery: (query: string) => LocationLookupResult;
  checkLocationDelivery: (query: string) => LocationLookupResult;
  locationPickerSignal: number;
  requestLocationPicker: () => void;

  // Admin Product CRUD & Refresh
  refreshProducts: () => Promise<void>;
  addProduct: (product: Omit<Product, 'id'>) => Promise<boolean>;
  updateProduct: (product: Product) => Promise<boolean>;
  deleteProduct: (id: string) => Promise<boolean>;

  // Toast
  toasts: Toast[];
  addToast: (message: string, type?: 'success' | 'info' | 'warning') => void;
  removeToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const resolveProductIdFromPath = (pathname: string): string | null => {
  const normalized = pathname.replace(/\/+$/, '');
  const match = normalized.match(/^\/product\/([^/]+)$/i);
  if (!match) return null;
  try {
    const decoded = decodeURIComponent(match[1]).trim();
    return decoded || null;
  } catch {
    return null;
  }
};

export const resolveSearchQueryFromUrl = (search: string): string => {
  try {
    return (new URLSearchParams(search).get('q') || '').trim();
  } catch {
    return '';
  }
};

export const resolvePageFromPath = (pathname: string): string => {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (normalized === '/admin/login') return 'admin_login';
  if (normalized === '/admin') return 'admin';
  if (normalized === '/login') return 'login';
  if (normalized === '/products' || normalized === '/shop' || normalized === '/categories') return 'shop';
  if (normalized === '/search') return 'search';
  if (resolveProductIdFromPath(pathname)) return 'pdp';
  if (normalized === '/wishlist') return 'wishlist';
  if (normalized === '/orders' || normalized === '/my-orders') return 'my_orders';
  if (normalized === '/order-tracking' || normalized === '/tracking') return 'order_tracking';
  if (normalized === '/checkout') return 'checkout';
  if (normalized === '/offers') return 'offers';
  if (normalized === '/about') return 'about';
  if (normalized === '/contact') return 'contact';
  if (normalized === '/faq') return 'faq';
  if (normalized === '/profile') return 'profile';
  if (normalized === '/privacy') return 'privacy';
  if (normalized === '/terms') return 'terms';
  if (normalized === '/shipping') return 'shipping';
  if (normalized === '/returns') return 'returns';
  return 'home';
};

export const pageToPath = (page: string): string => {
  switch (page) {
    case 'admin_login':
      return '/admin/login';
    case 'admin':
      return '/admin';
    case 'login':
      return '/';
    case 'shop':
      return '/shop';
    case 'search':
      return '/search';
    case 'pdp':
      return '/shop';
    case 'wishlist':
      return '/wishlist';
    case 'my_orders':
      return '/my-orders';
    case 'order_tracking':
      return '/order-tracking';
    case 'checkout':
      return '/checkout';
    case 'offers':
      return '/offers';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'faq':
      return '/faq';
    case 'profile':
      return '/profile';
    case 'privacy':
      return '/privacy';
    case 'terms':
      return '/terms';
    case 'shipping':
      return '/shipping';
    case 'returns':
      return '/returns';
    default:
      return '/';
  }
};

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [isProductsLoading, setIsProductsLoading] = useState<boolean>(true);
  const [categories, setCategories] = useState<StoreCategory[]>(DEFAULT_CATEGORIES_INITIAL);

  const [activePage, setActivePage] = useState<string>(() =>
    typeof window !== 'undefined' ? resolvePageFromPath(window.location.pathname) : 'home'
  );
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? resolveProductIdFromPath(window.location.pathname) : null
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all');
  const [selectedSubCategory, setSelectedSubCategory] = useState<string | null>(null);
  const [shopPreset, setShopPreset] = useState<ShopNavigationPreset | null>(null);

  // Delivery Location (Default: Pune, Maharashtra, India)
  const [selectedLocation, setSelectedLocationState] = useState<DeliveryLocation>(() => {
    try {
      const saved = localStorage.getItem(LOCATION_STORAGE_KEY);
      if (!saved) return DEFAULT_DELIVERY_LOCATION;
      const parsed: DeliveryLocation = JSON.parse(saved);
      const matched =
        SELECTABLE_INDIAN_LOCATIONS.find((l) => l.id === parsed.id) ||
        findLocationByCityOrState(parsed.city || '');
      return matched || DEFAULT_DELIVERY_LOCATION;
    } catch {
      return DEFAULT_DELIVERY_LOCATION;
    }
  });

  const [locationPickerSignal, setLocationPickerSignal] = useState<number>(0);

  // Cart & Saved For Later
  const [cart, setCart] = useState<CartItem[]>([]);
  const [savedForLater, setSavedForLater] = useState<CartItem[]>([]);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);

  // Wishlist
  const [wishlist, setWishlist] = useState<string[]>([]);

  // Recently Viewed & Compare & Quick View
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [compareList, setCompareList] = useState<string[]>([]);

  // Search
  const [searchQuery, setSearchQuery] = useState<string>(() =>
    typeof window !== 'undefined' && resolvePageFromPath(window.location.pathname) === 'search'
      ? resolveSearchQueryFromUrl(window.location.search)
      : ''
  );
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);

  // Coupons
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [isCouponsLoading, setIsCouponsLoading] = useState(true);

  // User
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [rollbackRefunds, setRollbackRefunds] = useState<RollbackRefundRecord[]>([]);
  const [currentOrder, setCurrentOrder] = useState<Order | null>(null);
  const [authReturnPage, setAuthReturnPage] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const initial = resolvePageFromPath(window.location.pathname);
    return ['checkout', 'order_confirmation', 'order_tracking', 'my_orders', 'wishlist', 'profile'].includes(initial)
      ? initial
      : null;
  });
  const authMutationSeqRef = useRef(0);
  const currentUserRef = useRef<User | null>(null);
  const activePageRef = useRef<string>(activePage);
  const sessionExpiryHandledRef = useRef(false);
  currentUserRef.current = currentUser;
  activePageRef.current = activePage;

  // Toasts
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Persist non-sensitive delivery location preference; shopping & catalog state load strictly after auth.
  useEffect(() => {
    try {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(selectedLocation));
    } catch { /* ignore */ }
  }, [selectedLocation]);

  useEffect(() => {
    if (!currentUser) return;
    localStorage.removeItem('vyora_cart');
    try {
      localStorage.setItem(`vyora_saved_later_${currentUser.id}`, JSON.stringify(savedForLater));
    } catch { /* ignore */ }
  }, [savedForLater, currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    try {
      localStorage.setItem(`vyora_recent_${currentUser.id}`, JSON.stringify(recentlyViewedIds));
    } catch { /* ignore */ }
  }, [recentlyViewedIds, currentUser]);

  useEffect(() => {
    if (currentUser) {
      sessionExpiryHandledRef.current = false;
    }

    let active = true;
    setIsProductsLoading(true);
    setIsCouponsLoading(true);
    Promise.all([
      api.products(),
      api.categories(),
      api.coupons()
    ]).then(([serverProducts, { categories: serverCategories }, { coupons: serverCoupons }]) => {
      if (!active) return;
      void applyHydratedProducts(serverProducts, () => active).finally(() => {
        if (active) setIsProductsLoading(false);
      });

      const mergedCategories = serverCategories.map((category) => {
        const fallback = CATEGORY_METADATA[category.id];
        return {
          ...category,
          label: resolveCanonicalCategoryLabel(category.id, category.label),
          description: category.description || fallback?.description || '',
          image: category.image || fallback?.bannerImage || ''
        };
      });
      setCategories(mergedCategories.sort((a, b) => {
        const aIndex = ORDERED_CATEGORIES.findIndex((category) => category.id === a.id);
        const bIndex = ORDERED_CATEGORIES.findIndex((category) => category.id === b.id);
        if (aIndex >= 0 || bIndex >= 0) {
          if (aIndex < 0) return 1;
          if (bIndex < 0) return -1;
          return aIndex - bIndex;
        }
        return a.label.localeCompare(b.label);
      }));

      setCoupons(serverCoupons);
    }).catch((error: Error) => {
      if (!active) return;
      setIsProductsLoading(false);
      addToast(`Could not load store catalog: ${error.message}`, 'warning');
    }).finally(() => {
      if (active) setIsCouponsLoading(false);
    });

    return () => { active = false; };
  }, [currentUser?.id]);

  const applyHydratedProducts = (
    serverProducts: Product[],
    shouldApply: () => boolean = () => true
  ): Promise<void> => {
    if (!serverProducts.some(needsBaselineEnrichment)) {
      if (shouldApply()) {
        setProducts(serverProducts.map(normalizeProductImages));
      }
      return Promise.resolve();
    }
    return enrichProductsWithLazyBaseline(serverProducts).then((hydrated) => {
      if (shouldApply()) {
        setProducts(hydrated);
      }
    });
  };

  const applyHydratedCart = (
    items: CartItem[],
    shouldApply: () => boolean = () => true
  ) => {
    if (!items.some((item) => needsBaselineEnrichment(item.product))) {
      if (shouldApply()) {
        setCart(normalizeCartItems(items));
      }
      return;
    }
    void enrichCartItemsWithLazyBaseline(items).then((hydrated) => {
      if (shouldApply()) {
        setCart(hydrated);
      }
    });
  };

  // Toast Helpers
  const addToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    const id = Date.now().toString() + Math.random().toString().slice(2, 5);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, type === 'warning' ? 5500 : 3500);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const clearClientSessionState = () => {
    setCurrentUser(null);
    setOrders([]);
    setReturns([]);
    setRollbackRefunds([]);
    setWishlist([]);
    setCart([]);
    setSavedForLater([]);
    setRecentlyViewedIds([]);
    setCompareList([]);
    setQuickViewProduct(null);
    setIsCartDrawerOpen(false);
    setIsSearchModalOpen(false);
    setAppliedCoupon(null);
    setCurrentOrder(null);
    setIsAuthModalOpen(false);
  };

  useEffect(() => {
    setUnauthorizedSessionHandler(() => {
      const activeUser = currentUserRef.current;
      if (!activeUser || sessionExpiryHandledRef.current) {
        return;
      }
      sessionExpiryHandledRef.current = true;
      authMutationSeqRef.current += 1;
      const wasAdmin = activeUser.role === 'admin';
      const pageBeforeExpiry = activePageRef.current;
      const isProtectedCustomerPage = [
        'checkout',
        'order_confirmation',
        'order_tracking',
        'my_orders',
        'wishlist',
        'profile'
      ].includes(pageBeforeExpiry);
      if (!wasAdmin && isProtectedCustomerPage) {
        setAuthReturnPage(pageBeforeExpiry);
      } else {
        setAuthReturnPage(null);
      }
      clearClientSessionState();
      try {
        window.sessionStorage.removeItem('vyora_admin_intro_seen');
        window.sessionStorage.removeItem('vyora_admin_intro_pending');
      } catch {
        // Ignore storage failures
      }
      setIsAuthLoading(false);
      const nextAuthPage = wasAdmin ? 'admin_login' : 'login';
      setActivePage(nextAuthPage);
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', wasAdmin ? '/admin/login' : '/');
      }
      addToast('Your session has expired. Please sign in again to continue.', 'warning');
    });
    return () => setUnauthorizedSessionHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    const initialAuthSeq = authMutationSeqRef.current;
    api.me().then(({ user }) => {
      if (active && authMutationSeqRef.current === initialAuthSeq) {
        sessionExpiryHandledRef.current = false;
        setCurrentUser(user);
        setIsAuthModalOpen(false);
        setAuthReturnPage(null);
      }
    }).catch((error: Error) => {
      if (active && authMutationSeqRef.current === initialAuthSeq && error.message !== 'Please sign in to continue') {
        addToast(`Could not restore your sign-in session: ${error.message}`, 'warning');
      }
    }).finally(() => {
      if (active) setIsAuthLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setOrders([]);
      setReturns([]);
      setRollbackRefunds([]);
      setWishlist([]);
      setCart([]);
      setSavedForLater([]);
      setRecentlyViewedIds([]);
      return;
    }
    try {
      const savedLaterRaw = localStorage.getItem(`vyora_saved_later_${currentUser.id}`);
      if (savedLaterRaw) setSavedForLater(JSON.parse(savedLaterRaw) as CartItem[]);
      const recentRaw = localStorage.getItem(`vyora_recent_${currentUser.id}`);
      if (recentRaw) setRecentlyViewedIds(JSON.parse(recentRaw) as string[]);
    } catch { /* ignore */ }
    let active = true;
    const isAdmin = currentUser.role === 'admin';
    const canLoadOrders =
      !isAdmin ||
      !currentUser.staffRole ||
      currentUser.staffRole === 'super_admin' ||
      Boolean(currentUser.permissions?.includes('manage_orders'));
    Promise.all([
      isAdmin ? Promise.resolve({ items: [] as CartItem[] }) : api.cart(),
      isAdmin ? Promise.resolve({ productIds: [] as string[] }) : api.wishlist(),
      canLoadOrders ? api.orders() : Promise.resolve({ orders: [] as Order[] }),
      isAdmin ? Promise.resolve({ returns: [] as ReturnRequest[], rollbackRefunds: [] as RollbackRefundRecord[] }) : api.returns()
    ])
      .then(([serverCart, serverWishlist, serverOrders, serverReturns]) => {
        if (!active) return;
        applyHydratedCart(serverCart.items, () => active);
        setWishlist(serverWishlist.productIds);
        setOrders(serverOrders.orders);
        setReturns(serverReturns.returns);
        setRollbackRefunds(serverReturns.rollbackRefunds || []);
      })
      .catch((error: Error) => {
        if (!active) return;
        if (error.message.includes('sign in')) setCurrentUser(null);
        else addToast(`Could not load your account data: ${error.message}`, 'warning');
      });
    return () => { active = false; };
  }, [currentUser?.id]);

  // Location Helpers (Default: Pune, Maharashtra, India)
  const setSelectedLocation = (loc: DeliveryLocation) => {
    setSelectedLocationState(loc);
  };

  const checkLocationDelivery = (query: string): LocationLookupResult => {
    return resolveLocationDelivery(query);
  };

  const selectLocationByQuery = (query: string): LocationLookupResult => {
    const res = resolveLocationDelivery(query);
    if (res.serviceable && res.location) {
      setSelectedLocationState(res.location);
    }
    return res;
  };

  const requestLocationPicker = () => {
    setIsCartDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setLocationPickerSignal((prev) => prev + 1);
  };

  // Search & Category Navigation Helpers
  const submitSearch = (query: string) => {
    const trimmed = query.trim();
    setSearchQuery(trimmed);
    setIsSearchModalOpen(false);
    setActivePage('search');
    if (typeof window !== 'undefined') {
      const targetUrl = trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search';
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearShopPreset = () => setShopPreset(null);

  const openCategoryPage = (
    cat: CategoryId,
    subCategory: string | null = null,
    preset?: Omit<ShopNavigationPreset, 'signal'>
  ) => {
    setSelectedCategory(cat);
    setSelectedSubCategory(subCategory);
    setShopPreset(preset ? { ...preset, signal: Date.now() } : null);
    setIsSearchModalOpen(false);
    setActivePage('shop');
    if (typeof window !== 'undefined') {
      const normalizedPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
      if (normalizedPath !== '/shop' && normalizedPath !== '/categories' && normalizedPath !== '/products') {
        window.history.pushState({}, '', '/shop');
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Recently Viewed
  const addToRecentlyViewed = (id: string) => {
    setRecentlyViewedIds((prev) => {
      const filtered = prev.filter((item) => item !== id);
      return [id, ...filtered].slice(0, 8);
    });
  };

  // Compare List
  const toggleCompare = (productId: string) => {
    setCompareList((prev) => {
      if (prev.includes(productId)) {
        addToast('Removed from comparison list', 'info');
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 4) {
        addToast('You can compare at most 4 creations at a time', 'warning');
        return prev;
      }
      addToast('Added to product comparison');
      return [...prev, productId];
    });
  };

  const isInCompare = (productId: string) => compareList.includes(productId);
  const clearCompare = () => setCompareList([]);

  // PDP Opener
  const openProductDetail = (id: string) => {
    setSelectedProductId(id);
    addToRecentlyViewed(id);
    setIsSearchModalOpen(false);
    setActivePage('pdp');
    if (typeof window !== 'undefined') {
      const targetUrl = `/product/${encodeURIComponent(id)}`;
      if (window.location.pathname !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Cart operations
  const addToCart = (product: Product, quantity = 1, size?: string, color?: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      addToast('Sign in to add items to your shopping bag', 'info');
      return;
    }
    if (currentUser.role === 'admin') {
      addToast('Signed in as administrator — switch to a customer account to shop or place orders.', 'warning');
      return;
    }
    if (product.isActive === false) {
      addToast('This product is currently unavailable', 'warning');
      return;
    }
    if (!product.inStock || product.stockQuantity <= 0) {
      addToast('This product is currently out of stock', 'warning');
      return;
    }
    const selectedSize = size || (product.sizes && product.sizes.length > 0 ? product.sizes[0] : undefined);
    const selectedColor = color || (product.colors && product.colors.length > 0 ? product.colors[0].name : undefined);

    api.addCartItem(product.id, quantity, selectedSize, selectedColor)
      .then(() => api.cart())
      .then(({ items }) => {
        applyHydratedCart(items);
        addToast(`Added "${product.name.slice(0, 26)}..." to bag`);
      })
      .catch((error: Error) => addToast(`Could not add item to bag: ${error.message}`, 'warning'));
  };

  const updateCartQuantity = (itemId: string, newQuantity: number) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    if (newQuantity <= 0) {
      removeFromCart(itemId);
      return;
    }
    const targetItem = cart.find((item) => item.id === itemId);
    if (targetItem && newQuantity > targetItem.product.stockQuantity) {
      addToast(`Maximum available stock reached (${targetItem.product.stockQuantity})`, 'warning');
      return;
    }
    const update = () => setCart((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, quantity: newQuantity } : item)));
    api.updateCartItem(itemId, newQuantity).then(update)
      .catch((error: Error) => addToast(`Could not update quantity: ${error.message}`, 'warning'));
  };

  const removeFromCart = (itemId: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    const remove = () => {
      setCart((prev) => prev.filter((item) => item.id !== itemId));
      addToast('Item removed from shopping bag', 'info');
    };
    api.removeCartItem(itemId).then(remove)
      .catch((error: Error) => addToast(`Could not remove item: ${error.message}`, 'warning'));
  };

  const saveForLater = (itemId: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    const item = cart.find((i) => i.id === itemId);
    if (!item) return;
    const save = () => {
      setCart((prev) => prev.filter((i) => i.id !== itemId));
      setSavedForLater((prev) => [...prev, item]);
      addToast('Saved for later');
    };
    api.removeCartItem(itemId).then(save)
      .catch((error: Error) => addToast(`Could not save this item: ${error.message}`, 'warning'));
  };

  const moveToCartFromSaved = (itemId: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    const item = savedForLater.find((i) => i.id === itemId);
    if (!item) return;
    const move = () => {
      setSavedForLater((prev) => prev.filter((i) => i.id !== itemId));
      api.cart().then(({ items }) => applyHydratedCart(items))
        .catch((error: Error) => addToast(`Could not refresh your bag: ${error.message}`, 'warning'));
      addToast('Moved back to shopping bag');
    };
    api.addCartItem(item.productId, item.quantity, item.selectedSize, item.selectedColor)
      .then(move).catch((error: Error) => addToast(`Could not move item to bag: ${error.message}`, 'warning'));
  };

  const removeSavedForLater = (itemId: string) => {
    setSavedForLater((prev) => prev.filter((i) => i.id !== itemId));
    addToast('Item removed from saved list', 'info');
  };

  const clearCart = () => {
    setCart([]);
  };

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = cart.reduce(
    (acc, item) => acc + item.product.discountPrice * item.quantity,
    0
  );
  const cartOriginalTotal = cart.reduce(
    (acc, item) => acc + item.product.originalPrice * item.quantity,
    0
  );
  const cartDiscount = cartOriginalTotal - cartSubtotal;

  // Coupon calculation (category-aware, matching server evaluateCouponForCart)
  let couponDiscountAmount = 0;
  if (appliedCoupon && cart.length > 0) {
    const allowedCategories = appliedCoupon.applicableCategories || [];
    const eligibleLines = allowedCategories.length > 0
      ? cart.filter((item) => allowedCategories.includes(item.product.category))
      : cart;
    const eligibleSubtotal = eligibleLines.reduce(
      (sum, item) => sum + item.product.discountPrice * item.quantity,
      0
    );
    if (eligibleLines.length > 0 && eligibleSubtotal >= appliedCoupon.minOrderValue) {
      const rawDiscount = appliedCoupon.discountType === 'percentage'
        ? Math.min(
            (eligibleSubtotal * appliedCoupon.discountValue) / 100,
            appliedCoupon.maxDiscount ?? Number.POSITIVE_INFINITY
          )
        : appliedCoupon.discountValue;
      couponDiscountAmount = Math.round(Math.min(rawDiscount, eligibleSubtotal) * 100) / 100;
    }
  }

  useEffect(() => {
    if (!appliedCoupon) return;
    if (cart.length === 0) {
      setAppliedCoupon(null);
      return;
    }
    const allowedCategories = appliedCoupon.applicableCategories || [];
    const eligibleLines = allowedCategories.length > 0
      ? cart.filter((item) => allowedCategories.includes(item.product.category))
      : cart;
    const eligibleSubtotal = eligibleLines.reduce(
      (sum, item) => sum + item.product.discountPrice * item.quantity,
      0
    );
    if (eligibleLines.length === 0 || eligibleSubtotal < appliedCoupon.minOrderValue) {
      setAppliedCoupon(null);
    }
  }, [cart, appliedCoupon]);

  const deliveryFee = cartSubtotal > 999 || cartSubtotal === 0 ? 0 : 99;
  const cartTotal = Math.max(0, cartSubtotal - couponDiscountAmount + deliveryFee);

  const refreshCoupons = async () => {
    const { coupons: serverCoupons } = await api.coupons();
    setCoupons(serverCoupons);
  };

  const applyCoupon = async (code: string): Promise<{ success: boolean; message: string }> => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      const msg = 'Sign in to apply privilege codes to your bag';
      addToast(msg, 'info');
      return { success: false, message: msg };
    }
    const clean = code.trim().toUpperCase();
    if (!clean) {
      const msg = 'Enter a coupon code';
      addToast(msg, 'warning');
      return { success: false, message: msg };
    }
    try {
      const result = await api.validateCoupon(
        clean,
        cart.map((item) => ({ productId: item.productId, quantity: item.quantity }))
      );
      setAppliedCoupon(result.coupon);
      addToast(`Coupon "${result.coupon.code}" applied (saves ₹${result.discountAmount.toLocaleString('en-IN')})!`);
      return { success: true, message: 'Coupon applied!' };
    } catch (error) {
      const msg = (error as Error).message || 'This coupon could not be applied';
      addToast(msg, 'warning');
      return { success: false, message: msg };
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    addToast('Coupon removed', 'info');
  };

  const addCoupon = async (coupon: Coupon) => {
    try {
      const { coupon: savedCoupon } = await api.addCoupon(coupon);
      await refreshCoupons().catch(() => { /* ignore background coupon sync failure */ });
      addToast(`Coupon "${savedCoupon.code}" created successfully!`);
      return true;
    } catch (error) {
      addToast(`Could not create coupon: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  // Wishlist operations
  const toggleWishlist = (productId: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      addToast('Sign in to save items to your wishlist', 'info');
      return;
    }
    if (currentUser.role === 'admin') {
      addToast('Signed in as administrator — switch to a customer account to manage a wishlist.', 'warning');
      return;
    }
    const updated = wishlist.includes(productId)
      ? wishlist.filter((id) => id !== productId)
      : [...wishlist, productId];
    api.saveWishlist(updated).then(({ productIds }) => {
      setWishlist(productIds);
      addToast(updated.includes(productId) ? 'Saved to Wishlist' : 'Removed from Wishlist', updated.includes(productId) ? 'success' : 'info');
    }).catch((error: Error) => addToast(`Could not update wishlist: ${error.message}`, 'warning'));
  };

  const isInWishlist = (productId: string) => wishlist.includes(productId);

  const registerPlacedOrder = (order: Order, shippingAddress?: Address) => {
    const resolvedAddress = shippingAddress || order.shippingAddress;
    if (resolvedAddress) {
      const addrLoc = findLocationByCityOrState(`${resolvedAddress.city}, ${resolvedAddress.state}`);
      if (addrLoc) setSelectedLocationState(addrLoc);
    }
    setOrders((prev) => [order, ...prev.filter((existing) => existing.id !== order.id)]);
    setCurrentOrder(order);
    setCart([]);
    setAppliedCoupon(null);
    addToast(`Order ${order.id} has been placed.`);
    api.products().then((serverProducts) => applyHydratedProducts(serverProducts))
      .catch((error: Error) => addToast(`Order placed, but inventory refresh failed: ${error.message}`, 'warning'));
    api.me().then(({ user }) => setCurrentUser(user))
      .catch((error: Error) => addToast(`Order placed, but account refresh failed: ${error.message}`, 'warning'));
  };

  const createOrder = async (orderData: {
    address: Address;
    paymentMethod: 'UPI' | 'Card' | 'Netbanking' | 'Wallet' | 'COD';
    deliverySpeed: 'standard' | 'express';
    idempotencyKey: string;
    giftWrap?: boolean;
    whatsappOptIn?: boolean;
    couponCode?: string;
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  }): Promise<Order> => {
    const { order } = await api.createOrder({
      ...orderData,
      couponCode: orderData.couponCode ?? appliedCoupon?.code
    });
    if (orderData.whatsappOptIn === true) {
      setCurrentUser((prev) =>
        prev
          ? { ...prev, whatsappOptIn: true, whatsappOptInAt: new Date().toISOString(), whatsappOptOutAt: undefined }
          : prev
      );
    }
    registerPlacedOrder(order, orderData.address);
    return order;
  };

  const simulateOrderPayment = async (orderId: string, outcome: 'success' | 'failure'): Promise<Order | null> => {
    try {
      const { order } = await api.simulateOrderPayment(orderId, outcome);
      setOrders((prev) => prev.map((existing) => (existing.id === orderId ? order : existing)));
      setCurrentOrder((prev) => (prev?.id === orderId ? order : prev));
      if (outcome === 'failure') {
        api.products()
          .then((serverProducts) => applyHydratedProducts(serverProducts))
          .catch(() => { /* ignore background inventory refresh error */ });
        addToast(`Order #${orderId} cancelled after simulated payment failure.`, 'warning');
      } else {
        addToast(`Simulated payment confirmed for order #${orderId}.`);
      }
      return order;
    } catch (error) {
      addToast(`Could not update simulated payment: ${(error as Error).message}`, 'warning');
      return null;
    }
  };

  const updateOrderPaymentStatus = async (orderId: string, paymentStatus: Order['paymentStatus'], note?: string) => {
    try {
      const { order } = await api.updateOrderPaymentStatus(orderId, paymentStatus, note);
      setOrders((prev) => prev.map((existing) => (existing.id === orderId ? order : existing)));
      setCurrentOrder((prev) => (prev?.id === orderId ? order : prev));
      addToast(`Order #${orderId} payment marked as ${paymentStatus}`);
      return true;
    } catch (error) {
      addToast(`Could not update payment status: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const refreshOrders = async () => {
    const result = await api.orders();
    setOrders(result.orders);
  };

  const refreshOrder = async (orderId: string) => {
    const { order } = await api.order(orderId);
    setOrders((prev) => [order, ...prev.filter((existing) => existing.id !== order.id)]);
    setCurrentOrder(order);
    return order;
  };

  const trackOrder = async (orderId: string) => {
    try {
      await refreshOrder(orderId);
      setActivePage('order_tracking');
      if (typeof window !== 'undefined') {
        const normalizedPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
        if (normalizedPath !== '/order-tracking' && normalizedPath !== '/tracking') {
          window.history.pushState({}, '', '/order-tracking');
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      addToast(`Could not load order details: ${(error as Error).message}`, 'warning');
    }
  };

  const updateOrderStatus = async (orderId: string, status: OrderStatus, note?: string) => {
    try {
      const { order } = await api.updateOrderStatus(orderId, status, note);
      setOrders((prev) => prev.map((existing) => existing.id === orderId ? order : existing));
      setCurrentOrder((prev) => prev?.id === orderId ? order : prev);
      if (status === 'cancelled') {
        api.products()
          .then((serverProducts) => applyHydratedProducts(serverProducts))
          .catch(() => { /* ignore background inventory refresh error */ });
      }
      addToast(`Order #${orderId} marked as ${status.replace(/_/g, ' ').toUpperCase()}`);
      return true;
    } catch (error) {
      addToast(`Could not update order status: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const updateOrderShipment = async (orderId: string, shipment: OrderShipmentInfo) => {
    try {
      const { order } = await api.updateOrderShipment(orderId, shipment);
      setOrders((prev) => prev.map((existing) => existing.id === orderId ? order : existing));
      setCurrentOrder((prev) => prev?.id === orderId ? order : prev);
      addToast(`Shipment details saved for order #${orderId}`);
      return true;
    } catch (error) {
      addToast(`Could not update shipment details: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const refreshReturns = async () => {
    const result = await api.returns();
    setReturns(result.returns);
    setRollbackRefunds(result.rollbackRefunds || []);
  };

  const createReturnRequest = async (data: {
    orderId: string;
    reason: ReturnReason;
    description?: string;
    items: { productId: string; quantity: number }[];
  }): Promise<ReturnRequest | null> => {
    try {
      const { returnRequest } = await api.createReturn(data);
      setReturns((prev) => [returnRequest, ...prev.filter((r) => r.id !== returnRequest.id)]);
      refreshOrders().catch(() => { /* ignore background order cap refresh */ });
      addToast(`Return request #${returnRequest.id} submitted.`);
      return returnRequest;
    } catch (error) {
      addToast(`Could not submit return request: ${(error as Error).message}`, 'warning');
      throw error;
    }
  };

  const authenticateUser = async (
    mode: 'signin' | 'signup' | 'admin_signin' | 'admin_setup',
    values: { name?: string; identity: string; email?: string; phone?: string; password: string; setupToken?: string }
  ) => {
    authMutationSeqRef.current += 1;
    const guestCart = currentUser ? [] : cart;
    const result = mode === 'admin_setup'
      ? await api.adminSetup({
          name: values.name || '',
          email: values.email || values.identity,
          phone: values.phone || '',
          password: values.password,
          ...(values.setupToken ? { setupToken: values.setupToken } : {})
        })
      : mode === 'admin_signin'
        ? await api.adminLogin(values.identity, values.password)
        : mode === 'signup'
          ? await api.signup(values.name || '', values.email || '', values.phone || '', values.password)
          : await api.login(values.identity, values.password);
    if (result.user.role !== 'admin') {
      for (const item of guestCart) {
        try {
          await api.addCartItem(item.productId, item.quantity, item.selectedSize, item.selectedColor);
        } catch (error) {
          addToast(`Could not move "${item.product.name}" into your account bag: ${(error as Error).message}`, 'warning');
        }
      }
    } else if (guestCart.length > 0) {
      setCart([]);
    }
    sessionExpiryHandledRef.current = false;
    try {
      if (result.user.role === 'admin') {
        window.sessionStorage.removeItem('vyora_royal_entrance_pending');
        window.sessionStorage.removeItem('vyora_admin_intro_seen');
        window.sessionStorage.setItem('vyora_admin_intro_pending', '1');
      } else {
        window.sessionStorage.removeItem('vyora_admin_intro_pending');
        window.sessionStorage.removeItem('vyora_admin_intro_seen');
        window.sessionStorage.removeItem('vyora_royal_entrance_seen');
        window.sessionStorage.setItem('vyora_royal_entrance_pending', '1');
      }
    } catch {
      // Ignore storage failures
    }
    setCurrentUser(result.user);
    setIsAuthLoading(false);
    setIsAuthModalOpen(false);
    const targetCustomerPage =
      authReturnPage && !['admin', 'admin_login', 'login'].includes(authReturnPage)
        ? authReturnPage
        : !['admin', 'admin_login', 'login'].includes(activePageRef.current)
          ? activePageRef.current
          : 'home';
    const nextPage = result.user.role === 'admin' ? 'admin' : targetCustomerPage;
    setActivePage(nextPage);
    if (typeof window !== 'undefined') {
      let targetUrl = pageToPath(nextPage);
      if (nextPage === 'pdp' && selectedProductId) {
        targetUrl = `/product/${encodeURIComponent(selectedProductId)}`;
      } else if (nextPage === 'search') {
        const q = resolveSearchQueryFromUrl(window.location.search) || searchQuery.trim();
        targetUrl = q ? `/search?q=${encodeURIComponent(q)}` : '/search';
      } else if (nextPage === 'shop' && window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/categories') {
        targetUrl = '/categories';
      } else if (nextPage === 'order_tracking' && window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/tracking') {
        targetUrl = '/tracking';
      }
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.replaceState({}, '', targetUrl);
      }
    }
    setAuthReturnPage(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    addToast(`Welcome${result.user.name ? `, ${result.user.name}` : ''}!`);
  };

  const logout = async () => {
    authMutationSeqRef.current += 1;
    sessionExpiryHandledRef.current = false;
    try {
      await api.logout();
      addToast('Signed out successfully', 'info');
    } catch (error) {
      addToast(`Signed out locally, but the server could not invalidate the session: ${(error as Error).message}`, 'warning');
    } finally {
      try {
        window.sessionStorage.removeItem('vyora_royal_entrance_seen');
        window.sessionStorage.removeItem('vyora_royal_entrance_pending');
        window.sessionStorage.removeItem('vyora_admin_intro_seen');
        window.sessionStorage.removeItem('vyora_admin_intro_pending');
      } catch {
        // Ignore storage failures
      }
      clearClientSessionState();
      setAuthReturnPage(null);
      setActivePage('login');
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/');
      }
    }
  };

  const updateUserAddresses = async (addresses: Address[]) => {
    if (!currentUser) return false;
    try {
      const { user } = await api.updateProfile({
        name: currentUser.name,
        phone: currentUser.phone,
        addresses
      });
      setCurrentUser(user);
      const defaultAddr = addresses.find((address) => address.isDefault);
      if (defaultAddr) {
        const matched = findLocationByCityOrState(`${defaultAddr.city}, ${defaultAddr.state}`);
        if (matched) setSelectedLocationState(matched);
      }
      addToast('Address book updated');
      return true;
    } catch (error) {
      addToast(`Could not update your addresses: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const updateWhatsAppConsent = async (optIn: boolean) => {
    if (!currentUser) return false;
    try {
      const { user } = await api.updateWhatsAppConsent(optIn);
      setCurrentUser(user);
      addToast(
        optIn
          ? 'WhatsApp order updates enabled for your account.'
          : 'You have opted out of WhatsApp order updates.',
        'success'
      );
      return true;
    } catch (error) {
      addToast(`Could not update WhatsApp preference: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  // Admin Product CRUD & Storefront Sync
  const refreshProducts = async () => {
    const serverProducts = await api.products();
    if (!serverProducts.some(needsBaselineEnrichment)) {
      setProducts(serverProducts.map(normalizeProductImages));
      return;
    }
    setProducts(await enrichProductsWithLazyBaseline(serverProducts));
  };

  const addProduct = async (newProdData: Omit<Product, 'id'>) => {
    try {
      const { product } = await api.addProduct(newProdData);
      if (product.isActive !== false) {
        setProducts((prev) => [product, ...prev]);
      }
      addToast(`Product "${product.name}" added to catalog!`);
      return true;
    } catch (error) {
      addToast(`Could not add product: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const updateProduct = async (updated: Product) => {
    try {
      const { product } = await api.updateProduct(updated);
      setProducts((prev) => {
        if (product.isActive === false) {
          return prev.filter((item) => item.id !== product.id);
        }
        const exists = prev.some((item) => item.id === product.id);
        return exists
          ? prev.map((item) => item.id === product.id ? product : item)
          : [product, ...prev];
      });
      addToast(`Product "${product.name}" updated!`);
      return true;
    } catch (error) {
      addToast(`Could not update product: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await api.deleteProduct(id);
      setProducts((prev) => prev.filter((product) => product.id !== id));
      addToast('Product removed from catalog', 'warning');
      return true;
    } catch (error) {
      addToast(`Could not remove product: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const saveCategory = async (category: StoreCategory, isNew: boolean) => {
    try {
      const result = isNew
        ? await api.addCategory(category)
        : await api.updateCategory(category);
      setCategories((prev) => isNew
        ? [...prev, result.category]
        : prev.map((item) => item.id === category.id ? result.category : item));
      addToast(`Category "${result.category.label}" saved.`);
      return true;
    } catch (error) {
      addToast(`Could not save category: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const removeCategory = async (id: string) => {
    try {
      await api.deleteCategory(id);
      setCategories((prev) => prev.filter((category) => category.id !== id));
      addToast('Category removed.');
      return true;
    } catch (error) {
      addToast(`Could not remove category: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        isProductsLoading,
        categories,
        saveCategory,
        removeCategory,
        activePage,
        setActivePage,
        selectedProductId,
        setSelectedProductId,
        openProductDetail,

        cart,
        savedForLater,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        saveForLater,
        moveToCartFromSaved,
        removeSavedForLater,
        clearCart,
        cartCount,
        cartSubtotal,
        cartDiscount,
        cartTotal,
        isCartDrawerOpen,
        setIsCartDrawerOpen,

        wishlist,
        toggleWishlist,
        isInWishlist,

        searchQuery,
        setSearchQuery,
        submitSearch,
        selectedCategory,
        setSelectedCategory,
        selectedSubCategory,
        setSelectedSubCategory,
        shopPreset,
        clearShopPreset,
        openCategoryPage,
        isSearchModalOpen,
        setIsSearchModalOpen,

        recentlyViewedIds,
        addToRecentlyViewed,
        quickViewProduct,
        setQuickViewProduct,
        compareList,
        toggleCompare,
        isInCompare,
        clearCompare,

        appliedCoupon,
        coupons,
        isCouponsLoading,
        couponDiscountAmount,
        refreshCoupons,
        applyCoupon,
        removeCoupon,
        addCoupon,

        orders,
        currentOrder,
        refreshOrders,
        refreshOrder,
        authReturnPage,
        setAuthReturnPage,
        createOrder,
        registerPlacedOrder,
        simulateOrderPayment,
        updateOrderPaymentStatus,
        trackOrder,
        updateOrderStatus,
        updateOrderShipment,

        returns,
        rollbackRefunds,
        refreshReturns,
        createReturnRequest,

        currentUser,
        isAuthLoading,
        setCurrentUser,
        isAuthModalOpen,
        setIsAuthModalOpen,
        authenticateUser,
        logout,
        updateUserAddresses,
        updateWhatsAppConsent,

        selectedLocation,
        setSelectedLocation,
        selectLocationByQuery,
        checkLocationDelivery,
        locationPickerSignal,
        requestLocationPicker,

        refreshProducts,
        addProduct,
        updateProduct,
        deleteProduct,

        toasts,
        addToast,
        removeToast
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};
