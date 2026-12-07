import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, Bell, Boxes, ChartNoAxesCombined, Check, ChevronDown, CircleDollarSign, Clock3, Download, Image as ImageIcon, LayoutDashboard, LogOut, Package, Pencil, Plus, RefreshCw, Search, ShieldCheck, ShoppingBag, Tag, Trash2, Users, UserCog, Upload, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId, Coupon, OrderStatus, Product } from '../../types';
import { AdminCategory, AdminGeneralSettings, AdminOverview, AdminStaffMember, api, BrandStory, ContactInquiry, HomeBanner, StoreCmsContent } from '../../lib/api';
import { mergeCategoryRecords, ORDERED_CATEGORIES } from '../../data/categories';
import { ProductImage } from '../common/ProductImage';
import { AdminInsights, AdminCampaignPerformance, AdminFulfillment, AdminLoyalty, AdminNotificationPreferences, AdminPublishingWorkflow } from './AdminBusinessModules';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, BarChart, Bar } from 'recharts';

type Section = 'overview' | 'products' | 'categories' | 'orders' | 'customers' | 'inventory' | 'reports' | 'content' | 'media' | 'activity' | 'notifications' | 'coupons' | 'staff' | 'loyalty' | 'insights' | 'campaign-performance' | 'fulfillment' | 'publishing' | 'settings';
type StockFilter = 'all' | 'out' | 'low' | 'healthy';
type CustomerTierFilter = 'all' | 'Silver' | 'Gold' | 'Platinum';
interface MediaAsset { url: string; title: string; placements: string[]; }
const nav: { id: Section; label: string; icon: React.ElementType }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard }, { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: Boxes }, { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', icon: Users }, { id: 'inventory', label: 'Inventory', icon: Activity },
  { id: 'reports', label: 'Sales reports', icon: ChartNoAxesCombined }, { id: 'content', label: 'Storefront content', icon: ImageIcon },
  { id: 'media', label: 'Media library', icon: ImageIcon },
  { id: 'coupons', label: 'Coupons & offers', icon: Tag },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'loyalty', label: 'VIP & loyalty', icon: Users },
  { id: 'insights', label: 'Business insights', icon: ChartNoAxesCombined },
  { id: 'campaign-performance', label: 'Campaign performance', icon: Tag },
  { id: 'fulfillment', label: 'Fulfillment & returns', icon: Package },
  { id: 'publishing', label: 'Publishing workflow', icon: ImageIcon },
  { id: 'staff', label: 'Staff & permissions', icon: UserCog },
  { id: 'activity', label: 'Activity log', icon: Activity }, { id: 'settings', label: 'Settings', icon: ShieldCheck }
];
const formatAuditLogDate = (value: string) => {
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
  const normalized = hasTimezone ? value : `${value.replace(' ', 'T')}Z`;

  return new Date(normalized).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata'
  });
};
const money = (value: number) => `\u20B9${Math.round(value || 0).toLocaleString('en-IN')}`;
const statusLabel: Record<OrderStatus, string> = { placed: 'Placed', confirmed: 'Confirmed', processing: 'Processing', packed: 'Packed', shipped: 'Shipped', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
const dateTimeInputValue = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const canPublishBrandStory = (story: BrandStory | null) => Boolean(story && story.title.trim() && (
  story.introduction.trim() || story.mission.trim() || story.vision.trim() || story.values.some((value) => value.trim()) ||
  story.milestones.some((item) => item.title.trim() && item.description.trim())
));

const CouponEditor: React.FC<{
  initial: Coupon | null;
  categoryOptions: ReturnType<typeof mergeCategoryRecords>;
  saving: boolean;
  onCancel: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}> = ({ initial, categoryOptions, saving, onCancel, onSubmit }) => (
  <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-3">
    <form onSubmit={onSubmit} className="max-h-[94vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
      <div className="flex items-center justify-between">
        <div><p className="text-[10px] uppercase tracking-wider text-[#8b5d48]">Promotional studio</p><h2 className="font-serif text-xl font-semibold text-[#32101E]">{initial ? 'Edit checkout coupon' : 'Create checkout coupon'}</h2><p className="mt-1 text-xs text-neutral-500">Set offer value, eligibility and dates. Changes apply to future checkouts.</p></div>
        <button type="button" aria-label="Close coupon form" onClick={onCancel} className="rounded-lg p-2 hover:bg-neutral-100"><X size={18}/></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[11px] font-semibold">Coupon code<input name="code" required maxLength={30} pattern="[A-Za-z0-9_-]{3,30}" defaultValue={initial?.code ?? ''} disabled={Boolean(initial)} placeholder="VYORA15" className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs uppercase disabled:bg-neutral-100"/></label>
        <label className="text-[11px] font-semibold">Discount type<select name="discountType" defaultValue={initial?.discountType ?? 'percentage'} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2.5 text-xs"><option value="percentage">Percentage (%)</option><option value="fixed">Fixed amount (₹)</option></select></label>
        <label className="text-[11px] font-semibold sm:col-span-2">Customer-facing description<input name="description" required maxLength={250} defaultValue={initial?.description ?? ''} placeholder="A concise description of the offer" className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label>
        <label className="text-[11px] font-semibold">Discount value<input name="discountValue" required type="number" min="0.01" max="10000000" step="0.01" defaultValue={initial?.discountValue ?? 15} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label>
        <label className="text-[11px] font-semibold">Minimum order (₹)<input name="minOrderValue" required type="number" min="0" step="1" defaultValue={initial?.minOrderValue ?? 1499} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label>
        <label className="text-[11px] font-semibold">Maximum discount cap (₹, optional)<input name="maxDiscount" type="number" min="1" step="1" defaultValue={initial?.maxDiscount ?? ''} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label>
        <label className="text-[11px] font-semibold">Total usage limit<input name="usageLimit" type="number" min="1" step="1" defaultValue={initial?.usageLimit ?? ''} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label>
        <label className="text-[11px] font-semibold">Per-customer limit<input name="perUserLimit" type="number" min="1" step="1" defaultValue={initial?.perUserLimit ?? ''} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label>
        <label className="text-[11px] font-semibold">Starts at (optional)<input name="startsAt" type="datetime-local" defaultValue={dateTimeInputValue(initial?.startsAt)} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label>
        <label className="text-[11px] font-semibold">Expires at (optional)<input name="expiresAt" type="datetime-local" defaultValue={dateTimeInputValue(initial?.expiresAt)} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label>
      </div>
      <fieldset className="rounded-xl border border-[#E8DDD5] p-3"><legend className="px-1 text-[10px] font-semibold text-neutral-600">Applicable categories (leave empty for all departments)</legend><div className="grid gap-2 sm:grid-cols-2">{categoryOptions.map((category) => <label key={category.id} className="flex items-center gap-2 text-[10px] text-neutral-700"><input name="applicableCategories" type="checkbox" value={category.id} defaultChecked={initial?.applicableCategories?.includes(category.id)} className="accent-[#5B112B]"/>{category.shortLabel}</label>)}</div></fieldset>
      <p className="text-[10px] leading-relaxed text-neutral-500">{initial ? `This offer has ${initial.usedCount ?? 0} recorded redemption${initial.usedCount === 1 ? '' : 's'}; redemption history is retained when edited.` : 'New offers start active.'} Percentage discounts must be 1–100%. Empty limits mean unlimited redemptions.</p>
      <div className="flex justify-end gap-2 border-t border-[#EEE6DF] pt-3"><button type="button" onClick={onCancel} className="rounded-lg px-4 py-2 text-xs text-neutral-600">Cancel</button><button type="submit" disabled={saving} className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : initial ? 'Save changes' : 'Create coupon'}</button></div>
    </form>
  </div>
);

export const AdminDashboard: React.FC = () => {
  const { products, categories: storeCategories, refreshProducts, addProduct, updateProduct, deleteProduct, orders, refreshOrders, updateOrderStatus, currentUser, logout, addToast, setActivePage, refreshCategories: refreshStoreCategories } = useStore();
  const [section, setSection] = useState<Section>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [cmsContent, setCmsContent] = useState<StoreCmsContent | null>(null);
  const [cmsTab, setCmsTab] = useState<'about' | 'contact' | 'faq' | 'policies' | 'footer' | 'seo' | 'story'>('about');
  const [cmsSaving, setCmsSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [customerTierFilter, setCustomerTierFilter] = useState<CustomerTierFilter>('all');
  const [mediaQuery, setMediaQuery] = useState('');
  const [productModal, setProductModal] = useState<Product | 'new' | null>(null);
  const [bannerModal, setBannerModal] = useState<HomeBanner | 'new' | null>(null);
  const [orderFilter, setOrderFilter] = useState('all');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [auditData, setAuditData] = useState<Awaited<ReturnType<typeof api.adminAuditLogs>> | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditRefresh, setAuditRefresh] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditAction, setAuditAction] = useState('all');
  const [auditEntity, setAuditEntity] = useState('all');
  const [auditActor, setAuditActor] = useState('all');
  const [customerTab, setCustomerTab] = useState<'customers' | 'inquiries'>('customers');
  const [contactInquiries, setContactInquiries] = useState<ContactInquiry[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(false);
  const [inquiriesRefresh, setInquiriesRefresh] = useState(0);
  const [inventoryData, setInventoryData] = useState<Awaited<ReturnType<typeof api.adminInventory>> | null>(null);
  const [settingsData, setSettingsData] = useState<AdminGeneralSettings | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [categoryRecords, setCategoryRecords] = useState<AdminCategory[]>(ORDERED_CATEGORIES.map((category) => ({ id: category.id, label: category.label, description: category.description, image: category.bannerImage })));
  const [categoryEditing, setCategoryEditing] = useState<AdminCategory | null>(null);
  const [categoryComposer, setCategoryComposer] = useState(false);
  const [categorySaving, setCategorySaving] = useState(false);
  const [inventoryTab, setInventoryTab] = useState<'stock' | 'movement'>('stock');
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [adjustmentSaving, setAdjustmentSaving] = useState(false);
  const [notifications, setNotifications] = useState<Awaited<ReturnType<typeof api.adminNotifications>> | null>(null);
  const [notificationFilter, setNotificationFilter] = useState<'all' | 'unread'>('all');
  const [mediaLibrary, setMediaLibrary] = useState<Awaited<ReturnType<typeof api.adminMedia>>['assets']>([]);
  const [mediaUploadBusy, setMediaUploadBusy] = useState(false);
  const [mediaGridLimit, setMediaGridLimit] = useState(24);
  const [couponData, setCouponData] = useState<Awaited<ReturnType<typeof api.adminCoupons>> | null>(null);
  const [couponComposer, setCouponComposer] = useState(false);
  const [couponEditing, setCouponEditing] = useState<Coupon | null>(null);
  const [staffData, setStaffData] = useState<Awaited<ReturnType<typeof api.adminStaff>> | null>(null);
  const [staffComposer, setStaffComposer] = useState(false);
  const [staffPermissionEditing, setStaffPermissionEditing] = useState<AdminStaffMember | null>(null);
  const [moduleRefresh, setModuleRefresh] = useState(0);
  const [brandStory, setBrandStory] = useState<BrandStory | null>(null);
  const [brandStorySaved, setBrandStorySaved] = useState<BrandStory | null>(null);
  const [publishedBrandStory, setPublishedBrandStory] = useState<BrandStory | null>(null);
  const [brandStorySaving, setBrandStorySaving] = useState(false);
  const [brandStoryPreviewOpen, setBrandStoryPreviewOpen] = useState(false);
  const navigateSection = (nextSection: Section) => {
    setSection(nextSection);
    setQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reload = useCallback(async () => {
    setLoading(true);
    const [overviewResult, bannersResult, contentResult] = await Promise.allSettled([
      api.adminOverview(),
      api.homeBanners(),
      api.adminCmsContent()
    ]);
    const failures: string[] = [];
    if (overviewResult.status === 'fulfilled') {
      setOverview(overviewResult.value);
      setOverviewError(null);
    } else {
      setOverviewError(overviewResult.reason instanceof Error ? overviewResult.reason.message : 'Please try again.');
      failures.push('store overview');
    }
    if (bannersResult.status === 'fulfilled') setBanners(bannersResult.value.banners);
    else failures.push('homepage campaigns');
    if (contentResult.status === 'fulfilled') setCmsContent(contentResult.value.draft);
    else failures.push('CMS content');
    if (failures.length) addToast(`Some dashboard data could not be loaded: ${failures.join(', ')}. Use Refresh to try again.`, 'warning');
    setLoading(false);
  }, [addToast]);
  useEffect(() => { void reload(); }, [reload]);

  useEffect(() => {
    if (section !== 'activity') return;
    let cancelled = false;
    setAuditLoading(true);
    api.adminAuditLogs({
      page: auditPage,
      pageSize: 20,
      ...(auditAction !== 'all' ? { action: auditAction } : {}),
      ...(auditEntity !== 'all' ? { entity: auditEntity } : {}),
      ...(auditActor !== 'all' ? { actorId: auditActor } : {})
    })
      .then((data) => {
        if (!cancelled) setAuditData(data);
      })
      .catch((error) => {
        if (!cancelled) addToast(`Could not load activity log: ${(error as Error).message}`, 'warning');
      })
      .finally(() => {
        if (!cancelled) setAuditLoading(false);
      });
    return () => { cancelled = true; };
  }, [section, auditPage, auditAction, auditEntity, auditActor, auditRefresh, addToast]);

  useEffect(() => {
    if (section !== 'customers' || customerTab !== 'inquiries') return;
    let cancelled = false;
    setInquiriesLoading(true);
    api.adminContactInquiries()
      .then((data) => {
        if (!cancelled) setContactInquiries(data.inquiries);
      })
      .catch((error) => {
        if (!cancelled) addToast(`Could not load contact inquiries: ${(error as Error).message}`, 'warning');
      })
      .finally(() => {
        if (!cancelled) setInquiriesLoading(false);
      });
    return () => { cancelled = true; };
  }, [section, customerTab, inquiriesRefresh, addToast]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        if (section === 'inventory') {
          const data = await api.adminInventory();
          if (!cancelled) setInventoryData(data);
        } else if (section === 'settings' && currentUser?.staffRole === 'super_admin') {
          const data = await api.adminSettings();
          if (!cancelled) setSettingsData(data);
        } else if (section === 'categories') {
          const data = await api.categories();
          if (!cancelled) setCategoryRecords(data.categories);
        } else if (section === 'notifications') {
          const data = await api.adminNotifications();
          if (!cancelled) setNotifications(data);
        } else if (section === 'media') {
          const data = await api.adminMedia();
          if (!cancelled) setMediaLibrary(data.assets);
        } else if (section === 'coupons') {
          const data = await api.adminCoupons();
          if (!cancelled) setCouponData(data);
        } else if (section === 'staff' && currentUser?.staffRole === 'super_admin') {
          const data = await api.adminStaff();
          if (!cancelled) setStaffData(data);
        }
      } catch (error) {
        if (!cancelled) addToast(`Could not load ${section}: ${(error as Error).message}`, 'warning');
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [section, moduleRefresh, currentUser?.staffRole, addToast]);

  useEffect(() => {
    if (section !== 'content' || cmsTab !== 'story') return;
    let cancelled = false;
    api.adminBrandStory().then((record) => {
      if (cancelled) return;
      setBrandStory(record.draft);
      setBrandStorySaved(record.draft);
      setPublishedBrandStory(record.published);
    }).catch((error) => { if (!cancelled) addToast(`Could not load brand story: ${(error as Error).message}`, 'warning'); });
    return () => { cancelled = true; };
  }, [section, cmsTab, addToast]);

  const refreshModule = () => setModuleRefresh((value) => value + 1);
  const saveCategory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!categoryEditing) return;
    const form = new FormData(event.currentTarget);
    setCategorySaving(true);
    try {
      const result = await api.updateAdminCategory(categoryEditing.id, {
        label: String(form.get('label') || '').trim(),
        description: String(form.get('description') || '').trim(),
        image: String(form.get('image') || '').trim()
      });
      setCategoryRecords((current) => current.map((item) => item.id === result.category.id ? result.category : item));
      await refreshStoreCategories();
      refreshModule();
      setCategoryEditing(null);
      addToast('Category details saved.', 'success');
    } catch (error) {
      addToast(`Could not save category: ${(error as Error).message}`, 'warning');
    } finally { setCategorySaving(false); }
  };
  const createCategory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setCategorySaving(true);
    try {
      const result = await api.createAdminCategory({
        id: String(form.get('id') || '').trim().toLowerCase().replace(/\s+/g, '-'),
        label: String(form.get('label') || '').trim(),
        description: String(form.get('description') || '').trim(),
        image: String(form.get('image') || '').trim()
      });
      setCategoryRecords((current) => [...current, result.category]);
      await refreshStoreCategories();
      setCategoryComposer(false);
      refreshModule();
      addToast('Category created.', 'success');
    } catch (error) { addToast(`Could not create category: ${(error as Error).message}`, 'warning'); }
    finally { setCategorySaving(false); }
  };
  const removeCategory = async (category: AdminCategory) => {
    if (!window.confirm(`Delete the empty category “${category.label || category.id}”? This cannot be undone.`)) return;
    try {
      await api.deleteAdminCategory(category.id);
      setCategoryRecords((current) => current.filter((item) => item.id !== category.id));
      await refreshStoreCategories();
      refreshModule();
      addToast('Category deleted.', 'success');
    } catch (error) { addToast(`Could not delete category: ${(error as Error).message}`, 'warning'); }
  };
  const saveStaffPermissions = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!staffPermissionEditing || !staffData) return;
    const permissions = new FormData(event.currentTarget).getAll('permissions').map(String);
    if (!window.confirm(`Save the custom permissions for ${staffPermissionEditing.name}? The server will reject access beyond their ${staffPermissionEditing.staffRole.replaceAll('_', ' ')} role.`)) return;
    try {
      await api.updateAdminStaff(staffPermissionEditing.id, { permissions });
      setStaffPermissionEditing(null);
      refreshModule();
      addToast('Staff permissions updated.', 'success');
    } catch (error) { addToast(`Could not update staff permissions: ${(error as Error).message}`, 'warning'); }
  };
  const saveGeneralSettings = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get('lowStockThreshold'));
    if (!Number.isInteger(value) || value < 1 || value > 500) {
      addToast('Low-stock threshold must be a whole number from 1 to 500.', 'warning');
      return;
    }
    setSettingsSaving(true);
    try {
      setSettingsData(await api.saveAdminSettings({ lowStockThreshold: value }));
      addToast('General settings saved.', 'success');
      refreshModule();
    } catch (error) { addToast(`Could not save settings: ${(error as Error).message}`, 'warning'); }
    finally { setSettingsSaving(false); }
  };
  const markNotificationRead = async (id: string) => {
    try {
      await api.markAdminNotificationRead(id);
      setNotifications((current) => current ? { ...current, unreadCount: Math.max(0, current.unreadCount - (current.notifications.find((item) => item.id === id && !item.isRead) ? 1 : 0)), notifications: current.notifications.map((item) => item.id === id ? { ...item, isRead: true } : item) } : current);
    } catch (error) { addToast(`Could not update notification: ${(error as Error).message}`, 'warning'); }
  };

  const uploadMedia = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const supportedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
    const unsupported = files.find((file) => !supportedTypes.has(file.type.toLowerCase()));
    if (unsupported) { addToast(`${unsupported.name} is not a supported JPG, PNG, WebP, or AVIF image.`, 'warning'); event.target.value = ''; return; }
    const oversized = files.find((file) => file.size > 10 * 1024 * 1024);
    if (oversized) { addToast(`${oversized.name} exceeds the 10 MB upload limit.`, 'warning'); event.target.value = ''; return; }
    setMediaUploadBusy(true);
    try {
      for (const file of files) {
        const result = await api.uploadAdminMedia(file);
        setMediaLibrary((current) => [result.asset, ...current]);
      }
      addToast(`${files.length} image${files.length === 1 ? '' : 's'} added to the media library.`, 'success');
    } catch (error) { addToast(`Media upload failed: ${(error as Error).message}`, 'warning'); }
    finally { setMediaUploadBusy(false); event.target.value = ''; }
  };

  const submitInventoryAdjustment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!adjustingProduct) return;
    const data = new FormData(event.currentTarget);
    const adjustment = Number(data.get('adjustment'));
    if (!Number.isInteger(adjustment) || adjustment === 0 || Math.abs(adjustment) > 100000) {
      addToast('Enter a non-zero whole number from -100,000 to 100,000.', 'warning');
      return;
    }
    setAdjustmentSaving(true);
    try {
      await api.adjustAdminInventory({ productId: adjustingProduct.id, adjustment, reason: String(data.get('reason')) as 'restock' | 'damaged' | 'returned' | 'correction' | 'manual', note: String(data.get('note') || '') });
      setAdjustingProduct(null); refreshModule(); await Promise.all([reload(), refreshProducts()]);
      addToast('Inventory adjustment recorded.', 'success');
    } catch (error) { addToast(`Inventory adjustment failed: ${(error as Error).message}`, 'warning'); }
    finally { setAdjustmentSaving(false); }
  };

  const saveCoupon = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const toIso = (field: string) => data.get(field) ? new Date(String(data.get(field))).toISOString() : null;
    const coupon: Coupon = {
      ...(couponEditing ?? {} as Coupon),
      code: couponEditing?.code ?? String(data.get('code') || '').trim().toUpperCase(),
      description: String(data.get('description') || '').trim(),
      discountType: String(data.get('discountType')) as Coupon['discountType'],
      discountValue: Number(data.get('discountValue')), minOrderValue: Number(data.get('minOrderValue')),
      ...(data.get('maxDiscount') ? { maxDiscount: Number(data.get('maxDiscount')) } : { maxDiscount: undefined }),
      isActive: couponEditing?.isActive ?? true,
      applicableCategories: data.getAll('applicableCategories').map(String),
      startsAt: toIso('startsAt'),
      expiresAt: toIso('expiresAt'),
      usageLimit: data.get('usageLimit') ? Number(data.get('usageLimit')) : null,
      perUserLimit: data.get('perUserLimit') ? Number(data.get('perUserLimit')) : null
    };
    setSaving(true);
    try {
      if (couponEditing) await api.updateAdminCoupon(couponEditing.code, coupon);
      else await api.createAdminCoupon(coupon);
      setCouponComposer(false); setCouponEditing(null); refreshModule();
      addToast(couponEditing ? 'Coupon changes saved.' : 'Coupon created and enabled for checkout.', 'success');
    } catch (error) { addToast(`Coupon could not be saved: ${(error as Error).message}`, 'warning'); }
    finally { setSaving(false); }
  };
  const lowStockThreshold = settingsData?.lowStockThreshold ?? 10;
  const filteredProducts = useMemo(() => products.filter((product) => {
    const matchesQuery = `${product.name} ${product.brand} ${product.category}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (categoryFilter === 'all' || product.category === categoryFilter);
  }), [products, query, categoryFilter]);
  const visibleProducts = useMemo(() => filteredProducts.filter((product) => {
    if (section !== 'inventory' || stockFilter === 'all') return true;
    if (stockFilter === 'out') return product.stockQuantity <= 0;
    if (stockFilter === 'low') return product.stockQuantity > 0 && product.stockQuantity <= (product.lowStockThreshold || lowStockThreshold);
    return product.stockQuantity > (product.lowStockThreshold || lowStockThreshold);
  }), [filteredProducts, section, stockFilter, lowStockThreshold]);
  const categoryOptions = useMemo(() => {
    const recordsById = new Map<string, AdminCategory>();
    for (const category of categoryRecords) recordsById.set(category.id, category);
    for (const category of storeCategories) recordsById.set(category.id, category);
    for (const product of products) {
      if (!recordsById.has(product.category)) recordsById.set(product.category, {
        id: product.category,
        label: product.category,
        description: '',
        image: ''
      });
    }
    return mergeCategoryRecords(Array.from(recordsById.values()));
  }, [categoryRecords, storeCategories, products]);
  const filteredCustomers = useMemo(() => (overview?.customers || []).filter((customer) => {
    const matchesQuery = `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (customerTierFilter === 'all' || customer.tier === customerTierFilter);
  }), [overview?.customers, query, customerTierFilter]);
  const mediaAssets = useMemo(() => {
    const assets = new Map<string, { url: string; title: string; placements: Set<string> }>();
    const addAsset = (url: string, title: string, placement: string) => {
      const normalizedUrl = url.trim();
      if (!normalizedUrl) return;
      const asset = assets.get(normalizedUrl) || { url: normalizedUrl, title, placements: new Set<string>() };
      asset.placements.add(placement);
      assets.set(normalizedUrl, asset);
    };
    products.forEach((product) => {
      [product.primaryImage, ...product.images].forEach((url) => addAsset(url, product.name, 'Product catalog'));
    });
    banners.forEach((banner) => addAsset(banner.image, banner.title, 'Homepage campaign'));
    return Array.from(assets.values()).map((asset) => ({ ...asset, placements: Array.from(asset.placements) }));
  }, [products, banners]);
  const filteredMediaAssets = useMemo(() => mediaAssets.filter((asset) =>
    `${asset.title} ${asset.url} ${asset.placements.join(' ')}`.toLowerCase().includes(mediaQuery.toLowerCase())
  ), [mediaAssets, mediaQuery]);
  const filteredOrders = useMemo(() => orders.filter((order) => {
    const matchesQuery = `${order.id} ${order.shippingAddress.fullName} ${order.shippingAddress.phone}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (orderFilter === 'all' || order.status === orderFilter);
  }), [orders, query, orderFilter]);

  const saveProduct = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!productModal) return; const form = new FormData(event.currentTarget);
    const name = String(form.get('name') || '').trim(); const category = String(form.get('category')) as CategoryId;
    const originalPrice = Number(form.get('originalPrice')); const discountPrice = Number(form.get('discountPrice')); const stockQuantity = Number(form.get('stockQuantity'));
    const lowStockThreshold = Number(form.get('lowStockThreshold'));
    if (!name || discountPrice > originalPrice || originalPrice <= 0 || stockQuantity < 0 || !Number.isInteger(stockQuantity) || lowStockThreshold < 0 || !Number.isInteger(lowStockThreshold)) { addToast('Enter a product name, valid prices, whole stock units and a non-negative low-stock threshold.', 'warning'); return; }
    const image = String(form.get('image') || '').trim();
    const galleryImages = String(form.get('images') || '').split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
    const images = Array.from(new Set([image, ...galleryImages].filter(Boolean)));
    const description = String(form.get('description') || '').trim();
    const highlights = String(form.get('highlights') || '').split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    const patch: Product = { ...(productModal === 'new' ? {} as Product : productModal), id: productModal === 'new' ? '' : productModal.id,
      name, brand: String(form.get('brand') || 'VYORA'), category, subCategory: String(form.get('subCategory') || ''),
      tagline: productModal === 'new' ? 'A considered VYORA original' : productModal.tagline,
      description,
      originalPrice, discountPrice, discountPercent: Math.max(0, Math.round((originalPrice - discountPrice) / originalPrice * 100)),
      stockQuantity, inStock: stockQuantity > 0, primaryImage: image, images,
      sku: String(form.get('sku') || '').trim() || undefined,
      isActive: form.get('isActive') === 'on', lowStockThreshold,
      rating: productModal === 'new' ? 0 : productModal.rating,
      reviewCount: productModal === 'new' ? 0 : productModal.reviewCount,
      highlights };
    setSaving(true);
    try {
      const success = productModal === 'new'
        ? await addProduct(patch)
        : await updateProduct(patch);

      if (success) {
        setProductModal(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const saveBanner = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!bannerModal) return; const form = new FormData(event.currentTarget);
    const item: HomeBanner = { id: bannerModal === 'new' ? `campaign-${crypto.randomUUID()}` : bannerModal.id,
      kicker: String(form.get('kicker') || ''), edition: String(form.get('edition') || ''), title: String(form.get('title') || ''),
      subtitle: String(form.get('subtitle') || ''), image: String(form.get('image') || ''), category: String(form.get('category')),
      ctaText: String(form.get('ctaText') || 'Explore the collection'), secondaryCta: String(form.get('secondaryCta') || 'Shop all'),
      secondaryCategory: String(form.get('secondaryCategory') || 'all'), active: form.get('active') === 'on',
      startsAt: String(form.get('startsAt') || ''), endsAt: String(form.get('endsAt') || '') };
    const next = bannerModal === 'new' ? [...banners, item] : banners.map((banner) => banner.id === item.id ? item : banner);
    setSaving(true);
    try { const saved = await api.saveHomeBanners(next); setBanners(saved.banners); setBannerModal(null); addToast('Homepage campaign saved.'); }
    catch (error) { addToast(`Could not save campaign: ${(error as Error).message}`, 'warning'); }
    finally { setSaving(false); }
  };
  const updateCmsField = (section: keyof StoreCmsContent, field: string, value: unknown) => {
    setCmsContent((current) => {
      if (!current) return current;
      return {
        ...current,
        [section]: {
          ...current[section],
          [field]: value
        }
      };
    });
  };

  const saveCmsContent = async () => {
    if (!cmsContent) return;
    setCmsSaving(true);
    try {
      const result = await api.saveCmsContent(cmsContent);
      setCmsContent(result.content);
      addToast('Storefront CMS content saved successfully.');
    } catch (error) {
      addToast(`Could not save CMS content: ${(error as Error).message}`, 'warning');
    } finally {
      setCmsSaving(false);
    }
  };
  const persistBrandStory = async (publish: boolean) => {
    if (!brandStory) return;
    if (publish && !canPublishBrandStory(brandStory)) {
      addToast('Add a story title and meaningful content before publishing.', 'warning');
      return;
    }
    setBrandStorySaving(true);
    try {
      const record = await api.saveBrandStory(brandStory, publish);
      setBrandStory(record.draft);
      setBrandStorySaved(record.draft);
      setPublishedBrandStory(record.published);
      addToast(publish ? 'Brand story published to the storefront.' : 'Brand story draft saved.');
    } catch (error) { addToast(`Could not save brand story: ${(error as Error).message}`, 'warning'); }
    finally { setBrandStorySaving(false); }
  };
  const saveBanners = async (next: HomeBanner[]) => {
    try { const result = await api.saveHomeBanners(next); setBanners(result.banners); addToast('Homepage campaign updated.'); }
    catch (error) { addToast(`Could not update campaign: ${(error as Error).message}`, 'warning'); }
  };
  const copyMediaUrl = async (url: string) => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      else {
        const field = document.createElement('textarea');
        field.value = url;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Clipboard access is unavailable');
      }
      addToast('Image URL copied to clipboard.', 'info');
    } catch {
      addToast('Clipboard access is unavailable. Select and copy the image URL from the card.', 'warning');
    }
  };
  const refreshAll = async () => { setRefreshing(true); try { await Promise.all([reload(), refreshOrders()]); } finally { setRefreshing(false); } };
  const exportReport = () => {
    if (!overview) return;
    const rows = [['Month', 'Orders', 'Sales (INR)'], ...overview.monthlySales.map((row) => [row.month, row.orders, Math.round(row.revenue)])];
    const blob = new Blob([rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const href = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = href; link.download = 'vyora-sales-report.csv'; link.click(); URL.revokeObjectURL(href);
  };

  const stat = overview?.stats;
  const maxSales = Math.max(1, ...(overview?.monthlySales.map((month) => month.revenue) || [1]));
  const topSellingProducts = useMemo(() => {
    const sales = new Map<string, { name: string; quantity: number; revenue: number }>();
    orders.filter((order) => order.status !== 'cancelled').forEach((order) => {
      order.items.forEach((item) => {
        const key = item.productId || item.name;
        const current = sales.get(key) || { name: item.name, quantity: 0, revenue: 0 };
        current.quantity += item.quantity;
        current.revenue += item.price * item.quantity;
        sales.set(key, current);
      });
    });
    return Array.from(sales.values()).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  }, [orders]);

  const orderStatusAnalytics = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((order) => {
      counts[order.status] = (counts[order.status] || 0) + 1;
    });
    return counts;
  }, [orders]);
  return <div className="min-h-[80vh] bg-[#F6F1EC] text-[#25211e]">
    <div className="sticky top-0 z-30 border-b border-[#E8DDD5] bg-white/95 shadow-[0_4px_18px_rgba(50,16,30,0.06)] backdrop-blur-md">
      <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 sm:gap-4 sm:px-7 sm:py-3.5 lg:px-10">
        <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#5b112b] text-[#d4af73]"><span className="font-serif text-xl">V</span></div><div><div className="font-serif text-lg font-semibold tracking-[.18em] text-[#481022]">VYORA</div><div className="text-[10px] uppercase tracking-[.19em] text-neutral-500">ATELIER · ADMIN WORKSPACE</div></div></div>
        <div className="flex items-center gap-3">
  <div className="hidden text-right sm:block">
    <div className="text-xs font-semibold">{currentUser?.name}</div>
    <div className="text-[11px] text-neutral-500">Administrator</div>
  </div>

  <button
    onClick={() => setActivePage('home')}
    className="flex h-9 items-center rounded-lg border border-[#E8DDD5] px-3 text-xs font-medium text-[#5B112B] transition-all duration-200 hover:border-[#C5A46D] hover:bg-[#F3E7EB]"
  >
    <span>View Storefront</span>
  </button>

  <button
    onClick={refreshAll}
    disabled={refreshing}
    className="grid h-9 w-9 place-items-center rounded-lg border border-[#E8DDD5] text-[#5B112B] transition-all duration-200 hover:border-[#C5A46D] hover:bg-[#F3E7EB]"
    aria-label="Refresh dashboard"
  >
    <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''}/>
  </button>

 <button
  onClick={() => void logout()}
  className="flex h-9 items-center gap-2.5 rounded-xl border border-[#E8DDD5] px-3 text-xs font-medium text-[#5B112B] transition-all duration-200 hover:border-[#C5A46D] hover:bg-[#F3E7EB]"
>
  <LogOut size={14} />
  <span className="hidden sm:inline">Sign out</span>
</button>
</div>
    </div>
    </div>
    <div className="mx-auto grid min-w-0 max-w-[1500px] lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="min-w-0 max-w-full border-b border-[#32101E] bg-[#32101E] p-3 lg:sticky lg:top-[73px] lg:h-[calc(100vh-73px)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:border-b-0 lg:border-r lg:border-[#4A1B2C] lg:p-5"><div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:thin] lg:flex-col lg:gap-1.5 lg:overflow-visible lg:pb-0">{nav.filter(({ id }) => id !== 'staff' || currentUser?.staffRole === 'super_admin').map(({ id, label, icon: Icon }) => <button key={id} onClick={() => navigateSection(id)} className={`flex min-h-11 shrink-0 whitespace-nowrap items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#32101E] ${section === id ? 'bg-[#5B112B] text-[#C5A46D] shadow-[inset_3px_0_0_#C5A46D]' : 'text-[#E8DDD5] hover:bg-[#4A1B2C] hover:text-white'}`}><Icon size={16}/>{label}{id === 'orders' && stat?.pending ? <span className="ml-auto rounded-full bg-[#f1e7dc] px-2 py-0.5 text-[10px]">{stat.pending}</span> : id === 'notifications' && notifications?.unreadCount ? <span className="ml-auto rounded-full bg-[#C5A46D] px-2 py-0.5 text-[10px] text-[#32101E]">{notifications.unreadCount}</span> : null}</button>)}</div><div className="mt-8 hidden rounded-xl border border-[#684052] bg-[#3B1728] p-3 lg:block"><div className="flex items-center gap-2 text-xs font-semibold"><ShieldCheck size={15} className="text-[#C5A46D]"/> Secure admin session</div><p className="mt-1 text-[11px] leading-relaxed text-[#D8C8CE]">Your store tools are protected by your VYORA administrator account.</p></div></aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-9">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-8"><div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#8b5d48]">VYORA / {section.replace('-', ' ')}</p><h1 className="mt-1 font-serif text-2xl font-semibold text-[#30151e] sm:text-3xl">{nav.find((item) => item.id === section)?.label || 'Staff & permissions'}</h1></div><div className="flex gap-2">{section === 'products' && <button onClick={() => setProductModal('new')} className="flex items-center gap-2 rounded-lg bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(91,17,43,0.18)] transition-all duration-200 hover:bg-[#32101E] hover:shadow-[0_6px_18px_rgba(91,17,43,0.25)]"><Plus size={15}/> Add product</button>}{section === 'categories' && <button type="button" onClick={() => setCategoryComposer(true)} className="flex items-center gap-2 rounded-lg bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white"><Plus size={15}/> New category</button>}{section === 'content' && <button onClick={() => setBannerModal('new')} className="flex items-center gap-2 rounded-lg bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(91,17,43,0.18)] transition-all duration-200 hover:bg-[#32101E] hover:shadow-[0_6px_18px_rgba(91,17,43,0.25)]"><Plus size={15}/> Add campaign</button>}{section === 'coupons' && <button onClick={() => { setCouponEditing(null); setCouponComposer(true); }} className="flex items-center gap-2 rounded-lg bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white"><Plus size={15}/> Create coupon</button>}{section === 'reports' && <button onClick={exportReport} className="flex items-center gap-2.5 rounded-xl border border-[#ded7d0] bg-white px-3 py-2.5 text-xs font-semibold"><Download size={14}/> Export CSV</button>}</div></div>
        {loading && !overview ? <div role="status" className="rounded-xl border border-[#E8DDD5] bg-white p-8 text-sm text-neutral-500">Loading store overview…</div> : !overview ? <div role="alert" className="rounded-xl border border-[#E8DDD5] bg-white p-8 text-center"><p className="text-sm font-semibold text-[#32101E]">Store overview is unavailable</p><p className="mt-2 text-xs text-neutral-500">{overviewError || 'The overview could not be loaded.'}</p><button type="button" onClick={() => void reload()} className="mt-4 rounded-lg bg-[#5B112B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#32101E]">Try again</button></div> : <>
          {section === 'overview' && <div className="space-y-5">
            <div className="relative overflow-hidden rounded-2xl border border-[#684052] bg-gradient-to-br from-[#32101E] via-[#5B112B] to-[#742D49] p-6 text-white shadow-[0_12px_32px_rgba(50,16,30,0.16)] sm:p-8 lg:p-9">
              <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full border border-[#C5A46D]/20 bg-[#C5A46D]/5"/>
              <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-[#D8BC88]">VYORA · ATELIER ADMIN</p>
                  <h2 className="mt-3 font-serif text-2xl font-semibold leading-tight tracking-wide sm:text-3xl">Welcome back, {currentUser?.name || 'Administrator'}</h2>
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#E8DDD5]">Your store overview is ready. Let's keep your business moving beautifully.</p>
                  <p className="mt-4 inline-flex rounded-full border border-[#C5A46D]/30 bg-white/5 px-3 py-1.5 text-xs font-medium tracking-wide text-[#D8BC88]">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
                </div>
                <div className="relative grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:gap-2.5">
                  <button onClick={() => setProductModal('new')} className="flex items-center justify-center gap-2.5 rounded-xl border border-[#C5A46D]/50 bg-[#C5A46D] px-3 py-2.5 text-xs font-semibold text-[#32101E] transition-all hover:bg-[#D8BC88]"><Plus size={15}/> Add product</button>
                  <button onClick={() => setSection('orders')} className="flex items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-medium text-white transition-all hover:bg-white/20"><ShoppingBag size={15}/> View orders</button>
                  <button onClick={() => setSection('inventory')} className="flex items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-medium text-white transition-all hover:bg-white/20"><Activity size={15}/> Inventory</button>
                  <button onClick={() => setSection('reports')} className="flex items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-medium text-white transition-all hover:bg-white/20"><ChartNoAxesCombined size={15}/> Reports</button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Gross sales', value: money(stat?.revenue || 0), note: 'Recorded order value', icon: CircleDollarSign, accent: 'text-[#5B112B]', bg: 'bg-[#F3E7EB]' },
                { label: 'Orders', value: stat?.orders || 0, note: `${stat?.pending || 0} awaiting delivery`, icon: ShoppingBag, accent: 'text-[#5B112B]', bg: 'bg-[#F3E7EB]' },
                { label: 'Customers', value: stat?.customers || 0, note: 'Registered store accounts', icon: Users, accent: 'text-[#5B112B]', bg: 'bg-[#F3E7EB]' },
                { label: 'Catalog health', value: `${stat?.products || 0} products`, note: `${stat?.lowStock || 0} products below 15 units`, icon: Package, accent: 'text-[#98733D]', bg: 'bg-[#F5EFE3]' }
              ].map(({ label, value, note, icon: Icon, accent, bg }) => (
                <div key={label} className="group relative overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.045)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_15px_32px_rgba(91,17,43,0.11)] sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] font-semibold tracking-wide text-[#74645F]">{label}</span>
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                      <Icon size={20} className={accent} />
                    </div>
                  </div>
                  <div className="mt-6 break-words font-serif text-2xl font-semibold tracking-tight text-[#321720] sm:text-3xl">{value}</div>
                  <div className="mt-2 text-xs leading-relaxed text-[#746A66]">{note}</div>
                  <div className="absolute bottom-0 left-5 right-5 h-[2px] origin-left scale-x-0 rounded-full bg-[#C5A46D] transition-transform duration-300 group-hover:scale-x-100" />
                </div>
              ))}
            </div>
            <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
              <div className="rounded-2xl border border-[#E8DDD5] bg-white p-5 sm:p-6 shadow-[0_5px_22px_rgba(50,16,30,0.055)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-[#32101E]">Revenue Trend</h2>
                    <p className="mt-1 text-xs text-neutral-500">Monthly revenue from recorded orders</p>
                  </div>
                  <span className="rounded-full bg-[#F6F1EC] px-3 py-1.5 text-[10px] font-medium text-[#5B112B]">Monthly performance</span>
                </div>
                {(overview?.monthlySales || []).length > 0 ? (
                  <div className="mt-6 h-[320px] w-full sm:h-[340px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={overview?.monthlySales || []} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                        <defs>
                          <linearGradient id="vyoraRevenueFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#5B112B" stopOpacity={0.24}/>
                            <stop offset="95%" stopColor="#C5A46D" stopOpacity={0.03}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#F5EFEB" strokeDasharray="3 3" vertical={false}/>
                        <XAxis dataKey="month" tickFormatter={(value) => String(value).split(" ")[0]} axisLine={false} tickLine={false} tick={{ fill: "#74645F", fontSize: 11, fontWeight: 500 }} />
                        <YAxis tickFormatter={(value) => `\u20B9${Number(value).toLocaleString("en-IN")}`} axisLine={false} tickLine={false} width={76} tick={{ fill: "#74645F", fontSize: 11, fontWeight: 500 }}/>
                        <Tooltip formatter={(value) => [money(Number(value)), "Revenue"]} contentStyle={{ borderRadius: 14, border: "1px solid #DCCFC5", boxShadow: "0 12px 28px rgba(50,16,30,0.12)", padding: "10px 14px", fontSize: 13 }} labelStyle={{ color: "#32101E", fontWeight: 700, marginBottom: 5 }}/>
                        <Area type="monotone" dataKey="revenue" stroke="#5B112B" strokeWidth={3} fill="url(#vyoraRevenueFill)" activeDot={{ r: 5, fill: "#C5A46D", stroke: "#5B112B", strokeWidth: 2 }} dot={{ r: 3, fill: "#C5A46D", stroke: "#5B112B", strokeWidth: 1.5 }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : <div className="mt-6 flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-[#E8DDD5] bg-[#F6F1EC]/60 px-6 text-center"><div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-xl font-serif text-[#C5A46D] shadow-sm">₹</div><p className="mt-4 text-sm font-semibold text-[#32101E]">No revenue data yet</p><p className="mt-2 max-w-xs text-xs leading-5 text-neutral-500">Your monthly revenue insights will appear here as soon as customer orders start coming in.</p></div>}
              </div>

              <div className="rounded-2xl border border-[#E8DDD5] bg-white p-5 sm:p-6 shadow-[0_5px_22px_rgba(50,16,30,0.055)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-[#32101E]">Category Distribution</h2>
                    <p className="mt-1 text-xs text-neutral-500">Products available in each collection</p>
                  </div>
                  <Tag size={17} className="text-[#C5A46D]"/>
                </div>
                {(overview?.categories || []).filter((category) => category.products > 0).length > 0 ? (
                  <div className="mt-5 h-[360px] w-full sm:h-[400px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={(overview?.categories || []).filter((category) => category.products > 0).slice(0, 8).map((category) => ({ ...category, label: categoryOptions.find((item) => item.id === category.id)?.label || category.label }))} layout="vertical" margin={{ top: 4, right: 18, left: 6, bottom: 4 }}>
                        <CartesianGrid stroke="#F0E9E4" strokeDasharray="3 3" horizontal={false}/>
                        <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#74645F", fontSize: 12, fontWeight: 500 }}/>
                        <YAxis type="category" dataKey="label" width={175} axisLine={false} tickLine={false} tick={{ fill: "#6F625D", fontSize: 11 }}/>
                        <Tooltip formatter={(value) => [Number(value), "Products"]} contentStyle={{ borderRadius: 12, border: "1px solid #E8DDD5", boxShadow: "0 8px 24px rgba(50,16,30,0.08)", fontSize: 12 }}/>
                        <Bar dataKey="products" fill="#5B112B" radius={[0, 8, 8, 0]} barSize={16} onClick={(data) => { const category = data?.payload; if (category?.id) { setCategoryFilter(category.id); setSection("categories"); } }} cursor="pointer">
                          {((overview?.categories || []).filter((category) => category.products > 0).slice(0, 8)).map((category, index) => <Cell key={category.id} fill={index % 3 === 0 ? "#5B112B" : index % 3 === 1 ? "#8B5269" : "#C5A46D"}/>)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : <p className="py-16 text-center text-xs text-neutral-500">Category distribution will appear when products are available.</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2"><div className="rounded-2xl border border-[#E8DDD5] bg-white p-5 sm:p-6 shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_14px_32px_rgba(91,17,43,0.09)]"><div className="flex items-center justify-between gap-3"><div><h2 className="font-serif text-lg font-semibold text-[#32101E]">Recent orders</h2><p className="mt-1 text-xs text-neutral-500">Latest customer purchases</p></div><button onClick={() => setSection('orders')} className="text-xs font-semibold text-[#5B112B]">View orders →</button></div><div className="mt-5 divide-y divide-[#EEE6DF] [&>tr]:transition-colors [&>tr:hover]:bg-[#FCF9F6]">{orders.slice(0, 5).map((order) => <div key={order.id} className="flex items-center justify-between gap-3 rounded-xl px-3 py-3.5 text-xs transition-all duration-200 hover:bg-[#F8F2ED]"><div className="min-w-0"><div className="truncate font-semibold">{order.shippingAddress.fullName}</div><div className="mt-1 text-[10px] text-neutral-500">{order.id}  |  {new Date(order.date).toLocaleDateString('en-IN')}</div></div><div className="text-right"><div className="font-semibold">{money(order.total)}</div><div className="mt-1 text-[10px] capitalize text-neutral-500">{statusLabel[order.status]}</div></div></div>)}</div>{orders.length === 0 && <p className="py-8 text-center text-xs text-neutral-500">No orders have been recorded yet.</p>}</div><div className="rounded-2xl border border-[#E8DDD5] bg-white p-5 sm:p-6 shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_14px_32px_rgba(91,17,43,0.09)]"><div className="flex items-center justify-between gap-3"><div><h2 className="font-serif text-lg font-semibold text-[#32101E]">Stock watch</h2><p className="mt-1 text-xs text-neutral-500">Products at or below their low-stock threshold</p></div><button onClick={() => setSection('inventory')} className="text-xs font-semibold text-[#5B112B]">Manage stock →</button></div><div className="mt-5 divide-y divide-[#EEE6DF] [&>tr]:transition-colors [&>tr:hover]:bg-[#FCF9F6]">{products.filter((product) => product.stockQuantity <= (product.lowStockThreshold || lowStockThreshold)).slice(0, 5).map((product) => <div key={product.id} className="flex items-center justify-between gap-3 rounded-xl px-3 py-3.5 text-xs transition-all duration-200 hover:bg-[#F8F2ED]"><div className="min-w-0 truncate font-medium">{product.name}</div><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${product.stockQuantity === 0 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>{product.stockQuantity} left</span></div>)}{!products.some((product) => product.stockQuantity <= (product.lowStockThreshold || lowStockThreshold)) && <p className="py-8 text-center text-xs text-neutral-500">All products are above the low stock threshold.</p>}</div></div></div>
            <div className="grid gap-5 xl:grid-cols-2">
              <div className="rounded-2xl border border-[#E8DDD5] bg-white p-5 sm:p-6 shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_14px_32px_rgba(91,17,43,0.09)]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-[#32101E]">Top Selling Products</h2>
                    <p className="mt-1 text-xs text-neutral-500">Best performing products by units sold</p>
                  </div>
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#F3E7EB] text-[#5B112B]"><ShoppingBag size={17}/></div>
                </div>
                <div className="mt-6 space-y-6">
                  {topSellingProducts.map((product, index) => {
                    const maxQuantity = Math.max(1, topSellingProducts[0]?.quantity || 1);
                    return <div key={product.name} className="flex items-center gap-4">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#F6F1EC] font-serif text-sm font-semibold text-[#5B112B]">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-[#32101E]">{product.name}</span>
                          <span className="shrink-0 text-[10px] font-semibold text-[#8B5D48]">{product.quantity} sold</span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#F0E9E4]">
                          <div className="h-full rounded-full bg-gradient-to-r from-[#5B112B] to-[#C5A46D] transition-all duration-500" style={{width: `${Math.min(100, product.quantity / maxQuantity * 100)}%`}}/>
                        </div>
                        <div className="mt-1.5 text-[11px] text-neutral-500">Revenue {money(product.revenue)}</div>
                      </div>
                    </div>;
                  })}
                  {topSellingProducts.length === 0 && <p className="py-8 text-center text-xs text-neutral-500">Product sales will appear here once orders are recorded.</p>}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E8DDD5] bg-white p-5 sm:p-6 shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_14px_32px_rgba(91,17,43,0.09)]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-[#32101E]">Order Status Analytics</h2>
                    <p className="mt-1 text-xs text-neutral-500">Live order fulfilment overview</p>
                  </div>
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#F3E7EB] text-[#5B112B]"><Activity size={17}/></div>
                </div>
                                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-center">
                  <div className="relative h-[240px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={Object.entries(statusLabel).map(([status, label]) => ({
                            name: label,
                            status,
                            value: orderStatusAnalytics[status] || 0
                          })).filter((item) => item.value > 0)}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={58}
                          outerRadius={88}
                          paddingAngle={3}
                        >
                          {Object.entries(statusLabel)
                            .filter(([status]) => (orderStatusAnalytics[status] || 0) > 0)
                            .map(([status], index) => {
                              const colors = ['#5B112B', '#B67077', '#C5A46D', '#7A927A', '#8FA9C2', '#8B5D48', '#32101E'];
                              return <Cell key={status} fill={colors[index % colors.length]} />;
                            })}
                        </Pie>
                        <Tooltip formatter={(value) => [`${value} orders`, 'Count']} />
                      </PieChart>
                    </ResponsiveContainer>

                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[10px] uppercase tracking-wider text-neutral-400">Total orders</span>
                      <span className="font-serif text-2xl font-semibold text-[#32101E]">{orders.length}</span>
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    {Object.entries(statusLabel).map(([status, label], index) => {
                      const count = orderStatusAnalytics[status] || 0;
                      const percentage = orders.length ? count / orders.length * 100 : 0;
                      const colors = ['#5B112B', '#B67077', '#C5A46D', '#7A927A', '#8FA9C2', '#8B5D48', '#32101E'];

                      return (
                        <div key={status} className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[index % colors.length] }} />
                            <span className="truncate text-xs text-neutral-600">{label}</span>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className="text-xs font-semibold text-[#32101E]">{count}</span>
                            <span className="ml-2 rounded-full bg-[#F6F1EC] px-2 py-1 text-[10px] font-medium text-[#7B334A]">{Math.round(percentage)}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-5 flex items-center justify-between rounded-xl bg-[#32101E] px-4 py-3 text-white">
                  <span className="text-xs text-[#E5CFA7]">Total orders tracked</span>
                  <span className="font-serif text-xl font-semibold">{orders.length}</span>
                </div>
              </div>
            </div>
          </div>}

          {(section === 'products' || section === 'categories' || section === 'inventory') && <div className="space-y-4">
            {section === 'inventory' && <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
                ['Tracked SKUs', inventoryData?.summary.totalSkus ?? products.length], ['Active SKUs', inventoryData?.summary.activeSkus ?? products.filter((product) => product.isActive !== false).length],
                ['Units on hand', inventoryData?.summary.totalUnits ?? products.reduce((sum, product) => sum + product.stockQuantity, 0)], ['Low / out of stock', `${inventoryData?.summary.lowStockCount ?? 0} / ${inventoryData?.summary.outOfStockCount ?? 0}`]
              ].map(([label, value]) => <div key={label} className="rounded-2xl border border-[#E8DDD5] bg-white p-4 shadow-sm"><p className="text-[10px] font-semibold uppercase tracking-wider text-[#8b5d48]">{label}</p><p className="mt-2 font-serif text-2xl font-semibold text-[#32101E]">{value}</p></div>)}</div>
              <div className="flex gap-2 rounded-xl border border-[#E8DDD5] bg-white p-2">
                <button type="button" onClick={() => setInventoryTab('stock')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${inventoryTab === 'stock' ? 'bg-[#5B112B] text-white' : 'text-[#5B112B]'}`}>Stock levels</button>
                <button type="button" onClick={() => setInventoryTab('movement')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${inventoryTab === 'movement' ? 'bg-[#5B112B] text-white' : 'text-[#5B112B]'}`}>Movement history ({inventoryData?.logs.length ?? 0})</button>
              </div>
              {inventoryTab === 'movement' && <div className="overflow-x-auto rounded-2xl border border-[#E8DDD5] bg-white"><table className="w-full min-w-[720px] text-left text-xs"><thead className="bg-[#F8F4F0] text-[10px] uppercase tracking-wider text-[#5B112B]"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Product / SKU</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Change</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Recorded by</th></tr></thead><tbody className="divide-y divide-[#EEE6DF]">{(inventoryData?.logs ?? []).map((log) => <tr key={log.id}><td className="px-4 py-3">{new Date(log.createdAt).toLocaleString('en-IN')}</td><td className="px-4 py-3"><b>{log.productName}</b><div className="mt-1 text-[10px] text-neutral-500">{log.sku}</div></td><td className="px-4 py-3 capitalize">{log.reason.replaceAll('_', ' ')}{log.note ? <div className="mt-1 text-[10px] text-neutral-500">{log.note}</div> : null}</td><td className={`px-4 py-3 font-semibold ${log.adjustedQuantity > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{log.adjustedQuantity > 0 ? '+' : ''}{log.adjustedQuantity}</td><td className="px-4 py-3">{log.newQuantity}</td><td className="px-4 py-3">{log.adminName || 'Administrator'}</td></tr>)}</tbody></table>{!inventoryData?.logs.length && <p className="p-8 text-center text-xs text-neutral-500">No stock movements have been recorded yet.</p>}</div>}
            </>}
            {section === 'categories' && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{categoryRecords.map((category) => { const count = products.filter((product) => product.category === category.id).length; const displayLabel = category.label || categoryOptions.find((item) => item.id === category.id)?.label || category.id; return <article key={category.id} className={`rounded-2xl border p-4 shadow-sm transition-all ${categoryFilter === category.id ? 'border-[#5B112B] bg-[#F3E7EB] ring-1 ring-[#C5A46D]/40' : 'border-[#E8DDD5] bg-white'}`}><button type="button" onClick={() => { setCategoryFilter(categoryFilter === category.id ? 'all' : category.id); setSection('products'); }} className="w-full text-left"><div className="text-xs font-semibold">{displayLabel}</div><div className="mt-2 font-serif text-2xl text-[#5b112b]">{count}</div><div className="mt-1 text-[10px] text-neutral-500">Products in this category · select to filter</div><p className="mt-2 line-clamp-2 text-[10px] text-neutral-500">{category.description || 'No description set.'}</p></button><button type="button" onClick={() => setCategoryEditing({ ...category, label: displayLabel })} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E8DDD5] px-3 py-2 text-[10px] font-semibold text-[#5B112B] hover:border-[#C5A46D]"><Pencil size={12}/> Edit category</button><button type="button" disabled={count > 0} onClick={() => void removeCategory(category)} title={count > 0 ? `Move ${count} products before deleting this category` : 'Delete empty category'} className="ml-2 mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-[10px] font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={12}/> Delete</button></article>; })}</div>}
            {categoryEditing && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-3"><form onSubmit={(event) => void saveCategory(event)} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-wider text-[#8b5d48]">Catalog organization</p><h2 className="font-serif text-xl font-semibold text-[#32101E]">Edit category</h2></div><button type="button" onClick={() => setCategoryEditing(null)} aria-label="Close category form"><X size={18}/></button></div><label className="block text-[11px] font-semibold">Category name<input name="label" required minLength={2} maxLength={100} defaultValue={categoryEditing.label} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><label className="block text-[11px] font-semibold">Description<textarea name="description" maxLength={1000} rows={3} defaultValue={categoryEditing.description} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><label className="block text-[11px] font-semibold">Image URL<input name="image" maxLength={2000} type="url" defaultValue={categoryEditing.image} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><p className="text-[10px] text-neutral-500">Category identifiers stay fixed so existing products keep their assignments.</p><div className="flex justify-end gap-2 border-t border-[#EEE6DF] pt-3"><button type="button" onClick={() => setCategoryEditing(null)} className="rounded-lg px-4 py-2 text-xs">Cancel</button><button type="submit" disabled={categorySaving} className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{categorySaving ? 'Saving…' : 'Save category'}</button></div></form></div>}
            {categoryComposer && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-3"><form onSubmit={(event) => void createCategory(event)} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-wider text-[#8b5d48]">Catalog organization</p><h2 className="font-serif text-xl font-semibold text-[#32101E]">Create category</h2></div><button type="button" onClick={() => setCategoryComposer(false)} aria-label="Close category form"><X size={18}/></button></div><label className="block text-[11px] font-semibold">Category identifier<input name="id" required minLength={2} maxLength={40} pattern="[a-z0-9][a-z0-9_-]{1,39}" placeholder="artisan-home" className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/><span className="mt-1 block text-[10px] font-normal text-neutral-500">Use lowercase letters, numbers, hyphens or underscores.</span></label><label className="block text-[11px] font-semibold">Category name<input name="label" required minLength={2} maxLength={100} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><label className="block text-[11px] font-semibold">Description<textarea name="description" maxLength={1000} rows={3} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><label className="block text-[11px] font-semibold">Image URL<input name="image" type="url" maxLength={2000} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><div className="flex justify-end gap-2 border-t border-[#EEE6DF] pt-3"><button type="button" onClick={() => setCategoryComposer(false)} className="rounded-lg px-4 py-2 text-xs">Cancel</button><button type="submit" disabled={categorySaving} className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{categorySaving ? 'Saving…' : 'Create category'}</button></div></form></div>}
            <div className="flex flex-wrap gap-2 rounded-xl border border-[#E8DDD5] bg-white p-3"><div className="flex min-w-[200px] flex-1 items-center gap-2 px-2"><Search size={15} className="text-neutral-400"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products..." className="w-full bg-transparent py-1.5 text-xs outline-none"/></div><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs"><option value="all">All categories</option>{categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.shortLabel}</option>)}</select>{section === 'inventory' && <select aria-label="Filter inventory by stock status" value={stockFilter} onChange={(event) => setStockFilter(event.target.value as StockFilter)} className="rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs"><option value="all">All stock levels</option><option value="out">Out of stock ({products.filter((product) => product.stockQuantity <= 0).length})</option><option value="low">Low stock ({products.filter((product) => product.stockQuantity > 0 && product.stockQuantity <= (product.lowStockThreshold || lowStockThreshold)).length})</option><option value="healthy">Healthy stock ({products.filter((product) => product.stockQuantity > (product.lowStockThreshold || lowStockThreshold)).length})</option></select>}<span className="self-center px-2 text-[11px] text-neutral-500">{visibleProducts.length} products</span></div>
            <div className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:border-[#C5A46D]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="bg-[#F8F4F0] text-[10px] font-bold uppercase tracking-[0.12em] text-[#5B112B]">
                    <tr>
                      <th className="px-4 py-3.5">Product</th>
                      <th className="px-4 py-3.5">Category</th>
                      <th className="px-4 py-3.5">Price</th>
                      <th className="px-4 py-3.5">On hand</th>
                      <th className="px-4 py-3 text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEE6DF] [&>tr]:transition-colors [&>tr:hover]:bg-[#FCF9F6]">
                    {visibleProducts.map((product) => (
                      <tr key={product.id} className="transition-colors duration-200 hover:bg-[#F3E7EB]">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <ProductImage
                              src={product.primaryImage}
                              alt={product.name}
                              category={product.category}
                              compact
                              className="h-12 w-10 shrink-0 rounded object-cover"
                            />
                            <div className="max-w-[240px]">
                              <div className="truncate font-semibold">{product.name}</div>
                              <div className="mt-1 text-[10px] text-neutral-500">{product.brand}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 capitalize text-neutral-600">
                          {categoryOptions.find((category) => category.id === product.category)?.shortLabel || product.category}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {money(product.discountPrice)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${product.stockQuantity <= (product.lowStockThreshold || lowStockThreshold) ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
                            {product.stockQuantity}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex justify-end gap-1">
                            {section === 'inventory' && <button type="button" onClick={() => setAdjustingProduct(product)} aria-label={`Adjust stock for ${product.name}`} className="rounded-md border border-[#E8DDD5] px-2 py-1 text-[10px] font-semibold text-[#5B112B] hover:border-[#C5A46D]">Adjust stock</button>}
                            <button
                              onClick={() => setProductModal(product)}
                              aria-label={`Edit ${product.name}`}
                              className="rounded-md p-2 text-neutral-500 hover:bg-[#F6F1EC] hover:text-[#5b112b]"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              onClick={() => {
                                if (window.confirm(`Remove "${product.name}" from the catalog?`)) {
                                  deleteProduct(product.id);
                                }
                              }}
                              aria-label={`Delete ${product.name}`}
                              className="rounded-md p-2 text-neutral-400 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
  
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {visibleProducts.length === 0 && (
                <p className="p-8 text-center text-xs text-neutral-500">
                  No products match this view.
                </p>
              )}
            </div>
          </div>}


          {section === 'orders' && <div className="space-y-4"><div className="flex flex-wrap gap-2 rounded-xl border border-[#E8DDD5] bg-white p-3"><div className="flex min-w-[180px] flex-1 items-center gap-2 px-2"><Search size={15} className="text-neutral-400"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search order or customer..." className="w-full bg-transparent py-1.5 text-xs outline-none"/></div><select value={orderFilter} onChange={(event) => setOrderFilter(event.target.value)} className="rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs"><option value="all">All statuses</option>{Object.entries(statusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div><div className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:border-[#C5A46D]"><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-[#F8F4F0] text-[10px] font-bold uppercase tracking-[0.12em] text-[#5B112B]"><tr><th className="px-4 py-3.5">Order</th><th className="px-4 py-3.5">Customer</th><th className="px-4 py-3.5">Total / payment</th><th className="px-4 py-3.5">Items</th><th className="px-4 py-3.5">Fulfillment</th></tr></thead><tbody className="divide-y divide-[#EEE6DF] [&>tr]:transition-colors [&>tr:hover]:bg-[#FCF9F6]">{filteredOrders.map((order) => <tr key={order.id}><td className="px-4 py-3.5"><div className="font-semibold text-[#5b112b]">{order.id}</div><div className="mt-1 text-[10px] text-neutral-500">{new Date(order.date).toLocaleDateString('en-IN')}</div></td><td className="px-4 py-3.5"><div className="font-medium">{order.shippingAddress.fullName}</div><div className="mt-1 text-[10px] text-neutral-500">{order.shippingAddress.phone}  |  {order.shippingAddress.city}</div></td><td className="px-4 py-3.5"><div className="font-semibold">{money(order.total)}</div><div className="mt-1 text-[10px] text-neutral-500">{order.paymentMethod}  |  {order.paymentStatus}</div></td><td className="px-4 py-3.5">{order.items.reduce((sum, item) => sum + item.quantity, 0)} items</td><td className="px-4 py-3.5"><select value={order.status} onChange={(event) => updateOrderStatus(order.id, event.target.value as OrderStatus)} className="rounded-lg border border-[#E8DDD5] bg-white px-2 py-2 text-[11px] font-medium">{Object.entries(statusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></td></tr>)}</tbody></table></div>{filteredOrders.length === 0 && <p className="p-8 text-center text-xs text-neutral-500">No orders match this search.</p>}</div></div>}

          {section === 'customers' && <div className="space-y-4">
            <div className="flex flex-wrap gap-2 rounded-xl border border-[#E8DDD5] bg-white p-2">
              <button type="button" onClick={() => { setCustomerTab('customers'); setQuery(''); }} className={`rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors ${customerTab === 'customers' ? 'bg-[#5B112B] text-white' : 'text-[#5B112B] hover:bg-[#F6F1EC]'}`}>
                <Users size={14} className="mr-2 inline"/> Customers
              </button>
              <button type="button" onClick={() => setCustomerTab('inquiries')} className={`rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors ${customerTab === 'inquiries' ? 'bg-[#5B112B] text-white' : 'text-[#5B112B] hover:bg-[#F6F1EC]'}`}>
                <Activity size={14} className="mr-2 inline"/> Contact Inquiries
                {contactInquiries.length > 0 && <span className="ml-2 rounded-full bg-[#C5A46D] px-2 py-0.5 text-[10px] text-[#32101E]">{contactInquiries.length}</span>}
              </button>
            </div>

            {customerTab === 'customers' ? <div className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:border-[#C5A46D]">
              <div className="flex flex-wrap items-center gap-2 border-b border-[#f0ece7] p-3">
                <Search size={15} className="text-neutral-400"/>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search customers by name, email or phone..." className="min-w-[180px] flex-1 bg-transparent py-1 text-xs outline-none"/>
                <select aria-label="Filter customers by VYORA Club tier" value={customerTierFilter} onChange={(event) => setCustomerTierFilter(event.target.value as CustomerTierFilter)} className="rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs"><option value="all">All club tiers</option><option value="Silver">Silver</option><option value="Gold">Gold</option><option value="Platinum">Platinum</option></select>
                <span className="whitespace-nowrap text-[10px] text-neutral-500">{filteredCustomers.length} customers</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="bg-[#F8F4F0] text-[10px] font-bold uppercase tracking-[0.12em] text-[#5B112B]"><tr><th className="px-4 py-3.5">Customer</th><th className="px-4 py-3.5">VYORA Club</th><th className="px-4 py-3.5">Joined</th><th className="px-4 py-3.5">Orders</th><th className="px-4 py-3.5">Lifetime spend</th><th className="px-4 py-3.5">Last order</th></tr></thead>
                  <tbody className="divide-y divide-[#EEE6DF] [&>tr]:transition-colors [&>tr:hover]:bg-[#FCF9F6]">
                    {filteredCustomers.map((customer) => <tr key={customer.id}>
                      <td className="px-4 py-3.5"><div className="font-semibold">{customer.name}</div><div className="mt-1 text-[10px] text-neutral-500">{customer.email || customer.phone || 'No contact details'}</div></td>
                      <td className="px-4 py-3.5"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${customer.tier === 'Platinum' ? 'bg-[#EFE9F5] text-[#654A78]' : customer.tier === 'Gold' ? 'bg-[#F5EFE3] text-[#8B6A2F]' : 'bg-[#F3E7EB] text-[#5B112B]'}`}>{customer.tier || 'Silver'}</span></td>
                      <td className="px-4 py-3 text-neutral-600">{new Date(customer.joined).toLocaleDateString('en-IN')}</td>
                      <td className="px-4 py-3.5">{customer.orders}</td>
                      <td className="px-4 py-3 font-semibold">{money(customer.spend)}</td>
                      <td className="px-4 py-3 text-neutral-600">{customer.lastOrder ? new Date(customer.lastOrder).toLocaleDateString('en-IN') : '-'}</td>
                    </tr>)}
                  </tbody>
                </table>
                {filteredCustomers.length === 0 && <p className="p-8 text-center text-xs text-neutral-500">No customers match this search and club tier.</p>}
              </div>
            </div> : <div className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_5px_22px_rgba(50,16,30,0.055)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DDD5] p-4 sm:p-5">
                <div><h2 className="font-serif text-lg font-semibold text-[#30151e]">Contact inquiries</h2><p className="mt-1 text-xs text-neutral-500">Messages submitted through the VYORA storefront contact form.</p></div>
                <button type="button" onClick={() => setInquiriesRefresh((value) => value + 1)} disabled={inquiriesLoading} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-xs font-medium text-[#5B112B] hover:bg-[#F6F1EC] disabled:opacity-50">
                  <RefreshCw size={13} className={`mr-1 inline ${inquiriesLoading ? 'animate-spin' : ''}`}/> Refresh
                </button>
              </div>
              {inquiriesLoading ? <p className="p-8 text-center text-xs text-neutral-500">Loading contact inquiries...</p> :
                contactInquiries.length === 0 ? <div className="p-10 text-center"><Activity size={26} className="mx-auto text-[#C5A46D]"/><p className="mt-3 text-sm font-semibold text-[#32101E]">No inquiries yet</p><p className="mt-1 text-xs text-neutral-500">New contact form submissions will appear here.</p></div> :
                <div className="divide-y divide-[#EEE6DF] [&>tr]:transition-colors [&>tr:hover]:bg-[#FCF9F6]">
                  {contactInquiries.map((inquiry) => <article key={inquiry.id} className="p-4 transition-colors hover:bg-[#FCFAF8] sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><h3 className="text-sm font-semibold leading-snug text-[#32101E]">{inquiry.subject}</h3><p className="mt-1 text-xs text-neutral-600">{inquiry.name} <span className="px-1 text-neutral-300">·</span> <a href={`mailto:${inquiry.email}`} className="text-[#7A334D] hover:underline">{inquiry.email}</a></p></div>
                      <div className="flex items-center gap-2"><span className="rounded-full bg-[#F3E7EB] px-2.5 py-1 text-[10px] font-semibold capitalize text-[#5B112B]">{inquiry.status}</span><time className="text-[10px] text-neutral-500">{new Date(inquiry.createdAt).toLocaleString('en-IN')}</time></div>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-neutral-700">{inquiry.message}</p>
                  </article>)}
                </div>
              }
            </div>}
          </div>}
          {section === 'reports' && <div className="space-y-5"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[{label:'Gross sales',value:money(stat?.revenue||0),icon:CircleDollarSign},{label:'Orders',value:stat?.orders||0,icon:ShoppingBag},{label:'Average order',value:money(stat?.orders ? (stat.revenue/stat.orders) : 0),icon:ArrowUpRight},{label:'Pending fulfillment',value:stat?.pending||0,icon:Clock3}].map(({label,value,icon:Icon})=><div key={label} className="group rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_14px_32px_rgba(91,17,43,0.09)]"><Icon size={16} className="text-[#7b334a]"/><div className="mt-3 text-xl font-semibold">{value}</div><div className="mt-1 text-[11px] text-neutral-500">{label}</div></div>)}</div><div className="rounded-2xl border border-[#E8DDD5] bg-white p-5 sm:p-6 shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_14px_32px_rgba(91,17,43,0.09)]"><div className="flex items-center justify-between"><div><h2 className="font-serif text-lg font-semibold">Monthly sales</h2><p className="mt-1 text-xs text-neutral-500">Revenue and order count from the live order database</p></div><button onClick={exportReport} className="flex items-center gap-2.5 rounded-xl border border-[#E8DDD5] px-3 py-2 text-xs font-medium"><Download size={14}/> Export</button></div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-xs"><thead className="border-b border-[#E8DDD5] bg-[#F6F1EC] text-[10px] font-semibold uppercase tracking-wider text-[#5B112B]"><tr><th className="py-3">Month</th><th className="py-3">Orders</th><th className="py-3">Sales</th><th className="py-3">Share</th></tr></thead><tbody className="divide-y divide-[#EEE6DF] [&>tr]:transition-colors [&>tr:hover]:bg-[#FCF9F6]">{(overview?.monthlySales||[]).map((month)=><tr key={month.month}><td className="py-3 font-medium">{month.month}</td><td className="py-3">{month.orders}</td><td className="py-3 font-semibold">{money(month.revenue)}</td><td className="py-3"><div className="h-2 w-32 rounded-full bg-[#E9DED6]"><div className="h-2 rounded-full bg-gradient-to-r from-[#5B112B] to-[#C5A46D]" style={{width:`${Math.max(2, month.revenue/(stat?.revenue||1)*100)}%`}}/></div></td></tr>)}</tbody></table>{overview?.monthlySales.length===0&&<p className="py-10 text-center text-xs text-neutral-500">Sales data will appear here after an order is placed.</p>}</div></div></div>}

          {section === 'loyalty' && <AdminLoyalty/>}
          {section === 'insights' && <AdminInsights/>}
          {section === 'campaign-performance' && <AdminCampaignPerformance/>}
          {section === 'fulfillment' && <AdminFulfillment/>}
          {section === 'publishing' && <AdminPublishingWorkflow/>}

          {section === 'notifications' && <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8DDD5] bg-white p-5"><div><h2 className="font-serif text-lg font-semibold text-[#32101E]">Smart alerts</h2><p className="mt-1 text-xs text-neutral-500">Live order, customer, inventory, inquiry, return and refund events permitted for your role.</p></div><div className="flex gap-2"><button type="button" onClick={() => setNotificationFilter('all')} className={`rounded-lg px-3 py-2 text-xs font-semibold ${notificationFilter === 'all' ? 'bg-[#5B112B] text-white' : 'border border-[#E8DDD5] text-[#5B112B]'}`}>All</button><button type="button" onClick={() => setNotificationFilter('unread')} className={`rounded-lg px-3 py-2 text-xs font-semibold ${notificationFilter === 'unread' ? 'bg-[#5B112B] text-white' : 'border border-[#E8DDD5] text-[#5B112B]'}`}>Unread {notifications?.unreadCount ? `(${notifications.unreadCount})` : ''}</button><button type="button" onClick={async () => { try { await api.markAllAdminNotificationsRead(); setNotifications((current) => current ? { ...current, unreadCount: 0, notifications: current.notifications.map((item) => ({ ...item, isRead: true })) } : current); } catch (error) { addToast(`Could not mark alerts read: ${(error as Error).message}`, 'warning'); } }} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-xs font-semibold text-[#5B112B]">Mark all read</button><button type="button" onClick={refreshModule} aria-label="Refresh notifications" className="rounded-lg border border-[#E8DDD5] p-2 text-[#5B112B]"><RefreshCw size={14}/></button></div></div>
            <div className="space-y-2">{(notifications?.notifications ?? []).filter((item) => notificationFilter === 'all' || !item.isRead).map((item) => <article key={item.id} className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-white p-4 ${item.isRead ? 'border-[#E8DDD5]' : 'border-[#C5A46D]/70 shadow-sm'}`}><div className="flex min-w-0 gap-3"><span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.severity === 'critical' ? 'bg-rose-600' : item.severity === 'warning' ? 'bg-amber-500' : item.severity === 'success' ? 'bg-emerald-600' : 'bg-sky-600'}`}/><div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-[#32101E]">{item.title}</h3><span className="rounded-full bg-[#F6F1EC] px-2 py-0.5 text-[9px] font-semibold uppercase text-[#5B112B]">{item.severity}</span>{!item.isRead && <span className="rounded-full bg-[#F5EFE3] px-2 py-0.5 text-[9px] font-semibold text-[#765B2A]">New</span>}</div><p className="mt-1 text-xs leading-relaxed text-neutral-600">{item.message}</p><time className="mt-2 block text-[10px] text-neutral-500">{new Date(item.createdAt).toLocaleString('en-IN')}</time></div></div>{!item.isRead && <button type="button" onClick={() => void markNotificationRead(item.id)} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-[10px] font-semibold text-[#5B112B]">Mark read</button>}</article>)}
              {notifications && notifications.notifications.filter((item) => notificationFilter === 'all' || !item.isRead).length === 0 && <div className="rounded-2xl border border-dashed border-[#D8CEC5] bg-white p-10 text-center"><Bell size={24} className="mx-auto text-[#C5A46D]"/><p className="mt-3 text-sm font-semibold text-[#32101E]">You're all caught up</p><p className="mt-1 text-xs text-neutral-500">New store events will appear here as they are recorded.</p></div>}</div>
            <AdminNotificationPreferences/>
          </section>}

          {section === 'coupons' && <section className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Total offers', couponData?.stats.totalCoupons ?? 0], ['Live offers', couponData?.stats.activeCoupons ?? 0], ['Redemptions', couponData?.stats.totalRedemptions ?? 0], ['Discount granted', money(couponData?.stats.totalDiscountGiven ?? 0)]].map(([label, value]) => <div key={label} className="rounded-2xl border border-[#E8DDD5] bg-white p-4"><p className="text-[10px] font-semibold uppercase tracking-wider text-[#8b5d48]">{label}</p><p className="mt-2 font-serif text-2xl font-semibold text-[#32101E]">{value}</p></div>)}</div>
            <div className="overflow-x-auto rounded-2xl border border-[#E8DDD5] bg-white"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-[#F8F4F0] text-[10px] uppercase tracking-wider text-[#5B112B]"><tr><th className="px-4 py-3">Code / offer</th><th className="px-4 py-3">Discount</th><th className="px-4 py-3">Conditions</th><th className="px-4 py-3">Validity</th><th className="px-4 py-3">Redemptions</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-[#EEE6DF]">{(couponData?.coupons ?? []).map((coupon) => <tr key={coupon.code}><td className="px-4 py-3"><b className="text-[#5B112B]">{coupon.code}</b><p className="mt-1 max-w-[260px] text-[10px] text-neutral-500">{coupon.description}</p></td><td className="px-4 py-3">{coupon.discountType === 'percentage' ? `${coupon.discountValue}%${coupon.maxDiscount ? ` · cap ${money(coupon.maxDiscount)}` : ''}` : money(coupon.discountValue)}</td><td className="px-4 py-3">Minimum {money(coupon.minOrderValue)}<div className="mt-1 text-[10px] text-neutral-500">{coupon.applicableCategories?.length ? coupon.applicableCategories.join(', ') : 'All departments'}</div></td><td className="px-4 py-3">{coupon.startsAt ? new Date(coupon.startsAt).toLocaleDateString('en-IN') : 'Immediate'}<div className="mt-1 text-[10px] text-neutral-500">{coupon.expiresAt ? `Ends ${new Date(coupon.expiresAt).toLocaleDateString('en-IN')}` : 'No expiry'}</div></td><td className="px-4 py-3">{coupon.usedCount ?? 0}<div className="mt-1 text-[10px] text-neutral-500">{coupon.usageLimit ? `of ${coupon.usageLimit}` : 'Unlimited'}</div></td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${coupon.isActive === false ? 'bg-neutral-100 text-neutral-600' : 'bg-emerald-50 text-emerald-700'}`}>{coupon.isActive === false ? 'Paused' : 'Active'}</span></td><td className="px-4 py-3"><div className="flex gap-1.5"><button type="button" onClick={() => { setCouponEditing(coupon); setCouponComposer(true); }} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-[10px] font-semibold text-[#5B112B]">Edit</button><button type="button" onClick={async () => { try { await api.setAdminCouponStatus(coupon.code, coupon.isActive === false); refreshModule(); addToast(`Offer ${coupon.isActive === false ? 'activated' : 'paused'}.`, 'success'); } catch (error) { addToast(`Could not update offer: ${(error as Error).message}`, 'warning'); } }} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-[10px] font-semibold text-[#5B112B]">{coupon.isActive === false ? 'Activate' : 'Pause'}</button></div></td></tr>)}</tbody></table>{couponData?.coupons.length === 0 && <p className="p-8 text-center text-xs text-neutral-500">No coupons are configured yet.</p>}</div>
            <div className="rounded-2xl border border-[#E8DDD5] bg-white p-5"><h2 className="font-serif text-lg font-semibold text-[#32101E]">Recent redemptions</h2><p className="mt-1 text-xs text-neutral-500">Voucher applications recorded against completed orders.</p><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wider text-[#5B112B]"><tr><th className="py-2">Date</th><th className="py-2">Code</th><th className="py-2">Order</th><th className="py-2">Discount</th><th className="py-2">Order value</th></tr></thead><tbody className="divide-y divide-[#EEE6DF]">{(couponData?.usages ?? []).map((usage) => <tr key={usage.id}><td className="py-2">{new Date(usage.usedAt).toLocaleDateString('en-IN')}</td><td className="py-2 font-semibold">{usage.couponCode}</td><td className="py-2">{usage.orderId}</td><td className="py-2">{money(usage.discountAmount)}</td><td className="py-2">{money(usage.orderTotal)}</td></tr>)}</tbody></table>{couponData?.usages.length === 0 && <p className="py-6 text-center text-xs text-neutral-500">Redemptions will appear here after a coupon is applied to an order.</p>}</div></div>
            {couponComposer && <CouponEditor initial={couponEditing} categoryOptions={categoryOptions} saving={saving} onCancel={() => { setCouponComposer(false); setCouponEditing(null); }} onSubmit={(event) => void saveCoupon(event)}/>}
          </section>}

          {section === 'settings' && <section className="space-y-4">
            {currentUser?.staffRole !== 'super_admin' ? <div role="alert" className="rounded-2xl border border-[#E8DDD5] bg-white p-8 text-center"><ShieldCheck size={24} className="mx-auto text-[#C5A46D]"/><p className="mt-3 text-sm font-semibold text-[#32101E]">Super Admin access required</p><p className="mt-1 text-xs text-neutral-500">Storewide operational settings are restricted by the server.</p></div> : <form onSubmit={(event) => void saveGeneralSettings(event)} className="max-w-2xl space-y-5 rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-sm sm:p-6"><div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#9A7652]">Operations</p><h2 className="mt-1 font-serif text-xl font-semibold text-[#32101E]">General settings</h2><p className="mt-1 text-xs text-neutral-500">Set the default low-stock warning threshold for products without an individual threshold.</p></div>{!settingsData ? <p className="text-xs text-neutral-500">Loading settings…</p> : <><label className="block text-[11px] font-semibold">Default low-stock threshold<input name="lowStockThreshold" type="number" required min="1" max="500" step="1" value={settingsData.lowStockThreshold} onChange={(event) => setSettingsData({ ...settingsData, lowStockThreshold: Number(event.target.value) })} className="mt-1.5 w-full max-w-xs rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/><span className="mt-1 block text-[10px] font-normal text-neutral-500">A product is flagged when on-hand stock is at or below this value. Individual product thresholds take precedence.</span></label><p className="text-[10px] text-neutral-500">{settingsData.updatedAt ? `Last saved ${new Date(settingsData.updatedAt).toLocaleString('en-IN')}` : 'Using the default threshold until your first save.'}</p><div className="flex justify-end border-t border-[#EEE6DF] pt-3"><button type="submit" disabled={settingsSaving} className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{settingsSaving ? 'Saving…' : 'Save settings'}</button></div></>}</form>}
          </section>}

          {section === 'staff' && <section className="space-y-4">
            {currentUser?.staffRole !== 'super_admin' ? <div role="alert" className="rounded-2xl border border-[#E8DDD5] bg-white p-8 text-center"><ShieldCheck size={24} className="mx-auto text-[#C5A46D]"/><p className="mt-3 text-sm font-semibold text-[#32101E]">Super Admin access required</p><p className="mt-1 text-xs text-neutral-500">Staff accounts and role permissions are restricted by the server.</p></div> : <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8DDD5] bg-white p-5"><div><h2 className="font-serif text-lg font-semibold text-[#32101E]">Staff accounts & role permissions</h2><p className="mt-1 text-xs text-neutral-500">Roles set the maximum access; the server enforces permissions for every request. Custom access can only narrow role defaults.</p></div><button type="button" onClick={() => setStaffComposer(true)} className="flex items-center gap-2 rounded-lg bg-[#5B112B] px-3 py-2.5 text-xs font-semibold text-white"><Plus size={14}/> Add administrator</button></div>
              <div className="space-y-3">{(staffData?.staff ?? []).map((staff) => <article key={staff.id} className="grid gap-3 rounded-2xl border border-[#E8DDD5] bg-white p-4 md:grid-cols-[1fr_180px_110px]"><div><h3 className="text-sm font-semibold text-[#32101E]">{staff.name} {staff.id === currentUser?.id ? <span className="ml-1 rounded-full bg-[#F5EFE3] px-2 py-0.5 text-[9px] text-[#765B2A]">You</span> : null}</h3><p className="mt-1 text-xs text-neutral-500">{staff.email}{staff.phone ? ` · ${staff.phone}` : ''}</p><p className="mt-2 text-[10px] text-neutral-500">{staff.permissions.length} effective permissions · {staff.activityCount} audited actions · {staff.lastLoginAt ? `Last sign-in ${new Date(staff.lastLoginAt).toLocaleString('en-IN')}` : 'No sign-in recorded'}</p></div><label className="text-[10px] font-semibold uppercase tracking-wider text-[#8b5d48]">Staff role<select value={staff.staffRole} disabled={staff.id === currentUser?.id} onChange={async (event) => { const nextRole = event.target.value; if (!window.confirm(`Change ${staff.name}'s role to ${nextRole.replaceAll('_', ' ')}? The server will apply that role's permission ceiling.`)) { event.target.value = staff.staffRole; return; } try { await api.updateAdminStaff(staff.id, { staffRole: nextRole }); refreshModule(); addToast('Staff role updated.', 'success'); } catch (error) { event.target.value = staff.staffRole; addToast(`Role update failed: ${(error as Error).message}`, 'warning'); } }} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-white px-2 py-2 text-xs font-normal disabled:opacity-60">{(staffData?.roles ?? []).map((role) => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}</select></label><button type="button" disabled={staff.id === currentUser?.id} onClick={async () => { const next = !staff.isActive; if (!window.confirm(`${next ? 'Reactivate' : 'Deactivate'} ${staff.name}'s administrator access?${next ? '' : ' Their active sessions will be revoked.'}`)) return; try { await api.updateAdminStaff(staff.id, { isActive: next }); refreshModule(); addToast(`Administrator ${next ? 'reactivated' : 'deactivated'}.`, 'success'); } catch (error) { addToast(`Staff status update failed: ${(error as Error).message}`, 'warning'); } }} className={`self-center rounded-lg border px-3 py-2 text-[10px] font-semibold disabled:opacity-40 ${staff.isActive ? 'border-emerald-200 text-emerald-700' : 'border-neutral-200 text-neutral-500'}`}>{staff.isActive ? 'Active' : 'Inactive'}</button>{staff.staffRole !== 'super_admin' && <button type="button" onClick={() => setStaffPermissionEditing(staff)} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-[10px] font-semibold text-[#5B112B]">Permissions</button>}</article>)}{staffData?.staff.length === 0 && <div className="rounded-2xl border border-dashed border-[#D8CEC5] bg-white p-10 text-center text-xs text-neutral-500">No administrator accounts were returned.</div>}</div>
              {staffPermissionEditing && staffData && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-3"><form onSubmit={(event) => void saveStaffPermissions(event)} className="max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-wider text-[#8b5d48]">Role access · {staffPermissionEditing.staffRole.replaceAll('_', ' ')}</p><h2 className="font-serif text-xl font-semibold text-[#32101E]">Permissions for {staffPermissionEditing.name}</h2></div><button type="button" onClick={() => setStaffPermissionEditing(null)} aria-label="Close permissions form"><X size={18}/></button></div><p className="text-xs text-neutral-500">Selected permissions can narrow the role. The API enforces the role ceiling on every save and request.</p><div className="grid gap-2 sm:grid-cols-2">{(staffData.rolePermissions[staffPermissionEditing.staffRole] || []).map((permission) => <label key={permission} className="flex items-start gap-2 rounded-lg border border-[#EEE6DF] p-3 text-[11px]"><input name="permissions" type="checkbox" value={permission} defaultChecked={staffPermissionEditing.permissions.includes(permission)} className="mt-0.5 accent-[#5B112B]"/><span>{permission.replaceAll('_', ' ')}</span></label>)}</div><div className="flex justify-end gap-2 border-t border-[#EEE6DF] pt-3"><button type="button" onClick={() => setStaffPermissionEditing(null)} className="rounded-lg px-4 py-2 text-xs">Cancel</button><button type="submit" className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white">Save permissions</button></div></form></div>}
              {staffComposer && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-3"><form onSubmit={async (event) => { event.preventDefault(); if (!window.confirm('Create a new administrator account with access to the selected role? This adds a persistent staff login.')) return; const form = new FormData(event.currentTarget); try { await api.createAdminStaff({ name: String(form.get('name')), email: String(form.get('email')), phone: String(form.get('phone') || ''), password: String(form.get('password')), staffRole: String(form.get('staffRole')) }); setStaffComposer(false); refreshModule(); addToast('Administrator account created.', 'success'); } catch (error) { addToast(`Could not create administrator: ${(error as Error).message}`, 'warning'); } }} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-wider text-[#8b5d48]">Governance</p><h2 className="font-serif text-xl font-semibold text-[#32101E]">Add administrator</h2></div><button type="button" onClick={() => setStaffComposer(false)} aria-label="Close administrator form"><X size={18}/></button></div><label className="block text-[11px] font-semibold">Full name<input name="name" required minLength={2} maxLength={100} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><label className="block text-[11px] font-semibold">Work email<input name="email" type="email" required maxLength={254} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><label className="block text-[11px] font-semibold">Phone (optional)<input name="phone" inputMode="numeric" className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><label className="block text-[11px] font-semibold">Initial password (minimum 12 characters)<input name="password" type="password" required minLength={12} autoComplete="new-password" className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><label className="block text-[11px] font-semibold">Role<select name="staffRole" required className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2.5 text-xs">{(staffData?.roles ?? []).filter((role) => role !== 'super_admin').map((role) => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}</select></label><p className="text-[10px] leading-relaxed text-neutral-500">Use an initial password that you share with the invited administrator through your own secure channel. Their access is restricted by the selected role.</p><div className="flex justify-end gap-2 border-t border-[#EEE6DF] pt-3"><button type="button" onClick={() => setStaffComposer(false)} className="rounded-lg px-4 py-2 text-xs">Cancel</button><button type="submit" className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white">Create administrator</button></div></form></div>}
            </>}
          </section>}

          {section === 'media' && <div className="space-y-4">
            <div className="rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.055)] sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><h2 className="font-serif text-lg font-semibold text-[#32101E]">Store media assets</h2><p className="mt-1 text-xs text-neutral-500">Unique image URLs referenced by current products and homepage campaigns.</p></div>
                <label className={`flex cursor-pointer items-center gap-2 rounded-lg bg-[#5B112B] px-3 py-2.5 text-xs font-semibold text-white ${mediaUploadBusy ? 'pointer-events-none opacity-60' : ''}`}><Upload size={14}/>{mediaUploadBusy ? 'Uploading…' : 'Upload images'}<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" disabled={mediaUploadBusy} onChange={(event) => void uploadMedia(event)}/></label>
              </div>
              <p className="mt-2 text-[10px] text-neutral-500">Uploads are stored in the project media library (JPG, PNG, WebP or AVIF; up to 10 MB each). {mediaLibrary.length} uploaded asset{mediaLibrary.length === 1 ? '' : 's'}.</p>
              <label className="mt-4 flex items-center gap-2 rounded-xl border border-[#E8DDD5] bg-[#FCFAF8] px-3 py-2.5"><Search size={15} className="text-neutral-400"/><input aria-label="Search media assets" value={mediaQuery} onChange={(event) => { setMediaQuery(event.target.value); setMediaGridLimit(24); }} placeholder="Search by asset name, URL or placement..." className="w-full bg-transparent text-xs outline-none"/></label>
            </div>
            {mediaLibrary.filter((asset) => `${asset.originalName} ${asset.altText} ${asset.usage.join(' ')}`.toLowerCase().includes(mediaQuery.toLowerCase())).map((asset) => <article key={asset.id} className="grid gap-4 rounded-2xl border border-[#E8DDD5] bg-white p-4 sm:grid-cols-[160px_1fr]">
              <img src={asset.url} alt={asset.altText || asset.originalName} className="aspect-[4/3] w-full rounded-xl bg-[#F6F1EC] object-cover"/>
              <div className="min-w-0"><h3 className="truncate text-sm font-semibold text-[#32101E]">{asset.originalName}</h3><p className="mt-1 text-[10px] text-neutral-500">{asset.width} × {asset.height} · {(asset.sizeBytes / 1024).toFixed(0)} KB · {asset.mimeType}</p><p className="mt-1 text-[10px] text-neutral-500">{asset.usage.length ? `Used by ${asset.usage.join(', ')}` : 'Not referenced by saved storefront content'}</p><label className="mt-3 block text-[10px] font-semibold text-neutral-600">Accessible description / alt text<input key={`${asset.id}-${asset.altText}`} defaultValue={asset.altText} maxLength={500} aria-label={`Alt text for ${asset.originalName}`} onBlur={async (event) => { if (event.currentTarget.value === asset.altText) return; try { const result = await api.updateAdminMediaAlt(asset.id, event.currentTarget.value); setMediaLibrary((current) => current.map((item) => item.id === asset.id ? result.asset : item)); } catch (error) { addToast(`Could not save image description: ${(error as Error).message}`, 'warning'); } }} className="mt-1 w-full rounded-lg border border-[#E8DDD5] px-3 py-2 text-xs font-normal"/></label><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => void copyMediaUrl(asset.url)} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-[10px] font-semibold text-[#5B112B]">Copy image URL</button><button type="button" disabled={asset.usage.length > 0} title={asset.usage.length ? 'Remove this image from its saved placements before deleting it.' : undefined} onClick={async () => { if (!window.confirm(`Delete ${asset.originalName} from the media library?`)) return; try { await api.deleteAdminMedia(asset.id); setMediaLibrary((current) => current.filter((item) => item.id !== asset.id)); addToast('Media asset deleted.', 'success'); } catch (error) { addToast(`Could not delete media asset: ${(error as Error).message}`, 'warning'); } }} className="rounded-lg border border-rose-200 px-3 py-2 text-[10px] font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-40">Delete unused asset</button></div></div>
            </article>)}
            {filteredMediaAssets.length > 0 ? <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filteredMediaAssets.slice(0, mediaGridLimit).map((asset) => <article key={asset.url} className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_5px_22px_rgba(50,16,30,0.045)] transition-all hover:border-[#C5A46D] hover:shadow-[0_12px_28px_rgba(91,17,43,0.08)]">
              <div className="aspect-[4/3] overflow-hidden bg-[#F6F1EC]"><img src={asset.url} alt={asset.title} loading="lazy" className="h-full w-full object-cover" onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}/></div>
              <div className="space-y-2.5 p-4"><h3 className="truncate text-xs font-semibold text-[#32101E]" title={asset.title}>{asset.title}</h3><div className="flex flex-wrap gap-1.5">{asset.placements.map((placement) => <span key={placement} className="rounded-full bg-[#F6F1EC] px-2 py-1 text-[9px] font-medium text-[#6E555B]">{placement}</span>)}</div><p className="break-all text-[10px] leading-relaxed text-neutral-500" title={asset.url}>{asset.url}</p><button type="button" onClick={() => void copyMediaUrl(asset.url)} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-[10px] font-semibold text-[#5B112B] transition-colors hover:border-[#C5A46D] hover:bg-[#F6F1EC]">Copy image URL</button></div>
            </article>)}</div>{filteredMediaAssets.length > mediaGridLimit ? <button type="button" onClick={() => setMediaGridLimit((limit) => limit + 24)} className="col-span-full mx-auto rounded-lg border border-[#E8DDD5] px-4 py-2 text-xs font-semibold text-[#5B112B]">Load more images ({filteredMediaAssets.length - mediaGridLimit} remaining)</button> : null}</> : <div className="rounded-2xl border border-dashed border-[#D8CEC5] bg-white p-10 text-center"><ImageIcon size={26} className="mx-auto text-[#C5A46D]"/><p className="mt-3 text-sm font-semibold text-[#32101E]">{mediaAssets.length ? 'No assets match this search' : 'No image assets found'}</p><p className="mt-1 text-xs text-neutral-500">Product and homepage campaign images will appear here when they have an image URL.</p></div>}
          </div>}

          {section === 'activity' && <div className="space-y-4">
            <div className="group rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_14px_32px_rgba(91,17,43,0.09)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#30151e]">Administrator activity</h2>
                  <p className="mt-1 text-xs text-neutral-500">Review actions performed in the VYORA admin panel.</p>
                </div>
                <button type="button" onClick={() => setAuditRefresh((value) => value + 1)} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-xs font-medium hover:bg-[#faf8f5]">
                  <RefreshCw size={13} className="mr-1 inline"/> Refresh
                </button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-[11px] font-medium text-neutral-600">Action
                  <select value={auditAction} onChange={(event) => { setAuditAction(event.target.value); setAuditPage(1); }} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2.5 text-xs">
                    <option value="all">All actions</option>
                    {(auditData?.actions || []).map((action) => <option key={action} value={action}>{action.replace(/[_-]/g, ' ')}</option>)}
                  </select>
                </label>
                <label className="text-[11px] font-medium text-neutral-600">Entity
                  <select value={auditEntity} onChange={(event) => { setAuditEntity(event.target.value); setAuditPage(1); }} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2.5 text-xs">
                    <option value="all">All entities</option>
                    {(auditData?.entities || []).map((entity) => <option key={entity} value={entity}>{entity.replace(/[_-]/g, ' ')}</option>)}
                  </select>
                </label>
                <label className="text-[11px] font-medium text-neutral-600">Administrator
                  <select value={auditActor} onChange={(event) => { setAuditActor(event.target.value); setAuditPage(1); }} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2.5 text-xs">
                    <option value="all">All administrators</option>
                    {(auditData?.actors || []).map((actor) => <option key={actor.id} value={actor.id}>{actor.name}</option>)}
                  </select>
                </label>
              </div>
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:border-[#C5A46D]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="bg-[#F8F4F0] text-[10px] font-bold uppercase tracking-[0.12em] text-[#5B112B]">
                    <tr>
                      <th className="px-4 py-3.5">Administrator</th>
                      <th className="px-4 py-3.5">Action</th>
                      <th className="px-4 py-3.5">Entity / Target</th>
                      <th className="px-4 py-3.5">Date &amp; time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEE6DF] [&>tr]:transition-colors [&>tr:hover]:bg-[#FCF9F6]">
                    {(auditData?.logs || []).map((log) => <tr key={log.id}>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-[#30151e]">{log.actorName || 'Administrator'}</div>
                        <div className="mt-1 text-[10px] text-neutral-500">{log.actorRole || 'Admin'}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-full bg-[#f7f0ed] px-2.5 py-1 text-[10px] font-semibold text-[#6b263d]">{log.action.replace(/[_-]/g, ' ')}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium">{log.targetEntity.replace(/[_-]/g, ' ') || '—'}</div>
                        <div className="mt-1 text-[10px] text-neutral-500">{log.targetId || '—'}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-[11px] font-medium text-[#74645F]">{formatAuditLogDate(log.createdAt)}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
              {auditLoading && <p className="p-8 text-center text-xs text-neutral-500">Loading activity records...</p>}
              {!auditLoading && (auditData?.logs.length || 0) === 0 && <p className="p-8 text-center text-xs text-neutral-500">No activity records found for these filters.</p>}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0ece7] px-4 py-3">
                <span className="text-[11px] text-neutral-500">
                  {auditData ? `Showing ${auditData.logs.length ? (auditData.page - 1) * auditData.pageSize + 1 : 0}-${Math.min(auditData.page * auditData.pageSize, auditData.total)} of ${auditData.total} records` : 'Activity records'}
                </span>
                <div className="flex gap-2">
                  <button type="button" disabled={auditPage <= 1 || auditLoading} onClick={() => setAuditPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs font-semibold text-[#5B112B] transition-colors duration-200 hover:border-[#C5A46D] hover:bg-[#F8F4F0] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#E8DDD5] disabled:hover:bg-white">Previous</button>
                  <button type="button" disabled={!auditData || auditPage >= Math.ceil(auditData.total / auditData.pageSize) || auditLoading} onClick={() => setAuditPage((page) => page + 1)} className="rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs font-semibold text-[#5B112B] transition-colors duration-200 hover:border-[#C5A46D] hover:bg-[#F8F4F0] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#E8DDD5] disabled:hover:bg-white">Next</button>
                </div>
              </div>
            </div>
          </div>}

{section === 'content' && <div className="space-y-4"><div className="group rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C5A46D] hover:shadow-[0_14px_32px_rgba(91,17,43,0.09)] text-xs leading-relaxed text-neutral-600">Manage homepage campaigns and the store content shown across About, Contact, FAQ, Policies, Footer and SEO settings. Saved changes are published to the VYORA storefront.</div><div className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_5px_22px_rgba(50,16,30,0.055)]">
  <div className="border-b border-[#E8DDD5] p-5">
    <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#9A7652]">Storefront CMS</p>
    <h2 className="mt-1 font-serif text-xl font-semibold text-[#32101E]">Manage website content</h2>
    <p className="mt-1 text-xs text-neutral-500">Edit the content displayed across your VYORA storefront pages.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      {(['about','contact','faq','policies','footer','seo','story'] as const).map((tab) => (
        <button key={tab} type="button" onClick={() => setCmsTab(tab)}
          className={`rounded-xl px-4 py-2.5 text-[11px] font-semibold capitalize transition-all duration-200 ${cmsTab === tab ? 'bg-[#5B112B] text-white' : 'border border-[#E8DDD5] bg-[#F6F1EC] text-[#5B112B] hover:border-[#C5A46D]'}`}>
          {tab === 'seo' ? 'SEO' : tab === 'story' ? 'Brand story builder' : tab}
        </button>
      ))}
    </div>
  </div>
  {!cmsContent ? <div className="p-6 text-xs text-neutral-500">Loading CMS content...</div> : <div className="space-y-4 p-5">
    {cmsTab === 'story' && brandStory && <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#9A7652]">Story & content studio</p><h3 className="mt-1 font-serif text-lg font-semibold text-[#32101E]">Visual brand story builder</h3><p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-500">Edit VYORA’s mission, vision, values and craft timeline. Save a draft for review, or publish the current story to the customer-facing About page.</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-[#F6F1EC] px-3 py-1.5 text-[10px] font-semibold text-[#5B112B]">{brandStorySaved && JSON.stringify(brandStory) !== JSON.stringify(brandStorySaved) ? 'Unsaved changes' : 'Draft loaded'}</span><button type="button" onClick={() => setBrandStoryPreviewOpen((open) => !open)} className="rounded-full border border-[#E8DDD5] px-3 py-1.5 text-[10px] font-semibold text-[#5B112B]">{brandStoryPreviewOpen ? 'Hide preview' : 'Preview story'}</button>{publishedBrandStory && <button type="button" onClick={() => { setBrandStory(publishedBrandStory); setBrandStorySaved(publishedBrandStory); }} className="rounded-full border border-[#E8DDD5] px-3 py-1.5 text-[10px] font-semibold text-[#5B112B]">Restore published version</button>}</div></div>
      {brandStoryPreviewOpen && <section aria-label="Brand story draft preview" className="rounded-2xl border border-[#E8DDD5] bg-[#FCFAF8] p-5 sm:p-7"><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#9A7652]">Draft preview · not yet published</p><h3 className="mt-2 font-serif text-2xl font-semibold text-[#32101E]">{brandStory.title.trim() || 'Untitled story'}</h3>{brandStory.introduction.trim() && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">{brandStory.introduction}</p>}{brandStory.mission.trim() && <div className="mt-4"><h4 className="font-serif text-base font-semibold text-[#32101E]">Our mission</h4><p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-neutral-600">{brandStory.mission}</p></div>}{brandStory.vision.trim() && <div className="mt-4"><h4 className="font-serif text-base font-semibold text-[#32101E]">Our vision</h4><p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-neutral-600">{brandStory.vision}</p></div>}{brandStory.values.filter((value) => value.trim()).length > 0 && <div className="mt-4 flex flex-wrap gap-2">{brandStory.values.filter((value) => value.trim()).map((value, index) => <span key={`${value}-${index}`} className="rounded-full border border-[#E8DDD5] px-3 py-1.5 text-[10px] text-[#5B112B]">{value}</span>)}</div>}{brandStory.milestones.filter((milestone) => milestone.title.trim() || milestone.description.trim()).map((milestone) => <article key={milestone.id} className="mt-4 border-l-2 border-[#C5A46D] pl-4"><p className="text-[10px] font-semibold text-[#9A7652]">{milestone.year}</p><h4 className="font-serif text-base font-semibold text-[#32101E]">{milestone.title}</h4><p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-neutral-600">{milestone.description}</p></article>)}</section>}
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-[11px] font-semibold text-neutral-600">Story title<input maxLength={500} value={brandStory.title} onChange={(event) => setBrandStory({ ...brandStory, title: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#FCFAF8] px-3 py-2.5 text-xs font-normal"/></label><label className="text-[11px] font-semibold text-neutral-600 sm:col-span-2">Introduction<textarea maxLength={4000} rows={4} value={brandStory.introduction} onChange={(event) => setBrandStory({ ...brandStory, introduction: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#FCFAF8] px-3 py-2.5 text-xs font-normal"/></label><label className="text-[11px] font-semibold text-neutral-600">Mission<textarea maxLength={500} rows={3} value={brandStory.mission} onChange={(event) => setBrandStory({ ...brandStory, mission: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#FCFAF8] px-3 py-2.5 text-xs font-normal"/></label><label className="text-[11px] font-semibold text-neutral-600">Vision<textarea maxLength={500} rows={3} value={brandStory.vision} onChange={(event) => setBrandStory({ ...brandStory, vision: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#FCFAF8] px-3 py-2.5 text-xs font-normal"/></label></div>
      <div className="rounded-2xl border border-[#E8DDD5] bg-[#FCFAF8] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-semibold text-[#32101E]">Brand values</h4><p className="mt-1 text-[10px] text-neutral-500">Use concise values, up to 100 characters each.</p></div><button type="button" disabled={brandStory.values.length >= 20} onClick={() => setBrandStory({ ...brandStory, values: [...brandStory.values, ''] })} className="rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-[10px] font-semibold text-[#5B112B] disabled:opacity-40"><Plus size={12} className="mr-1 inline"/>Add value</button></div><div className="mt-3 grid gap-2 sm:grid-cols-2">{brandStory.values.map((value, index) => <div key={index} className="flex gap-2"><input aria-label={`Brand value ${index + 1}`} maxLength={100} value={value} onChange={(event) => setBrandStory({ ...brandStory, values: brandStory.values.map((item, i) => i === index ? event.target.value : item) })} className="w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs"/><button type="button" aria-label={`Remove brand value ${index + 1}`} onClick={() => setBrandStory({ ...brandStory, values: brandStory.values.filter((_, i) => i !== index) })} className="rounded-lg px-2 text-rose-700 hover:bg-rose-50"><X size={14}/></button></div>)}</div></div>
      <div className="rounded-2xl border border-[#E8DDD5] bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-semibold text-[#32101E]">Craft & company timeline</h4><p className="mt-1 text-[10px] text-neutral-500">Milestones and image references appear in the published story.</p></div><button type="button" disabled={brandStory.milestones.length >= 50} onClick={() => setBrandStory({ ...brandStory, milestones: [...brandStory.milestones, { id: crypto.randomUUID(), year: '', title: '', description: '', image: '' }] })} className="rounded-lg border border-[#E8DDD5] px-3 py-2 text-[10px] font-semibold text-[#5B112B] disabled:opacity-40"><Plus size={12} className="mr-1 inline"/>Add milestone</button></div><div className="mt-3 space-y-3">{brandStory.milestones.map((milestone, index) => <div key={milestone.id} className="grid gap-2 rounded-xl border border-[#EEE6DF] bg-[#FCFAF8] p-3 sm:grid-cols-2"><div className="flex items-center justify-between sm:col-span-2"><span className="text-[10px] font-semibold uppercase tracking-wider text-[#9A7652]">Milestone {index + 1}</span><button type="button" onClick={() => setBrandStory({ ...brandStory, milestones: brandStory.milestones.filter((item) => item.id !== milestone.id) })} className="text-[10px] font-semibold text-rose-700">Remove</button></div><label className="text-[10px] font-semibold">Year / era<input maxLength={24} value={milestone.year} onChange={(event) => setBrandStory({ ...brandStory, milestones: brandStory.milestones.map((item) => item.id === milestone.id ? { ...item, year: event.target.value } : item) })} className="mt-1 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs font-normal"/></label><label className="text-[10px] font-semibold">Milestone title<input required maxLength={160} value={milestone.title} onChange={(event) => setBrandStory({ ...brandStory, milestones: brandStory.milestones.map((item) => item.id === milestone.id ? { ...item, title: event.target.value } : item) })} className="mt-1 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs font-normal"/></label><label className="text-[10px] font-semibold sm:col-span-2">Description<textarea maxLength={1200} rows={3} value={milestone.description} onChange={(event) => setBrandStory({ ...brandStory, milestones: brandStory.milestones.map((item) => item.id === milestone.id ? { ...item, description: event.target.value } : item) })} className="mt-1 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs font-normal"/></label><label className="text-[10px] font-semibold sm:col-span-2">Image URL<input maxLength={2000} type="url" value={milestone.image} onChange={(event) => setBrandStory({ ...brandStory, milestones: brandStory.milestones.map((item) => item.id === milestone.id ? { ...item, image: event.target.value } : item) })} className="mt-1 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs font-normal"/></label></div>)}{brandStory.milestones.length === 0 && <p className="py-4 text-center text-xs text-neutral-500">No milestones added. Use this timeline to share verified brand history and craft provenance.</p>}</div></div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-[#E8DDD5] pt-4"><button type="button" disabled={brandStorySaving} onClick={() => void persistBrandStory(false)} className="rounded-lg border border-[#E8DDD5] bg-white px-4 py-2.5 text-xs font-semibold text-[#5B112B] disabled:opacity-50">{brandStorySaving ? 'Saving…' : 'Save draft'}</button><button type="button" disabled={brandStorySaving || !canPublishBrandStory(brandStory)} title={!canPublishBrandStory(brandStory) ? 'Add a title and meaningful story content before publishing' : undefined} onClick={() => void persistBrandStory(true)} className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">Publish story</button></div>
    </div>}
    {cmsTab === 'about' && <>
      {([
        ['eyebrow','Eyebrow',cmsContent.about.eyebrow],
        ['title','Page title',cmsContent.about.title],
        ['description','About description',cmsContent.about.description],
        ['promiseTitle','Promise heading',cmsContent.about.promiseTitle],
        ['promiseDescription','Promise description',cmsContent.about.promiseDescription]
      ] as const).map(([field,label,value]) => <label key={field} className="block text-[11px] font-semibold text-neutral-600">{label}
        {field.includes('description') ? <textarea rows={4} value={value} onChange={(e) => updateCmsField('about',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/> : <input value={value} onChange={(e) => updateCmsField('about',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/>}
      </label>)}
    </>}
    {cmsTab === 'contact' && <>
      {([
        ['eyebrow','Eyebrow',cmsContent.contact.eyebrow],
        ['title','Page title',cmsContent.contact.title],
        ['description','Description',cmsContent.contact.description],
        ['email','Contact email',cmsContent.contact.email],
        ['hours','Business hours',cmsContent.contact.hours],
        ['location','Business location',cmsContent.contact.location],
        ['conciergeTitle','Concierge heading',cmsContent.contact.conciergeTitle],
        ['conciergeDescription','Concierge description',cmsContent.contact.conciergeDescription]
      ] as const).map(([field,label,value]) => <label key={field} className="block text-[11px] font-semibold text-neutral-600">{label}
        {field.toLowerCase().includes('description') ? <textarea rows={3} value={value} onChange={(e) => updateCmsField('contact',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/> : <input value={value} onChange={(e) => updateCmsField('contact',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/>}
      </label>)}
    </>}
    {cmsTab === 'faq' && <>
      {([
        ['eyebrow','Eyebrow',cmsContent.faq.eyebrow],
        ['title','Page title',cmsContent.faq.title],
        ['description','Introduction',cmsContent.faq.description]
      ] as const).map(([field,label,value]) => <label key={field} className="block text-[11px] font-semibold text-neutral-600">{label}<input value={value} onChange={(e) => updateCmsField('faq',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/></label>)}
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold leading-snug text-[#32101E]">Frequently asked questions</h3><button type="button" onClick={() => updateCmsField('faq','items',[...cmsContent.faq.items,{category:'General',question:'',answer:''}])} className="rounded-xl border border-[#E8DDD5] bg-white px-4 py-2.5 text-[11px] font-semibold text-[#5B112B] transition-all duration-200 hover:border-[#C5A46D] hover:bg-[#F8F4F0]"><Plus size={13} className="mr-1 inline"/>Add question</button></div>
      {cmsContent.faq.items.map((item,index) => <div key={index} className="space-y-3 rounded-2xl border border-[#E8DDD5] bg-[#FCFAF8] p-4 shadow-[0_3px_12px_rgba(50,16,30,0.035)] transition-all duration-200 hover:border-[#D8C4AE]">
        <div className="flex justify-between"><span className="text-[10px] font-semibold uppercase tracking-wider text-[#9A7652]">Question {index+1}</span><button type="button" onClick={() => updateCmsField('faq','items',cmsContent.faq.items.filter((_,i)=>i!==index))} className="rounded-md px-2 py-1 text-[10px] font-semibold text-rose-700 transition-colors hover:bg-rose-50">Remove</button></div>
        <input aria-label="FAQ category" placeholder="Category" value={item.category} onChange={(e)=>updateCmsField('faq','items',cmsContent.faq.items.map((x,i)=>i===index?{...x,category:e.target.value}:x))} className="w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs"/>
        <input aria-label="FAQ question" placeholder="Question" value={item.question} onChange={(e)=>updateCmsField('faq','items',cmsContent.faq.items.map((x,i)=>i===index?{...x,question:e.target.value}:x))} className="w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs"/>
        <textarea aria-label="FAQ answer" rows={3} placeholder="Answer" value={item.answer} onChange={(e)=>updateCmsField('faq','items',cmsContent.faq.items.map((x,i)=>i===index?{...x,answer:e.target.value}:x))} className="w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2 text-xs"/>
      </div>)}
    </>}
    {cmsTab === 'policies' && <>
      {(['shipping','returns','privacy','terms'] as const).map((policy) => <div key={policy} className="space-y-3 rounded-2xl border border-[#E8DDD5] bg-[#FCFAF8] p-5 shadow-[0_3px_12px_rgba(50,16,30,0.035)] transition-all duration-200 hover:border-[#D8C4AE]">
        <h3 className="font-serif text-base font-semibold capitalize text-[#32101E]">{policy === 'returns' ? 'Returns & Exchanges' : `${policy} policy`}</h3>
        <label className="block text-[11px] font-semibold text-neutral-600">Title<input value={cmsContent.policies[policy].title} onChange={(e)=>updateCmsField('policies',policy,{...cmsContent.policies[policy],title:e.target.value})} className="mt-1 w-full rounded-lg border border-[#E8DDD5] bg-[#F8F5F2] px-3 py-2 text-xs font-normal"/></label>
        <label className="block text-[11px] font-semibold text-neutral-600">Summary<input value={cmsContent.policies[policy].summary} onChange={(e)=>updateCmsField('policies',policy,{...cmsContent.policies[policy],summary:e.target.value})} className="mt-1 w-full rounded-lg border border-[#E8DDD5] bg-[#F8F5F2] px-3 py-2 text-xs font-normal"/></label>
        <label className="block text-[11px] font-semibold text-neutral-600">Policy content<textarea rows={5} value={cmsContent.policies[policy].body} onChange={(e)=>updateCmsField('policies',policy,{...cmsContent.policies[policy],body:e.target.value})} className="mt-1 w-full rounded-lg border border-[#E8DDD5] bg-[#F8F5F2] px-3 py-2 text-xs font-normal"/></label>
      </div>)}
    </>}
    {cmsTab === 'footer' && <>
      <div className="space-y-4">
      {([
        ['description','Brand description',cmsContent.footer.description],
        ['email','Support email',cmsContent.footer.email],
        ['newsletterTitle','Newsletter heading',cmsContent.footer.newsletterTitle],
        ['newsletterDescription','Newsletter description',cmsContent.footer.newsletterDescription]
      ] as const).map(([field,label,value]) => <label key={field} className="block text-[11px] font-semibold text-neutral-600">{label}{field.toLowerCase().includes('description') ? <textarea rows={3} value={value} onChange={(e)=>updateCmsField('footer',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/> : <input value={value} onChange={(e)=>updateCmsField('footer',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/>}</label>)}
      </div>
    </>}
    {cmsTab === 'seo' && <>
      <div className="space-y-4">
      {([
        ['title','Browser / page title',cmsContent.seo.title],
        ['description','Meta description',cmsContent.seo.description],
        ['keywords','SEO keywords',cmsContent.seo.keywords],
        ['ogTitle','Social sharing title',cmsContent.seo.ogTitle],
        ['ogDescription','Social sharing description',cmsContent.seo.ogDescription]
      ] as const).map(([field,label,value]) => <label key={field} className="block text-[11px] font-semibold text-neutral-600">{label}{field.toLowerCase().includes('description') ? <textarea rows={3} value={value} onChange={(e)=>updateCmsField('seo',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/> : <input value={value} onChange={(e)=>updateCmsField('seo',field,e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15 font-normal"/>}</label>)}
      </div>
    </>}
    {cmsTab !== 'story' && <div className="flex justify-end border-t border-[#E8DDD5] pt-4">
      <button type="button" onClick={() => void saveCmsContent()} disabled={cmsSaving}
        className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#32101E] disabled:cursor-not-allowed disabled:opacity-50">
        {cmsSaving ? 'Saving changes...' : 'Save CMS changes'}
      </button>
    </div>}
  </div>}
</div><div className="grid gap-4 xl:grid-cols-2">{banners.map((banner,index)=><article key={banner.id} className="overflow-hidden rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_5px_22px_rgba(50,16,30,0.055)] transition-all duration-300 hover:border-[#C5A46D]"><div className="relative h-40 bg-[#32151e]"><img src={banner.image} alt="" className="h-full w-full object-cover opacity-70"/><div className="absolute inset-0 bg-gradient-to-r from-black/60 to-transparent"/><div className="absolute bottom-4 left-4 right-4 text-white"><div className="text-[9px] uppercase tracking-[.18em] text-[#e4c88b]">{banner.kicker}</div><div className="mt-1 line-clamp-2 font-serif text-lg font-semibold">{banner.title}</div></div><span className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[9px] font-semibold ${banner.active?'bg-emerald-100 text-emerald-800':'bg-white/90 text-neutral-600'}`}>{banner.active?'Live':'Hidden'}</span></div><div className="flex items-center justify-between gap-2 p-3"><span className="truncate text-[10px] text-neutral-500">Slide {index+1}  |  {categoryOptions.find((item)=>item.id===banner.category)?.shortLabel||banner.category}</span><div className="flex shrink-0 gap-1">
  <button type="button" disabled={index === 0} onClick={() => { const next = [...banners]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; void saveBanners(next); }} title="Move up" aria-label="Move campaign up" className="rounded-md px-2 py-1.5 text-[10px] font-medium text-neutral-600 hover:bg-[#F6F1EC] disabled:cursor-not-allowed disabled:opacity-30">↑</button>
  <button type="button" disabled={index === banners.length - 1} onClick={() => { const next = [...banners]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; void saveBanners(next); }} title="Move down" aria-label="Move campaign down" className="rounded-md px-2 py-1.5 text-[10px] font-medium text-neutral-600 hover:bg-[#F6F1EC] disabled:cursor-not-allowed disabled:opacity-30">↓</button><button onClick={()=>void saveBanners(banners.map((item)=>item.id===banner.id?{...item,active:!item.active}:item))} className="rounded-md px-2 py-1.5 text-[10px] font-medium text-neutral-600 hover:bg-[#F6F1EC]">{banner.active?'Hide':'Publish'}</button><button onClick={()=>setBannerModal(banner)} aria-label="Edit campaign" className="rounded-md p-2 text-neutral-500 hover:bg-[#F6F1EC]"><Pencil size={14}/></button><button onClick={()=>{if(window.confirm('Remove this homepage campaign?')) void saveBanners(banners.filter((item)=>item.id!==banner.id));}} aria-label="Remove campaign" className="rounded-md p-2 text-neutral-400 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={14}/></button></div></div></article>)}</div>{banners.length===0&&<div className="rounded-xl border border-dashed border-[#d8cec5] bg-white p-10 text-center text-xs text-neutral-500">No homepage campaigns. Add one to feature a collection.</div>}</div>}
        </>}
      </main>
    </div>

    {adjustingProduct && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-3"><form onSubmit={(event) => void submitInventoryAdjustment(event)} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-wider text-[#8b5d48]">Inventory control</p><h2 className="font-serif text-xl font-semibold text-[#32101E]">Adjust stock</h2><p className="mt-1 text-xs text-neutral-500">{adjustingProduct.name} · current on hand {adjustingProduct.stockQuantity}</p></div><button type="button" onClick={() => setAdjustingProduct(null)} aria-label="Close stock adjustment"><X size={18}/></button></div><label className="block text-[11px] font-semibold">Quantity change<input name="adjustment" required type="number" step="1" min="-100000" max="100000" defaultValue="1" className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/><span className="mt-1 block text-[10px] font-normal text-neutral-500">Use a positive value to add stock and a negative value to remove it. Zero is not allowed.</span></label><label className="block text-[11px] font-semibold">Reason<select name="reason" required defaultValue="restock" className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-white px-3 py-2.5 text-xs">{[['restock','Restock'],['damaged','Damaged'],['returned','Returned'],['correction','Correction'],['manual','Manual adjustment']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="block text-[11px] font-semibold">Note (optional)<textarea name="note" maxLength={300} rows={3} className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] px-3 py-2.5 text-xs"/></label><div className="flex justify-end gap-2 border-t border-[#EEE6DF] pt-3"><button type="button" onClick={() => setAdjustingProduct(null)} className="rounded-lg px-4 py-2 text-xs">Cancel</button><button type="submit" disabled={adjustmentSaving} className="rounded-lg bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{adjustmentSaving ? 'Saving…' : 'Save adjustment'}</button></div></form></div>}

    {productModal && (() => {
      const isNew = productModal === 'new';
      const product = isNew ? null : productModal;
      const fieldClass = 'mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15';
      return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-3">
        <form onSubmit={saveProduct} className="max-h-[94vh] w-full max-w-3xl space-y-5 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
          <div className="flex items-center justify-between"><div><div className="text-[10px] uppercase tracking-[.18em] text-[#8b5d48]">Catalog management</div><h2 className="mt-1 font-serif text-xl font-semibold">{isNew ? 'Add product' : 'Edit product'}</h2><p className="mt-1 text-xs text-neutral-500">Maintain the product details shown to shoppers and used for stock alerts.</p></div><button type="button" onClick={() => setProductModal(null)} aria-label="Close product form" className="rounded-lg p-2 hover:bg-neutral-100"><X size={18}/></button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[11px] font-medium text-neutral-600">Product name<input name="name" required maxLength={180} defaultValue={product?.name || ''} className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600">SKU <span className="font-normal text-neutral-400">(leave blank to generate)</span><input name="sku" maxLength={80} defaultValue={product?.sku || ''} className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600">Brand<input name="brand" required maxLength={100} defaultValue={product?.brand || 'VYORA'} className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600">Subcategory<input name="subCategory" maxLength={100} defaultValue={product?.subCategory || ''} placeholder="For example, handwoven sarees" className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600">Category<select name="category" required defaultValue={product?.category || 'fashion'} className={fieldClass}>{categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.shortLabel}</option>)}</select></label>
            <label className="text-[11px] font-medium text-neutral-600">Primary image URL<input name="image" type="url" defaultValue={product?.primaryImage || ''} placeholder="https://… or /assets/…" className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600">List price (₹)<input name="originalPrice" type="number" min="0.01" step="0.01" required defaultValue={product?.originalPrice ?? ''} className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600">Selling price (₹)<input name="discountPrice" type="number" min="0.01" step="0.01" required defaultValue={product?.discountPrice ?? ''} className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600">Available stock (units)<input name="stockQuantity" type="number" min="0" step="1" required defaultValue={product?.stockQuantity ?? 0} className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600">Low-stock alert at (units)<input name="lowStockThreshold" type="number" min="0" step="1" required defaultValue={product?.lowStockThreshold ?? 10} className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600 sm:col-span-2">Product description<textarea name="description" required maxLength={4000} rows={4} defaultValue={product?.description || ''} placeholder="Describe materials, craft, fit and care in clear customer-facing language." className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600 sm:col-span-2">Additional image URLs <span className="font-normal text-neutral-400">(one per line; existing images are preserved)</span><textarea name="images" rows={3} defaultValue={(product?.images || []).filter((url) => url !== product?.primaryImage).join('\n')} placeholder="https://…" className={fieldClass}/></label>
            <label className="text-[11px] font-medium text-neutral-600 sm:col-span-2">Product highlights <span className="font-normal text-neutral-400">(one per line)</span><textarea name="highlights" rows={3} maxLength={1200} defaultValue={(product?.highlights || []).join('\n')} placeholder="Handcrafted in India\nNatural silk" className={fieldClass}/></label>
            <label className="flex items-center gap-2 text-xs text-neutral-700 sm:col-span-2"><input name="isActive" type="checkbox" defaultChecked={product?.isActive !== false} className="accent-[#5b112b]"/> Available on the storefront</label>
          </div>
          <div className="flex justify-end gap-2 border-t border-[#f0ece7] pt-4"><button type="button" onClick={() => setProductModal(null)} className="rounded-lg px-4 py-2.5 text-xs font-medium text-neutral-600">Cancel</button><button disabled={saving} className="rounded-lg bg-[#5b112b] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{saving ? 'Saving product…' : 'Save product'}</button></div>
        </form>
      </div>;
    })()}

    {bannerModal && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-3"><form onSubmit={saveBanner} className="max-h-[94vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"><div className="flex items-center justify-between"><div><div className="text-[10px] uppercase tracking-[.18em] text-[#8b5d48]">Storefront content</div><h2 className="mt-1 font-serif text-xl font-semibold">{bannerModal==='new'?'New homepage campaign':'Edit homepage campaign'}</h2></div><button type="button" onClick={()=>setBannerModal(null)} aria-label="Close" className="rounded-lg p-2 hover:bg-neutral-100"><X size={18}/></button></div><div className="grid gap-3 sm:grid-cols-2">{[['kicker','Eyebrow',bannerModal==='new'?'':bannerModal.kicker],['edition','Collection note',bannerModal==='new'?'':bannerModal.edition],['title','Headline',bannerModal==='new'?'':bannerModal.title],['subtitle','Description',bannerModal==='new'?'':bannerModal.subtitle],['image','Image URL',bannerModal==='new'?'':bannerModal.image],['ctaText','Primary button',bannerModal==='new'?'Explore the collection':bannerModal.ctaText],['secondaryCta','Secondary button',bannerModal==='new'?'Shop all':bannerModal.secondaryCta]].map(([name,label,value])=><label key={name} className={`text-[11px] font-medium text-neutral-600 ${name==='subtitle'?'sm:col-span-2':''}`}>{label}{name==='subtitle'?<textarea name={name} required defaultValue={value} rows={3} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15"/>:<input name={name} required={['title','image'].includes(name)} defaultValue={value} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15"/>}</label>)}<label className="text-[11px] font-medium text-neutral-600">Primary category<select name="category" defaultValue={bannerModal==='new'?'fashion':bannerModal.category} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15">{[{id:'all',shortLabel:'Shop all'},...categoryOptions].map((category)=><option key={category.id} value={category.id}>{category.shortLabel}</option>)}</select></label><label className="text-[11px] font-medium text-neutral-600">Secondary category<select name="secondaryCategory" defaultValue={bannerModal==='new'?'all':bannerModal.secondaryCategory} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs text-[#30242A] outline-none transition-all duration-200 placeholder:text-neutral-400 focus:border-[#9B6672] focus:ring-2 focus:ring-[#9B6672]/15">{[{id:'all',shortLabel:'Shop all'},...categoryOptions].map((category)=><option key={category.id} value={category.id}>{category.shortLabel}</option>)}</select></label><label className="text-[11px] font-medium text-neutral-600">Schedule start (optional)<input name="startsAt" type="datetime-local" defaultValue={bannerModal!=='new'&&bannerModal.startsAt?new Date(bannerModal.startsAt).toISOString().slice(0,16):''} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs"/></label><label className="text-[11px] font-medium text-neutral-600">Schedule end (optional)<input name="endsAt" type="datetime-local" defaultValue={bannerModal!=='new'&&bannerModal.endsAt?new Date(bannerModal.endsAt).toISOString().slice(0,16):''} className="mt-1.5 w-full rounded-lg border border-[#E5DAD2] bg-[#FCFAF8] px-3 py-2.5 text-xs"/></label><label className="flex items-center gap-2 text-xs text-neutral-700"><input name="active" type="checkbox" defaultChecked={bannerModal==='new'||bannerModal.active} className="accent-[#5b112b]"/> Publish on storefront</label></div><div className="flex justify-end gap-2 border-t border-[#f0ece7] pt-4"><button type="button" onClick={()=>setBannerModal(null)} className="rounded-lg px-4 py-2.5 text-xs font-medium text-neutral-600">Cancel</button><button disabled={saving} className="rounded-lg bg-[#5b112b] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{saving?'Saving...':'Save campaign'}</button></div></form></div>}
  </div>;
};



































































