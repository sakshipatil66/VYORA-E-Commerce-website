import React, { useCallback, useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import { motion, MotionConfig, AnimatePresence, useReducedMotion } from 'motion/react';
import { StoreProvider, resolvePageFromPath, resolveProductIdFromPath, resolveSearchQueryFromUrl, useStore } from './context/StoreContext';
import { AnnouncementBar } from './components/common/AnnouncementBar';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { ShoppingAssistant } from './components/common/ShoppingAssistant';
import { WhatsAppFloatButton } from './components/common/WhatsAppFloatButton';
import { ProductCarousel } from './components/common/ProductCarousel';
import { ProtectedRouteGate } from './components/auth/ProtectedRouteGate';

// Critical above-the-fold home sections
import { HeroCarousel } from './components/home/HeroCarousel';
import { CmsStorySections } from './components/home/CmsStorySections';
import { MarqueeBanner } from './components/home/MarqueeBanner';
import { CategoryStrip } from './components/home/CategoryStrip';
import { CinematicAtmosphere } from './components/common/CinematicAtmosphere';
import { CinematicSceneTransition } from './components/common/CinematicSceneTransition';
import { VYORA_VIDEO_ASSETS } from './components/common/CinematicVideoBackground';
import heroRoyalCouture from './assets/images/hero_royal_couture_1793694603599.jpg';
import heroRoyalCoutureWebp from './assets/images/hero_royal_couture_1793694603599.webp';
import heroPolkiJewels from './assets/images/hero_polki_jewels_1793694605573.jpg';
import heroPolkiJewelsWebp from './assets/images/hero_polki_jewels_1793694605573.webp';
import heroAcousticTech from './assets/images/hero_acoustic_tech_1793696284624.jpg';
import heroAcousticTechWebp from './assets/images/hero_acoustic_tech_1793696284624.webp';
import heroAyurvedaAtelier from './assets/images/hero_ayurveda_atelier_1793696297589.jpg';
import heroAyurvedaAtelierWebp from './assets/images/hero_ayurveda_atelier_1793696297589.webp';
import heroBrassLiving from './assets/images/hero_brass_living_1793694607275.jpg';
import heroBrassLivingWebp from './assets/images/hero_brass_living_1793694607275.webp';
import {
  CinematicReveal,
  CinematicDepthReveal,
  CinematicZoomReveal,
  CinematicLightTrail,
  CinematicTextReveal,
  CinematicAmbientDivider,
  CinematicScrollProgress,
  VYORA_EASE
} from './components/common/CinematicMotion';
import { CmsMetadata } from './hooks/useCmsContent';
import { isChunkLoadError, reloadPageForUpdatedAssets } from './lib/chunkError';

type RouteMotionSpec = {
  initial: { opacity: number; x?: number; y?: number; scale?: number };
  exit: { opacity: number; x?: number; y?: number; scale?: number };
  duration: number;
};

/**
 * Coherent per-route motion signature across customer-facing pages.
 * Keeps transitions crisp (0.24s–0.36s), compositor-only, and free of scroll traps or overlays.
 */
function getRouteTransition(page: string): RouteMotionSpec {
  switch (page) {
    case 'home':
    case 'about':
    case 'offers':
      return {
        initial: { opacity: 0, y: 12, scale: 0.994 },
        exit: { opacity: 0, y: -8, scale: 0.998 },
        duration: 0.36
      };
    case 'shop':
    case 'search':
    case 'wishlist':
      return {
        initial: { opacity: 0, y: 16 },
        exit: { opacity: 0, y: -10 },
        duration: 0.28
      };
    case 'pdp':
      return {
        initial: { opacity: 0, scale: 0.985, y: 8 },
        exit: { opacity: 0, scale: 0.992, y: -6 },
        duration: 0.32
      };
    case 'checkout':
    case 'my_orders':
    case 'order_tracking':
    case 'order_confirmation':
    case 'profile':
    case 'login_selection':
      return {
        initial: { opacity: 0, y: 6 },
        exit: { opacity: 0, y: -4 },
        duration: 0.24
      };
    case 'contact':
    case 'faq':
    case 'shipping':
    case 'returns':
    case 'privacy':
    case 'terms':
      return {
        initial: { opacity: 0, x: 14 },
        exit: { opacity: 0, x: -10 },
        duration: 0.28
      };
    default:
      return {
        initial: { opacity: 0, y: 10 },
        exit: { opacity: 0, y: -6 },
        duration: 0.28
      };
  }
}

const MaisonStoryShowcase = lazy(() =>
  import('./components/home/MaisonStoryShowcase').then((module) => ({ default: module.MaisonStoryShowcase }))
);

// Deferred interactive overlays, auth gates & session intros
const SearchModal = lazy(() =>
  import('./components/common/SearchModal').then((module) => ({ default: module.SearchModal }))
);
const CartDrawer = lazy(() =>
  import('./components/cart/CartDrawer').then((module) => ({ default: module.CartDrawer }))
);
const QuickViewModal = lazy(() =>
  import('./components/common/QuickViewModal').then((module) => ({ default: module.QuickViewModal }))
);
const CompareDrawer = lazy(() =>
  import('./components/common/CompareDrawer').then((module) => ({ default: module.CompareDrawer }))
);
const AuthModal = lazy(() =>
  import('./components/auth/AuthModal').then((module) => ({ default: module.AuthModal }))
);
const AdminLoginPage = lazy(() =>
  import('./components/auth/AdminLoginPage').then((module) => ({ default: module.AdminLoginPage }))
);
const LoginSelectionPage = lazy(() =>
  import('./components/auth/LoginSelectionPage').then((module) => ({ default: module.LoginSelectionPage }))
);
const RoyalEntranceOverlay = lazy(() =>
  import('./components/immersive/RoyalEntranceOverlay').then((module) => ({ default: module.RoyalEntranceOverlay }))
);
const VyoraLogoIntro = lazy(() =>
  import('./components/immersive/VyoraLogoIntro').then((module) => ({ default: module.VyoraLogoIntro }))
);

// Deferred below-the-fold homepage sections
const FeaturedCollections = lazy(() =>
  import('./components/home/FeaturedCollections').then((module) => ({ default: module.FeaturedCollections }))
);
const FlashSaleSection = lazy(() =>
  import('./components/home/FlashSaleSection').then((module) => ({ default: module.FlashSaleSection }))
);
const EditorialSection = lazy(() =>
  import('./components/home/EditorialSection').then((module) => ({ default: module.EditorialSection }))
);
const CustomerReviews = lazy(() =>
  import('./components/home/CustomerReviews').then((module) => ({ default: module.CustomerReviews }))
);
const NewsletterSection = lazy(() =>
  import('./components/home/NewsletterSection').then((module) => ({ default: module.NewsletterSection }))
);
const DiscoveryMosaicSection = lazy(() =>
  import('./components/home/DiscoveryMosaicSection').then((module) => ({ default: module.DiscoveryMosaicSection }))
);
const CatalogExplorerGrid = lazy(() =>
  import('./components/home/CatalogExplorerGrid').then((module) => ({ default: module.CatalogExplorerGrid }))
);
const AtelierPromiseSection = lazy(() =>
  import('./components/home/AtelierPromiseSection').then((module) => ({ default: module.AtelierPromiseSection }))
);
const CollectionFanCarousel = lazy(() =>
  import('./components/home/CollectionFanCarousel').then((module) => ({ default: module.CollectionFanCarousel }))
);
const HorizontalEditorialShowcase = lazy(() =>
  import('./components/home/HorizontalEditorialShowcase').then((module) => ({ default: module.HorizontalEditorialShowcase }))
);
const CinematicInterludeBanner = lazy(() =>
  import('./components/home/CinematicInterludeBanner').then((module) => ({ default: module.CinematicInterludeBanner }))
);
const CinematicCategoryStories = lazy(() =>
  import('./components/home/CinematicCategoryStories').then((module) => ({ default: module.CinematicCategoryStories }))
);
const DenseProductGridSection = lazy(() =>
  import('./components/home/MarketplaceDiscoverySections').then((module) => ({ default: module.DenseProductGridSection }))
);
const PriceTierDiscoverySection = lazy(() =>
  import('./components/home/PriceTierDiscoverySection').then((module) => ({ default: module.PriceTierDiscoverySection }))
);

const SectionSuspenseFallback: React.FC<{ minHeight?: string }> = ({ minHeight = 'min-h-[180px]' }) => (
  <div aria-hidden="true" className={`w-full ${minHeight}`} />
);

class SectionErrorBoundary extends React.Component<
  { label: string; minHeight?: string; children: React.ReactNode },
  { hasError: boolean; isChunkError: boolean; retryKey: number }
> {
  state = { hasError: false, isChunkError: false, retryKey: 0 };

  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, isChunkError: isChunkLoadError(error) };
  }

  componentDidCatch(error: unknown) {
    console.error(`VYORA section render error (${this.props.label}):`, error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className={`mx-auto flex w-full max-w-7xl flex-col items-center justify-center gap-3 px-4 py-10 text-center ${this.props.minHeight || 'min-h-[200px]'}`}
        >
          <p className="text-xs font-medium text-neutral-600">
            {this.state.isChunkError
              ? `A newer version of VYORA is available, or ${this.props.label} could not be downloaded.`
              : `Unable to load ${this.props.label}.`}
          </p>
          {this.state.isChunkError ? (
            <button
              type="button"
              onClick={reloadPageForUpdatedAssets}
              className="rounded-full bg-[#5B112B] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#430C1F] cursor-pointer"
            >
              Reload page
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                this.setState((prev) => ({
                  hasError: false,
                  isChunkError: false,
                  retryKey: prev.retryKey + 1
                }))
              }
              className="rounded-full border border-[#D8C7B8] bg-white px-4 py-1.5 text-xs font-semibold text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
            >
              Retry section
            </button>
          )}
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

const LazySectionSlot: React.FC<{
  label: string;
  minHeight?: string;
  children: React.ReactNode;
}> = ({ label, minHeight = 'min-h-[180px]', children }) => (
  <SectionErrorBoundary label={label} minHeight={minHeight}>
    <Suspense fallback={<SectionSuspenseFallback minHeight={minHeight} />}>
      {children}
    </Suspense>
  </SectionErrorBoundary>
);

class OverlayErrorBoundary extends React.Component<
  {
    label: string;
    resetKey?: string | number | boolean;
    onDismiss?: () => void;
    silent?: boolean;
    children: React.ReactNode;
  },
  { hasError: boolean; isChunkError: boolean; dismissed: boolean; retryKey: number }
> {
  state = { hasError: false, isChunkError: false, dismissed: false, retryKey: 0 };

  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, isChunkError: isChunkLoadError(error) };
  }

  componentDidUpdate(prevProps: { resetKey?: string | number | boolean }) {
    if (
      !this.state.isChunkError &&
      (this.state.hasError || this.state.dismissed) &&
      prevProps.resetKey !== this.props.resetKey &&
      Boolean(this.props.resetKey)
    ) {
      this.setState({ hasError: false, dismissed: false });
    }
  }

  componentDidCatch(error: unknown) {
    console.error(`VYORA overlay render error (${this.props.label}):`, error);
    if (this.props.silent && this.props.onDismiss) {
      this.props.onDismiss();
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.props.silent || this.state.dismissed) {
        return null;
      }
      return (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-[90] flex max-w-xs items-center gap-3 rounded-xl border border-[#D4AF37]/45 bg-[#2A060F] px-4 py-3 text-xs text-white shadow-2xl"
        >
          <span className="flex-1 leading-snug">
            {this.state.isChunkError
              ? `${this.props.label} could not be downloaded. Reload to update.`
              : `${this.props.label} could not load.`}
          </span>
          {this.state.isChunkError ? (
            <button
              type="button"
              onClick={reloadPageForUpdatedAssets}
              className="rounded-full bg-[#D4AF37] px-2.5 py-1 text-[11px] font-semibold text-[#1E040A] cursor-pointer shrink-0"
            >
              Reload page
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                this.setState((prev) => ({
                  hasError: false,
                  isChunkError: false,
                  dismissed: false,
                  retryKey: prev.retryKey + 1
                }))
              }
              className="rounded-full bg-[#D4AF37] px-2.5 py-1 text-[11px] font-semibold text-[#1E040A] cursor-pointer shrink-0"
            >
              Retry
            </button>
          )}
          {this.props.onDismiss && (
            <button
              type="button"
              aria-label={`Dismiss ${this.props.label} error`}
              onClick={() => {
                this.setState({ dismissed: true });
                this.props.onDismiss?.();
              }}
              className="text-rose-200 hover:text-white p-0.5 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

const AuthScreenFallback: React.FC = () => (
  <div className="min-h-screen bg-[#FAF7F5] text-neutral-900 flex flex-col items-center justify-center gap-3 text-center px-4">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#7A1438] border-t-transparent" />
    <p className="text-sm text-neutral-500">Loading VYORA…</p>
  </div>
);

// Pages
















import { Sparkles, X, Gift, Tag, MapPin, Truck, ArrowRight, Eye, Layers } from 'lucide-react';
import { CategoryId, Product, StoreCategory } from './types';
import { resolveCategoryMeta, getCuratedShowcaseTier } from './data/categories';
import { formatEstimatedDate, formatLocationLabel } from './data/locations';
import { rankCatalogRecommendations } from './lib/catalogIntelligence';

const ShopPage = lazy(() => import('./components/shop/ShopPage').then((module) => ({ default: module.ShopPage })));
const SearchResultsPage = lazy(() => import('./components/shop/SearchResultsPage').then((module) => ({ default: module.SearchResultsPage })));
const ProductDetailPage = lazy(() => import('./components/pdp/ProductDetailPage').then((module) => ({ default: module.ProductDetailPage })));
const CheckoutPage = lazy(() => import('./components/checkout/CheckoutPage').then((module) => ({ default: module.CheckoutPage })));
const OrderConfirmationPage = lazy(() => import('./components/orders/OrderConfirmationPage').then((module) => ({ default: module.OrderConfirmationPage })));
const OrderTrackingPage = lazy(() => import('./components/orders/OrderTrackingPage').then((module) => ({ default: module.OrderTrackingPage })));
const MyOrdersPage = lazy(() => import('./components/orders/MyOrdersPage').then((module) => ({ default: module.MyOrdersPage })));
const WishlistPage = lazy(() => import('./components/shop/WishlistPage').then((module) => ({ default: module.WishlistPage })));
const UserProfilePage = lazy(() => import('./components/account/UserProfilePage').then((module) => ({ default: module.UserProfilePage })));
const AdminDashboard = lazy(() => import('./components/admin/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));
const OffersPage = lazy(() => import('./components/info/OffersPage').then((module) => ({ default: module.OffersPage })));
const AboutPage = lazy(() => import('./components/info/AboutPage').then((module) => ({ default: module.AboutPage })));
const ContactPage = lazy(() => import('./components/info/ContactPage').then((module) => ({ default: module.ContactPage })));
const FAQPage = lazy(() => import('./components/info/FAQPage').then((module) => ({ default: module.FAQPage })));
const PolicyPage = lazy(() => import('./components/info/PolicyPage').then((module) => ({ default: module.PolicyPage })));

interface PageErrorBoundaryProps {
  resetKey: string;
  onReturnHome: () => void;
  children: React.ReactNode;
}

interface PageErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
  message: string;
  retryKey: number;
}

class PageErrorBoundary extends React.Component<PageErrorBoundaryProps, PageErrorBoundaryState> {
  state: PageErrorBoundaryState = { hasError: false, isChunkError: false, message: '', retryKey: 0 };

  static getDerivedStateFromError(error: unknown): Partial<PageErrorBoundaryState> {
    const chunkError = isChunkLoadError(error);
    return {
      hasError: true,
      isChunkError: chunkError,
      message: chunkError
        ? 'A newer version of VYORA is available, or this view could not be downloaded. Reload the page to continue.'
        : error instanceof Error && error.message
          ? error.message
          : 'An unexpected rendering error occurred.'
    };
  }

  componentDidUpdate(prevProps: PageErrorBoundaryProps) {
    if (
      this.state.hasError &&
      !this.state.isChunkError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState((prev) => ({
        hasError: false,
        isChunkError: false,
        message: '',
        retryKey: prev.retryKey + 1
      }));
    }
  }

  componentDidCatch(error: Error) {
    console.error('VYORA page render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
          <h1 className="font-serif text-2xl font-bold text-[#4A0E17]">
            {this.state.isChunkError ? 'Update required to open this view' : 'Unable to display this view'}
          </h1>
          <p className="text-sm text-neutral-600">{this.state.message}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {this.state.isChunkError ? (
              <button
                type="button"
                onClick={reloadPageForUpdatedAssets}
                className="rounded-full bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#430C1F] cursor-pointer"
              >
                Reload page
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  this.setState((prev) => ({
                    hasError: false,
                    isChunkError: false,
                    message: '',
                    retryKey: prev.retryKey + 1
                  }))
                }
                className="rounded-full bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#430C1F] cursor-pointer"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (this.state.isChunkError) {
                  if (typeof window !== 'undefined') {
                    window.location.assign('/');
                  }
                  return;
                }
                this.setState((prev) => ({
                  hasError: false,
                  isChunkError: false,
                  message: '',
                  retryKey: prev.retryKey + 1
                }));
                this.props.onReturnHome();
              }}
              className="rounded-full border border-[#D8C7B8] bg-white px-5 py-2.5 text-xs font-semibold text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
            >
              Return to storefront
            </button>
          </div>
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

type TrendingTabId = 'all' | 'fashion' | 'jewellery' | 'beauty' | 'electronics' | 'lifestyle';

const TRENDING_TABS: { id: TrendingTabId; label: string; targetCat: CategoryId }[] = [
  { id: 'all', label: 'All Signature Picks', targetCat: 'all' },
  { id: 'fashion', label: 'Couture & Sarees', targetCat: 'fashion' },
  { id: 'jewellery', label: 'Fine Jewellery', targetCat: 'jewellery' },
  { id: 'beauty', label: 'Ayurveda & Parfum', targetCat: 'beauty' },
  { id: 'electronics', label: 'Audio & Wearables', targetCat: 'electronics' },
  { id: 'lifestyle', label: 'Home, Footwear & Bags', targetCat: 'home' }
];

const SECONDARY_MARQUEE_ITEMS = [
  'Silk Mark India Certified',
  'BIS 925 Hallmarked Silver',
  'Ayush GMP Botanicals',
  'Bluetooth 5.3 Teak Acoustics',
  'Jodhpur Hand-Sewn Leather',
  'Pune, Maharashtra, India Priority Dispatch',
  '7-Day Doorstep Reverse Pickup'
];

type CategoryCarouselTab = 'all' | 'bestsellers' | 'new';

const CategoryProductSlidesBlock: React.FC<{
  categoryId: CategoryId;
  products: Product[];
  categories: StoreCategory[];
  index: number;
  onViewAll: (catId: CategoryId) => void;
}> = ({ categoryId, products, categories, index, onViewAll }) => {
  const [subTab, setSubTab] = useState<CategoryCarouselTab>('all');
  const meta = resolveCategoryMeta(categoryId, categories);

  // Strictly scoped to this single category — never mixes unrelated products!
  const categoryItems = useMemo(
    () => products.filter((p) => p.category === categoryId),
    [products, categoryId]
  );

  const displayedCategoryItems = useMemo(() => {
    if (subTab === 'bestsellers') {
      return [...categoryItems].sort(
        (a, b) =>
          (b.isBestseller ? 1 : 0) - (a.isBestseller ? 1 : 0) ||
          b.reviewCount - a.reviewCount ||
          b.rating - a.rating
      );
    }
    if (subTab === 'new') {
      return [...categoryItems].sort(
        (a, b) =>
          (b.isNewArrival ? 1 : 0) - (a.isNewArrival ? 1 : 0) ||
          (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
          b.id.localeCompare(a.id)
      );
    }
    return categoryItems;
  }, [categoryItems, subTab]);

  if (categoryItems.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.45, ease: VYORA_EASE }}
    >
      <ProductCarousel
        eyebrow={`${String(index + 1).padStart(2, '0')} · ${meta.eyebrow}`}
        title={meta.label}
        subtitle={meta.description}
        products={displayedCategoryItems}
        onViewAll={() => onViewAll(categoryId)}
        viewAllLabel={`View All ${meta.shortLabel} (${categoryItems.length})`}
        bgVariant={index % 2 === 0 ? 'card' : 'ivory'}
        compactHeader
        stackedHeader
        headerRightExtra={
          <div className="flex items-center gap-1 bg-[#EFE6DD] p-1 rounded-full">
            {(
              [
                { id: 'all', label: `All (${categoryItems.length})` },
                { id: 'bestsellers', label: 'Best Sellers' },
                { id: 'new', label: 'New & Featured' }
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`relative py-1 px-2.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                  subTab === t.id
                    ? 'text-[#4A0E17]'
                    : 'text-[#5C493E] hover:text-[#2D0A11]'
                }`}
              >
                {subTab === t.id && (
                  <motion.span
                    layoutId={`vyora-cat-subtab-${categoryId}`}
                    transition={{ duration: 0.28, ease: VYORA_EASE }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-white shadow-2xs"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            ))}
          </div>
        }
      />
    </motion.div>
  );
};

const HomePageContent: React.FC<{ onReplayEntrance?: () => void; entranceActive?: boolean }> = ({
  onReplayEntrance,
  entranceActive = false
}) => {
  const {
    products,
    categories,
    cart,
    coupons,
    setActivePage,
    openCategoryPage,
    openProductDetail,
    recentlyViewedIds,
    wishlist,
    orders,
    currentUser,
    applyCoupon,
    addToast,
    selectedLocation,
    requestLocationPicker
  } = useStore();
  const [activeTab, setActiveTab] = useState<TrendingTabId>('all');
  const [activePavilionId, setActivePavilionId] = useState<CategoryId>('fashion');
  const [expandAllPavilions, setExpandAllPavilions] = useState<boolean>(false);
  const [promoBannerFeedback, setPromoBannerFeedback] = useState<{
    message: string;
    tone: 'info' | 'warning';
  } | null>(null);

  useEffect(() => {
    setPromoBannerFeedback(null);
  }, [cart.length]);

  const activeCatalog = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products]
  );

  // Disjoint cross-section priority allocator with Featured Products reservation
  // so Trending, Best Sellers and New Arrivals do not starve the Featured rail.
  const curatedSlices = useMemo(() => {
    const railLimit = activeCatalog.length <= 40 ? 10 : 15;
    const usedIds = new Set<string>();
    const claim = (candidates: Product[], limit: number, deferIds?: Set<string>) => {
      const picked: Product[] = [];
      const seenLocal = new Set<string>();
      const addCandidate = (p: Product) => {
        if (picked.length >= limit || usedIds.has(p.id) || seenLocal.has(p.id)) return;
        picked.push(p);
        seenLocal.add(p.id);
      };
      for (const p of candidates) {
        if (deferIds && deferIds.has(p.id)) continue;
        addCandidate(p);
      }
      if (picked.length < limit && deferIds) {
        for (const p of candidates) addCandidate(p);
      }
      picked.forEach((p) => usedIds.add(p.id));
      return picked;
    };

    const featuredCandidates = [...activeCatalog]
      .filter((p) => p.featured)
      .sort(
        (a, b) =>
          getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category) ||
          b.rating - a.rating ||
          b.reviewCount - a.reviewCount
      );
    const minFeaturedReserve = Math.min(
      featuredCandidates.length,
      activeCatalog.length <= 40 ? 6 : 10
    );
    const reservedFeaturedIds = new Set(
      featuredCandidates.slice(0, minFeaturedReserve).map((p) => p.id)
    );

    const trendingCandidates = [...activeCatalog]
      .filter((p) => p.isTrending)
      .sort(
        (a, b) =>
          getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category) ||
          b.reviewCount - a.reviewCount
      );
    const trendingAll = claim(
      trendingCandidates.length >= 6 ? trendingCandidates : activeCatalog,
      railLimit,
      reservedFeaturedIds
    );

    const bestSellerCandidates = [...activeCatalog]
      .filter((p) => p.isBestseller)
      .sort(
        (a, b) =>
          getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category) ||
          b.reviewCount - a.reviewCount ||
          b.rating - a.rating
      );
    const bestSellers = claim(bestSellerCandidates, railLimit, reservedFeaturedIds);

    const newArrivalCandidates = [...activeCatalog]
      .filter((p) => p.isNewArrival)
      .sort(
        (a, b) =>
          getCuratedShowcaseTier(a.category) - getCuratedShowcaseTier(b.category) ||
          b.reviewCount - a.reviewCount ||
          b.rating - a.rating
      );
    const newArrivals = claim(newArrivalCandidates, railLimit, reservedFeaturedIds);

    const featured = claim(featuredCandidates, railLimit);
    if (featured.length < minFeaturedReserve) {
      const seen = new Set(featured.map((p) => p.id));
      for (const p of featuredCandidates) {
        if (featured.length >= minFeaturedReserve) break;
        if (!seen.has(p.id)) {
          featured.push(p);
          seen.add(p.id);
        }
      }
    }

    return { trendingAll, bestSellers, newArrivals, featured };
  }, [activeCatalog]);

  // 1. Trending Products (strictly active, filtered by department tab)
  const trendingShowcase = useMemo(() => {
    if (activeTab === 'all') {
      return curatedSlices.trendingAll;
    }
    if (activeTab === 'lifestyle') {
      return activeCatalog.filter((p) =>
        ['home', 'footwear', 'bags', 'gifting', 'fitness'].includes(p.category)
      );
    }
    return activeCatalog.filter((p) => p.category === activeTab);
  }, [activeCatalog, activeTab, curatedSlices.trendingAll]);

  // 2. Featured Picks / Acclaimed (bestseller-tagged active catalog records — no sales count field exists)
  const bestSellersShowcase = curatedSlices.bestSellers;

  // 3. New Arrivals (new-arrival-tagged active catalog records — no createdAt field exists)
  const newArrivalsShowcase = curatedSlices.newArrivals;

  // 4. Featured Products
  const featuredProductsShowcase = curatedSlices.featured;

  // Price-filtered discovery edits (strictly genuine catalog discountPrice values)
  const under999Products = useMemo(
    () =>
      activeCatalog
        .filter((p) => p.discountPrice <= 999)
        .sort((a, b) => a.discountPrice - b.discountPrice),
    [activeCatalog]
  );

  const under1999Products = useMemo(
    () =>
      activeCatalog
        .filter((p) => p.discountPrice <= 1999)
        .sort((a, b) => a.discountPrice - b.discountPrice),
    [activeCatalog]
  );

  const valueShoppingIsExpanded = under999Products.length < 4 && under1999Products.length > 0;
  const valueShoppingProducts = valueShoppingIsExpanded ? under1999Products : under999Products;
  const valueShoppingTitle = valueShoppingIsExpanded
    ? 'Value Shopping — Under ₹1,999'
    : 'Value Shopping — Under ₹999';

  const premiumPicksProducts = useMemo(
    () =>
      activeCatalog
        .filter((p) => p.discountPrice >= 7500)
        .sort((a, b) => b.discountPrice - a.discountPrice),
    [activeCatalog]
  );

  // Strictly category-scoped marketplace department collections
  const departmentPools = useMemo(
    () => ({
      fashion: activeCatalog.filter((p) => p.category === 'fashion'),
      jewellery: activeCatalog.filter((p) => p.category === 'jewellery'),
      beauty: activeCatalog.filter((p) => p.category === 'beauty'),
      bagsAndFootwear: activeCatalog.filter(
        (p) => p.category === 'bags' || p.category === 'footwear'
      ),
      bagsOnly: activeCatalog.filter((p) => p.category === 'bags'),
      electronics: activeCatalog.filter((p) => p.category === 'electronics'),
      home: activeCatalog.filter((p) => p.category === 'home'),
      toysAndStationery: activeCatalog.filter(
        (p) => p.category === 'toys' || p.category === 'stationery'
      ),
      fitnessAndEssentials: activeCatalog.filter(
        (p) => p.category === 'fitness' || p.category === 'essentials'
      ),
      gifting: activeCatalog.filter((p) => p.category === 'gifting')
    }),
    [activeCatalog]
  );

  // 5. Recommended Products (Multi-slide carousel across diverse categories)
  const recommendations = useMemo(
    () =>
      rankCatalogRecommendations(activeCatalog, {
        recentlyViewedIds,
        wishlistIds: wishlist,
        orders: currentUser ? orders : []
      }),
    [activeCatalog, recentlyViewedIds, wishlist, orders, currentUser]
  );
  const recommendedProductsShowcase = recommendations.products;

  const recentProducts = activeCatalog
    .filter((p) => recentlyViewedIds.includes(p.id))
    .slice(0, 10);
  const resolvedPavilionCategory =
    categories.find((cat) => cat.id === activePavilionId) || categories[0];
  const activePavilionIndex = resolvedPavilionCategory
    ? Math.max(0, categories.findIndex((cat) => cat.id === resolvedPavilionCategory.id))
    : 0;

  const navigateToCategory = (
    cat: CategoryId,
    preset?: Parameters<typeof openCategoryPage>[2]
  ) => {
    openCategoryPage(cat, null, preset);
  };

  const currentTabConfig = TRENDING_TABS.find((t) => t.id === activeTab) || TRENDING_TABS[0];
  const locationLabel = formatLocationLabel(selectedLocation);
  const estDate = formatEstimatedDate(selectedLocation.expressDays);

  const handleApplyRoyal1000 = async () => {
    const royalCoupon = coupons.find((c) => c.code.toUpperCase() === 'ROYAL1000');
    const minOrderValue = royalCoupon?.minOrderValue ?? 7500;

    if (currentUser?.role === 'admin') {
      const msg = 'Signed in as administrator — switch to a customer account to apply coupons.';
      setPromoBannerFeedback({ message: msg, tone: 'warning' });
      addToast(msg, 'warning');
      return;
    }

    if (cart.length === 0) {
      const msg = `Your shopping bag is empty. Add items worth at least ₹${minOrderValue.toLocaleString('en-IN')} to apply ROYAL1000.`;
      setPromoBannerFeedback({ message: msg, tone: 'info' });
      addToast(msg, 'info');
      return;
    }

    const allowedCategories = royalCoupon?.applicableCategories || [];
    const eligibleLines = allowedCategories.length > 0
      ? cart.filter((item) => allowedCategories.includes(item.product.category))
      : cart;

    if (allowedCategories.length > 0 && eligibleLines.length === 0) {
      const categoryLabels = allowedCategories
        .map((catId) => resolveCategoryMeta(catId, categories).shortLabel)
        .join(', ');
      const msg = `ROYAL1000 applies only to ${categoryLabels}. Add eligible items worth at least ₹${minOrderValue.toLocaleString('en-IN')} to qualify.`;
      setPromoBannerFeedback({ message: msg, tone: 'warning' });
      addToast(msg, 'warning');
      return;
    }

    const eligibleSubtotal = eligibleLines.reduce(
      (sum, item) => sum + item.product.discountPrice * item.quantity,
      0
    );

    if (eligibleSubtotal < minOrderValue) {
      const shortfall = Math.max(0, minOrderValue - eligibleSubtotal);
      const msg = `ROYAL1000 requires a minimum order of ₹${minOrderValue.toLocaleString('en-IN')}. Add ₹${shortfall.toLocaleString('en-IN')} more to qualify.`;
      setPromoBannerFeedback({ message: msg, tone: 'warning' });
      addToast(msg, 'warning');
      return;
    }

    const result = await applyCoupon('ROYAL1000');
    if (result.success) {
      setPromoBannerFeedback(null);
      navigateToCategory('all');
    } else {
      setPromoBannerFeedback({ message: result.message, tone: 'warning' });
    }
  };

  return (
    <div>
      {/* 1. Multi-Category Luxury Campaign Hero */}
      <HeroCarousel externalPaused={entranceActive} />

      {/* CMS-managed editorial and campaign stories */}
      <CmsStorySections />

      {/* 2. Scrolling Luxury Craftsmanship Marquee */}
      <MarqueeBanner variant="dark" />

      {/* 3. Image-Based Twelve Pavilions Category Showcase */}
      <CategoryStrip />

      {/* 4. Priority Dispatch & Location Assurance Strip (Architectural Hairline Band) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-3.5">
        <CinematicReveal variant="fade-up" duration={0.48}>
          <div className="relative overflow-hidden border-y border-[#E2D3C5] py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <CinematicLightTrail className="absolute inset-x-0 top-0" delay={0.14} />
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#4A0E17] text-[#D4AF37] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                <span className="font-semibold uppercase tracking-wider text-[10px] text-[#7A1438]">
                  Active Shopping & Delivery Location
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                  <Truck className="w-3.5 h-3.5" />
                  Priority Dispatch by {estDate}
                </span>
              </div>
              <p className="font-serif text-base sm:text-lg font-bold text-neutral-900 mt-0.5">
                {locationLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={requestLocationPicker}
              className="vyora-btn-press py-2 px-4 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white typo-btn-sm cursor-pointer"
            >
              Change Location
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('all')}
              className="vyora-btn-press inline-flex items-center gap-1.5 py-2 px-4 rounded-full bg-white hover:bg-[#F3ECE7] text-[#380811] border border-[#D8C7B8] typo-btn-sm cursor-pointer"
            >
              <span>Shop All {activeCatalog.length} Creations</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#7A1438]" />
            </button>
          </div>
          </div>
        </CinematicReveal>
      </section>

      {/* 5. Multi-Slide Carousel 1: Trending Now (Dense 2→3→5) */}
      <section
        id="trending-products-section"
        className="relative overflow-hidden scroll-mt-32 vyora-bg-cream border-y border-[#E6D6C4] py-6 sm:py-8"
      >
        <CinematicAtmosphere preset="trending" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0.75, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0.75, y: -4 }}
            transition={{ duration: 0.2, ease: VYORA_EASE }}
          >
            <ProductCarousel
              eyebrow="Patron Favorites · Trending Across India"
              title="Trending Now"
              stackedHeader
              density="dense"
              subtitle="Slide across trending creations from our active catalogue — hover any card to view its alternate angle."
              products={trendingShowcase}
              onViewAll={() => navigateToCategory(currentTabConfig.targetCat, { sortBy: 'popular', collectionFilter: 'trending' })}
              viewAllLabel={
                activeTab === 'all' ? 'View All Trending' : `View All ${currentTabConfig.label}`
              }
              headerRightExtra={
                <div
                  role="tablist"
                  aria-label="Filter trending creations by department"
                  className="flex w-full flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:overflow-visible sm:pb-0"
                >
                  {TRENDING_TABS.map((tab) => {
                    const isSelected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative vyora-btn-press py-1.5 px-3 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          isSelected
                            ? 'text-[#FAF7F5] shadow-2xs'
                            : 'bg-white/90 text-[#4A3E39] border border-[#E5D7C9] hover:bg-[#EFE4D8]'
                        }`}
                      >
                        {isSelected && (
                          <motion.span
                            layoutId="vyora-trending-tab-pill"
                            transition={{ duration: 0.3, ease: VYORA_EASE }}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full bg-[#4A0E17]"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              }
            />
          </motion.div>
        </AnimatePresence>
        </div>
      </section>

      {/* 6. Featured Picks (curated bestseller-tagged items — no live unit-sales column in catalogue) */}
      {bestSellersShowcase.length > 0 && (
        <section
          id="best-sellers-section"
          className="relative overflow-hidden scroll-mt-32 vyora-bg-silk border-y border-[#E6D6C4] py-6 sm:py-8"
        >
          <CinematicAtmosphere
            preset="grid-minimal"
            variant="champagne"
            intensity="subtle"
            interactive={true}
          />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <CinematicDepthReveal tiltAxis="x">
              <ProductCarousel
                eyebrow="Featured Picks · Acclaimed Catalogue Editions"
                title="Best Sellers & Featured Picks"
                subtitle="Distinct top-reviewed selections tagged as patron favorites across fashion, jewellery, beauty, electronics, and living."
                products={bestSellersShowcase}
                onViewAll={() => navigateToCategory('all', { sortBy: 'popular', collectionFilter: 'bestsellers' })}
                viewAllLabel="View All Featured Picks"
                bgVariant="card"
                density="dense"
              />
            </CinematicDepthReveal>
          </div>
        </section>
      )}

      {/* 6a. Film Interlude 1: Discover Your Style (Split / Burgundy) */}
      <LazySectionSlot label="Style Atelier interlude" minHeight="min-h-[220px]">
        <CinematicInterludeBanner
          eyebrow="Act I · Style Atelier"
          title="Discover Your Style"
          description="Handloom Katan sarees, raw-silk sherwanis, and festive silhouettes traced straight to master weaving clusters across India."
          ctaLabel="Explore Fashion & Couture"
          onCta={() => navigateToCategory('fashion')}
          image={heroRoyalCouture}
          webp={heroRoyalCoutureWebp}
          videoSrc={VYORA_VIDEO_ASSETS.royalCouture.desktop}
          mobileVideoSrc={VYORA_VIDEO_ASSETS.royalCouture.mobile}
          videoPoster={heroRoyalCoutureWebp}
          videoObjectPositionClass="object-[76%_24%] md:object-[78%_28%]"
          exclusiveGroup="editorial-flow"
          imageAlt="VYORA Indian couture editorial portrait"
          variant="burgundy"
          layout="split"
          products={departmentPools.fashion}
          onProductClick={openProductDetail}
        />
      </LazySectionSlot>

      {/* 6b. Curated Occasion & Mood Visual Lookbook Mosaic */}
      <LazySectionSlot label="curated lookbook mosaic" minHeight="min-h-[220px]">
        <DiscoveryMosaicSection />
      </LazySectionSlot>

      {/* 7. Asymmetric Multi-Category Featured Collections Lookbook */}
      <LazySectionSlot label="featured collections" minHeight="min-h-[220px]">
        <FeaturedCollections />
      </LazySectionSlot>

      {/* 7a. 11 Distinct Cinematic Department Stories */}
      <LazySectionSlot label="department stories" minHeight="min-h-[220px]">
        <CinematicCategoryStories />
      </LazySectionSlot>

      {/* 7b. Interactive 3D Fanned Collection Deck (Real Catalogue Imagery) */}
      <LazySectionSlot label="collection fan carousel" minHeight="min-h-[220px]">
        <CollectionFanCarousel />
      </LazySectionSlot>

      {/* 7b. Value Shopping — Under ₹999 (dynamically widens to Under ₹1,999 when < 4 eligible items) */}
      {valueShoppingProducts.length > 0 && (
        <LazySectionSlot label="Value Shopping section" minHeight="min-h-[220px]">
          <DenseProductGridSection
            id="under-999-section"
            eyebrow="Value Shopping · Real Catalogue Prices"
            title={valueShoppingTitle}
            subtitle={`Genuine finds priced between ₹${Math.min(...valueShoppingProducts.map((p) => p.discountPrice)).toLocaleString('en-IN')} and ₹${Math.max(...valueShoppingProducts.map((p) => p.discountPrice)).toLocaleString('en-IN')} across Ayurveda, stationery, artisanal toys, and gourmet essentials.`}
            products={valueShoppingProducts}
            surface="cream"
            initialCount={10}
            loadStep={10}
            viewAllLabel="Shop Under ₹2,000"
            onViewAll={() => navigateToCategory('all', { priceRange: 'under2k', sortBy: 'price-asc' })}
          />
        </LazySectionSlot>
      )}

      {/* 7c. Shop by Value & Price Edit (4 real catalogue price tiers) */}
      <LazySectionSlot label="price tier discovery section" minHeight="min-h-[260px]">
        <PriceTierDiscoverySection />
      </LazySectionSlot>

      {/* 7d. Film Interlude 2: The Everyday Edit (Editorial / Ivory) */}
      <LazySectionSlot label="The Everyday Edit interlude" minHeight="min-h-[200px]">
        <CinematicInterludeBanner
          eyebrow="Act II · Effortless Daily Craft"
          title="The Everyday Edit"
          description="Breathable weaves, practical leather carry, and small-batch pantry staples elevated for daily Indian living."
          ctaLabel="Explore Everyday Finds"
          onCta={() => navigateToCategory('essentials')}
          image={departmentPools.fitnessAndEssentials[0]?.primaryImage || heroBrassLiving}
          imageAlt="Everyday curated essentials and artisanal staples"
          variant="ivory"
          layout="editorial"
          products={departmentPools.fitnessAndEssentials}
          onProductClick={openProductDetail}
        />
      </LazySectionSlot>

      {/* 7e. Film Interlude 3: Little Luxuries (Spotlight / Plum) */}
      <LazySectionSlot label="Little Luxuries interlude" minHeight="min-h-[200px]">
        <CinematicInterludeBanner
          eyebrow="Act III · Apothecary & Rituals"
          title="Little Luxuries"
          description="Cold-pressed saffron elixirs, copper-distilled rose mists, and small-batch scents crafted to turn daily rituals luminous."
          ctaLabel="Shop Beauty & Perfumery"
          onCta={() => navigateToCategory('beauty')}
          image={heroAyurvedaAtelier}
          webp={heroAyurvedaAtelierWebp}
          imageAlt="VYORA Ayurvedic elixirs and fragrance apothecary"
          variant="plum"
          layout="spotlight"
          reverse
          products={departmentPools.beauty}
          onProductClick={openProductDetail}
        />
      </LazySectionSlot>

      {/* 8. Multi-Slide Carousel 3: Featured Products (Dense — hidden if disjoint pool is empty) */}
      {featuredProductsShowcase.length > 0 && (
        <section
          id="featured-products-section"
          className="relative overflow-hidden scroll-mt-32 vyora-bg-rose border-y border-[#E6D2D4] py-6 sm:py-8"
        >
          <CinematicAtmosphere preset="beauty" />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <CinematicZoomReveal direction="out">
              <ProductCarousel
                eyebrow="Curator’s Spotlight · Signature Editions"
                title="Featured Products"
                subtitle="Handpicked flagship creations showcasing authentic craftsmanship across every department."
                products={featuredProductsShowcase}
                onViewAll={() => navigateToCategory('all', { sortBy: 'featured', collectionFilter: 'featured' })}
                viewAllLabel="View All Featured"
                bgVariant="card"
                density="dense"
              />
            </CinematicZoomReveal>
          </div>
        </section>
      )}

      {/* 9. Curator's Seasonal Vault (Flash Deals — Dense 2→5 Grid) */}
      <LazySectionSlot label="seasonal flash deals" minHeight="min-h-[220px]">
        <FlashSaleSection />
      </LazySectionSlot>

      <CinematicSceneTransition
        tone="ivory-to-wine"
        variant="aperture-curtain"
        chapterIndex="ACT IV"
        chapterLabel="The Heirloom Archive"
      />

      {/* 9b. Premium Picks (₹7,500+ Heirloom Edit — Dark Wine Cinematic Showcase) */}
      {premiumPicksProducts.length > 0 && (
        <section
          id="premium-picks-section"
          className="relative scroll-mt-32 overflow-hidden vyora-bg-wine border-y border-[#D4AF37]/30 py-6 sm:py-9 text-white"
        >
          <CinematicAtmosphere
            preset="fashion"
            variant="wine"
            intensity="dramatic"
            interactive={true}
          />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <ProductCarousel
              eyebrow="Heirloom Archive · ₹7,500 & Above"
              title="Premium Picks"
              subtitle="Flagship Katan silk sarees, sculpted teak acoustics, fine Polki sets, and collector editions."
              products={premiumPicksProducts}
              onViewAll={() => navigateToCategory('all', { sortBy: 'price-desc' })}
              viewAllLabel="Shop Heirloom Range"
              tone="dark"
              density="dense"
            />
          </div>
        </section>
      )}

      <CinematicSceneTransition
        tone="wine-to-ivory"
        variant="editorial-rule"
        chapterIndex="ARCHIVE"
        chapterLabel="Everyday Editions"
      />

      {/* 9c. Department-Scoped Meesho-Style Discovery Sections */}
      <LazySectionSlot label="fashion discovery section" minHeight="min-h-[220px]">
        <DenseProductGridSection
          id="fashion-discovery-section"
          eyebrow="Fashion & Lifestyle Discovery"
          title="Couture, Sarees & Festive Wardrobe"
          subtitle={`Explore our complete ${departmentPools.fashion.length}-piece fashion department with streamlined luxury cards and instant filtering.`}
          products={departmentPools.fashion}
          surface="ivory"
          initialCount={10}
          loadStep={10}
          viewAllLabel="Shop All Fashion"
          onViewAll={() => navigateToCategory('fashion')}
          tabLayoutId="vyora-home-fashion-tab"
          tabs={[
            { id: 'all', label: 'All Fashion', predicate: () => true },
            { id: 'sarees', label: 'Sarees & Drapes', predicate: (p) => /saree|lehenga|dupatta/i.test(`${p.name} ${p.subCategory}`) },
            { id: 'mens', label: 'Men’s Edit', predicate: (p) => /sherwani|kurta|nehru|men/i.test(`${p.name} ${p.subCategory}`) }
          ]}
        />
      </LazySectionSlot>

      {/* Film Interlude 4: Modern Living (Widescreen Parallax / Ivory) */}
      <LazySectionSlot label="Modern Living interlude" minHeight="min-h-[200px]">
        <CinematicInterludeBanner
          eyebrow="Act V · Sanctuary Interiors"
          title="Modern Living"
          description="Hand-hammered Moradabad brass urlis, mulmul dohars, and warm artisan lighting curated for serene Indian homes."
          ctaLabel="Explore Home & Living"
          onCta={() => navigateToCategory('home')}
          image={heroBrassLiving}
          webp={heroBrassLivingWebp}
          imageAlt="Curated brass urli and textured Indian home living sanctuary"
          variant="ivory"
          layout="widescreen"
          products={departmentPools.home}
          onProductClick={openProductDetail}
        />
      </LazySectionSlot>

      {/* Dedicated Jewellery Discovery Section */}
      {departmentPools.jewellery.length > 0 && (
        <section
          id="jewellery-discovery-section"
          className="relative scroll-mt-32 overflow-hidden vyora-bg-wine border-y border-[#D4AF37]/30 py-6 sm:py-8 text-white"
        >
          <CinematicAtmosphere preset="jewellery" variant="wine" intensity="medium" />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <ProductCarousel
              eyebrow="Johari Bazaar & Temple Goldsmiths"
              title="Fine & Heritage Jewellery"
              subtitle={`Explore all ${departmentPools.jewellery.length} curated Polki chokers, temple jhumkas, and sterling silver heirlooms.`}
              products={departmentPools.jewellery}
              onViewAll={() => navigateToCategory('jewellery')}
              viewAllLabel="View All Jewellery"
              tone="dark"
              density="dense"
            />
          </div>
        </section>
      )}

      {/* Dedicated Beauty & Skincare Discovery Section */}
      {departmentPools.beauty.length > 0 && (
        <LazySectionSlot label="beauty discovery section" minHeight="min-h-[220px]">
          <DenseProductGridSection
            id="beauty-discovery-section"
            eyebrow="Ayurvedic Botanicals & Kannauj Extraits"
            title="Beauty, Skincare & Perfumery"
            subtitle={`Explore all ${departmentPools.beauty.length} small-batch saffron elixirs, hydrosols, and artisanal extraits.`}
            products={departmentPools.beauty}
            surface="rose"
            initialCount={10}
            loadStep={10}
            viewAllLabel="Shop All Beauty"
            onViewAll={() => navigateToCategory('beauty')}
          />
        </LazySectionSlot>
      )}

      <LazySectionSlot label="bags and accessories section" minHeight="min-h-[220px]">
        <DenseProductGridSection
          id="bags-accessories-section"
          eyebrow="Bags & Artisan Footwear"
          title="Bags and Accessories"
          subtitle="Jodhpur hand-sewn leather duffles, zari potlis, and embroidered mojaris."
          products={departmentPools.bagsAndFootwear}
          surface="silk"
          initialCount={10}
          loadStep={8}
          viewAllLabel="Shop Bags & Footwear"
          onViewAll={() => navigateToCategory('bags')}
          defaultTabId={departmentPools.bagsOnly.length >= 4 ? 'bags' : 'all'}
          tabLayoutId="vyora-home-bags-tab"
          tabs={[
            { id: 'all', label: 'All Combined', predicate: () => true },
            { id: 'bags', label: 'Bags & Luggage', predicate: (p) => p.category === 'bags' },
            { id: 'footwear', label: 'Artisan Footwear', predicate: (p) => p.category === 'footwear' }
          ]}
        />
      </LazySectionSlot>

      {/* Film Interlude 6: The Premium Collection (Showcase / Burgundy) */}
      <LazySectionSlot label="The Premium Collection interlude" minHeight="min-h-[200px]">
        <CinematicInterludeBanner
          eyebrow="Act VI · Flagship Editions"
          title="The Premium Collection"
          description="Warm teakwood acoustics, heirloom Katan silk, and collector-grade masterpieces priced ₹7,500 and above."
          ctaLabel="Explore Premium Picks"
          onCta={() => navigateToCategory('all', { sortBy: 'price-desc' })}
          image={heroAcousticTech}
          webp={heroAcousticTechWebp}
          imageAlt="Teakwood Bluetooth speaker and flagship VYORA collection"
          variant="burgundy"
          layout="showcase"
          products={premiumPicksProducts.slice(0, 3)}
          onProductClick={openProductDetail}
        />
      </LazySectionSlot>

      <CinematicSceneTransition
        tone="cream-to-plum"
        variant="aperture-curtain"
        chapterIndex="ACT VII"
        chapterLabel="Design Engineering"
      />

      <section
        id="electronics-discovery-section"
        className="relative scroll-mt-32 overflow-hidden vyora-bg-plum border-y border-[#D4AF37]/25 py-6 sm:py-8 text-white"
      >
        <CinematicAtmosphere preset="electronics" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ProductCarousel
            eyebrow="Audio, Wearables & Desk Tech"
            title="Electronics and Gadgets"
            subtitle={`Explore all ${departmentPools.electronics.length} curated electronics and acoustic engineering pieces.`}
            products={departmentPools.electronics}
            onViewAll={() => navigateToCategory('electronics')}
            viewAllLabel="View All Electronics"
            tone="dark"
            density="dense"
          />
        </div>
      </section>

      <CinematicSceneTransition
        tone="plum-to-cream"
        variant="editorial-rule"
      />

      <section
        id="home-living-section"
        className="relative overflow-hidden scroll-mt-32 vyora-bg-cream border-y border-[#E6D6C4] py-6 sm:py-8"
      >
        <CinematicAtmosphere preset="home" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ProductCarousel
            eyebrow="Moradabad Brass & Handloom Linens"
            title="Home and Living"
            subtitle="Handcrafted brassware, accent lamps, and serene textiles for every room."
            products={departmentPools.home}
            onViewAll={() => navigateToCategory('home')}
            viewAllLabel="View All Home & Living"
            bgVariant="card"
            density="dense"
          />
        </div>
      </section>

      {/* Film Interlude: Gifts Worth Giving (Triptych / Champagne) */}
      <LazySectionSlot label="Gifts Worth Giving interlude" minHeight="min-h-[200px]">
        <CinematicInterludeBanner
          eyebrow="Act VIII · Heirloom Keepsakes & Shagun"
          title="Gifts Worth Giving"
          description="Polki accents, brass keepsake trunks, and artisanal hampers thoughtfully composed for weddings, festivals, and milestones."
          ctaLabel="Explore Royal Gifting"
          onCta={() => navigateToCategory('gifting')}
          image={heroPolkiJewels}
          webp={heroPolkiJewelsWebp}
          imageAlt="Uncut Polki jewellery and emerald festive gifting edit"
          variant="champagne"
          layout="triptych"
          reverse
          products={departmentPools.gifting}
          onProductClick={openProductDetail}
        />
      </LazySectionSlot>

      <LazySectionSlot label="toys and stationery section" minHeight="min-h-[220px]">
        <DenseProductGridSection
          id="toys-stationery-section"
          eyebrow="Crafted Play & Paper Goods"
          title="Toys and Stationery"
          subtitle="Channapatna wooden heirlooms, Sheesham chess sets, and hand-bound khadi journals."
          products={departmentPools.toysAndStationery}
          surface="rose"
          initialCount={10}
          loadStep={8}
          viewAllLabel="Shop Toys"
          onViewAll={() => navigateToCategory('toys')}
          defaultTabId="all"
          tabLayoutId="vyora-home-toys-tab"
          tabs={[
            { id: 'all', label: 'All Combined', predicate: () => true },
            { id: 'toys', label: 'Toys & Games', predicate: (p) => p.category === 'toys' },
            { id: 'stationery', label: 'Books & Stationery', predicate: (p) => p.category === 'stationery' }
          ]}
        />
      </LazySectionSlot>

      <LazySectionSlot label="fitness and essentials section" minHeight="min-h-[220px]">
        <DenseProductGridSection
          id="fitness-essentials-section"
          eyebrow="Mindful Living & Gourmet Pantry"
          title="Fitness and Essentials"
          subtitle="Organic cork yoga equipment, A2 wellness staples, and Kashmir Mongra saffron."
          products={departmentPools.fitnessAndEssentials}
          surface="cream"
          initialCount={10}
          loadStep={8}
          viewAllLabel="Shop Fitness"
          onViewAll={() => navigateToCategory('fitness')}
          defaultTabId="all"
          tabLayoutId="vyora-home-fitness-tab"
          tabs={[
            { id: 'all', label: 'All Combined', predicate: () => true },
            { id: 'fitness', label: 'Sports & Fitness', predicate: (p) => p.category === 'fitness' },
            { id: 'essentials', label: 'Gourmet Pantry', predicate: (p) => p.category === 'essentials' }
          ]}
        />
      </LazySectionSlot>

      {/* 10. Shop Every Category — Interactive 12-Pavilion Spotlight + Expandable Rails */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-5 border-t border-[#EAE0D6]">
        <CinematicLightTrail className="mb-2" />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#7A1438]">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{categories.length} Curated Maison Pavilions</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-neutral-900">
              <CinematicTextReveal text="Explore Every Category Slide-by-Slide" stagger={0.045} />
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed font-light">
              Switch effortlessly between all {categories.length} artisan departments below — or expand every pavilion at once — with strictly scoped product slides and instant filtering.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setExpandAllPavilions((prev) => !prev)}
              className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-full bg-white hover:bg-[#FAF2EB] text-[#4A0E17] border border-[#D8C7B8] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-[#7A1438]" />
              <span>{expandAllPavilions ? 'Single Pavilion Focus' : `Expand All ${categories.length} Pavilions`}</span>
            </button>
            <button
              type="button"
              onClick={() => navigateToCategory('all')}
              className="inline-flex items-center gap-2 py-2.5 px-5 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Open Complete {activeCatalog.length}-Item Catalog</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
            </button>
          </div>
        </div>

        {/* Interactive Pavilion Selector Tabs */}
        {!expandAllPavilions && (
          <div
            role="tablist"
            aria-label="Select marketplace pavilion"
            className="flex items-center gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {categories.map((cat) => {
              const meta = resolveCategoryMeta(cat.id, categories);
              const count = activeCatalog.filter((p) => p.category === cat.id).length;
              const isSelected = resolvedPavilionCategory?.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActivePavilionId(cat.id)}
                  className={`relative inline-flex items-center gap-2 py-2 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    isSelected
                      ? 'text-[#FAF7F5] border-[#4A0E17] shadow-sm'
                      : 'bg-white text-[#4A3E39] border-[#E2D4C6] hover:border-[#7A1438] hover:text-[#4A0E17]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="vyora-pavilion-tab-pill"
                      transition={{ duration: 0.3, ease: VYORA_EASE }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-[#4A0E17]"
                    />
                  )}
                  <span className="relative z-10">{meta.shortLabel}</span>
                  <span
                    className={`relative z-10 px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                      isSelected ? 'bg-[#D4AF37] text-[#2D070F]' : 'bg-[#F3ECE5] text-[#6B584E]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="space-y-6">
          {expandAllPavilions
            ? categories.map((cat, idx) => (
                <CategoryProductSlidesBlock
                  key={cat.id}
                  categoryId={cat.id}
                  products={products}
                  categories={categories}
                  index={idx}
                  onViewAll={(catId) => navigateToCategory(catId)}
                />
              ))
            : resolvedPavilionCategory && (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={resolvedPavilionCategory.id}
                    initial={{ opacity: 0.72, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0.72, y: -6 }}
                    transition={{ duration: 0.24, ease: VYORA_EASE }}
                  >
                    <CategoryProductSlidesBlock
                      categoryId={resolvedPavilionCategory.id}
                      products={products}
                      categories={categories}
                      index={activePavilionIndex}
                      onViewAll={(catId) => navigateToCategory(catId)}
                    />
                  </motion.div>
                </AnimatePresence>
              )}
        </div>
      </section>

      {/* 11. Regal Festive Privilege Promotional Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        <CinematicZoomReveal direction="in" duration={0.72}>
          <div className="relative rounded-2xl overflow-hidden vyora-bg-wine text-white p-5 sm:p-6 shadow-xl border border-[#D4AF37]/35 flex flex-col lg:flex-row items-center justify-between gap-5">
            <CinematicAtmosphere preset="gifting" variant="wine" intensity="dramatic" />
            <CinematicLightTrail className="absolute inset-x-0 top-0 z-10" delay={0.14} />
          <div className="relative z-10 space-y-2.5 text-center lg:text-left max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[#D4AF37] font-semibold text-[11px] uppercase tracking-[0.22em]">
              <Gift className="w-3.5 h-3.5" />
              <span>Grand Season Privilege · Dispatching from Pune, Maharashtra, India</span>
            </div>
            <h3 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">
              Flat ₹1,000 Off on Orders Above ₹7,500
            </h3>
            <p className="text-xs sm:text-sm text-rose-100/85 font-light leading-relaxed">
              Applicable across handloom sarees & sherwanis, Polki jewellery, teakwood Bluetooth speakers, leather travel bags, and brass decor — with insured delivery to {locationLabel}.
            </p>
          </div>

          <div className="relative z-10 flex flex-col items-center lg:items-end gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleApplyRoyal1000()}
                className="vyora-btn-press py-3.5 px-7 bg-[#FAF7F5] hover:bg-[#D4AF37] text-[#2A070F] font-semibold text-xs sm:text-sm rounded-full shadow-md flex items-center gap-2 transition-[transform,background-color,color] duration-300 hover:-translate-y-0.5 cursor-pointer"
              >
                <Tag className="w-4 h-4 text-[#7A1438]" />
                <span>Apply Code: ROYAL1000</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePage('offers');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="py-3.5 px-6 bg-white/10 hover:bg-white/20 text-white border border-white/25 font-semibold text-xs sm:text-sm rounded-full transition-colors cursor-pointer"
              >
                All Privilege Codes
              </button>
            </div>
            {promoBannerFeedback && (
              <p
                role="status"
                aria-live="polite"
                className={`max-w-md rounded-xl border px-3.5 py-2 text-xs leading-relaxed text-center lg:text-right ${
                  promoBannerFeedback.tone === 'warning'
                    ? 'border-amber-300/45 bg-amber-950/50 text-amber-100'
                    : 'border-[#D4AF37]/40 bg-white/10 text-rose-50'
                }`}
              >
                {promoBannerFeedback.message}
              </p>
            )}
          </div>
          </div>
        </CinematicZoomReveal>
      </section>

      {/* 12. Interactive Maison Storytelling Showcase (Banarasi Silk WebGL + Chapters) */}
      <LazySectionSlot label="Maison storytelling showcase" minHeight="min-h-[220px]">
        <MaisonStoryShowcase onReplayEntrance={onReplayEntrance} />
      </LazySectionSlot>

      {/* 13. Multi-Category Brand Storytelling & Provenance */}
      <LazySectionSlot label="editorial showcase" minHeight="min-h-[220px]">
        <EditorialSection />
      </LazySectionSlot>

      <CinematicSceneTransition tone="ivory-to-wine" chapterLabel="Campaign Archive" />

      {/* 13a. Horizontal Editorial Campaign Showcase (desktop scroll-linked, mobile swipe) */}
      <LazySectionSlot label="horizontal editorial showcase" minHeight="min-h-[220px]">
        <HorizontalEditorialShowcase />
      </LazySectionSlot>

      <CinematicSceneTransition tone="wine-to-ivory" chapterLabel="Freshly Curated" />

      {/* 13. Multi-Slide Carousel 4: New Arrivals */}
      {newArrivalsShowcase.length > 0 && (
        <section
          id="new-arrivals-section"
          className="scroll-mt-32 vyora-bg-silk border-y border-[#E4D5C5] py-6 sm:py-8"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <CinematicReveal variant="slide-right" duration={0.62}>
              <ProductCarousel
                eyebrow="Freshly Curated · New Arrival Tags"
                title="New Arrivals"
                subtitle="Newly tagged handloom drapes, silver filigree, smart wearables, and artisan home accents."
                products={newArrivalsShowcase}
                onViewAll={() => navigateToCategory('all', { sortBy: 'newest', collectionFilter: 'new' })}
                viewAllLabel="View All New Arrivals"
                bgVariant="card"
                density="dense"
              />
            </CinematicReveal>
          </div>
        </section>
      )}

      {/* 14. Multi-Slide Carousel 5: You May Also Like / Recommended Products */}
      <section
        id="recommended-products-section"
        className="scroll-mt-32 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8"
      >
        <CinematicDepthReveal tiltAxis="y" direction="left">
          <ProductCarousel
            eyebrow={recommendations.personalized ? 'Personalized Picks' : 'Curated Discovery'}
            title="You May Also Like"
            subtitle={recommendations.personalized ? 'Ranked from your recent browsing, wishlist and purchase categories.' : 'A considered selection from current catalogue ratings, reviews and featured status.'}
            products={recommendedProductsShowcase}
            onViewAll={() => navigateToCategory('all', { sortBy: 'rating-desc' })}
            viewAllLabel="Explore All Recommendations"
            bgVariant="ivory"
            density="dense"
          />
        </CinematicDepthReveal>
      </section>

      {/* 14b. Endless-Style Paginated Marketplace Discovery Grid (Real Catalogue Data) */}
      <LazySectionSlot label="catalogue explorer grid" minHeight="min-h-[240px]">
        <CatalogExplorerGrid />
      </LazySectionSlot>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5">
        <CinematicAmbientDivider />
      </div>

      {/* 14c. Indian Craft Clusters & Marketplace Assurance Showcase */}
      <LazySectionSlot label="atelier promise section" minHeight="min-h-[200px]">
        <AtelierPromiseSection />
      </LazySectionSlot>

      {/* 15. Secondary Warm Silk Scrolling Marquee (Opposing Flow) */}
      <MarqueeBanner variant="light" items={SECONDARY_MARQUEE_ITEMS} reverse speed="slow" />

      {/* 16. Verified Multi-Category Patron Testimonials */}
      <LazySectionSlot label="customer reviews" minHeight="min-h-[200px]">
        <CustomerReviews />
      </LazySectionSlot>

      {/* 17. Recently Viewed Products — shown ONLY when real browsing history exists */}
      {recentProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 border-t border-[#EAE0D6]">
          <CinematicReveal variant="scale-in" duration={0.55}>
            <ProductCarousel
              eyebrow="Your Personal Trail"
              title="Recently Viewed Products"
              products={recentProducts}
              onViewAll={() => navigateToCategory('all')}
              viewAllLabel="Continue Exploring"
              compactHeader
              density="dense"
            />
          </CinematicReveal>
        </section>
      )}

      {/* 18. Dedicated Homepage Newsletter & Welcome Voucher */}
      <LazySectionSlot label="newsletter section" minHeight="min-h-[160px]">
        <NewsletterSection />
      </LazySectionSlot>
    </div>
  );
};

const MainLayout: React.FC = () => {
  const {
    activePage,
    toasts,
    removeToast,
    currentUser,
    isAuthLoading,
    setActivePage,
    setSelectedProductId,
    setSearchQuery,
    addToast,
    isSearchModalOpen,
    setIsSearchModalOpen,
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    quickViewProduct,
    setQuickViewProduct,
    compareList,
    clearCompare,
    isAuthModalOpen,
    setIsAuthModalOpen
  } = useStore();
  const isAdminRoute = activePage === 'admin';
  const isAdminLoginRoute = activePage === 'admin_login';
  const prefersReducedMotion = useReducedMotion();
  const routeInitialized = useRef(false);
  const lastScrolledPageRef = useRef(activePage);
  const [showRoyalEntrance, setShowRoyalEntrance] = useState(false);
  const [showPublicIntro, setShowPublicIntro] = useState(false);
  const [publicIntroMounted, setPublicIntroMounted] = useState(false);
  const [showAdminIntro, setShowAdminIntro] = useState(false);
  const [adminIntroMounted, setAdminIntroMounted] = useState(false);
  const [searchModalMounted, setSearchModalMounted] = useState(false);
  const [cartDrawerMounted, setCartDrawerMounted] = useState(false);
  const [quickViewMounted, setQuickViewMounted] = useState(false);

  // Sticky latches defer chunk download until first open while preserving exit animations
  useEffect(() => {
    if (isSearchModalOpen) setSearchModalMounted(true);
  }, [isSearchModalOpen]);

  useEffect(() => {
    if (isCartDrawerOpen) setCartDrawerMounted(true);
  }, [isCartDrawerOpen]);

  useEffect(() => {
    if (quickViewProduct) setQuickViewMounted(true);
  }, [quickViewProduct]);

  // Keep VyoraLogoIntro mounted briefly after open=false so AnimatePresence completes its exit fade
  useEffect(() => {
    if (showPublicIntro) {
      setPublicIntroMounted(true);
      return;
    }
    if (!publicIntroMounted) return;
    const unmountTimer = window.setTimeout(
      () => setPublicIntroMounted(false),
      prefersReducedMotion ? 220 : 520
    );
    return () => window.clearTimeout(unmountTimer);
  }, [showPublicIntro, publicIntroMounted, prefersReducedMotion]);

  useEffect(() => {
    if (showAdminIntro && isAdminRoute && currentUser?.role === 'admin') {
      setAdminIntroMounted(true);
      return;
    }
    if (!adminIntroMounted) return;
    const unmountTimer = window.setTimeout(
      () => setAdminIntroMounted(false),
      prefersReducedMotion ? 220 : 520
    );
    return () => window.clearTimeout(unmountTimer);
  }, [showAdminIntro, adminIntroMounted, isAdminRoute, currentUser?.role, prefersReducedMotion]);

  // Smooth scroll restoration on route transitions (skips initial mount and admin workspace)
  const pendingHashScrollRef = useRef<string | null>(null);
  const lastHandledInitialHashRef = useRef<string | null>(null);

  useEffect(() => {
    if (lastScrolledPageRef.current === activePage) return;
    lastScrolledPageRef.current = activePage;
    if (!isAdminRoute && typeof window !== 'undefined') {
      if (activePage === 'home' && window.location.hash) {
        return;
      }
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  }, [activePage, isAdminRoute, prefersReducedMotion]);

  const dismissRoyalEntrance = useCallback(() => {
    setShowRoyalEntrance(false);
    try {
      window.sessionStorage.setItem('vyora_royal_entrance_seen', '1');
    } catch {
      // Ignore storage failures
    }
  }, []);

  const dismissPublicIntro = useCallback(() => {
    setShowPublicIntro(false);
    try {
      window.sessionStorage.setItem('vyora_public_intro_seen', '1');
    } catch {
      // Ignore storage failures
    }
  }, []);

  const dismissAdminIntro = useCallback(() => {
    setShowAdminIntro(false);
    try {
      window.sessionStorage.setItem('vyora_admin_intro_seen', '1');
    } catch {
      // Ignore storage failures
    }
  }, []);

  useEffect(() => {
    if (isAuthLoading) return;
    if (currentUser || isAdminRoute || isAdminLoginRoute) {
      setShowPublicIntro(false);
      return;
    }
    try {
      const publicSeen = window.sessionStorage.getItem('vyora_public_intro_seen');
      if (publicSeen !== '1') {
        window.sessionStorage.setItem('vyora_public_intro_seen', '1');
        setShowPublicIntro(true);
      }
    } catch {
      // Ignore storage failures
    }
  }, [currentUser, isAuthLoading, isAdminRoute, isAdminLoginRoute]);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!currentUser) {
      setShowRoyalEntrance(false);
      setShowAdminIntro(false);
      try {
        window.sessionStorage.removeItem('vyora_royal_entrance_seen');
        window.sessionStorage.removeItem('vyora_royal_entrance_pending');
        window.sessionStorage.removeItem('vyora_admin_intro_seen');
        window.sessionStorage.removeItem('vyora_admin_intro_pending');
      } catch {
        // Ignore storage failures
      }
      return;
    }
    if (currentUser.role === 'admin' || activePage === 'admin' || activePage === 'admin_login') {
      setShowRoyalEntrance(false);
      try {
        window.sessionStorage.removeItem('vyora_royal_entrance_pending');
      } catch {
        // Ignore storage failures
      }
      if (currentUser.role === 'admin' && activePage === 'admin') {
        try {
          const pendingAdminIntro = window.sessionStorage.getItem('vyora_admin_intro_pending');
          const seenAdminIntro = window.sessionStorage.getItem('vyora_admin_intro_seen');
          if (pendingAdminIntro === '1' && seenAdminIntro !== '1') {
            window.sessionStorage.removeItem('vyora_admin_intro_pending');
            window.sessionStorage.setItem('vyora_admin_intro_seen', '1');
            setShowAdminIntro(true);
          }
        } catch {
          // Ignore storage failures
        }
      } else {
        setShowAdminIntro(false);
      }
      return;
    }
    setShowAdminIntro(false);
    try {
      const pending = window.sessionStorage.getItem('vyora_royal_entrance_pending');
      const seen = window.sessionStorage.getItem('vyora_royal_entrance_seen');
      if (pending === '1' || (activePage === 'home' && !seen)) {
        window.sessionStorage.removeItem('vyora_royal_entrance_pending');
        window.sessionStorage.setItem('vyora_royal_entrance_seen', '1');
        setShowRoyalEntrance(true);
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }
    } catch {
      // Ignore storage failures
    }
  }, [currentUser, isAuthLoading, activePage]);

  const scrollToHomeHash = useCallback(
    (rawHash: string) => {
      if (typeof window === 'undefined') return () => {};
      const sectionId = decodeURIComponent(rawHash.replace(/^#/, '')).trim();
      if (!sectionId) return () => {};
      let rafId: number | null = null;
      let cancelled = false;
      const deadline = Date.now() + 900;

      const attempt = () => {
        if (cancelled) return;
        const target = document.getElementById(sectionId);
        if (target) {
          target.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'start'
          });
          return;
        }
        if (Date.now() < deadline) {
          rafId = window.requestAnimationFrame(attempt);
        }
      };

      rafId = window.requestAnimationFrame(attempt);
      return () => {
        cancelled = true;
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
        }
      };
    },
    [prefersReducedMotion]
  );

  useEffect(() => {
    if (
      isAuthLoading ||
      !currentUser ||
      currentUser.role === 'admin' ||
      activePage !== 'home' ||
      showRoyalEntrance ||
      typeof window === 'undefined'
    ) {
      return;
    }

    const pendingHash = pendingHashScrollRef.current;
    if (pendingHash) {
      pendingHashScrollRef.current = null;
      lastHandledInitialHashRef.current = pendingHash;
      return scrollToHomeHash(pendingHash);
    }

    const currentHash = window.location.hash;
    if (currentHash && lastHandledInitialHashRef.current !== currentHash) {
      lastHandledInitialHashRef.current = currentHash;
      return scrollToHomeHash(currentHash);
    }
  }, [activePage, currentUser, isAuthLoading, showRoyalEntrance, scrollToHomeHash]);

  useEffect(() => {
    const handlePopState = () => {
      const nextPage = resolvePageFromPath(window.location.pathname);
      if (nextPage === 'pdp') {
        setSelectedProductId(resolveProductIdFromPath(window.location.pathname));
      } else if (nextPage === 'search') {
        setSearchQuery(resolveSearchQueryFromUrl(window.location.search));
      }
      if (nextPage === 'home' && window.location.hash) {
        pendingHashScrollRef.current = window.location.hash;
      } else {
        pendingHashScrollRef.current = null;
      }
      setActivePage(nextPage);
      if (nextPage === 'home' && activePage === 'home' && window.location.hash && currentUser && currentUser.role !== 'admin') {
        pendingHashScrollRef.current = null;
        lastHandledInitialHashRef.current = window.location.hash;
        scrollToHomeHash(window.location.hash);
      }
    };
    window.addEventListener('popstate', handlePopState);
    const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';

    if (!routeInitialized.current) {
      routeInitialized.current = true;
      const initialPage = resolvePageFromPath(window.location.pathname);
      if (initialPage === 'pdp') {
        setSelectedProductId(resolveProductIdFromPath(window.location.pathname));
      } else if (initialPage === 'search') {
        setSearchQuery(resolveSearchQueryFromUrl(window.location.search));
      }
      if (initialPage !== activePage) {
        setActivePage(initialPage);
      }
      return () => window.removeEventListener('popstate', handlePopState);
    }

    if (isAuthLoading) {
      return () => window.removeEventListener('popstate', handlePopState);
    }

    if (!currentUser) {
      if (isAdminRoute || isAdminLoginRoute) {
        if (currentPath !== '/admin/login') {
          window.history.replaceState({}, '', '/admin/login');
        }
      } else if (currentPath.startsWith('/admin')) {
        window.history.replaceState({}, '', '/');
      }
      return () => window.removeEventListener('popstate', handlePopState);
    }

    if (currentUser.role === 'admin' && isAdminRoute) {
      if (currentPath !== '/admin') {
        window.history.pushState({}, '', '/admin');
      }
    } else if (currentPath.startsWith('/admin')) {
      window.history.replaceState({}, '', '/');
    }

    return () => window.removeEventListener('popstate', handlePopState);
  }, [activePage, currentUser, isAuthLoading, isAdminRoute, isAdminLoginRoute, setActivePage, setSelectedProductId, setSearchQuery, scrollToHomeHash]);

  useEffect(() => {
    if (isAuthLoading) return;

    if (!currentUser) {
      if (activePage === 'admin') {
        setActivePage('admin_login');
      } else if (activePage !== 'admin_login' && activePage !== 'login') {
        setActivePage('login');
      }
      return;
    }

    if (currentUser.role !== 'admin' && (activePage === 'admin' || activePage === 'admin_login')) {
      setActivePage('home');
      addToast(
        `Administrator access is required (signed in as ${currentUser.email} — sign out from your profile to switch accounts).`,
        'warning'
      );
    } else if (currentUser.role === 'admin' && (activePage === 'admin_login' || activePage === 'login')) {
      setActivePage('admin');
    } else if (activePage === 'login') {
      setActivePage('home');
    }
  }, [activePage, currentUser, isAuthLoading, setActivePage, addToast]);

  const renderToastStack = () => (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-24 left-3 right-3 sm:right-auto sm:bottom-6 sm:left-6 z-50 flex flex-col gap-2 sm:max-w-sm pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: VYORA_EASE }}
            className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 bg-[#380811] text-white text-xs rounded-xl shadow-2xl border border-[#D4AF37]/40"
          >
            <span>{t.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => removeToast(t.id)}
              className="text-rose-300 hover:text-white p-0.5 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );

  if (isAuthLoading && !currentUser && !isAdminLoginRoute) {
    return (
      <div className="min-h-screen bg-[#FAF7F5] text-neutral-900 flex flex-col items-center justify-center gap-3 text-center px-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#7A1438] border-t-transparent" />
        <p className="text-sm text-neutral-500">Verifying your VYORA session…</p>
        {renderToastStack()}
      </div>
    );
  }

  if (!currentUser) {
    if (isAdminRoute || isAdminLoginRoute) {
      return (
        <div className="min-h-screen text-neutral-900">
          <PageErrorBoundary
            resetKey="admin_login"
            onReturnHome={() => {
              setActivePage('login');
              if (typeof window !== 'undefined' && window.location.pathname !== '/') {
                window.history.replaceState({}, '', '/');
              }
            }}
          >
            <Suspense fallback={<AuthScreenFallback />}>
              <AdminLoginPage />
            </Suspense>
          </PageErrorBoundary>
          {renderToastStack()}
        </div>
      );
    }
    return (
      <div className="min-h-screen text-neutral-900">
        <PageErrorBoundary
          resetKey="login"
          onReturnHome={() => {
            if (typeof window !== 'undefined') {
              window.location.assign('/');
            }
          }}
        >
          <Suspense fallback={<AuthScreenFallback />}>
            <LoginSelectionPage />
          </Suspense>
        </PageErrorBoundary>
        {(publicIntroMounted || showPublicIntro) && (
          <OverlayErrorBoundary
            label="Brand intro"
            resetKey={showPublicIntro}
            onDismiss={dismissPublicIntro}
            silent
          >
            <Suspense fallback={null}>
              <VyoraLogoIntro
                variant="public"
                open={showPublicIntro}
                onComplete={dismissPublicIntro}
              />
            </Suspense>
          </OverlayErrorBoundary>
        )}
        {renderToastStack()}
      </div>
    );
  }

  const renderCurrentPage = () => {
    if (activePage === 'admin' && currentUser?.role !== 'admin') {
      return (
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <h1 className="font-serif text-2xl font-bold text-[#4A0E17]">Administrator access required</h1>
          <p className="mt-2 text-sm text-neutral-600">This account is not permitted to manage the store.</p>
        </div>
      );
    }
    if (
      currentUser?.role === 'admin' &&
      ['checkout', 'order_confirmation', 'order_tracking', 'my_orders', 'wishlist'].includes(activePage)
    ) {
      return (
        <div className="mx-auto max-w-xl px-4 py-24 text-center space-y-4">
          <h1 className="font-serif text-2xl font-bold text-[#4A0E17]">Customer account required</h1>
          <p className="text-sm text-neutral-600">
            You are currently signed in as an administrator. Sign out and sign in with a customer account to shop, manage a wishlist, or place orders.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setActivePage('admin')}
              className="rounded-full bg-[#5B112B] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#430C1F] cursor-pointer"
            >
              Open Admin Console
            </button>
            <button
              type="button"
              onClick={() => setActivePage('profile')}
              className="rounded-full border border-[#D8C7B8] bg-white px-6 py-2.5 text-xs font-semibold text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
            >
              View Profile &amp; Sign Out
            </button>
          </div>
        </div>
      );
    }
    switch (activePage) {
      case 'home':
      case 'login':
        return (
          <HomePageContent
            onReplayEntrance={() => setShowRoyalEntrance(true)}
            entranceActive={showRoyalEntrance}
          />
        );
      case 'shop':
        return <ShopPage />;
      case 'search':
        return <SearchResultsPage />;
      case 'pdp':
        return <ProductDetailPage />;
      case 'checkout':
        return (
          <ProtectedRouteGate
            targetPage="checkout"
            title="Sign In for Secure Checkout"
            description="Sign in with your VYORA customer account to confirm your delivery address, apply privilege codes, and complete your order."
          >
            <CheckoutPage />
          </ProtectedRouteGate>
        );
      case 'order_confirmation':
        return (
          <ProtectedRouteGate
            targetPage="order_confirmation"
            title="Order Confirmation"
            description="Sign in with your VYORA customer account to view your order confirmation details."
          >
            <OrderConfirmationPage />
          </ProtectedRouteGate>
        );
      case 'order_tracking':
        return (
          <ProtectedRouteGate
            targetPage="order_tracking"
            title="Live Order Tracking"
            description="Sign in with your VYORA customer account to view live dispatch status and courier tracking."
          >
            <OrderTrackingPage />
          </ProtectedRouteGate>
        );
      case 'my_orders':
        return (
          <ProtectedRouteGate
            targetPage="my_orders"
            title="My Orders & Returns"
            description="Sign in with your VYORA customer account to view your order history, invoices, and return requests."
          >
            <MyOrdersPage />
          </ProtectedRouteGate>
        );
      case 'wishlist':
        return (
          <ProtectedRouteGate
            targetPage="wishlist"
            title="Saved Wishlist"
            description="Sign in with your VYORA customer account to access and manage your saved creations."
          >
            <WishlistPage />
          </ProtectedRouteGate>
        );
      case 'profile':
        return (
          <ProtectedRouteGate
            targetPage="profile"
            title="Customer Account & Profile"
            description="Sign in with your VYORA customer account to manage your profile, loyalty points, and saved delivery addresses."
          >
            <UserProfilePage />
          </ProtectedRouteGate>
        );
      case 'admin':
        return currentUser ? <AdminDashboard key={currentUser.id} /> : <AdminLoginPage />;
      case 'offers':
        return <OffersPage />;
      case 'about':
        return <AboutPage />;
      case 'contact':
        return <ContactPage />;
      case 'faq':
        return <FAQPage />;
      case 'shipping':
        return <PolicyPage policyType="shipping" />;
      case 'returns':
        return <PolicyPage policyType="returns" />;
      case 'privacy':
        return <PolicyPage policyType="privacy" />;
      case 'terms':
        return <PolicyPage policyType="terms" />;
      default:
        return <HomePageContent />;
    }
  };

  return (
    <div className={`min-h-screen flex flex-col text-neutral-900 ${isAdminRoute ? 'bg-[#f8f4ef]' : 'bg-[#FAF7F5]'}`}>
      {!isAdminRoute && <CinematicScrollProgress />}
      {!isAdminRoute && <AnnouncementBar />}
      {!isAdminRoute && <Header />}

      {/* Main Dynamic Viewport */}
      {isAdminRoute && currentUser?.role === 'admin' ? (
        <div className="flex-1">
          <PageErrorBoundary resetKey={`${activePage}:${currentUser.id}`} onReturnHome={() => setActivePage('home')}>
            <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center text-sm text-[#88786e]">Loading VYORA...</div>}>{renderCurrentPage()}</Suspense>
          </PageErrorBoundary>
        </div>
      ) : (
        <main className={`flex-1 ${activePage === 'home' ? 'bg-[#FAF7F5]' : 'vyora-surface-linen'}`}>
          <PageErrorBoundary resetKey={`${activePage}:${currentUser?.id || 'guest'}`} onReturnHome={() => setActivePage('home')}>
            <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center text-sm text-[#88786e]">Loading VYORA...</div>}>
              <AnimatePresence mode="wait" initial={false}>
                {(() => {
                  const routeMotion = getRouteTransition(activePage);
                  return (
                    <motion.div
                      key={activePage}
                      initial={prefersReducedMotion ? false : routeMotion.initial}
                      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : routeMotion.exit}
                      transition={{ duration: prefersReducedMotion ? 0 : routeMotion.duration, ease: VYORA_EASE }}
                      style={{ transformOrigin: 'center top' }}
                    >
                      {renderCurrentPage()}
                    </motion.div>
                  );
                })()}
              </AnimatePresence>
            </Suspense>
          </PageErrorBoundary>
        </main>
      )}

      {/* Interactive 3D Royal Entrance Overlay (non-blocking, session-scoped) */}
      {showRoyalEntrance && !isAdminRoute && !isAdminLoginRoute && (
        <OverlayErrorBoundary
          label="Royal entrance"
          resetKey={showRoyalEntrance}
          onDismiss={dismissRoyalEntrance}
          silent
        >
          <Suspense fallback={null}>
            <RoyalEntranceOverlay open={showRoyalEntrance} onComplete={dismissRoyalEntrance} />
          </Suspense>
        </OverlayErrorBoundary>
      )}

      {/* Authenticated Admin Branded Intro (shown once after admin login before workspace) */}
      {(adminIntroMounted || (showAdminIntro && isAdminRoute && currentUser?.role === 'admin')) && (
        <OverlayErrorBoundary
          label="Admin intro"
          resetKey={showAdminIntro}
          onDismiss={dismissAdminIntro}
          silent
        >
          <Suspense fallback={null}>
            <VyoraLogoIntro
              variant="admin"
              open={showAdminIntro && isAdminRoute && currentUser?.role === 'admin'}
              onComplete={dismissAdminIntro}
            />
          </Suspense>
        </OverlayErrorBoundary>
      )}

      {/* Luxury Multi-Column Footer */}
      {!isAdminRoute && <Footer />}

      {/* Interactive Overlays */}
      {!isAdminRoute && !isAdminLoginRoute && (
        <>
          {(searchModalMounted || isSearchModalOpen) && (
            <OverlayErrorBoundary
              label="Search modal"
              resetKey={isSearchModalOpen}
              onDismiss={() => setIsSearchModalOpen(false)}
            >
              <Suspense fallback={null}>
                <SearchModal />
              </Suspense>
            </OverlayErrorBoundary>
          )}
          {(cartDrawerMounted || isCartDrawerOpen) && (
            <OverlayErrorBoundary
              label="Shopping bag"
              resetKey={isCartDrawerOpen}
              onDismiss={() => setIsCartDrawerOpen(false)}
            >
              <Suspense fallback={null}>
                <CartDrawer />
              </Suspense>
            </OverlayErrorBoundary>
          )}
          {(quickViewMounted || quickViewProduct !== null) && (
            <OverlayErrorBoundary
              label="Quick view"
              resetKey={quickViewProduct?.id ?? ''}
              onDismiss={() => setQuickViewProduct(null)}
            >
              <Suspense fallback={null}>
                <QuickViewModal />
              </Suspense>
            </OverlayErrorBoundary>
          )}
          {compareList.length > 0 && (
            <OverlayErrorBoundary
              label="Product comparison"
              resetKey={compareList.length}
              onDismiss={clearCompare}
            >
              <Suspense fallback={null}>
                <CompareDrawer />
              </Suspense>
            </OverlayErrorBoundary>
          )}
          <ShoppingAssistant />
          {activePage !== 'login' && <WhatsAppFloatButton />}
          {isAuthModalOpen && (
            <OverlayErrorBoundary
              label="Sign-in modal"
              resetKey={isAuthModalOpen}
              onDismiss={() => setIsAuthModalOpen(false)}
            >
              <Suspense fallback={null}>
                <AuthModal />
              </Suspense>
            </OverlayErrorBoundary>
          )}
        </>
      )}

      {/* Toast Notification Stack */}
      {renderToastStack()}
    </div>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <StoreProvider>
        <CmsMetadata />
        <MainLayout />
      </StoreProvider>
    </MotionConfig>
  );
}
