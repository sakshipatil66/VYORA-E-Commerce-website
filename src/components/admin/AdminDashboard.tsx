import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BadgePercent,
  BarChart3,
  Activity,
  Mail,
  BookOpen,
  Boxes,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flower2,
  ImagePlus,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  Undo2,
  Users,
  UserCog,
  Wallet,
  X
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api } from '../../lib/api';
import { isChunkLoadError, reloadPageForUpdatedAssets } from '../../lib/chunkError';
import {
  AdminAnalyticsData,
  AdminCouponSummary,
  AdminCustomer,
  AdminCustomerDetail,
  AdminInventorySummary,
  AdminRefundSummary,
  AdminReturnSummary,
  AdminReviewSummary,
  AdminShipmentSummary,
  AnalyticsGranularity,
  AnalyticsRange,
  AuditLogEntry,
  Coupon,
  CmsPermission,
  InventoryAdjustmentReason,
  Order,
  OrderShipmentInfo,
  OrderStatus,
  Product,
  RefundMethod,
  RefundStatus,
  ReturnRequest,
  ReturnStatus,
  ReviewModerationStatus,
  StoreCategory
} from '../../types';
import { AdminConfirmModal } from './AdminConfirmModal';
import { AdminNotificationButton, AdminGlobalSearch } from './AdminHeaderTools';
import { AdminNotifications } from './AdminNotifications';
import './admin-theme.css';

const AdminCoupons = lazy(() => import('./AdminCoupons').then(m => ({ default: m.AdminCoupons })));
const AdminCustomers = lazy(() => import('./AdminCustomers').then(m => ({ default: m.AdminCustomers })));
const AdminInventory = lazy(() => import('./AdminInventory').then(m => ({ default: m.AdminInventory })));
const AdminOverview = lazy(() => import('./AdminOverview').then(m => ({ default: m.AdminOverview })));
const AdminOrders = lazy(() => import('./AdminOrders').then(m => ({ default: m.AdminOrders })));
const AdminProducts = lazy(() => import('./AdminProducts').then(m => ({ default: m.AdminProducts })));
const AdminRefunds = lazy(() => import('./AdminRefunds').then(m => ({ default: m.AdminRefunds })));
const AdminReturns = lazy(() => import('./AdminReturns').then(m => ({ default: m.AdminReturns })));
const AdminShipping = lazy(() => import('./AdminShipping').then(m => ({ default: m.AdminShipping })));
const AdminStoryBuilder = lazy(() => import('./AdminStoryBuilder').then(m => ({ default: m.AdminStoryBuilder })));
const AdminMediaLibrary = lazy(() => import('./AdminMediaLibrary').then(m => ({ default: m.AdminMediaLibrary })));
const MediaPickerModal = lazy(() => import('./AdminMediaLibrary').then(m => ({ default: m.MediaPickerModal })));
const AdminCmsContent = lazy(() => import('./AdminCmsContent').then(m => ({ default: m.AdminCmsContent })));
const AdminReports = lazy(() => import('./AdminReports').then(m => ({ default: m.AdminReports })));
const AdminOperations = lazy(() => import('./AdminOperations').then(m => ({ default: m.AdminOperations })));
const AdminContactInquiries = lazy(() => import('./AdminContactInquiries').then(m => ({ default: m.AdminContactInquiries })));
const AdminSecuritySettings = lazy(() => import('./AdminSecuritySettings').then(m => ({ default: m.AdminSecuritySettings })));
const AdminGeneralSettingsPanel = lazy(() => import('./AdminBusinessModules').then(m => ({ default: m.AdminGeneralSettingsPanel })));
const AdminLoyalty = lazy(() => import('./AdminBusinessModules').then(m => ({ default: m.AdminLoyalty })));
const AdminInsights = lazy(() => import('./AdminBusinessModules').then(m => ({ default: m.AdminInsights })));
const AdminCampaignPerformance = lazy(() => import('./AdminBusinessModules').then(m => ({ default: m.AdminCampaignPerformance })));
const AdminNotificationPreferences = lazy(() => import('./AdminBusinessModules').then(m => ({ default: m.AdminNotificationPreferences })));
const AdminPublishingWorkflow = lazy(() => import('./AdminBusinessModules').then(m => ({ default: m.AdminPublishingWorkflow })));
const AdminFulfillment = lazy(() => import('./AdminBusinessModules').then(m => ({ default: m.AdminFulfillment })));
const AdminReviews = lazy(() => import('./AdminReviews').then(m => ({ default: m.AdminReviews })));
const AdminCatalogueQuality = lazy(() => import('./AdminCatalogueQuality').then(m => ({ default: m.AdminCatalogueQuality })));

type AdminTab =
  | 'overview'
  | 'notifications'
  | 'products'
  | 'catalogueQuality'
  | 'inventory'
  | 'orders'
  | 'shipping'
  | 'returns'
  | 'refunds'
  | 'customers'
  | 'reviews'
  | 'categories'
  | 'coupons'
  | 'content'
  | 'media'
  | 'siteContent'
  | 'reports'
  | 'operations'
  | 'activity'
  | 'contact'
  | 'settings'
  | 'loyalty'
  | 'insights'
  | 'campaign-performance'
  | 'fulfillment'
  | 'publishing';
type ProductDraft = Omit<Product, 'id'>;

const createDraftSku = (categoryId: string) => {
  const prefix = (categoryId || 'ITEM')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4) || 'ITEM';
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `VY-${prefix}-${suffix}`;
};

const emptyProduct = (categoryId: string): ProductDraft => ({
  sku: createDraftSku(categoryId),
  isActive: true,
  lowStockThreshold: 10,
  name: '',
  brand: 'VYORA',
  category: categoryId,
  subCategory: '',
  tagline: '',
  description: '',
  originalPrice: 0,
  discountPrice: 0,
  discountPercent: 0,
  rating: 0,
  reviewCount: 0,
  images: [],
  primaryImage: '',
  inStock: false,
  stockQuantity: 0,
  highlights: [],
  featured: false,
  isBestseller: false,
  isNewArrival: false,
  isTrending: false,
  isFlashSale: false,
  artisanOrigin: '',
  fabricDetails: '',
  model3dUrl: ''
});

const tabItems: { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'operations', label: 'Staff & permissions', icon: UserCog },
  { id: 'activity', label: 'Activity logs', icon: Activity },
  { id: 'notifications', label: 'Smart alerts', icon: Bell },
  { id: 'settings', label: 'General settings', icon: ShieldCheck },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'catalogueQuality', label: 'Catalogue quality', icon: ShieldCheck },
  { id: 'inventory', label: 'Inventory', icon: Layers },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'shipping', label: 'Shipping', icon: Truck },
  { id: 'returns', label: 'Returns', icon: Undo2 },
  { id: 'refunds', label: 'Refunds', icon: Wallet },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'reviews', label: 'Reviews & ratings', icon: Star },
  { id: 'categories', label: 'Categories', icon: Boxes },
  { id: 'coupons', label: 'Coupons', icon: BadgePercent },
  { id: 'content', label: 'Story Builder', icon: BookOpen },
  { id: 'media', label: 'Media Library', icon: ImagePlus },
  { id: 'siteContent', label: 'Content Manager', icon: Pencil },
  { id: 'contact', label: 'Contact inquiries', icon: Mail },
  { id: 'loyalty', label: 'VIP & loyalty', icon: Users },
  { id: 'insights', label: 'Business insights', icon: BarChart3 },
  { id: 'campaign-performance', label: 'Campaign performance', icon: BadgePercent },
  { id: 'fulfillment', label: 'Fulfillment overview', icon: Truck },
  { id: 'publishing', label: 'Publishing workflow', icon: BookOpen }
];

const adminNavGroups: { label: string; tabs: AdminTab[] }[] = [
  { label: 'Workspace', tabs: ['overview', 'reports', 'notifications'] },
  { label: 'Catalog', tabs: ['products', 'catalogueQuality', 'categories', 'inventory'] },
  { label: 'Orders & service', tabs: ['orders', 'shipping', 'returns', 'refunds', 'fulfillment'] },
  { label: 'Customers & growth', tabs: ['customers', 'reviews', 'coupons', 'loyalty', 'campaign-performance', 'insights'] },
  { label: 'Storefront', tabs: ['content', 'siteContent', 'media', 'contact', 'publishing'] },
  { label: 'Administration', tabs: ['operations', 'activity', 'settings'] }
];

const ProductEditor: React.FC<{
  initial: ProductDraft;
  categories: StoreCategory[];
  saving: boolean;
  canManageMedia?: boolean;
  onSave: (product: ProductDraft) => Promise<void>;
  onClose: () => void;
}> = ({ initial, categories, saving, canManageMedia = false, onSave, onClose }) => {
  const [draft, setDraft] = useState<ProductDraft>(initial);
  const [imageError, setImageError] = useState('');
  const [formError, setFormError] = useState('');
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  const change = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setImageError('Choose a JPG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 350 * 1024) {
      setImageError('Image files must be 350 KB or smaller.');
      return;
    }
    setImageError('');
    const reader = new FileReader();
    reader.onerror = () => setImageError('The selected image could not be read.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setImageError('The selected image could not be read.');
        return;
      }
      const existingUploadSize = draft.images
        .filter((image) => image.startsWith('data:'))
        .reduce((total, image) => total + image.length, 0);
      if (existingUploadSize + reader.result.length > 420_000) {
        setImageError('Combined uploaded images exceed the supported size. Remove an image or use smaller files.');
        return;
      }
      const images = [...new Set([reader.result, ...draft.images])];
      setDraft((current) => ({ ...current, images, primaryImage: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim() || !draft.brand.trim() || !draft.category) {
      setFormError('Complete the product name, brand, and category.');
      return;
    }
    const normalizedSku = (draft.sku || '').trim().toUpperCase();
    if (normalizedSku && !/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(normalizedSku)) {
      setFormError('SKU must be 2–40 characters using letters, numbers, hyphens, or underscores.');
      return;
    }
    if (
      !Number.isFinite(draft.originalPrice) ||
      !Number.isFinite(draft.discountPrice) ||
      draft.originalPrice < 0 ||
      draft.discountPrice < 0 ||
      draft.discountPrice > draft.originalPrice ||
      !Number.isInteger(draft.stockQuantity) ||
      draft.stockQuantity < 0
    ) {
      setFormError('Prices and stock must be valid whole numbers; offer price cannot exceed MRP.');
      return;
    }
    const threshold = draft.lowStockThreshold ?? 10;
    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 10000) {
      setFormError('Low-stock alert threshold must be a whole number between 0 and 10,000.');
      return;
    }
    const cleanModelUrl = (draft.model3dUrl || '').trim();
    if (cleanModelUrl && !/^(https?:\/\/|\/).+\.gl(?:b|tf)(?:[?#].*)?$/i.test(cleanModelUrl)) {
      setFormError('3D model URL must point to a valid .glb or .gltf asset path.');
      return;
    }
    const images = Array.from(new Set(draft.images.map((item) => item.trim()).filter(Boolean)));
    const product: ProductDraft = {
      ...draft,
      sku: normalizedSku || createDraftSku(draft.category),
      isActive: draft.isActive !== false,
      lowStockThreshold: threshold,
      name: draft.name.trim(),
      brand: draft.brand.trim(),
      description: draft.description.trim(),
      tagline: draft.tagline.trim(),
      artisanOrigin: (draft.artisanOrigin || '').trim() || undefined,
      fabricDetails: (draft.fabricDetails || '').trim() || undefined,
      model3dUrl: cleanModelUrl,
      images,
      primaryImage: (draft.primaryImage && images.includes(draft.primaryImage)) ? draft.primaryImage : (images[0] || ''),
      inStock: draft.stockQuantity > 0,
      discountPercent: draft.originalPrice
        ? Math.max(0, Math.round((1 - draft.discountPrice / draft.originalPrice) * 100))
        : 0,
      highlights: draft.highlights.map((item) => item.trim()).filter(Boolean)
    };
    setFormError('');
    await onSave(product);
  };

  const calculatedDiscount =
    draft.originalPrice > 0 && draft.discountPrice >= 0 && draft.discountPrice <= draft.originalPrice
      ? Math.max(0, Math.round((1 - draft.discountPrice / draft.originalPrice) * 100))
      : 0;
  const threshold = draft.lowStockThreshold ?? 10;
  const stockBadge =
    draft.stockQuantity === 0
      ? { label: 'Out of stock', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
      : draft.stockQuantity <= threshold
        ? { label: 'Low stock alert', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
        : { label: 'Healthy stock', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };

  const fieldClass = 'mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#F6F1EC] px-3 py-2.5 text-sm text-[#30231f] outline-none transition focus:border-[#742D49] focus:ring-2 focus:ring-[#742D49]/10';
  const labelClass = 'text-[11px] font-semibold uppercase tracking-[.11em] text-[#79675e]';

  return (
    <Modal onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#C5A46D]">Catalog studio</p>
            <h2 className="mt-1 font-serif text-2xl text-[#32101E]">{initial.name ? 'Edit product' : 'Add a product'}</h2>
            <p className="mt-1 text-xs text-[#897970]">Product changes are saved to the live catalog.</p>
          </div>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="rounded-full p-2 text-[#806f65] hover:bg-[#f5eee8]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>Product name *
            <input autoFocus required maxLength={200} className={fieldClass} value={draft.name} onChange={(event) => change('name', event.target.value)} />
          </label>
          <div className={labelClass}>
            <div className="flex items-center justify-between">
              <span>SKU code</span>
              <button
                type="button"
                onClick={() => change('sku', createDraftSku(draft.category))}
                className="inline-flex items-center gap-1 text-[10px] font-semibold normal-case tracking-normal text-[#742D49] hover:underline"
              >
                <Sparkles className="h-3 w-3" />
                Auto-generate
              </button>
            </div>
            <input
              maxLength={40}
              placeholder="VY-BEAU-4821"
              className={`${fieldClass} font-mono uppercase`}
              value={draft.sku || ''}
              onChange={(event) =>
                change('sku', event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
              }
            />
          </div>
          <label className={labelClass}>Brand *
            <input required className={fieldClass} value={draft.brand} onChange={(event) => change('brand', event.target.value)} />
          </label>
          <label className={labelClass}>Category *
            <select required className={fieldClass} value={draft.category} onChange={(event) => change('category', event.target.value)}>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
            </select>
          </label>
          <label className={labelClass}>Collection / subcategory
            <input className={fieldClass} value={draft.subCategory} onChange={(event) => change('subCategory', event.target.value)} />
          </label>
          <label className={labelClass}>Product badge
            <input className={fieldClass} value={draft.badge || ''} onChange={(event) => change('badge', event.target.value)} placeholder="New arrival, Bestseller…" />
          </label>
          <label className={labelClass}>Sizes or volume options
            <input className={fieldClass} value={(draft.sizes || []).join(', ')} onChange={(event) => change('sizes', event.target.value.split(',').map((item) => item.trim()).filter(Boolean))} placeholder="30 ml, 50 ml, 100 ml" />
          </label>
          <div className={labelClass}>
            <span>Colors (one name | hex per line)</span>
            <textarea rows={2} className={fieldClass} value={(draft.colors || []).map((color) => `${color.name} | ${color.hex}`).join('\n')}
              onChange={(event) => change('colors', event.target.value.split('\n').map((line) => {
                const [name, hex] = line.split('|');
                return { name: name.trim(), hex: hex?.trim() || '#5B112B' };
              }).filter((color) => color.name))} placeholder={'Amber | #A46B3A\nRose | #A44D62'} />
            {(draft.colors || []).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 normal-case tracking-normal">
                {(draft.colors || []).map((color, idx) => (
                  <span key={`${color.name}-${idx}`} className="inline-flex items-center gap-1.5 rounded-full border border-[#E8DDD5] bg-white px-2 py-0.5 text-[10px] font-medium text-[#4a3630]">
                    <span className="h-2.5 w-2.5 rounded-full border border-black/15" style={{ backgroundColor: color.hex }} />
                    {color.name}
                  </span>
                ))}
              </div>
            )}
          </div>
          <label className={labelClass}>MRP (₹) *
            <input type="number" min="0" step="1" required className={fieldClass} value={draft.originalPrice} onChange={(event) => change('originalPrice', Number(event.target.value))} />
          </label>
          <div className={labelClass}>
            <div className="flex items-center justify-between">
              <span>Selling price (₹) *</span>
              {calculatedDiscount > 0 && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-emerald-800">
                  {calculatedDiscount}% off MRP
                </span>
              )}
            </div>
            <input type="number" min="0" step="1" required className={fieldClass} value={draft.discountPrice} onChange={(event) => change('discountPrice', Number(event.target.value))} />
          </div>
          <div className={labelClass}>
            <div className="flex items-center justify-between">
              <span>Available stock *</span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal ${stockBadge.cls}`}>
                {stockBadge.label}
              </span>
            </div>
            <input type="number" min="0" step="1" required className={fieldClass} value={draft.stockQuantity} onChange={(event) => change('stockQuantity', Number(event.target.value))} />
          </div>
          <label className={labelClass}>Low-stock alert threshold
            <input type="number" min="0" max="10000" step="1" className={fieldClass} value={draft.lowStockThreshold ?? 10} onChange={(event) => change('lowStockThreshold', Number(event.target.value))} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>Short note
            <input maxLength={180} className={fieldClass} value={draft.tagline} onChange={(event) => change('tagline', event.target.value)} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>Description
            <textarea rows={3} className={fieldClass} value={draft.description} onChange={(event) => change('description', event.target.value)} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>Image URLs (one per line)
            <textarea rows={2} className={fieldClass} value={draft.images.filter((image) => !image.startsWith('data:')).join('\n')}
              onChange={(event) => {
                const uploaded = draft.images.filter((image) => image.startsWith('data:'));
                const urls = event.target.value.split('\n').map((url) => url.trim()).filter(Boolean);
                const images = [...uploaded, ...urls];
                setDraft((current) => ({ ...current, images, primaryImage: current.primaryImage.startsWith('data:') ? current.primaryImage : images[0] || '' }));
              }} />
          </label>
          <div className="sm:col-span-2 rounded-xl border border-dashed border-[#d6c6b8] bg-[#F6F1EC] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[#45312c]">Product gallery &amp; 360° angle sequence</p>
                <p className="mt-1 text-xs text-[#887970]">Choose primary, hover swap, reorder angle sequence, or pick from the media library (350 KB max upload).</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canManageMedia && (
                  <button
                    type="button"
                    onClick={() => setMediaPickerOpen(true)}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#d8c6b8] bg-white px-4 py-2 text-xs font-semibold text-[#5B112B] hover:bg-[#faf4ef]"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Choose from library
                  </button>
                )}
                <label className="inline-flex cursor-pointer items-center justify-center rounded-full border border-[#d8c6b8] px-4 py-2 text-xs font-semibold text-[#5B112B] hover:bg-white">
                  Upload file
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={handleUpload} />
                </label>
              </div>
            </div>
            {draft.images.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {draft.images.map((img, idx) => {
                  const isPrimary = (draft.primaryImage || draft.images[0]) === img;
                  const isHover = (draft.secondaryImage || draft.images[1]) === img && !isPrimary;
                  const moveImage = (delta: -1 | 1) => {
                    const targetIdx = idx + delta;
                    if (targetIdx < 0 || targetIdx >= draft.images.length) return;
                    setDraft((current) => {
                      const next = [...current.images];
                      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
                      return { ...current, images: next };
                    });
                  };
                  return (
                    <div key={`${img.slice(0, 32)}-${idx}`} className={`rounded-xl border bg-white p-2 ${isPrimary ? 'border-[#5B112B] ring-1 ring-[#5B112B]/20' : 'border-[#E8DDD5]'}`}>
                      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-[#f5efea]">
                        <img src={img} alt={`Product media ${idx + 1}`} className="h-full w-full object-cover" />
                        <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[9px] font-semibold text-white">
                          #{idx + 1}
                        </span>
                        {isPrimary && (
                          <span className="absolute left-1.5 top-1.5 rounded-full bg-[#5B112B] px-2 py-0.5 text-[9px] font-bold text-white">
                            Primary
                          </span>
                        )}
                        {isHover && (
                          <span className="absolute left-1.5 top-1.5 rounded-full bg-[#C5A46D] px-2 py-0.5 text-[9px] font-bold text-[#32101E]">
                            Hover
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveImage(-1)}
                            aria-label={`Move image ${idx + 1} earlier`}
                            className="rounded border border-[#E8DDD5] p-1 text-[#5B112B] hover:bg-[#f6efe9] disabled:opacity-35"
                          >
                            <ChevronLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.images.length - 1}
                            onClick={() => moveImage(1)}
                            aria-label={`Move image ${idx + 1} later`}
                            className="rounded border border-[#E8DDD5] p-1 text-[#5B112B] hover:bg-[#f6efe9] disabled:opacity-35"
                          >
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        </div>
                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => change('primaryImage', img)}
                            className="font-semibold text-[#5B112B] hover:underline"
                          >
                            Primary
                          </button>
                        )}
                        {!isPrimary && !isHover && draft.images.length > 1 && (
                          <button
                            type="button"
                            onClick={() => change('secondaryImage', img)}
                            className="font-semibold text-[#8d6a35] hover:underline"
                          >
                            Hover
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((current) => {
                              const nextImages = current.images.filter((image) => image !== img);
                              return {
                                ...current,
                                images: nextImages,
                                primaryImage: current.primaryImage === img ? nextImages[0] || '' : current.primaryImage,
                                secondaryImage: current.secondaryImage === img ? undefined : current.secondaryImage
                              };
                            })
                          }
                          className="ml-auto font-medium text-rose-700 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {imageError && <p className="mt-2 text-xs text-rose-700">{imageError}</p>}
          </div>
          <label className={labelClass}>Artisan origin / provenance
            <input maxLength={160} placeholder="Varanasi, Jaipur, Kannauj…" className={fieldClass} value={draft.artisanOrigin || ''} onChange={(event) => change('artisanOrigin', event.target.value)} />
          </label>
          <label className={labelClass}>Material / craft specification
            <input maxLength={200} placeholder="100% Pure Katan Silk, 22K Gold Plated…" className={fieldClass} value={draft.fabricDetails || ''} onChange={(event) => change('fabricDetails', event.target.value)} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>Verified 3D model URL (.glb / .gltf · optional)
            <input type="text" maxLength={500} placeholder="https://…/creation.glb (shows interactive 3D only when valid)" className={fieldClass} value={draft.model3dUrl || ''} onChange={(event) => change('model3dUrl', event.target.value)} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>Product highlights (one per line)
            <textarea rows={3} className={fieldClass} value={draft.highlights.join('\n')} onChange={(event) => change('highlights', event.target.value.split('\n'))} />
          </label>
          <div className="sm:col-span-2 flex flex-wrap gap-5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#32101E]">
              <input
                type="checkbox"
                checked={draft.isActive !== false}
                onChange={(event) => change('isActive', event.target.checked)}
                className="accent-[#742D49]"
              />
              Active &amp; visible on storefront
            </label>
            {([
              ['featured', 'Feature on storefront'],
              ['isBestseller', 'Bestseller'],
              ['isNewArrival', 'New arrival'],
              ['isTrending', 'Trending collection'],
              ['isFlashSale', 'Festive / Flash edit']
            ] as const).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 text-xs text-[#594842]">
                <input type="checkbox" checked={Boolean(draft[key])} onChange={(event) => change(key, event.target.checked)} className="accent-[#742D49]" />
                {label}
              </label>
            ))}
          </div>
        </div>
        {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">{formError}</p>}
        <div className="flex justify-end gap-2 border-t border-[#E8DDD5] pt-4">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2.5 text-xs font-semibold text-[#796b63] hover:bg-[#f7f1ec]">Cancel</button>
          <button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-full bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#32101E] disabled:cursor-wait disabled:opacity-60">
            {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            {saving ? 'Saving…' : 'Save product'}
          </button>
        </div>
      </form>
      {canManageMedia && (
        <MediaPickerErrorBoundary open={mediaPickerOpen} onClose={() => setMediaPickerOpen(false)}>
          <Suspense fallback={null}>
            <MediaPickerModal
              open={mediaPickerOpen}
              onClose={() => setMediaPickerOpen(false)}
              onSelect={(asset) => {
                setDraft((current) => {
                  const images = Array.from(new Set([...current.images, asset.url]));
                  return {
                    ...current,
                    images,
                    primaryImage: current.primaryImage || asset.url
                  };
                });
                setMediaPickerOpen(false);
              }}
            />
          </Suspense>
        </MediaPickerErrorBoundary>
      )}
    </Modal>
  );
};

const Modal: React.FC<{ children: React.ReactNode; onClose: () => void; wide?: boolean }> = ({ children, onClose, wide = false }) => (
  <div role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose();
  }} className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#1b0c0e]/55 p-3 backdrop-blur-sm sm:p-6">
    <div role="dialog" aria-modal="true" className={`my-auto w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} rounded-2xl border border-white/60 bg-[#fffdfa] p-5 shadow-2xl sm:p-7`}>
      {children}
    </div>
  </div>
);

interface MediaPickerErrorBoundaryProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

interface MediaPickerErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
  message: string;
  retryKey: number;
}

class MediaPickerErrorBoundary extends React.Component<
  MediaPickerErrorBoundaryProps,
  MediaPickerErrorBoundaryState
> {
  state: MediaPickerErrorBoundaryState = {
    hasError: false,
    isChunkError: false,
    message: '',
    retryKey: 0
  };

  static getDerivedStateFromError(error: unknown): Partial<MediaPickerErrorBoundaryState> {
    const chunkError = isChunkLoadError(error);
    return {
      hasError: true,
      isChunkError: chunkError,
      message: chunkError
        ? 'A newer version of VYORA is available, or the media library could not be downloaded. Reload the page to continue.'
        : error instanceof Error && error.message
          ? error.message
          : 'Unable to open the media library.'
    };
  }

  componentDidUpdate(prevProps: MediaPickerErrorBoundaryProps) {
    if (
      this.state.hasError &&
      !this.state.isChunkError &&
      !prevProps.open &&
      this.props.open
    ) {
      this.setState((prev) => ({
        hasError: false,
        isChunkError: false,
        message: '',
        retryKey: prev.retryKey + 1
      }));
    }
  }

  componentDidCatch(error: unknown) {
    console.error('VYORA media picker render error:', error);
  }

  render() {
    if (this.state.hasError) {
      if (!this.props.open) {
        return null;
      }
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-picker-error-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) this.props.onClose();
          }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#1d0810]/65 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#eadcc5] bg-[#fcfaf7] p-6 text-center shadow-2xl space-y-3">
            <p id="media-picker-error-title" className="font-serif text-lg font-semibold text-[#32101E]">
              {this.state.isChunkError
                ? 'Update required to open media library'
                : 'Media library failed to load'}
            </p>
            <p className="text-xs text-[#7f6d65] leading-relaxed">{this.state.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {this.state.isChunkError ? (
                <button
                  type="button"
                  onClick={reloadPageForUpdatedAssets}
                  className="inline-flex items-center gap-2 rounded-full bg-[#5B112B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#32101E] cursor-pointer"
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
                  className="inline-flex items-center gap-2 rounded-full bg-[#5B112B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#32101E] cursor-pointer"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={this.props.onClose}
                className="inline-flex items-center gap-2 rounded-full border border-[#E8DDD5] bg-white px-4 py-2 text-xs font-semibold text-[#32101E] hover:bg-[#f7f1ec] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

interface AdminModuleErrorBoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface AdminModuleErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
  message: string;
}

class AdminModuleErrorBoundary extends React.Component<AdminModuleErrorBoundaryProps, AdminModuleErrorBoundaryState> {
  state: AdminModuleErrorBoundaryState = { hasError: false, isChunkError: false, message: '' };

  static getDerivedStateFromError(error: unknown): AdminModuleErrorBoundaryState {
    const chunkError = isChunkLoadError(error);
    return {
      hasError: true,
      isChunkError: chunkError,
      message: chunkError
        ? 'A newer version of VYORA is available, or this workspace module could not be downloaded. Reload the page to continue.'
        : error instanceof Error && error.message
          ? error.message
          : 'Unable to load this workspace module.'
    };
  }

  componentDidUpdate(prevProps: AdminModuleErrorBoundaryProps) {
    if (
      this.state.hasError &&
      !this.state.isChunkError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false, isChunkError: false, message: '' });
    }
  }

  componentDidCatch(error: Error) {
    console.error('VYORA admin module render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="rounded-2xl border border-[#E8DDD5] bg-white p-8 text-center space-y-3">
          <p className="font-serif text-lg font-semibold text-[#32101E]">
            {this.state.isChunkError
              ? 'Update required to open this module'
              : 'Workspace module failed to load'}
          </p>
          <p className="text-xs text-[#7f6d65]">{this.state.message}</p>
          {this.state.isChunkError ? (
            <button
              type="button"
              onClick={reloadPageForUpdatedAssets}
              className="inline-flex items-center gap-2 rounded-full bg-[#5B112B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#32101E] cursor-pointer"
            >
              Reload page
            </button>
          ) : (
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, isChunkError: false, message: '' })}
              className="inline-flex items-center gap-2 rounded-full bg-[#5B112B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#32101E] cursor-pointer"
            >
              Retry module
            </button>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

export const AdminDashboard: React.FC = () => {
  const {
    products, categories, saveCategory, removeCategory, orders, refreshOrders, refreshProducts,
    refreshCoupons, updateOrderStatus, updateOrderShipment, updateOrderPaymentStatus,
    addProduct, updateProduct, deleteProduct, currentUser, logout,
    setActivePage, addToast
  } = useStore();
  const canAccess = (permission: CmsPermission) => {
    if (currentUser?.role !== 'admin') return false;
    if (!currentUser.staffRole || currentUser.staffRole === 'super_admin') return true;
    return currentUser.permissions?.includes(permission) ?? false;
  };
  const tabPermission: Record<AdminTab, CmsPermission> = {
    overview:'view_overview',reports:'view_reports',operations:'manage_staff',activity:'view_audit_logs',notifications:'manage_notifications',settings:'manage_settings',products:'manage_products',catalogueQuality:'manage_products',inventory:'manage_inventory',
    orders:'manage_orders',shipping:'manage_shipping',returns:'manage_returns',refunds:'manage_refunds',customers:'manage_customers',reviews:'manage_reviews',
    categories:'manage_categories',coupons:'manage_coupons',content:'manage_cms',media:'manage_media',siteContent:'manage_cms',contact:'manage_contact',
    loyalty:'manage_customers',insights:'view_advanced_analytics','campaign-performance':'manage_campaigns',fulfillment:'manage_orders',publishing:'manage_cms'
  };
  const canAccessTab = (id: AdminTab) => id === 'fulfillment'
    ? canAccess('manage_orders') || canAccess('manage_shipping') || canAccess('manage_returns') || canAccess('manage_refunds')
    : id === 'content'
      ? canAccess('manage_cms') || canAccess('manage_banners')
      : canAccess(tabPermission[id]);
  const visibleNavigationGroups = adminNavGroups
    .map((group) => ({
      ...group,
      items: tabItems.filter((item) => group.tabs.includes(item.id) && canAccessTab(item.id))
    }))
    .filter((group) => group.items.length > 0);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const setNotificationCount = useCallback((count: number) => setNotificationUnreadCount(count), []);
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [adminProducts, setAdminProducts] = useState<Product[]>(products);
  const [inventoryData, setInventoryData] = useState<AdminInventorySummary | null>(null);
  const [catalogLoadError, setCatalogLoadError] = useState<string | null>(null);
  const [loadingInventory, setLoadingInventory] = useState(true);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [customerStats, setCustomerStats] = useState<{
    totalCustomers: number;
    activeCustomers: number;
    inactiveCustomers: number;
    totalLifetimeValue: number;
  } | null>(null);
  const [customersLoadError, setCustomersLoadError] = useState<string | null>(null);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [couponSummary, setCouponSummary] = useState<AdminCouponSummary | null>(null);
  const [couponsLoadError, setCouponsLoadError] = useState<string | null>(null);
  const [loadingCoupons, setLoadingCoupons] = useState(true);
  const [returnSummary, setReturnSummary] = useState<AdminReturnSummary | null>(null);
  const [returnsLoadError, setReturnsLoadError] = useState<string | null>(null);
  const [loadingReturns, setLoadingReturns] = useState(true);
  const [refundSummary, setRefundSummary] = useState<AdminRefundSummary | null>(null);
  const [refundsLoadError, setRefundsLoadError] = useState<string | null>(null);
  const [loadingRefunds, setLoadingRefunds] = useState(true);
  const [shipmentSummary, setShipmentSummary] = useState<AdminShipmentSummary | null>(null);
  const [shipmentsLoadError, setShipmentsLoadError] = useState<string | null>(null);
  const [loadingShipments, setLoadingShipments] = useState(true);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [ordersLoadError, setOrdersLoadError] = useState<string | null>(null);
  const [reviewSummary, setReviewSummary] = useState<AdminReviewSummary | null>(null);
  const [reviewsLoadError, setReviewsLoadError] = useState<string | null>(null);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLogsLoadError, setAuditLogsLoadError] = useState<string | null>(null);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(true);
  const [preselectedReturnForRefund, setPreselectedReturnForRefund] = useState<ReturnRequest | null>(null);
  const [inventoryFocusProductId, setInventoryFocusProductId] = useState<string | null>(null);
  const [productStockFilterPreset, setProductStockFilterPreset] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('all');
  const [analyticsGranularity, setAnalyticsGranularity] = useState<AnalyticsGranularity>('monthly');
  const [analyticsStartDate, setAnalyticsStartDate] = useState('');
  const [analyticsEndDate, setAnalyticsEndDate] = useState('');
  const [orderStatusPreset, setOrderStatusPreset] = useState('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(adminNavGroups.map((group) => [group.label, true]))
  );
  const [productModal, setProductModal] = useState<ProductDraft | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [orderDetails, setOrderDetails] = useState<Order | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState('');
  const [categoryDraft, setCategoryDraft] = useState<StoreCategory | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState('');
  const [categoryMediaPickerOpen, setCategoryMediaPickerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'product'; product: Product }
    | { type: 'category'; category: StoreCategory }
    | null
  >(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  const loadAnalytics = async (
    showLoading = false,
    overrides?: {
      range?: AnalyticsRange;
      granularity?: AnalyticsGranularity;
      startDate?: string;
      endDate?: string;
    }
  ) => {
    if (showLoading) setIsLoading(true);
    setAnalyticsError(null);
    if (!canAccess('view_reports')) {
      if (!canAccess('view_overview')) {
        setIsLoading(false);
        return;
      }
      try {
        const [summaryRes, overviewRes] = await Promise.all([api.adminSummary(), api.adminOverview()]);
        const monthlySeries = overviewRes.monthlySales.map((m) => ({
          key: m.month,
          label: m.month,
          revenue: m.revenue,
          orderRevenue: m.revenue,
          collectedRevenue: 0,
          pendingPayments: m.revenue,
          cancelledRevenue: 0,
          orders: m.orders,
          cancelled: 0
        }));
        const outOfStockCount = summaryRes.lowStock.filter((p) => p.stockQuantity === 0).length;
        setAnalytics({
          range: overrides?.range ?? analyticsRange,
          granularity: overrides?.granularity ?? analyticsGranularity,
          kpis: {
            recordedRevenue: overviewRes.stats.revenue,
            totalRevenue: overviewRes.stats.revenue,
            orderRevenue: overviewRes.stats.revenue,
            collectedRevenue: 0,
            pendingPayments: overviewRes.stats.revenue,
            completedRefunds: 0,
            netCollectedRevenue: 0,
            grossRevenue: overviewRes.stats.revenue,
            cancelledRevenue: 0,
            totalDiscounts: 0,
            totalOrders: overviewRes.stats.orders,
            totalCustomers: overviewRes.stats.customers,
            totalProducts: overviewRes.stats.products,
            pendingOrders: overviewRes.stats.pending,
            processingOrders: 0,
            shippedOrders: 0,
            deliveredOrders: 0,
            cancelledOrders: 0,
            lowStockProducts: overviewRes.stats.lowStock,
            outOfStockProducts: outOfStockCount,
            avgOrderValue: overviewRes.stats.orders ? Math.round(overviewRes.stats.revenue / overviewRes.stats.orders) : 0
          },
          comparison: {
            revenueChangePercent: null,
            recordedRevenueChangePercent: null,
            ordersChangePercent: null,
            customersChangePercent: null,
            previousRevenue: 0,
            previousOrders: 0,
            previousCustomers: 0
          },
          revenueSeries: monthlySeries,
          categorySales: [],
          bestSellers: [],
          recentOrders: summaryRes.recentOrders || [],
          recentCustomers: canAccess('manage_customers')
            ? overviewRes.customers.slice(0, 6).map((c) => ({
                id: c.id,
                name: c.name,
                email: c.email,
                phone: c.phone,
                clubTier: c.tier,
                createdAt: c.joined,
                orderCount: c.orders,
                totalSpent: c.spend
              }))
            : [],
          lowStock: summaryRes.lowStock || []
        });
      } catch (error) {
        const message = (error as Error).message || 'Unable to load workspace overview.';
        setAnalyticsError(message);
        addToast(`Could not load workspace overview: ${message}`, 'warning');
      } finally {
        setIsLoading(false);
      }
      return;
    }
    try {
      const data = await api.adminAnalytics({
        range: overrides?.range ?? analyticsRange,
        granularity: overrides?.granularity ?? analyticsGranularity,
        startDate: overrides?.startDate ?? analyticsStartDate,
        endDate: overrides?.endDate ?? analyticsEndDate
      });
      setAnalytics(data);
    } catch (error) {
      const message = (error as Error).message || 'Unable to load store analytics.';
      setAnalyticsError(message);
      addToast(`Could not load the admin analytics: ${message}`, 'warning');
    } finally {
      setIsLoading(false);
    }
  };

  const loadAdminCatalogAndInventory = async (showLoading = false) => {
    if (!canAccess('manage_products') && !canAccess('manage_inventory')) { setLoadingInventory(false); return; }
    if (showLoading) setLoadingInventory(true);
    setCatalogLoadError(null);
    const [catalogResult, invResult] = await Promise.allSettled([
      canAccess('manage_products') ? api.adminProducts() : Promise.resolve(null),
      canAccess('manage_inventory') ? api.adminInventory() : Promise.resolve(null)
    ]);
    const errors: string[] = [];
    if (catalogResult.status === 'fulfilled') {
      if (catalogResult.value) setAdminProducts(catalogResult.value.products);
    } else {
      errors.push(catalogResult.reason instanceof Error ? catalogResult.reason.message : 'Unable to load catalog products.');
    }
    if (invResult.status === 'fulfilled') {
      if (invResult.value) setInventoryData(invResult.value);
    } else {
      errors.push(invResult.reason instanceof Error ? invResult.reason.message : 'Unable to load inventory records.');
    }
    if (errors.length) {
      const message = errors.join('; ');
      setCatalogLoadError(message);
      addToast(`Could not load catalog inventory: ${message}`, 'warning');
    }
    setLoadingInventory(false);
  };

  const loadCustomersAndCoupons = async (showLoading = false) => {
    if (!canAccess('manage_customers') && !canAccess('manage_coupons')) { setLoadingCustomers(false); setLoadingCoupons(false); return; }
    if (showLoading) {
      setLoadingCustomers(true);
      setLoadingCoupons(true);
    }
    const [custResult, coupResult] = await Promise.allSettled([
      canAccess('manage_customers') ? api.adminCustomers() : Promise.resolve(null),
      canAccess('manage_coupons') ? api.adminCoupons() : Promise.resolve(null)
    ]);
    if (custResult.status === 'fulfilled') {
      if (custResult.value) {
        setCustomers(custResult.value.customers);
        setCustomerStats(custResult.value.stats);
      }
      setCustomersLoadError(null);
    } else {
      const msg = custResult.reason instanceof Error ? custResult.reason.message : 'Unable to load customer directory.';
      setCustomersLoadError(msg);
      addToast(`Could not load customer data: ${msg}`, 'warning');
    }
    if (coupResult.status === 'fulfilled') {
      if (coupResult.value) setCouponSummary(coupResult.value);
      setCouponsLoadError(null);
    } else {
      const msg = coupResult.reason instanceof Error ? coupResult.reason.message : 'Unable to load promotional coupons.';
      setCouponsLoadError(msg);
      addToast(`Could not load coupon data: ${msg}`, 'warning');
    }
    setLoadingCustomers(false);
    setLoadingCoupons(false);
  };

  const loadReturnsRefundsAndShipping = async (showLoading = false) => {
    if (!canAccess('manage_returns') && !canAccess('manage_refunds') && !canAccess('manage_shipping')) { setLoadingReturns(false); setLoadingRefunds(false); setLoadingShipments(false); return; }
    if (showLoading) {
      setLoadingReturns(true);
      setLoadingRefunds(true);
      setLoadingShipments(true);
    }
    const results = await Promise.allSettled([
        canAccess('manage_returns') ? api.adminReturns() : Promise.resolve(null),
        canAccess('manage_refunds') ? api.adminRefunds() : Promise.resolve(null),
        canAccess('manage_shipping') ? api.adminShipments() : Promise.resolve(null)
    ]);
    const [returnsResult, refundsResult, shippingResult] = results;
    if (returnsResult.status === 'fulfilled') {
      if (returnsResult.value) setReturnSummary(returnsResult.value);
      setReturnsLoadError(null);
    } else {
      setReturnsLoadError(returnsResult.reason instanceof Error ? returnsResult.reason.message : 'Unable to load return requests.');
    }
    if (refundsResult.status === 'fulfilled') {
      if (refundsResult.value) setRefundSummary(refundsResult.value);
      setRefundsLoadError(null);
    } else {
      setRefundsLoadError(refundsResult.reason instanceof Error ? refundsResult.reason.message : 'Unable to load refund records.');
    }
    if (shippingResult.status === 'fulfilled') {
      if (shippingResult.value) setShipmentSummary(shippingResult.value);
      setShipmentsLoadError(null);
    } else {
      const msg = shippingResult.reason instanceof Error ? shippingResult.reason.message : 'Unable to load shipments.';
      setShipmentsLoadError(msg);
      addToast(`Could not load shipping data: ${msg}`, 'warning');
    }
    if (returnsResult.status === 'rejected' || refundsResult.status === 'rejected') {
      const failures = [returnsResult, refundsResult]
        .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
        .map((result) => result.reason instanceof Error ? result.reason.message : 'Unknown error');
      addToast(`Could not load returns or refunds: ${failures.join('; ')}`, 'warning');
    }
    setLoadingReturns(false);
    setLoadingRefunds(false);
    setLoadingShipments(false);
  };

  const loadOrders = async (showLoading = false) => {
    if (!canAccess('manage_orders')) {
      setLoadingOrders(false);
      return;
    }
    if (showLoading) setLoadingOrders(true);
    setOrdersLoadError(null);
    try {
      await refreshOrders();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to load store orders.';
      setOrdersLoadError(msg);
      addToast(`Could not load orders: ${msg}`, 'warning');
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadReviews = async (showLoading = false) => {
    if (!canAccess('manage_reviews')) { setLoadingReviews(false); return; }
    if (showLoading) setLoadingReviews(true);
    try {
      const res = await api.adminReviews();
      setReviewSummary(res);
      setReviewsLoadError(null);
    } catch (error) {
      setReviewsLoadError(error instanceof Error ? error.message : 'Unable to load product reviews.');
    } finally {
      setLoadingReviews(false);
    }
  };

  const loadAuditLogs = async (showLoading = false) => {
    if (!canAccess('view_audit_logs')) { setLoadingAuditLogs(false); return; }
    if (showLoading) setLoadingAuditLogs(true);
    try {
      const res = await api.adminAuditLogs(1, 6);
      setAuditLogs(res.logs || []);
      setAuditLogsLoadError(null);
    } catch (error) {
      setAuditLogsLoadError(error instanceof Error ? error.message : 'Unable to load recent activity logs.');
    } finally {
      setLoadingAuditLogs(false);
    }
  };

  useEffect(() => {
    if (!canAccessTab(tab)) {
      const firstAllowed = visibleNavigationGroups[0]?.items[0]?.id;
      if (firstAllowed) setTab(firstAllowed);
    }
  }, [currentUser?.staffRole, currentUser?.permissions]);

  useEffect(() => {
    if (adminProducts.length === 0 && products.length > 0) {
      setAdminProducts(products);
    }
  }, [products, adminProducts.length]);

  useEffect(() => {
    void loadAnalytics(true);
    void loadAdminCatalogAndInventory(true);
    void loadCustomersAndCoupons(true);
    void loadReturnsRefundsAndShipping(true);
    void loadReviews(true);
    void loadAuditLogs(true);
    void loadOrders(true);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (analyticsRange === 'custom' && !analyticsStartDate) return;
    void loadAnalytics(false, {
      range: analyticsRange,
      granularity: analyticsGranularity,
      startDate: analyticsStartDate,
      endDate: analyticsEndDate
    });
  }, [analyticsRange, analyticsGranularity, analyticsStartDate, analyticsEndDate]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([
      loadAnalytics(false),
      loadAdminCatalogAndInventory(false),
      loadCustomersAndCoupons(false),
      loadReturnsRefundsAndShipping(false),
      loadReviews(false),
      loadAuditLogs(false),
      loadOrders(false),
      canAccess('manage_products') ? refreshProducts().catch((error: Error) => {
        addToast(`Could not refresh storefront products: ${error.message}`, 'warning');
      }) : Promise.resolve(),
      canAccess('manage_coupons') ? refreshCoupons().catch((error: Error) => {
        addToast(`Could not refresh coupons: ${error.message}`, 'warning');
      }) : Promise.resolve()
    ]);
    setIsRefreshing(false);
  };

  const chooseTab = (next: AdminTab) => {
    if (!canAccessTab(next)) return;
    setTab(next);
    const parentGroup = adminNavGroups.find((group) => group.tabs.includes(next));
    if (parentGroup) {
      setExpandedGroups((prev) => ({ ...prev, [parentGroup.label]: true }));
    }
    setMobileMenuOpen(false);
  };

  const startNewProduct = () => {
    setEditingProductId(null);
    setProductModal(emptyProduct(categories[0]?.id || 'beauty'));
  };

  const saveProduct = async (product: ProductDraft) => {
    setSavingProduct(true);
    const succeeded = editingProductId
      ? await updateProduct({ ...product, id: editingProductId })
      : await addProduct(product);
    setSavingProduct(false);
    if (succeeded) {
      setProductModal(null);
      setEditingProductId(null);
      await Promise.all([loadAdminCatalogAndInventory(false), loadAnalytics(false)]);
    }
  };

  const handleToggleProductVisibility = async (product: Product, nextActive: boolean) => {
    try {
      const { product: updated } = await api.toggleProductVisibility(product.id, nextActive);
      setAdminProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      await Promise.all([refreshProducts(), loadAdminCatalogAndInventory(false), loadAnalytics(false)]);
      addToast(
        nextActive
          ? `"${updated.name}" is now active on the storefront.`
          : `"${updated.name}" has been hidden from the storefront.`
      );
    } catch (error) {
      addToast(`Could not update product visibility: ${(error as Error).message}`, 'warning');
    }
  };

  const handleAdjustStock = async (data: {
    productId: string;
    adjustment: number;
    reason: Exclude<InventoryAdjustmentReason, 'order_sale' | 'order_cancel_restock' | 'return_restock'>;
    note?: string;
  }): Promise<boolean> => {
    try {
      const { product: updated } = await api.adjustInventory(data);
      setAdminProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      await Promise.all([refreshProducts(), loadAdminCatalogAndInventory(false), loadAnalytics(false)]);
      addToast(
        `Inventory updated for "${updated.name}" (Stock: ${updated.stockQuantity}).`
      );
      return true;
    } catch (error) {
      addToast(`Could not adjust stock: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const handleUpdateThreshold = async (productId: string, threshold: number): Promise<boolean> => {
    try {
      const { product: updated } = await api.updateProductThreshold(productId, threshold);
      setAdminProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      await Promise.all([refreshProducts(), loadAdminCatalogAndInventory(false), loadAnalytics(false)]);
      addToast(`Low-stock alert threshold set to ≤ ${threshold} for "${updated.name}".`);
      return true;
    } catch (error) {
      addToast(`Could not update threshold: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const handleFetchInventoryLogs = async (params?: {
    productId?: string;
    reason?: string;
    search?: string;
  }) => {
    try {
      const res = await api.inventoryLogs({ ...params, limit: 200 });
      return res.logs;
    } catch (error) {
      addToast(`Could not load inventory logs: ${(error as Error).message}`, 'warning');
      return [];
    }
  };

  const handleStatusChange = async (orderId: string, status: OrderStatus, note?: string) => {
    setUpdatingOrderId(orderId);
    const succeeded = await updateOrderStatus(orderId, status, note);
    setUpdatingOrderId('');
    if (succeeded) {
      await Promise.all([
        loadAnalytics(false),
        loadReturnsRefundsAndShipping(false),
        ...(status === 'cancelled' ? [loadAdminCatalogAndInventory(false), refreshProducts()] : [])
      ]);
    }
    return succeeded;
  };

  const handleShipmentUpdate = async (orderId: string, shipment: OrderShipmentInfo) => {
    const succeeded = await updateOrderShipment(orderId, shipment);
    if (succeeded) {
      await Promise.all([loadAnalytics(false), loadReturnsRefundsAndShipping(false), refreshOrders()]);
    }
    return succeeded;
  };

  const handlePaymentStatusUpdate = async (
    orderId: string,
    paymentStatus: Order['paymentStatus'],
    note?: string
  ) => {
    setUpdatingOrderId(orderId);
    const succeeded = await updateOrderPaymentStatus(orderId, paymentStatus, note);
    setUpdatingOrderId('');
    if (succeeded) {
      await Promise.all([loadAnalytics(false), loadReturnsRefundsAndShipping(false)]);
    }
    return succeeded;
  };

  const handleUpdateReturnStatus = async (
    returnId: string,
    status: ReturnStatus,
    adminNotes?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      await api.updateReturnStatus(returnId, status, adminNotes);
      await loadReturnsRefundsAndShipping(false);
      addToast(`Return ${returnId} updated to ${status.replace(/_/g, ' ')}.`);
      return { ok: true };
    } catch (error) {
      const msg = (error as Error).message || 'Could not update return status';
      addToast(`Could not update return status: ${msg}`, 'warning');
      return { ok: false, error: msg };
    }
  };

  const handleInspectReturnItems = async (
    returnId: string,
    items: {
      productId: string;
      receivedQuantity: number;
      restockableQuantity: number;
      damagedQuantity: number;
    }[],
    adminNotes?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      await api.inspectReturnItems(returnId, items, adminNotes);
      await Promise.all([
        loadReturnsRefundsAndShipping(false),
        loadAdminCatalogAndInventory(false),
        refreshProducts(),
        loadAnalytics(false)
      ]);
      addToast(`Inspection recorded and eligible stock restored for ${returnId}.`);
      return { ok: true };
    } catch (error) {
      const msg = (error as Error).message || 'Could not complete return inspection';
      addToast(`Could not complete return inspection: ${msg}`, 'warning');
      return { ok: false, error: msg };
    }
  };

  const handleProcessRefund = async (payload: {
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
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const { refund } = await api.processRefund(payload);
      await Promise.all([loadReturnsRefundsAndShipping(false), loadAnalytics(false), refreshOrders()]);
      addToast(`Refund ${refund.id} saved (${refund.status.replace(/_/g, ' ')}).`);
      return { ok: true };
    } catch (error) {
      const msg = (error as Error).message || 'Refund submission failed';
      await loadReturnsRefundsAndShipping(false);
      addToast(`Refund error: ${msg}`, 'warning');
      return { ok: false, error: msg };
    }
  };

  const handleUpdateRefund = async (
    refundId: string,
    payload: {
      status: Extract<RefundStatus, 'manually_completed' | 'failed'>;
      referenceId?: string;
      notes?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const { refund } = await api.updateRefund(refundId, payload);
      await Promise.all([loadReturnsRefundsAndShipping(false), loadAnalytics(false), refreshOrders()]);
      addToast(`Refund ${refund.id} marked ${refund.status.replace(/_/g, ' ')}.`);
      return { ok: true };
    } catch (error) {
      const msg = (error as Error).message || 'Could not update refund';
      addToast(`Could not update refund: ${msg}`, 'warning');
      return { ok: false, error: msg };
    }
  };

  const handleSyncRazorpayRefund = async (
    refundId: string,
    options?: { verifyOnly?: boolean; simulateAdvance?: 'processed' | 'failed' }
  ): Promise<{ ok: boolean; error?: string; verifiedAbsent?: boolean }> => {
    try {
      const result = await api.syncRazorpayRefund(refundId, options);
      await Promise.all([loadReturnsRefundsAndShipping(false), loadAnalytics(false), refreshOrders()]);
      addToast(
        result.verifiedAbsent
          ? `Verified no Razorpay refund exists for ${refundId}.`
          : `Razorpay status synced: ${result.refund.status.replace(/_/g, ' ')}.`
      );
      return { ok: true, verifiedAbsent: result.verifiedAbsent };
    } catch (error) {
      const msg = (error as Error).message || 'Could not verify Razorpay refund status';
      await loadReturnsRefundsAndShipping(false);
      addToast(`Could not verify Razorpay refund status: ${msg}`, 'warning');
      return { ok: false, error: msg };
    }
  };

  const handleReconcileRollbackRefund = async (
    rollbackId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const { rollbackRefund } = await api.reconcileRollbackRefund(rollbackId);
      await loadReturnsRefundsAndShipping(false);
      addToast(`Rollback refund ${rollbackRefund.id} synced (${rollbackRefund.status}).`);
      return { ok: true };
    } catch (error) {
      const msg = (error as Error).message || 'Could not reconcile rollback refund';
      addToast(`Could not reconcile rollback refund: ${msg}`, 'warning');
      return { ok: false, error: msg };
    }
  };

  const handleReconcileUnmatchedRefund = async (
    gatewayRefundId: string,
    payload: { refundId?: string; orderId?: string; returnId?: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const { refund } = await api.reconcileUnmatchedRefund(gatewayRefundId, payload);
      await Promise.all([loadReturnsRefundsAndShipping(false), loadAnalytics(false), refreshOrders()]);
      addToast(`External Razorpay refund ${gatewayRefundId} reconciled to ${refund.id}.`);
      return { ok: true };
    } catch (error) {
      const msg = (error as Error).message || 'Could not reconcile external refund';
      addToast(`Could not reconcile external refund: ${msg}`, 'warning');
      return { ok: false, error: msg };
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingTarget(true);
    let ok = false;
    if (deleteTarget.type === 'product') {
      ok = await deleteProduct(deleteTarget.product.id);
    } else {
      ok = await removeCategory(deleteTarget.category.id);
    }
    setDeletingTarget(false);
    if (ok) {
      setDeleteTarget(null);
      await Promise.all([loadAdminCatalogAndInventory(false), loadAnalytics(false)]);
    }
  };

  const isAllowedCategoryImage = (rawUrl: string, unchangedOriginalUrl = '') => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return true;
    if (unchangedOriginalUrl && trimmed === unchangedOriginalUrl.trim() && trimmed.startsWith('/assets/')) {
      return true;
    }
    if (trimmed.startsWith('/api/media/')) {
      return trimmed.length > '/api/media/'.length && !/\s/.test(trimmed) && !trimmed.includes('..');
    }
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const startCategory = (category?: StoreCategory) => {
    setEditingCategoryId(category?.id || '');
    setCategoryError('');
    setCategoryDraft(category
      ? { ...category }
      : { id: '', label: '', description: '', image: '' });
  };

  const saveCategoryForm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!categoryDraft) return;
    const cleanLabel = categoryDraft.label.trim();
    const cleanDescription = categoryDraft.description.trim();
    const cleanImage = categoryDraft.image.trim();
    const existingCategory = editingCategoryId
      ? categories.find((item) => item.id === editingCategoryId)
      : undefined;

    if (cleanLabel.length < 2 || cleanLabel.length > 100) {
      setCategoryError('Category name must be between 2 and 100 characters.');
      return;
    }
    if (!isAllowedCategoryImage(cleanImage, existingCategory?.image || '')) {
      setCategoryError('Use a valid https://, http://, or internal /api/media/ image URL.');
      return;
    }

    const slug = editingCategoryId || categoryDraft.id || cleanLabel
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(slug) || slug === 'all') {
      setCategoryError('Category name must produce a valid identifier of at least 2 alphanumeric characters.');
      return;
    }

    setCategoryError('');
    setSavingCategory(true);
    const saved = await saveCategory(
      { id: slug, label: cleanLabel, description: cleanDescription, image: cleanImage },
      !editingCategoryId
    );
    setSavingCategory(false);
    if (saved) {
      setCategoryDraft(null);
      setCategoryError('');
    }
  };

  const handleInspectCustomer = async (customerId: string): Promise<AdminCustomerDetail | null> => {
    try {
      return await api.adminCustomer(customerId);
    } catch (error) {
      addToast(`Could not load customer details: ${(error as Error).message}`, 'warning');
      return null;
    }
  };

  const handleToggleCustomerStatus = async (
    customer: AdminCustomer,
    nextActive: boolean
  ): Promise<boolean> => {
    try {
      const { customer: updated } = await api.updateCustomerStatus(customer.id, nextActive);
      setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      await loadCustomersAndCoupons(false);
      addToast(
        nextActive
          ? `"${updated.name}" account has been activated.`
          : `"${updated.name}" account has been deactivated.`
      );
      return true;
    } catch (error) {
      addToast(`Could not update customer status: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const handleCreateCoupon = async (coupon: Coupon): Promise<boolean> => {
    try {
      const { coupon: created } = await api.addCoupon(coupon);
      await Promise.all([loadCustomersAndCoupons(false), refreshCoupons()]);
      addToast(`Coupon "${created.code}" created.`);
      return true;
    } catch (error) {
      addToast(`Could not create coupon: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const handleUpdateCoupon = async (code: string, coupon: Coupon): Promise<boolean> => {
    try {
      const { coupon: updated } = await api.updateCoupon(code, coupon);
      await Promise.all([loadCustomersAndCoupons(false), refreshCoupons()]);
      addToast(`Coupon "${updated.code}" updated.`);
      return true;
    } catch (error) {
      addToast(`Could not update coupon: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const handleToggleCouponStatus = async (code: string, nextActive: boolean): Promise<boolean> => {
    try {
      const { coupon: updated } = await api.toggleCouponStatus(code, nextActive);
      await Promise.all([loadCustomersAndCoupons(false), refreshCoupons()]);
      addToast(
        nextActive
          ? `Coupon "${updated.code}" activated.`
          : `Coupon "${updated.code}" paused.`
      );
      return true;
    } catch (error) {
      addToast(`Could not update coupon status: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const handleDeleteCoupon = async (code: string): Promise<boolean> => {
    try {
      await api.deleteCoupon(code);
      await Promise.all([loadCustomersAndCoupons(false), refreshCoupons()]);
      addToast(`Coupon "${code}" deleted.`, 'info');
      return true;
    } catch (error) {
      addToast(`Could not delete coupon: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const handleModerateReview = async (
    reviewId: string,
    status: ReviewModerationStatus,
    adminNote?: string
  ): Promise<boolean> => {
    try {
      await api.updateAdminReview(reviewId, { status, adminNote });
      await Promise.all([loadReviews(false), refreshProducts()]);
      addToast(`Review status updated to ${status}.`);
      return true;
    } catch (error) {
      addToast(`Could not update review: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const handleDeleteReview = async (reviewId: string): Promise<boolean> => {
    try {
      await api.deleteAdminReview(reviewId);
      await Promise.all([loadReviews(false), refreshProducts()]);
      addToast('Review permanently deleted.');
      return true;
    } catch (error) {
      addToast(`Could not delete review: ${(error as Error).message}`, 'warning');
      return false;
    }
  };

  const inventoryAlertCount =
    (inventoryData?.summary.lowStockCount ?? 0) + (inventoryData?.summary.outOfStockCount ?? 0);
  const pendingReturnsCount = returnSummary?.stats.pendingReturns ?? 0;
  const pendingRefundsCount = refundSummary?.stats.pendingRefunds ?? 0;
  const pendingReviewsCount = reviewSummary?.stats.pendingReviews ?? 0;
  const roleDisplayLabel = (currentUser?.staffRole || 'super_admin')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

  const cardClass = 'min-w-0 rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_8px_24px_rgba(47,20,20,.035)]';

  return (
    <div className="vyora-admin-shell min-h-screen bg-[#F6F1EC] text-[#32101E] lg:flex">
      {mobileMenuOpen && <button aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 z-30 bg-[#1a0b0d]/45 lg:hidden" />}
      <aside className={`admin-sidebar fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-[#E8DDD5] bg-[#fffdfa] px-4 py-5 transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[260px]'} ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className={`flex items-center gap-3 px-2 ${sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''}`}>
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#5B112B] text-[#C5A46D]"><Flower2 className="h-5 w-5" /></div>
          <div className={sidebarCollapsed ? 'lg:hidden' : ''}>
            <p className="font-serif text-lg font-bold tracking-[.14em] text-[#32101E]">VYORA</p>
            <p className="text-[9px] uppercase tracking-[.2em] text-[#9b8174]">Atelier · Admin</p>
          </div>
          <button type="button" aria-label="Close menu" onClick={() => setMobileMenuOpen(false)} className="ml-auto rounded-lg p-2 text-[#8e7c73] lg:hidden"><X className="h-4 w-4" /></button>
        </div>

        <nav aria-label="Admin navigation" className="mt-7 flex-1 space-y-4 overflow-y-auto pr-1">
          {visibleNavigationGroups.map((group) => {
            const isExpanded = sidebarCollapsed || expandedGroups[group.label] !== false;
            return (
            <div key={group.label}>
              {!sidebarCollapsed && (
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.label]: !isExpanded }))}
                  className="admin-nav-group-toggle mb-1.5 flex w-full cursor-pointer select-none items-center justify-between rounded-lg px-3 py-1 text-[9px] font-bold uppercase tracking-[.19em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D]"
                >
                  <span>{group.label}</span>
                  {isExpanded ? <ChevronDown className="h-3 w-3 opacity-80" /> : <ChevronRight className="h-3 w-3 opacity-80" />}
                </button>
              )}
              {isExpanded && (
              <div className="space-y-1">
                {group.items.map(({ id, label, icon: Icon }) => {
                  const badge = id === 'notifications'
                    ? notificationUnreadCount
                    : id === 'orders'
                      ? orders.length
                      : id === 'returns'
                        ? pendingReturnsCount
                        : id === 'refunds'
                          ? pendingRefundsCount
                          : id === 'reviews'
                            ? pendingReviewsCount
                            : id === 'inventory'
                              ? inventoryAlertCount
                              : 0;
                  const badgeLabel = id === 'notifications'
                    ? `${badge} unread`
                    : id === 'orders'
                      ? `${badge} orders`
                      : id === 'returns'
                        ? `${badge} pending returns`
                        : id === 'refunds'
                          ? `${badge} pending refunds`
                          : id === 'reviews'
                            ? `${badge} pending reviews`
                            : `${badge} inventory alerts`;
                  return <button type="button" key={id} title={sidebarCollapsed ? label : undefined} aria-label={`${label}${badge > 0 ? `, ${badgeLabel}` : ''}`} aria-current={tab === id ? 'page' : undefined} onClick={() => chooseTab(id)}
                    className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''} ${tab === id ? 'bg-[#5B112B] text-white shadow-md shadow-[#5B112B]/15' : 'text-[#71615a] hover:bg-[#f7f0eb] hover:text-[#4c1b27]'}`}>
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className={`min-w-0 flex-1 truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{label}</span>
                    {badge > 0 && <span className={`${sidebarCollapsed ? 'ml-auto px-2 lg:absolute lg:-right-1 lg:-top-1 lg:ml-0 lg:min-w-4 lg:px-1' : 'ml-auto px-2'} rounded-full py-0.5 text-[9px] font-bold ${tab === id ? 'bg-white/20 text-white' : id === 'notifications' ? 'bg-[#E8DDD5] text-[#742D49]' : id === 'returns' || id === 'refunds' || id === 'inventory' ? 'bg-amber-100 text-amber-800' : 'bg-[#F6F1EC] text-[#742D49]'}`}>{badge > 99 ? '99+' : badge}</span>}
                  </button>;
                })}
              </div>
              )}
            </div>
            );
          })}
        </nav>
        <div className={`admin-sidebar-note mt-auto rounded-2xl border border-[#E8DDD5] bg-[#fbf7f2] p-4 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
          <div className="flex items-center gap-2 text-[#8d6a35]"><ShieldCheck className="h-4 w-4" /><span className="text-[10px] font-bold uppercase tracking-[.1em]">Private workspace</span></div>
          <p className="mt-2 text-[11px] leading-5 text-[#817269]">Catalog and order controls are available to verified store administrators only.</p>
          <button type="button" onClick={() => { setActivePage('shop'); window.scrollTo({ top: 0 }); }}
            className="mt-3 inline-flex items-center gap-2 text-[11px] font-semibold text-[#5B112B] hover:underline">
            View storefront <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="admin-topbar sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-[#E8DDD5] bg-[#fffdfa]/95 px-4 backdrop-blur sm:px-7 lg:px-9">
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Open menu" onClick={() => setMobileMenuOpen(true)} className="rounded-xl border border-[#E8DDD5] p-2 text-[#634e46] lg:hidden"><Menu className="h-4 w-4" /></button>
            <button type="button" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)} className="hidden rounded-lg border border-[#E8DDD5] p-2 text-[#806f65] transition hover:bg-[#F6F1EC] lg:grid lg:place-items-center">
              {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[.19em] text-[#C5A46D]">{adminNavGroups.find((group) => group.tabs.includes(tab))?.label || 'Store workspace'} · VYORA</p>
              <h1 className="font-serif text-[17px] leading-tight text-[#32101E]">{tabItems.find((item) => item.id === tab)?.label}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <AdminGlobalSearch user={currentUser} onSelect={(result) => {
              const destination = result.targetTab as AdminTab;
              if (!tabPermission[destination] || !canAccess(tabPermission[destination])) return;
              if (result.type === 'Order') {
                const order = orders.find((item) => item.id === result.id);
                if (order) setOrderDetails(order);
              }
              if (result.type === 'Product') {
                const product = adminProducts.find((item) => item.id === result.id);
                if (product) { setEditingProductId(product.id); setProductModal({ ...product }); }
              }
              chooseTab(destination);
            }} />
            <AdminNotificationButton user={currentUser} unreadCount={notificationUnreadCount} onNavigate={(destination) => {
              const next = destination as AdminTab;
              if (tabPermission[next] && canAccess(tabPermission[next])) chooseTab(next);
            }} />
            <button type="button" disabled={isRefreshing} onClick={() => void handleRefresh()} aria-label="Refresh dashboard data"
              className="rounded-full border border-[#e9ded5] p-2.5 text-[#755f56] transition hover:bg-[#f7f0eb] disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
            <div className="hidden text-right sm:block">
              <div className="flex items-center justify-end gap-1.5">
                <p className="text-xs font-semibold text-[#49312b]">{currentUser?.name || 'Store administrator'}</p>
                <span className="rounded-full border border-[#dfc8a2] bg-[#f5eee0] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#5B112B]">
                  {roleDisplayLabel}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-[#9a897f]">{currentUser?.email}</p>
            </div>
            <button type="button" onClick={() => void logout()} title="Sign out" aria-label="Sign out"
              className="inline-flex items-center gap-2 rounded-full border border-[#E8DDD5] px-3 py-2 text-[11px] font-semibold text-[#795d55] hover:border-[#d8c4b8] hover:bg-[#faf4ef]">
              <LogOut className="h-3.5 w-3.5" /><span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1480px] space-y-6 px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          <AdminModuleErrorBoundary resetKey={tab}>
          <Suspense fallback={<div className="rounded-2xl border border-[#E8DDD5] bg-white p-8 text-center text-sm text-[#806f65]">Loading workspace module...</div>}>
          {!canAccessTab(tab) ? (
            <div className="rounded-2xl border border-[#E8DDD5] bg-white p-8 text-center space-y-2">
              <p className="font-serif text-lg font-semibold text-[#32101E]">Access restricted</p>
              <p className="text-xs text-[#7f6d65]">Your current administrator role does not include permission to view this workspace module.</p>
            </div>
          ) : (
            <>
          {canAccess('manage_notifications') && tab !== 'overview' && <AdminNotifications
            mode={tab === 'notifications' ? 'full' : 'hidden'}
            onUnreadCountChange={setNotificationCount}
            onNavigate={(target) => chooseTab(target as AdminTab)}
            canNavigate={(target) => canAccessTab(target as AdminTab)}
          />}
          {tab === 'content' && <AdminStoryBuilder canManageBanners={canAccess('manage_banners')} canManageCms={canAccess('manage_cms')} />}
          {tab === 'media' && <AdminMediaLibrary />}
          {tab === 'siteContent' && <AdminCmsContent />}
          {tab === 'operations' && <AdminOperations key={tab} currentUser={currentUser} initialView="staff" />}
          {tab === 'activity' && <AdminOperations key={tab} currentUser={currentUser} initialView="activity" />}
          {tab === 'settings' && <div className="space-y-5"><AdminGeneralSettingsPanel />{canAccess('manage_notifications') && <AdminNotificationPreferences />}<AdminSecuritySettings currentUser={currentUser} /></div>}

          {tab === 'loyalty' && <AdminLoyalty />}
          {tab === 'insights' && <AdminInsights analytics={analytics} />}
          {tab === 'campaign-performance' && <AdminCampaignPerformance />}
          {tab === 'fulfillment' && (
            <AdminFulfillment
              allowed={{
                returns: canAccess('manage_returns'),
                refunds: canAccess('manage_refunds'),
                shipping: canAccess('manage_shipping')
              }}
            />
          )}
          {tab === 'publishing' && <AdminPublishingWorkflow />}
          {tab === 'catalogueQuality' && <AdminCatalogueQuality liveProducts={adminProducts} />}
          {tab === 'contact' && <AdminContactInquiries />}
          {tab === 'reports' && (
            <AdminReports
              analytics={analytics}
              orders={canAccess('manage_orders') ? orders : []}
              products={adminProducts}
              categories={categories}
              loading={isLoading}
              loadError={analyticsError}
              onRetry={() => void loadAnalytics(true)}
              range={analyticsRange}
              granularity={analyticsGranularity}
              startDate={analyticsStartDate}
              endDate={analyticsEndDate}
              onRangeChange={setAnalyticsRange}
              onGranularityChange={setAnalyticsGranularity}
              onStartDateChange={setAnalyticsStartDate}
              onEndDateChange={setAnalyticsEndDate}
              onOpenProduct={(id) => {
                setProductStockFilterPreset('all');
                const found = adminProducts.find((item) => item.id === id);
                if (found) {
                  setEditingProductId(found.id);
                  setProductModal({ ...found });
                }
                chooseTab('products');
              }}
              onOpenCategory={() => chooseTab('categories')}
              canAccess={canAccess}
            />
          )}
          {tab === 'overview' && (
            <AdminOverview
              analytics={analytics}
              loading={isLoading}
              loadError={analyticsError}
              onRetry={() => void loadAnalytics(true)}
              range={analyticsRange}
              granularity={analyticsGranularity}
              startDate={analyticsStartDate}
              endDate={analyticsEndDate}
              onRangeChange={setAnalyticsRange}
              onGranularityChange={setAnalyticsGranularity}
              onStartDateChange={setAnalyticsStartDate}
              onEndDateChange={setAnalyticsEndDate}
              onStartNewProduct={startNewProduct}
              onNavigateOrders={(statusFilter = 'all') => {
                setOrderStatusPreset(statusFilter);
                chooseTab('orders');
              }}
              onNavigateProducts={(nextStock = 'all') => {
                setProductStockFilterPreset(nextStock);
                chooseTab('products');
              }}
              onInspectOrder={(order) => {
                setOrderDetails(order);
                chooseTab('orders');
              }}
              allowedQuickTabs={(['reports','content','media','contact'] as const).filter((target) => canAccessTab(target))}
              onOpenTab={(target) => chooseTab(target)}
              canAddProduct={canAccess('manage_products')}
              canReviewOrders={canAccess('manage_orders')}
              canViewLowStock={canAccess('manage_products') || canAccess('manage_inventory')}
              returnStats={returnSummary?.stats}
              refundStats={refundSummary?.stats}
              canViewReturns={canAccess('manage_returns')}
              canViewRefunds={canAccess('manage_refunds')}
              canViewReports={canAccess('view_reports')}
              onNavigateReturns={() => chooseTab('returns')}
              onNavigateRefunds={() => chooseTab('refunds')}
              auditLogs={auditLogs}
              auditLogsLoading={loadingAuditLogs}
              auditLogsError={auditLogsLoadError}
              onRetryAuditLogs={() => void loadAuditLogs(true)}
              canViewAuditLogs={canAccess('view_audit_logs')}
              onNavigateActivity={() => chooseTab('activity')}
              recentActivity={canAccess('manage_notifications') ? <AdminNotifications
                mode="preview"
                onUnreadCountChange={setNotificationCount}
                onNavigate={(target) => chooseTab(target as AdminTab)}
                canNavigate={(target) => canAccessTab(target as AdminTab)}
              /> : undefined}
            />
          )}

          {tab === 'products' && (
            <AdminProducts
              products={adminProducts}
              categories={categories}
              loading={loadingInventory}
              loadError={catalogLoadError}
              onRetry={() => void loadAdminCatalogAndInventory(true)}
              initialStockFilter={productStockFilterPreset}
              onStartNew={startNewProduct}
              onEdit={(product) => {
                setEditingProductId(product.id);
                setProductModal({ ...product });
              }}
              onToggleVisibility={handleToggleProductVisibility}
              onDelete={(product) => setDeleteTarget({ type: 'product', product })}
              onOpenInventoryForProduct={(product) => {
                setInventoryFocusProductId(product.id);
                chooseTab('inventory');
              }}
            />
          )}

          {tab === 'inventory' && (
            <AdminInventory
              inventory={inventoryData}
              categories={categories}
              loading={loadingInventory}
              loadError={catalogLoadError}
              onRetry={() => void loadAdminCatalogAndInventory(true)}
              initialFocusProductId={inventoryFocusProductId}
              onClearFocusProduct={() => setInventoryFocusProductId(null)}
              onAdjustStock={handleAdjustStock}
              onUpdateThreshold={handleUpdateThreshold}
              onFetchLogs={handleFetchInventoryLogs}
            />
          )}

          {tab === 'orders' && (
            <AdminOrders
              orders={orders}
              products={adminProducts.length ? adminProducts : products}
              loading={loadingOrders}
              loadError={ordersLoadError}
              initialStatusFilter={orderStatusPreset}
              updatingOrderId={updatingOrderId}
              selectedOrder={orderDetails}
              onSelectOrder={setOrderDetails}
              onUpdateStatus={handleStatusChange}
              onUpdateShipment={handleShipmentUpdate}
              onUpdatePaymentStatus={handlePaymentStatusUpdate}
              onRefreshOrders={async () => {
                await Promise.all([
                  loadOrders(true),
                  loadAnalytics(false),
                  loadReturnsRefundsAndShipping(false),
                  loadAdminCatalogAndInventory(false),
                  refreshProducts()
                ]);
              }}
            />
          )}

          {tab === 'shipping' && (
            <AdminShipping
              data={shipmentSummary}
              loading={loadingShipments}
              loadError={shipmentsLoadError}
              onRetry={() => void loadReturnsRefundsAndShipping(true)}
              onUpdateShipment={handleShipmentUpdate}
            />
          )}

          {tab === 'returns' && (
            <AdminReturns
              data={returnSummary}
              refunds={refundSummary?.refunds || []}
              loadError={returnsLoadError}
              loading={loadingReturns}
              onUpdateStatus={handleUpdateReturnStatus}
              onInspectItems={handleInspectReturnItems}
              onOpenRefundForReturn={(ret) => {
                setPreselectedReturnForRefund(ret);
                chooseTab('refunds');
              }}
            />
          )}

          {tab === 'refunds' && (
            <AdminRefunds
              data={refundSummary}
              loadError={refundsLoadError}
              returns={returnSummary?.returns || []}
              loading={loadingRefunds}
              preselectedReturn={preselectedReturnForRefund}
              onClearPreselectedReturn={() => setPreselectedReturnForRefund(null)}
              onProcessRefund={handleProcessRefund}
              onUpdateRefund={handleUpdateRefund}
              onSyncRazorpayRefund={handleSyncRazorpayRefund}
              onReconcileRollbackRefund={handleReconcileRollbackRefund}
              onReconcileUnmatchedRefund={handleReconcileUnmatchedRefund}
            />
          )}

          {tab === 'categories' && (
            <section className={cardClass}>
              <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">Store taxonomy</p><h2 className="mt-1 font-serif text-2xl text-[#32101E]">Curated categories</h2><p className="mt-1 text-xs text-[#8e7d74]">Category updates appear in storefront navigation and product filters.</p></div>
                <button type="button" onClick={() => startCategory()} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#32101E]"><Plus className="h-3.5 w-3.5" />Add category</button>
              </div>
              <div className="grid gap-4 border-t border-[#E8DDD5] bg-[#F6F1EC] p-4 sm:grid-cols-2 xl:grid-cols-3">
                {categories.map((category) => {
                  const catalogSource = adminProducts.length ? adminProducts : products;
                  const productCount = catalogSource.filter((product) => product.category === category.id).length;
                  return (
                  <article key={category.id} className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white">
                    {category.image ? <img src={category.image} alt="" className="h-32 w-full bg-[#f5efea] object-cover" /> : <div className="grid h-32 place-items-center bg-gradient-to-br from-[#f7eee6] to-[#ead9d0] text-[#9b7770]"><Tag className="h-7 w-7" /></div>}
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate font-serif text-lg text-[#45252a]">{category.label}</h3><p className="mt-1 text-[10px] text-[#a08d82]">/{category.id} · {productCount} products</p></div><div className="flex gap-1">
                        <button type="button" aria-label={`Edit ${category.label}`} onClick={() => startCategory(category)} className="rounded-lg p-2 text-[#836c62] hover:bg-[#f4ece6]"><Pencil className="h-3.5 w-3.5" /></button>
                        <button type="button" aria-label={`Delete ${category.label}`} onClick={() => {
                          if (productCount) {
                            addToast('Move or remove products from this category before deleting it.', 'warning');
                            return;
                          }
                          setDeleteTarget({ type: 'category', category });
                        }} className="rounded-lg p-2 text-[#a17777] hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div></div>
                      <p className="mt-3 line-clamp-2 min-h-9 text-xs leading-5 text-[#78675f]">{category.description || 'Add a short collection description to introduce this department.'}</p>
                    </div>
                  </article>
                  );
                })}
                {!categories.length && <p className="col-span-full py-12 text-center text-sm text-[#95847b]">No categories yet. Add one to start organizing the catalog.</p>}
              </div>
            </section>
          )}

          {tab === 'customers' && (
            <AdminCustomers
              customers={customers}
              stats={customerStats}
              loading={loadingCustomers}
              loadError={customersLoadError}
              onRetry={() => void loadCustomersAndCoupons(true)}
              currentUserId={currentUser?.id}
              onInspectCustomer={handleInspectCustomer}
              onToggleCustomerStatus={handleToggleCustomerStatus}
              onInspectOrder={canAccess('manage_orders') ? (order) => {
                setOrderDetails(order);
                chooseTab('orders');
              } : undefined}
            />
          )}

          {tab === 'reviews' && (
            <AdminReviews
              data={reviewSummary}
              loading={loadingReviews}
              loadError={reviewsLoadError}
              onModerateReview={handleModerateReview}
              onDeleteReview={handleDeleteReview}
            />
          )}

          {tab === 'coupons' && (
            <AdminCoupons
              data={couponSummary}
              categories={categories}
              loading={loadingCoupons}
              loadError={couponsLoadError}
              onRetry={() => void loadCustomersAndCoupons(true)}
              onCreateCoupon={handleCreateCoupon}
              onUpdateCoupon={handleUpdateCoupon}
              onToggleCouponStatus={handleToggleCouponStatus}
              onDeleteCoupon={handleDeleteCoupon}
            />
          )}
            </>
          )}
          </Suspense>
          </AdminModuleErrorBoundary>
        </main>
      </div>

      {productModal && <ProductEditor key={editingProductId || 'new-product'} initial={productModal} categories={categories}
        canManageMedia={canAccess('manage_media')}
        saving={savingProduct} onSave={saveProduct} onClose={() => { setProductModal(null); setEditingProductId(null); }} />}
      {categoryDraft && (
        <Modal onClose={() => { setCategoryDraft(null); setCategoryError(''); setCategoryMediaPickerOpen(false); }}>
          <form noValidate onSubmit={(event) => void saveCategoryForm(event)} className="space-y-4">
            <div className="flex items-start justify-between">
              <div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#C5A46D]">Store taxonomy</p><h2 className="mt-1 font-serif text-2xl text-[#32101E]">{editingCategoryId ? 'Edit category' : 'New category'}</h2></div>
              <button type="button" aria-label="Close dialog" onClick={() => { setCategoryDraft(null); setCategoryError(''); setCategoryMediaPickerOpen(false); }} className="rounded-full p-2 text-[#806f65] hover:bg-[#f5eee8]"><X className="h-4 w-4" /></button>
            </div>
            {categoryError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{categoryError}</p>}
            <label className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">Category name *
              <input autoFocus required minLength={2} maxLength={100} value={categoryDraft.label} onChange={(event) => { setCategoryError(''); setCategoryDraft({ ...categoryDraft, label: event.target.value }); }} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#F6F1EC] px-3 py-2.5 text-sm outline-none focus:border-[#742D49]" />
            </label>
            {!editingCategoryId && <p className="text-[10px] text-[#928178]">Store URL key: {categoryDraft.label.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category-name'}</p>}
            <label className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">Description
              <textarea rows={3} maxLength={1000} value={categoryDraft.description} onChange={(event) => { setCategoryError(''); setCategoryDraft({ ...categoryDraft, description: event.target.value }); }} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#F6F1EC] px-3 py-2.5 text-sm outline-none focus:border-[#742D49]" />
            </label>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="category-image-url-input" className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">Category image URL</label>
                {canAccess('manage_media') && (
                  <button
                    type="button"
                    onClick={() => setCategoryMediaPickerOpen(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E8DDD5] bg-[#fffdfa] px-3 py-1 text-[10px] font-semibold text-[#5B112B] hover:bg-[#f7f1ec]"
                  >
                    <ImagePlus className="h-3 w-3" />
                    Choose from library
                  </button>
                )}
              </div>
              {categoryDraft.image && (
                <div className="flex items-center gap-3 rounded-xl border border-[#E8DDD5] bg-[#F6F1EC] p-2">
                  <img src={categoryDraft.image} alt={categoryDraft.label || 'Category preview'} className="h-14 w-20 rounded-lg object-cover bg-white" />
                  <span className="min-w-0 flex-1 truncate text-[11px] text-[#6d5b54]">{categoryDraft.image}</span>
                </div>
              )}
              <input id="category-image-url-input" type="text" maxLength={2000} placeholder="https://... or /api/media/..." value={categoryDraft.image} onChange={(event) => { setCategoryError(''); setCategoryDraft({ ...categoryDraft, image: event.target.value }); }} className="w-full rounded-lg border border-[#E8DDD5] bg-[#F6F1EC] px-3 py-2.5 text-sm outline-none focus:border-[#742D49]" />
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E8DDD5] pt-4">
              <button type="button" onClick={() => { setCategoryDraft(null); setCategoryError(''); setCategoryMediaPickerOpen(false); }} className="rounded-full px-4 py-2.5 text-xs font-semibold text-[#796b63] hover:bg-[#f7f1ec]">Cancel</button>
              <button disabled={savingCategory} type="submit" className="inline-flex items-center gap-2 rounded-full bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60">{savingCategory ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Save category</button>
            </div>
          </form>
          {canAccess('manage_media') && (
            <MediaPickerErrorBoundary
              open={categoryMediaPickerOpen}
              onClose={() => setCategoryMediaPickerOpen(false)}
            >
              <Suspense fallback={null}>
                <MediaPickerModal
                  open={categoryMediaPickerOpen}
                  onClose={() => setCategoryMediaPickerOpen(false)}
                  onSelect={(asset) => {
                    setCategoryError('');
                    setCategoryDraft((current) => current ? { ...current, image: asset.url } : current);
                    setCategoryMediaPickerOpen(false);
                  }}
                />
              </Suspense>
            </MediaPickerErrorBoundary>
          )}
        </Modal>
      )}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.type === 'product'
            ? `Delete “${deleteTarget.product.name}”?`
            : deleteTarget?.type === 'category'
              ? `Delete “${deleteTarget.category.label}” category?`
              : 'Confirm deletion'
        }
        description={
          deleteTarget?.type === 'product'
            ? 'This removes the product from your live storefront catalog immediately.'
            : 'This removes the empty category from storefront navigation and admin filters.'
        }
        confirmLabel={deleteTarget?.type === 'product' ? 'Delete Product' : 'Delete Category'}
        cancelLabel="Cancel"
        tone="danger"
        busy={deletingTarget}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deletingTarget) setDeleteTarget(null);
        }}
      />
    </div>
  );
};
