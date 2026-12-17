import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, Package, Printer, RefreshCw, ShoppingBag, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { isDemoCouponUsageRecord, isDemoOrderId, isDemoOrderRecord, isDemoRefundRecord, isDemoUserEmail, isDemoUserId } from '../../lib/financial-classification';
import { AdminAnalyticsData, AdminCouponSummary, AdminInventorySummary, AdminRefundSummary, AdminReturnSummary, AnalyticsGranularity, AnalyticsRange, CmsPermission, Order, Product, StoreCategory } from '../../types';

type ReportKind = 'Sales' | 'Revenue' | 'Orders' | 'Products' | 'Categories' | 'Customers' | 'Inventory' | 'Coupons' | 'Returns & refunds' | 'Payments';
const kinds: ReportKind[] = ['Sales', 'Revenue', 'Orders', 'Products', 'Categories', 'Customers', 'Inventory', 'Coupons', 'Returns & refunds', 'Payments'];
const money = (value: number) => `₹${Math.round(value || 0).toLocaleString('en-IN')}`;
const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;

interface Props {
  analytics: AdminAnalyticsData | null;
  orders: Order[];
  products: Product[];
  categories: StoreCategory[];
  loading: boolean;
  loadError?: string | null;
  onRetry?: () => void;
  range: AnalyticsRange;
  granularity: AnalyticsGranularity;
  startDate: string;
  endDate: string;
  onRangeChange: (value: AnalyticsRange) => void;
  onGranularityChange: (value: AnalyticsGranularity) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onOpenProduct: (id: string) => void;
  onOpenCategory: (id: string) => void;
  canAccess: (permission: CmsPermission) => boolean;
}

export const AdminReports: React.FC<Props> = (props) => {
  const [kind, setKind] = useState<ReportKind>('Sales');
  const [dataScope, setDataScope] = useState<'genuine' | 'demo'>('genuine');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [orderFilter, setOrderFilter] = useState('all');
  const [inventory, setInventory] = useState<AdminInventorySummary | null>(null);
  const [coupons, setCoupons] = useState<AdminCouponSummary | null>(null);
  const [returns, setReturns] = useState<AdminReturnSummary | null>(null);
  const [refunds, setRefunds] = useState<AdminRefundSummary | null>(null);
  const [auxError, setAuxError] = useState('');
  const [exporting, setExporting] = useState(false);

  const canManageInventory = props.canAccess('manage_inventory');
  const canManageCoupons = props.canAccess('manage_coupons');
  const canManageReturns = props.canAccess('manage_returns');
  const canManageRefunds = props.canAccess('manage_refunds');

  const loadAux = async (isAlive: () => boolean = () => true) => {
    try {
      const [inv, coup, ret, ref] = await Promise.all([
        canManageInventory ? api.adminInventory() : Promise.resolve(null),
        canManageCoupons ? api.adminCoupons() : Promise.resolve(null),
        canManageReturns ? api.adminReturns() : Promise.resolve(null),
        canManageRefunds ? api.adminRefunds() : Promise.resolve(null)
      ]);
      if (isAlive()) {
        if (inv) setInventory(inv);
        if (coup) setCoupons(coup);
        if (ret) setReturns(ret);
        if (ref) setRefunds(ref);
        setAuxError('');
      }
    } catch (error) {
      if (isAlive()) {
        setAuxError((error as Error).message || 'Some operational reports could not be loaded.');
      }
    }
  };

  useEffect(() => {
    let alive = true;
    void loadAux(() => alive);
    return () => { alive = false; };
  }, [canManageInventory, canManageCoupons, canManageReturns, canManageRefunds]);

  const analytics = props.analytics;
  const demoOrderIds = useMemo(
    () => new Set(props.orders.filter((order) => isDemoOrderRecord({ order, userEmail: order.customerEmail })).map((order) => order.id)),
    [props.orders]
  );
  const hasDemoData = Boolean(
    analytics?.demoMetrics &&
    (analytics.demoMetrics.kpis.totalOrders > 0 || analytics.demoMetrics.kpis.totalCustomers > 0)
  ) || demoOrderIds.size > 0;
  const activeScope: 'genuine' | 'demo' = dataScope === 'demo' && hasDemoData ? 'demo' : 'genuine';
  const scopedAnalytics = activeScope === 'demo' && analytics?.demoMetrics ? analytics.demoMetrics : analytics;

  const orderWindow = useMemo(() => {
    if (props.range === 'all') return { from: Number.NEGATIVE_INFINITY, to: Number.POSITIVE_INFINITY };
    if (props.range === 'custom') return {
      from: props.startDate ? Date.parse(`${props.startDate}T00:00:00.000Z`) : Number.NEGATIVE_INFINITY,
      to: props.endDate ? Date.parse(`${props.endDate}T23:59:59.999Z`) : Number.POSITIVE_INFINITY
    };
    const now = new Date();
    let from = new Date(now);
    let to = new Date(now);
    if (props.range === 'today') from.setUTCHours(0, 0, 0, 0);
    else if (props.range === 'yesterday') { from.setUTCDate(from.getUTCDate() - 1); from.setUTCHours(0,0,0,0); to = new Date(from.getTime() + 86400000 - 1); }
    else if (props.range === 'thisMonth') from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    else if (props.range === 'previousMonth') { from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)); to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1); }
    else if (props.range === 'thisYear') from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    else { const days = props.range === '7d' ? 7 : props.range === '90d' ? 90 : props.range === '1y' ? 365 : 30; from = new Date(now.getTime() - days * 86400000); }
    return { from: from.getTime(), to: to.getTime() };
  }, [props.range, props.startDate, props.endDate]);
  const scopedOrders = useMemo(() => props.orders.filter((order) => {
    const isDemo = isDemoOrderRecord({ order, userEmail: order.customerEmail });
    return (activeScope === 'demo') === isDemo;
  }), [props.orders, activeScope]);
  const filteredOrders = useMemo(() => scopedOrders.filter((order) => {
    const date = Date.parse(order.createdAt || order.date);
    const productMatch = productFilter === 'all' || order.items.some((item) => item.productId === productFilter);
    const categoryMatch = categoryFilter === 'all' || order.items.some((item) => props.products.find((p) => p.id === item.productId)?.category === categoryFilter);
    const dateMatch = props.range === 'all' || (Number.isFinite(date) && date >= orderWindow.from && date <= orderWindow.to);
    return dateMatch && productMatch && categoryMatch && (orderFilter === 'all' || order.status === orderFilter);
  }), [scopedOrders, props.products, props.range, orderWindow, productFilter, categoryFilter, orderFilter]);

  const localChartFilters = categoryFilter !== 'all' || productFilter !== 'all' || orderFilter !== 'all';
  const filteredKpis = useMemo(() => {
    if (!localChartFilters) return scopedAnalytics?.kpis || null;
    const activeOrders = filteredOrders.filter((order) => order.status !== 'cancelled');
    const cancelledRevenue = filteredOrders
      .filter((order) => order.status === 'cancelled')
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
    const totalRevenue = activeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const collectedPaymentStatuses = new Set(['Paid', 'Partially Refunded', 'Refunded']);
    const collectedRevenue = activeOrders
      .filter((order) => collectedPaymentStatuses.has(order.paymentStatus))
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
    const pendingPayments = activeOrders
      .filter((order) => order.paymentStatus === 'Pending COD' || order.paymentStatus === 'Pending')
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
    const filteredOrderIds = new Set(filteredOrders.map((order) => order.id));
    const completedRefunds = (refunds?.refunds || [])
      .filter((refund) => {
        const isDemoRefund = isDemoRefundRecord({
          id: refund.id,
          order_id: refund.orderId,
          user_id: refund.userId,
          payment_id: refund.paymentId,
          gateway_refund_id: refund.gatewayRefundId,
          idempotency_key: refund.idempotencyKey
        }, { demoOrderIds, demoUserIds: new Set() }) || isDemoUserEmail(refund.customerEmail);
        if ((activeScope === 'demo') !== isDemoRefund) return false;
        if ((refund.status !== 'successful' && refund.status !== 'manually_completed') || !filteredOrderIds.has(refund.orderId)) {
          return false;
        }
        if (props.range === 'all') return true;
        const ms = Date.parse(refund.completedAt || refund.createdAt);
        return Number.isFinite(ms) && ms >= orderWindow.from && ms <= orderWindow.to;
      })
      .reduce((sum, refund) => sum + Number(refund.amount || 0), 0);
    return {
      totalOrders: filteredOrders.length,
      cancelledOrders: filteredOrders.length - activeOrders.length,
      cancelledRevenue,
      totalRevenue,
      orderRevenue: totalRevenue,
      collectedRevenue,
      pendingPayments,
      completedRefunds,
      netCollectedRevenue: collectedRevenue - completedRefunds,
      grossRevenue: activeOrders.reduce((sum, order) => sum + order.subtotal + order.discount, 0),
      avgOrderValue: activeOrders.length ? totalRevenue / activeOrders.length : 0
    };
  }, [scopedAnalytics?.kpis, filteredOrders, localChartFilters, refunds?.refunds, props.range, orderWindow, demoOrderIds, activeScope]);
  const cancellationRate = filteredKpis?.totalOrders ? (filteredKpis.cancelledOrders / filteredKpis.totalOrders) * 100 : 0;
  const lowStock = inventory?.products.filter((product) => product.stockQuantity > 0 && product.stockQuantity <= (product.lowStockThreshold ?? 10)) || [];
  const outOfStock = inventory?.products.filter((product) => product.stockQuantity === 0) || [];
  const statusCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const order of filteredOrders) counts.set(order.status, (counts.get(order.status) || 0) + 1);
    return Array.from(counts, ([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count);
  }, [filteredOrders]);
  const chartSeries= useMemo(() => {
    if (!localChartFilters) return scopedAnalytics?.revenueSeries || [];
    const buckets = new Map<string, { key: string; label: string; revenue: number; orderRevenue: number; collectedRevenue: number; pendingPayments: number; cancelledRevenue: number; orders: number; cancelled: number }>();
    for (const order of filteredOrders) {
      const parsed = new Date(order.createdAt || order.date);
      if (!Number.isFinite(parsed.getTime())) continue;
      let bucketDate = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
      if (props.granularity === 'weekly') {
        bucketDate.setUTCDate(bucketDate.getUTCDate() - ((bucketDate.getUTCDay() + 6) % 7));
      } else if (props.granularity === 'monthly') {
        bucketDate = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), 1));
      } else if (props.granularity === 'yearly') {
        bucketDate = new Date(Date.UTC(parsed.getUTCFullYear(), 0, 1));
      }
      const year = bucketDate.getUTCFullYear();
      const key = props.granularity === 'yearly' ? `${year}` : bucketDate.toISOString().slice(0, 10);
      const label = props.granularity === 'yearly' ? `${year}` : props.granularity === 'monthly' ? bucketDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : props.granularity === 'weekly' ? `Week of ${bucketDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}` : bucketDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      const bucket = buckets.get(key) || { key, label, revenue: 0, orderRevenue: 0, collectedRevenue: 0, pendingPayments: 0, cancelledRevenue: 0, orders: 0, cancelled: 0 };
      bucket.orders += 1;
      if (order.status === 'cancelled') {
        bucket.cancelled += 1;
        bucket.cancelledRevenue += Number(order.total || 0);
      } else {
        const amount = Number(order.total || 0);
        bucket.revenue += amount;
        bucket.orderRevenue += amount;
        if (['Paid', 'Partially Refunded', 'Refunded'].includes(order.paymentStatus)) bucket.collectedRevenue += amount;
        else if (order.paymentStatus === 'Pending COD' || order.paymentStatus === 'Pending') bucket.pendingPayments += amount;
      }
      buckets.set(key, bucket);
    }
    const times = filteredOrders.map(order => Date.parse(order.createdAt || order.date)).filter(Number.isFinite);
    if (times.length) {
      const rangeStart = Number.isFinite(orderWindow.from) ? orderWindow.from : Math.min(...times);
      const rangeEnd = Number.isFinite(orderWindow.to) ? orderWindow.to : Math.max(...times);
      let cursor = new Date(rangeStart);
      if (props.granularity === 'weekly') cursor.setUTCDate(cursor.getUTCDate() - ((cursor.getUTCDay() + 6) % 7));
      else if (props.granularity === 'monthly') cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1));
      else if (props.granularity === 'yearly') cursor = new Date(Date.UTC(cursor.getUTCFullYear(), 0, 1));
      else cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate()));
      for (let step = 0; cursor.getTime() <= rangeEnd && step < 800; step += 1) {
        const bucketDate = new Date(cursor);
        const year = bucketDate.getUTCFullYear();
        const key = props.granularity === 'yearly' ? String(year) : bucketDate.toISOString().slice(0, 10);
        const label = props.granularity === 'yearly' ? String(year) : props.granularity === 'monthly' ? bucketDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : props.granularity === 'weekly' ? 'Week of ' + bucketDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : bucketDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
        if (!buckets.has(key)) buckets.set(key, { key, label, revenue: 0, orderRevenue: 0, collectedRevenue: 0, pendingPayments: 0, cancelledRevenue: 0, orders: 0, cancelled: 0 });
        if (props.granularity === 'weekly') cursor.setUTCDate(cursor.getUTCDate() + 7);
        else if (props.granularity === 'monthly') cursor.setUTCMonth(cursor.getUTCMonth() + 1);
        else if (props.granularity === 'yearly') cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
        else cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    }
    return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [scopedAnalytics?.revenueSeries, filteredOrders, localChartFilters, orderWindow, props.granularity]);
  const chartRevenueMax = Math.max(0, ...chartSeries.flatMap((point) => [
    point.orderRevenue, point.collectedRevenue
  ]));
  const chartRevenueScale = Math.max(1, chartRevenueMax);
  const chartPoints = chartSeries.map((point, index, series) => {
    const x = series.length < 2 ? 50 : 7 + index * 86 / (series.length - 1);
    const y = 86 - point.orderRevenue / chartRevenueScale * 70;
    return { ...point, x, y };
  });
  const maxOrders = Math.max(1, ...chartSeries.map((point) => point.orders));
  const orderLinePoints = chartSeries.map((point, index) => ({
    ...point,
    x: chartSeries.length < 2 ? 50 : 7 + index * 86 / (chartSeries.length - 1),
    y: 86 - point.orders / maxOrders * 70
  }));
  const orderLine = orderLinePoints.map((point) => `${point.x},${point.y}`).join(' ');
  const makeRevenueLine = (value: 'orderRevenue' | 'collectedRevenue') =>
    chartPoints.map((point) => `${point.x},${86 - point[value] / chartRevenueScale * 70}`).join(' ');
  const linePoints = makeRevenueLine('orderRevenue');
  const collectedLinePoints = makeRevenueLine('collectedRevenue');
  const areaPoints = chartPoints.length > 1 ? `7,88 ${linePoints} ${chartPoints.at(-1)?.x},88` : '';
  const localAggregates = useMemo(() => {
    const categories = new Map<string, { categoryId: string; label: string; unitsSold: number; revenue: number; orders: Set<string> }>();
    const productsById = new Map<string, { productId: string; name: string; category: string; unitsSold: number; revenue: number; currentStock: number }>();
    for (const order of filteredOrders) {
      if (order.status === 'cancelled') continue;
      const itemTotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const recognizedItems = itemTotal;
      for (const item of order.items) {
        const product = props.products.find((entry) => entry.id === item.productId);
        if (!product) continue;
        const categoryId = product.category;
        const categoryLabel = props.categories.find((entry) => entry.id === categoryId)?.label || categoryId;
        const allocated = itemTotal > 0 ? recognizedItems * (item.price * item.quantity) / itemTotal : 0;
        const category = categories.get(categoryId) || { categoryId, label: categoryLabel, unitsSold: 0, revenue: 0, orders: new Set<string>() };
        category.unitsSold += item.quantity;
        category.revenue += allocated;
        category.orders.add(order.id);
        categories.set(categoryId, category);
        const productRow = productsById.get(item.productId) || { productId: item.productId, name: item.name, category: categoryId, unitsSold: 0, revenue: 0, currentStock: product.stockQuantity };
        productRow.unitsSold += item.quantity;
        productRow.revenue += allocated;
        productsById.set(item.productId, productRow);
      }
    }
    return {
      categories: Array.from(categories.values(), (row) => ({ categoryId: row.categoryId, label: row.label, unitsSold: row.unitsSold, revenue: row.revenue, ordersCount: row.orders.size })).sort((a, b) => b.revenue - a.revenue),
      products: Array.from(productsById.values()).sort((a, b) => b.revenue - a.revenue)
    };
  }, [filteredOrders, props.products, props.categories]);
  const categoryRows = (localChartFilters ? localAggregates.categories : scopedAnalytics?.categorySales || []).filter((row) => categoryFilter === 'all' || row.categoryId === categoryFilter);
  const maxCategory = Math.max(1, ...categoryRows.map((row) => row.revenue));
  const topCategory = categoryRows[0];
  const displayedCategoryRevenue = categoryRows.reduce((sum, row) => sum + row.revenue, 0);
  const useLocalProductTotals = filteredOrders.length > 0 && props.products.length > 0;
  const allProductRows = (localChartFilters || useLocalProductTotals ? localAggregates.products : scopedAnalytics?.bestSellers || []).filter((row) => (productFilter === 'all' || row.productId === productFilter) && (categoryFilter === 'all' || row.category === categoryFilter)).sort((a, b) => b.revenue - a.revenue);
  const productRows = allProductRows.slice(0, 6);
  const topProduct = [...allProductRows].sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)[0];
  const maxProduct = Math.max(1, ...productRows.map((row) => row.revenue));

  const filteredCouponUsages = useMemo(() => (coupons?.usages || []).filter((usage) => {
    const isDemo = isDemoCouponUsageRecord({ id: usage.id, order_id: usage.orderId, user_id: usage.userId, customer_email: usage.customerEmail }, { demoOrderIds, demoUserIds: new Set() });
    if ((activeScope === 'demo') !== isDemo) return false;
    const time = Date.parse(usage.usedAt);
    return props.range === 'all' || !Number.isFinite(time) || (time >= orderWindow.from && time <= orderWindow.to);
  }), [coupons?.usages, props.range, orderWindow, demoOrderIds, activeScope]);

  const filteredReturns = useMemo(() => (returns?.returns || []).filter((ret) => {
    const isDemo = demoOrderIds.has(ret.orderId) || isDemoOrderId(ret.orderId) || isDemoUserId(ret.userId) || isDemoUserEmail(ret.customerEmail);
    if ((activeScope === 'demo') !== isDemo) return false;
    const time = Date.parse(ret.createdAt);
    return props.range === 'all' || (Number.isFinite(time) && time >= orderWindow.from && time <= orderWindow.to);
  }), [returns?.returns, props.range, orderWindow, demoOrderIds, activeScope]);

  const filteredRefunds = useMemo(() => (refunds?.refunds || []).filter((ref) => {
    const isDemo = isDemoRefundRecord({ id: ref.id, order_id: ref.orderId, user_id: ref.userId, payment_id: ref.paymentId, gateway_refund_id: ref.gatewayRefundId, idempotency_key: ref.idempotencyKey }, { demoOrderIds, demoUserIds: new Set() }) || isDemoUserEmail(ref.customerEmail);
    if ((activeScope === 'demo') !== isDemo) return false;
    const time = Date.parse(ref.createdAt);
    return props.range === 'all' || (Number.isFinite(time) && time >= orderWindow.from && time <= orderWindow.to);
  }), [refunds?.refunds, props.range, orderWindow, demoOrderIds, activeScope]);

  const customerReportRows = useMemo(() => {
    const settledRefundByOrder = new Map<string, number>();
    for (const rf of filteredRefunds) {
      if (rf.status === 'successful' || rf.status === 'manually_completed') {
        settledRefundByOrder.set(rf.orderId, (settledRefundByOrder.get(rf.orderId) || 0) + Number(rf.amount || 0));
      }
    }
    const byName = new Map<string, { displayName: string; ordersCount: number; activeOrdersCount: number; netSpend: number; lastOrderAt: string }>();
    for (const order of filteredOrders) {
      const displayName = order.customerName || order.shippingAddress?.fullName || 'Customer';
      const key = order.customerEmail ? `${displayName}::${order.customerEmail.toLowerCase()}` : displayName;
      const existing = byName.get(key) || { displayName, ordersCount: 0, activeOrdersCount: 0, netSpend: 0, lastOrderAt: '' };
      existing.ordersCount += 1;
      if (order.status !== 'cancelled') {
        existing.activeOrdersCount += 1;
        const refundedOnOrder = settledRefundByOrder.get(order.id) ?? Number(order.refundedAmount || 0);
        existing.netSpend += Math.max(0, Number(order.total || 0) - refundedOnOrder);
      }
      const dateStr = order.createdAt || order.date || '';
      if (dateStr && (!existing.lastOrderAt || Date.parse(dateStr) > Date.parse(existing.lastOrderAt))) {
        existing.lastOrderAt = dateStr;
      }
      byName.set(key, existing);
    }
    return Array.from(byName.values())
      .map((row, index) => ({
        reference: `${row.displayName} (#${index + 1})`,
        displayName: row.displayName,
        ordersCount: row.ordersCount,
        netSpend: Math.round(row.netSpend * 100) / 100,
        avgOrderValue: row.activeOrdersCount ? Math.round(row.netSpend / row.activeOrdersCount) : 0,
        lastOrderAt: row.lastOrderAt
      }))
      .sort((a, b) => b.netSpend - a.netSpend || b.ordersCount - a.ordersCount);
  }, [filteredOrders, filteredRefunds]);

  const paymentMethodRows = useMemo(() => {
    const map = new Map<string, { method: string; orders: number; paidAmount: number; pendingAmount: number; totalAmount: number }>();
    for (const order of filteredOrders) {
      if (order.status === 'cancelled') continue;
      const method = order.paymentMethod || 'Unknown';
      const entry = map.get(method) || { method, orders: 0, paidAmount: 0, pendingAmount: 0, totalAmount: 0 };
      const amt = Number(order.total || 0);
      entry.orders += 1;
      entry.totalAmount += amt;
      if (['Paid', 'Partially Refunded', 'Refunded'].includes(order.paymentStatus)) entry.paidAmount += amt;
      else entry.pendingAmount += amt;
      map.set(method, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [filteredOrders]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      let rows: unknown[][];
      if (kind === 'Orders' || kind === 'Payments') {
        rows = [['Order ID', 'Date', 'Status', 'Payment method', 'Payment status', 'Items', 'Subtotal', 'Discount', 'Total'], ...filteredOrders.map((order) => [order.id, order.createdAt || order.date, order.status, order.paymentMethod, order.paymentStatus, order.items.reduce((sum, item) => sum + item.quantity, 0), order.subtotal, order.discount + order.couponDiscount, order.total])];
      } else if (kind === 'Products') {
        rows = [['Product ID', 'Product', 'Category', 'Units sold', 'Revenue', 'Current stock'], ...allProductRows.map((p) => [p.productId, p.name, p.category, p.unitsSold, p.revenue, p.currentStock])];
      } else if (kind === 'Categories') {
        rows = [['Category ID', 'Category', 'Units sold', 'Revenue', 'Orders'], ...categoryRows.map((c) => [c.categoryId, c.label, c.unitsSold, c.revenue, c.ordersCount])];
      } else if (kind === 'Inventory') {
        rows = [['Product ID', 'Product', 'SKU', 'Category', 'Stock', 'Low stock threshold'], ...(inventory?.products || []).filter((p) => (categoryFilter === 'all' || p.category === categoryFilter) && (productFilter === 'all' || p.id === productFilter)).map((p) => [p.id, p.name, p.sku, p.category, p.stockQuantity, p.lowStockThreshold ?? 10])];
      } else if (kind === 'Coupons') {
        rows = [['Coupon', 'Order ID', 'Discount', 'Order total', 'Used at'], ...filteredCouponUsages.map((u) => [u.couponCode, u.orderId, u.discountAmount, u.orderTotal, u.usedAt])];
      } else if (kind === 'Returns & refunds') {
        rows = [['Record type', 'ID', 'Order ID', 'Status', 'Amount', 'Created'], ...filteredReturns.map((r) => ['Return', r.id, r.orderId, r.status, r.refundedAmount || r.estimatedRefundAmount, r.createdAt]), ...filteredRefunds.map((r) => ['Refund', r.id, r.orderId, r.status, r.amount, r.createdAt])];
      } else if (kind === 'Customers') {
        rows = [['Customer reference', 'Orders', 'Net spend', 'Average order value', 'Last order date'], ...customerReportRows.map((c) => [c.reference, c.ordersCount, c.netSpend, c.avgOrderValue, c.lastOrderAt])];
      } else {
        rows = [['Period', 'Order Revenue', 'Collected Revenue', 'Pending Payments', 'Cancelled Value', 'Orders', 'Cancelled orders'], ...chartSeries.map((point) => [point.label, point.orderRevenue, point.collectedRevenue, point.pendingPayments, point.cancelledRevenue, point.orders, point.cancelled])];
      }
      const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `vyora-${kind.toLowerCase().replace(/[^a-z]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally { setExporting(false); }
  };

  const printReport = () => {
    document.body.classList.add('vyora-printing-report');
    const cleanup = () => document.body.classList.remove('vyora-printing-report');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 1200);
  };

  const refundBreakdown = useMemo(() => {
    let settled = 0;
    let pending = 0;
    let failed = 0;
    for (const r of filteredRefunds) {
      if (r.status === 'successful' || r.status === 'manually_completed') settled += Number(r.amount || 0);
      else if (r.status === 'pending' || r.status === 'processing') pending += Number(r.amount || 0);
      else if (r.status === 'failed') failed += Number(r.amount || 0);
    }
    return { settled, pending, failed };
  }, [filteredRefunds]);

  const control = 'w-full min-w-0 rounded-xl border border-[#E8DDD5] bg-white px-3 py-2.5 text-xs text-[#49352f] outline-none transition focus:border-[#742D49] focus:ring-2 focus:ring-[#742D49]/10';
  return <section id="vyora-printable-report" className="space-y-6">
    <div className="hidden border-b border-[#E8DDD5] pb-3 print:block">
      <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#742D49]">VYORA · Commerce Intelligence Report</p>
      <h2 className="mt-1 font-serif text-2xl text-[#32101E]">{kind} Report</h2>
      <p className="mt-0.5 text-xs text-[#6b5a52]">
        Range: {props.range} · Granularity: {props.granularity} · Generated {new Date().toLocaleString('en-IN')}
      </p>
    </div>
    <header className="admin-hero vyora-no-print relative overflow-hidden rounded-[24px] bg-[#32101E] px-6 py-7 text-white sm:px-9 sm:py-8">
      <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-[#C5A46D]/20" />
      <div className="pointer-events-none absolute -right-1 top-4 h-48 w-48 rounded-full border border-[#C5A46D]/15" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-[10px] font-semibold uppercase tracking-[.21em] text-[#C5A46D]">Commerce intelligence</p><h2 className="mt-2.5 font-serif text-3xl leading-tight sm:text-[36px]">Reports &amp; insights</h2><p className="mt-2 max-w-2xl text-xs leading-5 text-[#F0DFDA]/75">Live calculations from VYORA orders and operational records. Cancelled orders are excluded from recognized revenue; all placed orders are counted in order totals.</p></div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" disabled={props.loading} onClick={printReport} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-50"><Printer className="h-4 w-4"/>Print report</button>
          <button type="button" disabled={exporting || props.loading} onClick={() => void exportCsv()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#C5A46D] px-4 py-2.5 text-xs font-bold text-[#32101E] transition hover:bg-[#D8C08E] disabled:opacity-50">{exporting ? <RefreshCw className="h-4 w-4 animate-spin"/> : <Download className="h-4 w-4"/>}{exporting ? 'Preparing CSV…' : 'Export selected report'}</button>
        </div>
      </div>
    </header>
    <div className="vyora-no-print grid gap-3 rounded-2xl border border-[#E8DDD5] bg-[#FFFEFB] p-4 shadow-[0_5px_22px_rgba(50,16,30,0.04)] sm:grid-cols-2 lg:grid-cols-6">
      <select className={control} value={props.range} onChange={(e) => props.onRangeChange(e.target.value as AnalyticsRange)}><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="thisMonth">This month</option><option value="previousMonth">Previous month</option><option value="thisYear">This year</option><option value="1y">Last year</option><option value="all">All time</option><option value="custom">Custom range</option></select>
      <select className={control} value={props.granularity} onChange={(e) => props.onGranularityChange(e.target.value as AnalyticsGranularity)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select>
      {props.range === 'custom' && <><input aria-label="Report start date" className={control} type="date" value={props.startDate} onChange={(e) => props.onStartDateChange(e.target.value)} /><input aria-label="Report end date" className={control} type="date" value={props.endDate} onChange={(e) => props.onEndDateChange(e.target.value)} /></>}
      <select aria-label="Filter by category" className={control} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}><option value="all">All categories</option>{props.categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.label}</option>)}</select>
      <select aria-label="Filter by product" className={control} value={productFilter} onChange={(e) => setProductFilter(e.target.value)}><option value="all">All products</option>{props.products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select>
      <select aria-label="Filter by order status" className={control} value={orderFilter} onChange={(e) => setOrderFilter(e.target.value)}><option value="all">All order statuses</option>{['placed','confirmed','processing','packed','shipped','out_for_delivery','delivered','cancelled'].map((status) => <option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select>
      {hasDemoData && (
        <select aria-label="Report financial data scope" className={control} value={activeScope} onChange={(e) => setDataScope(e.target.value as 'genuine' | 'demo')}>
          <option value="genuine">Genuine Only (Default)</option>
          <option value="demo">Demo / Test Metrics</option>
        </select>
      )}
    </div>
    <div className="vyora-no-print flex gap-2 overflow-x-auto pb-1">{kinds.map((item) => <button key={item} type="button" onClick={() => setKind(item)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold ${kind === item ? 'bg-[#5b112b] text-white' : 'border border-[#e7dbd0] bg-white text-[#77675f] hover:border-[#b8995c]'}`}>{item}</button>)}</div>
    {props.loading ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0,1,2,3].map((n) => <div key={n} className="h-28 animate-pulse rounded-2xl bg-[#eee5dc]" />)}</div> : !analytics ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"><div><p className="font-semibold">Reports could not load</p><p className="mt-1 text-xs">{props.loadError || 'Unable to fetch store analytics. Please retry.'}</p></div>{props.onRetry && <button type="button" onClick={props.onRetry} className="inline-flex items-center gap-1.5 rounded-full bg-[#5B112B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#32101E]"><RefreshCw className="h-3.5 w-3.5"/>Retry</button>}</div> : <>
    {auxError && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"><span>{auxError}</span><button type="button" onClick={() => void loadAux()} className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-3 py-1 font-semibold hover:bg-amber-100"><RefreshCw className="h-3 w-3"/>Retry</button></div>}
      <div className="admin-kpi-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
        ['Order Revenue', money(filteredKpis?.orderRevenue ?? scopedAnalytics?.kpis.orderRevenue ?? 0), 'Paid + pending non-cancelled orders'],
        ['Collected Revenue', money(filteredKpis?.collectedRevenue ?? scopedAnalytics?.kpis.collectedRevenue ?? 0), `Net ${money(filteredKpis?.netCollectedRevenue ?? scopedAnalytics?.kpis.netCollectedRevenue ?? 0)} after refunds`],
        ['Completed Refunds', money(filteredKpis?.completedRefunds ?? scopedAnalytics?.kpis.completedRefunds ?? 0), 'Settled gateway & manual payouts'],
        ['Pending Payments', money(filteredKpis?.pendingPayments ?? scopedAnalytics?.kpis.pendingPayments ?? 0), 'Pending COD + pending payments'],
        ['Cancelled Order Value', money(filteredKpis?.cancelledRevenue ?? scopedAnalytics?.kpis.cancelledRevenue ?? 0), 'Value of cancelled orders'],
        ['Gross Merchandise Sales', money(filteredKpis?.grossRevenue ?? scopedAnalytics?.kpis.grossRevenue ?? 0), 'Subtotal + markdown discount · excludes delivery fees'],
        ['Total Orders', (filteredKpis?.totalOrders ?? scopedAnalytics?.kpis.totalOrders ?? 0).toLocaleString('en-IN'), `${(filteredKpis?.cancelledOrders ?? scopedAnalytics?.kpis.cancelledOrders ?? 0)} cancelled · ${cancellationRate.toFixed(1)}%`],
        ['Average Order Value', money(filteredKpis?.avgOrderValue ?? scopedAnalytics?.kpis.avgOrderValue ?? 0), `${(filteredKpis?.totalOrders ?? scopedAnalytics?.kpis.totalOrders ?? 0) - (filteredKpis?.cancelledOrders ?? scopedAnalytics?.kpis.cancelledOrders ?? 0)} non-cancelled orders`]
      ].map(([label, value, note]) => <article key={label} className="rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.045)]"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#897970]">{label}</p><p className="mt-2 font-serif text-2xl text-[#32101E]">{value}</p><p className="mt-1 text-[11px] text-[#88786e]">{note}</p></article>)}</div>
      <div className="grid gap-4 xl:grid-cols-6">
        <article className="min-w-0 rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.045)] xl:col-span-3">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-serif text-xl text-[#32101E]">Revenue trend</h3><p className="mt-1 text-xs text-[#88786e]">{props.granularity} · Order and collected revenue · INR</p></div><BarChart3 className="h-5 w-5 text-[#C5A46D]"/></div>
          {chartPoints.length ? <><div className="mt-4 flex items-center justify-between text-[10px] text-[#897970]"><span>{money(chartRevenueMax)}</span><span>₹0</span></div><div className="mt-4 w-full overflow-x-auto"><svg style={{minWidth: Math.max(500, chartPoints.length * 16) + 'px'}} className="h-48 w-full" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Revenue trend by ${props.granularity}; Indian rupees`}><title>Revenue trend</title><desc>Recognized revenue by selected time period. Hover or focus each point for the exact value.</desc><line x1="7" y1="88" x2="93" y2="88" stroke="#e9ded5" strokeWidth=".8" vectorEffect="non-scaling-stroke"/><line x1="7" y1="16" x2="7" y2="88" stroke="#e9ded5" strokeWidth=".8" vectorEffect="non-scaling-stroke"/><polygon points={areaPoints} fill="#5b112b" fillOpacity=".08"/><polyline points={linePoints} fill="none" stroke="#5b112b" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/><polyline points={collectedLinePoints} fill="none" stroke="#758C78" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>{chartPoints.filter((point) => point.orderRevenue > 0 || point.collectedRevenue > 0).map((point) => <circle key={point.key} tabIndex={0} cx={point.x} cy={point.y} r="1.8" fill="#c5a46d" stroke="white" strokeWidth=".7" vectorEffect="non-scaling-stroke"><title>{point.label} | Order Revenue: {money(point.orderRevenue)} | Collected: {money(point.collectedRevenue)} | Pending: {money(point.pendingPayments)} | Cancelled: {money(point.cancelledRevenue)} | {point.orders} orders</title></circle>)}</svg></div><div className="mt-1 flex justify-between gap-2 text-[10px] text-[#897970]"><span>{chartPoints[0]?.label}</span>{chartPoints.length > 2 && <span>{chartPoints[Math.floor(chartPoints.length / 2)]?.label}</span>}{chartPoints.length > 1 && <span>{chartPoints.at(-1)?.label}</span>}</div><div className="mt-3 flex items-center justify-between border-t border-[#f0e9e2] pt-3 text-xs"><div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[10px] text-[#75665e]"><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#5b112b]"/>Order Revenue</span><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#758C78]"/>Collected Revenue</span></div><span className="text-[#88786e]">Order Revenue for filtered selection</span><b className="text-[#32101E]">{money(filteredKpis?.totalRevenue ?? scopedAnalytics?.kpis.totalRevenue ?? 0)}</b></div></> : <p className="py-14 text-center text-sm text-[#88786e]">No revenue recorded in this period.</p>}
        </article>
        <article className="min-w-0 rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.045)] xl:col-span-3">
          <h3 className="font-serif text-xl text-[#32101E]">Orders trend</h3><p className="mt-1 text-xs text-[#88786e]">Order volume by {props.granularity} · includes cancellations</p>
          {chartSeries.length ? <><div className="mt-4 flex items-center justify-between text-[10px] text-[#897970]"><span>{maxOrders} orders</span><span>0</span></div><div className="mt-1 w-full overflow-x-auto"><svg style={{minWidth: Math.max(500, chartSeries.length * 16) + 'px'}} className="h-48 w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Orders by ${props.granularity}`}><title>Orders over time</title><line x1="7" y1="88" x2="93" y2="88" stroke="#e9ded5" strokeWidth=".8" vectorEffect="non-scaling-stroke"/><line x1="7" y1="16" x2="7" y2="88" stroke="#e9ded5" strokeWidth=".8" vectorEffect="non-scaling-stroke"/><polyline points={orderLinePoints.length > 1 ? `7,88 ${orderLine} ${orderLinePoints.at(-1)?.x},88` : ''} fill="#C5A46D" fillOpacity=".12"/><polyline points={orderLine} fill="none" stroke="#742D49" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>{orderLinePoints.filter((point) => point.orders > 0).map((point) => <circle key={point.key} tabIndex={0} cx={point.x} cy={point.y} r="1.8" fill="#C5A46D" stroke="white" strokeWidth=".7" vectorEffect="non-scaling-stroke"><title>{point.label}: {point.orders} orders · {point.cancelled} cancelled</title></circle>)}</svg></div><div className="mt-1 flex justify-between gap-2 text-[10px] text-[#897970]"><span>{orderLinePoints[0]?.label}</span>{orderLinePoints.length > 2 && <span>{orderLinePoints[Math.floor(orderLinePoints.length / 2)]?.label}</span>}{orderLinePoints.length > 1 && <span>{orderLinePoints.at(-1)?.label}</span>}</div><div className="mt-3 flex items-center justify-between text-xs"><span className="text-[#88786e]">Orders in selected range</span><b className="text-[#32101E]">{(filteredKpis?.totalOrders ?? scopedAnalytics?.kpis.totalOrders ?? 0).toLocaleString('en-IN')}</b></div></> : <p className="py-14 text-center text-sm text-[#88786e]">No orders recorded in this period.</p>}
        </article>
        <article className="min-w-0 rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.045)] xl:col-span-2">
          <h3 className="font-serif text-xl text-[#32101E]">Order status</h3><p className="mt-1 text-xs text-[#88786e]">Current status mix from matching orders</p>
          {statusCounts.length ? <div className="mt-5 flex items-center gap-4"><div className="grid h-32 w-32 shrink-0 place-items-center rounded-full" style={{background:`conic-gradient(${statusCounts.map((row,index)=>{const colors=['#5b112b','#c5a46d','#8b5365','#527568','#bd8060','#9b8a75','#d6c3b3'];const start=statusCounts.slice(0,index).reduce((sum,item)=>sum+item.count,0)/filteredOrders.length*100;const end=start+row.count/filteredOrders.length*100;return `${colors[index%colors.length]} ${start}% ${end}%`;}).join(', ')})`}} role="img" aria-label={`Order status distribution across ${filteredOrders.length} orders`}><div className="grid h-[72px] w-[72px] place-items-center rounded-full bg-white text-center"><b className="font-serif text-xl text-[#32101E]">{filteredOrders.length}</b><span className="text-[9px] uppercase tracking-wide text-[#88786e]">orders</span></div></div><div className="min-w-0 flex-1 space-y-2">{statusCounts.map((row,index)=><div key={row.status} className="flex items-center justify-between gap-2 text-xs"><span className="flex min-w-0 items-center gap-2 capitalize text-[#624e46]"><i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{background:['#5b112b','#c5a46d','#8b5365','#527568','#bd8060','#9b8a75','#d6c3b3'][index%7]}}/>{row.status.replaceAll('_',' ')}</span><b className="text-[#32101E]">{row.count}</b></div>)}</div></div> : <p className="py-12 text-center text-sm text-[#88786e]">No matching orders for this status mix.</p>}
        </article>
        <article className="min-w-0 rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.045)] xl:col-span-2">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-serif text-xl text-[#32101E]">Category performance</h3><p className="mt-1 text-xs text-[#88786e]">Discounted item sales by category · before coupon · INR</p></div><Package className="h-5 w-5 text-[#C5A46D]"/></div>
          {categoryRows.length ? <div className="mt-5 space-y-4">{categoryRows.slice(0,7).map((row)=><button key={row.categoryId} type="button" onClick={()=>props.onOpenCategory(row.categoryId)} className="block w-full text-left"><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><span className="truncate text-[#624e46]">{row.label}<small className="ml-2 text-[#9b887c]">{row.unitsSold} units · {row.ordersCount} orders</small></span><b className="shrink-0 text-[#32101E]">{money(row.revenue)}</b></div><div className="h-1.5 rounded-full bg-[#f3ece5]"><div className="h-full rounded-full bg-gradient-to-r from-[#5b112b] to-[#9b5d68]" style={{width:`${Math.max(row.revenue?2:0,row.revenue/maxCategory*100)}%`}}/></div></button>)}</div> : <p className="py-12 text-center text-sm text-[#88786e]">No category sales for this filter.</p>}
        </article>
        <article className="min-w-0 rounded-2xl border border-[#E8DDD5] bg-white p-5 shadow-[0_5px_22px_rgba(50,16,30,0.045)] xl:col-span-2">
          <h3 className="font-serif text-xl text-[#32101E]">Product performance</h3><p className="mt-1 text-xs text-[#88786e]">Products ranked by item revenue · INR</p>
          {productRows.length ? <div className="mt-5 space-y-4">{productRows.map((row,index)=><button key={row.productId} type="button" onClick={()=>props.onOpenProduct(row.productId)} className="block w-full text-left"><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><span className="flex min-w-0 items-center gap-2 text-[#624e46]"><b className="text-[10px] text-[#9b7541]">{String(index+1).padStart(2,'0')}</b><span className="truncate">{row.name}<small className="ml-2 text-[#9b887c]">{row.unitsSold} units · {row.currentStock} stock</small></span></span><b className="shrink-0 text-[#32101E]">{money(row.revenue)}</b></div><div className="ml-6 h-1.5 rounded-full bg-[#f3ece5]"><div className="h-full rounded-full bg-gradient-to-r from-[#C5A46D] to-[#dfc78e]" style={{width:`${Math.max(row.revenue?2:0,row.revenue/maxProduct*100)}%`}}/></div></button>)}</div> : <p className="py-12 text-center text-sm text-[#88786e]">No product sales for this filter.</p>}
        </article>
        <article className="min-w-0 rounded-2xl border border-[#eadfd5] bg-[#fffdfa] p-5 xl:col-span-6"><h3 className="font-serif text-xl text-[#3b191e]">Measured observations</h3><p className="mt-1 text-xs text-[#88786e]">Facts from the selected period ({activeScope === 'demo' ? 'Demo / Test metrics' : 'Genuine customer metrics'})</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{[
          topCategory ? `Highest item sales category: ${topCategory.label} (${money(topCategory.revenue)}, ${displayedCategoryRevenue ? (topCategory.revenue/displayedCategoryRevenue*100).toFixed(1) : '0.0'}% of displayed category sales).` : 'No category sales recorded in this period.',
          topProduct ? `Best seller: ${topProduct.name} (${topProduct.unitsSold} units; ${money(topProduct.revenue)}).` : 'No product sales recorded in this period.',
          `Revenue ${localChartFilters || !scopedAnalytics || scopedAnalytics.comparison.revenueChangePercent === null ? 'has no comparable filtered baseline.' : `${scopedAnalytics.comparison.revenueChangePercent >= 0 ? 'increased' : 'decreased'} ${Math.abs(scopedAnalytics.comparison.revenueChangePercent)}% versus the previous period.`}`,
          `Inventory attention: ${lowStock.length} low-stock and ${outOfStock.length} out-of-stock products.`
        ].map((line)=><p key={line} className="rounded-xl border border-[#eee5dd] bg-white p-3 text-xs leading-5 text-[#624e46]">{line}</p>)}</div><p className="mt-4 text-[10px] leading-4 text-[#9b887c]">Observations are calculated from the selected period and stored records.</p></article>
      </div>      {auxError && <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Operational report data: {auxError}</p>}
      <div className="grid gap-5 xl:grid-cols-2">
        <article className="overflow-hidden rounded-2xl border border-[#eadfd5] bg-white"><div className="border-b border-[#eee5dd] px-5 py-4"><h3 className="font-serif text-xl text-[#3b191e]">{kind} detail</h3><p className="mt-1 text-xs text-[#88786e]">Filtered order records: {filteredOrders.length.toLocaleString()} · contact details omitted from exports</p></div>
          {kind === 'Payments' && paymentMethodRows.length > 0 && (
            <div className="grid gap-2.5 border-b border-[#eee5dd] bg-[#fcf9f6] p-4 sm:grid-cols-2">
              {paymentMethodRows.map((pm) => (
                <div key={pm.method} className="rounded-xl border border-[#eadfd5] bg-white px-3.5 py-2.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-[#32101E]">
                    <span>{pm.method}</span>
                    <span className="font-mono">{money(pm.totalAmount)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#7c6a61]">
                    {pm.orders} order{pm.orders === 1 ? '' : 's'} · Paid {money(pm.paidAmount)} · Pending {money(pm.pendingAmount)}
                  </p>
                </div>
              ))}
            </div>
          )}
          {kind === 'Products' || kind === 'Sales' || kind === 'Revenue' || kind === 'Categories' ? (
            <div className="max-h-96 space-y-1 overflow-y-auto">
              {kind === 'Revenue' && paymentMethodRows.length > 0 && (
                <div className="grid gap-2 border-b border-[#eee5dd] bg-[#fcf9f6] px-5 py-3 text-xs sm:grid-cols-3">
                  {paymentMethodRows.map((pm) => (
                    <div key={pm.method} className="rounded-lg border border-[#eadfd5] bg-white px-2.5 py-2">
                      <span className="font-semibold text-[#32101E]">{pm.method}</span>
                      <p className="font-mono text-[11px] text-[#5b112b]">{money(pm.totalAmount)} · {pm.orders} ord</p>
                    </div>
                  ))}
                </div>
              )}
              {kind === 'Categories'
                ? categoryRows.map((c) => <button key={c.categoryId} disabled={!props.canAccess('manage_categories')} onClick={() => props.onOpenCategory(c.categoryId)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-[#fcf8f4]"><span className="text-sm font-medium text-[#4f3831]">{c.label}<small className="ml-2 text-[#9b887c]">{c.unitsSold} units · {c.ordersCount} orders</small></span><b className="text-sm text-[#5b112b]">{money(c.revenue)}</b></button>)
                : (kind === 'Products' ? allProductRows : allProductRows.slice(0, 12)).map((p) => <button key={p.productId} disabled={!props.canAccess('manage_products')} onClick={() => props.onOpenProduct(p.productId)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-[#fcf8f4]"><span className="min-w-0 truncate text-sm font-medium text-[#4f3831]">{p.name}<small className="ml-2 text-[#9b887c]">{p.unitsSold} units · stock {p.currentStock}</small></span><b className="text-sm text-[#5b112b]">{money(p.revenue)}</b></button>)}
              {(kind === 'Categories' ? categoryRows.length === 0 : allProductRows.length === 0) && <p className="p-6 text-sm text-[#88786e]">No matching performance records for this selection.</p>}
            </div>
          ) : kind === 'Inventory' ? (
            <div>
              {inventory && (
                <div className="grid grid-cols-3 gap-2 border-b border-[#eee5dd] bg-[#fcf9f6] px-5 py-3 text-xs">
                  <div className="rounded-lg border border-[#eadfd5] bg-white px-2.5 py-2"><span className="text-[#88786e]">Total Units</span><p className="font-mono font-bold text-[#32101E]">{inventory.summary.totalUnits.toLocaleString('en-IN')}</p></div>
                  <div className="rounded-lg border border-[#eadfd5] bg-white px-2.5 py-2"><span className="text-[#88786e]">Low Stock</span><p className="font-mono font-bold text-amber-700">{lowStock.length}</p></div>
                  <div className="rounded-lg border border-[#eadfd5] bg-white px-2.5 py-2"><span className="text-[#88786e]">Out of Stock</span><p className="font-mono font-bold text-rose-700">{outOfStock.length}</p></div>
                </div>
              )}
              <div className="max-h-96 space-y-1 overflow-y-auto">{lowStock.filter((p) => productFilter === 'all' || p.id === productFilter).slice(0,12).map((p) => <button key={p.id} onClick={() => props.onOpenProduct(p.id)} className="flex w-full justify-between px-5 py-3 text-left text-sm hover:bg-[#fcf8f4]"><span>{p.name}<small className="ml-2 text-amber-700">Low stock</small></span><b>{p.stockQuantity} left</b></button>)}{outOfStock.filter((p) => productFilter === 'all' || p.id === productFilter).slice(0,12).map((p) => <button key={p.id} onClick={() => props.onOpenProduct(p.id)} className="flex w-full justify-between px-5 py-3 text-left text-sm hover:bg-[#fcf8f4]"><span>{p.name}<small className="ml-2 text-rose-700">Out of stock</small></span><b>0 left</b></button>)}{!lowStock.length && !outOfStock.length && <p className="p-6 text-sm text-[#88786e]">No products currently need restocking.</p>}</div>
            </div>
          ) : kind === 'Coupons' ? (
            <div className="max-h-96 space-y-1 overflow-y-auto">{filteredCouponUsages.slice(0,25).map((u) => <div key={u.id} className="flex justify-between px-5 py-3 text-sm"><span>{u.couponCode}<small className="ml-2 text-[#9b887c]">{u.orderId}</small></span><b>{money(u.discountAmount)}</b></div>)}{!filteredCouponUsages.length && <p className="p-6 text-sm text-[#88786e]">No coupon usage recorded in this period.</p>}</div>
          ) : kind === 'Returns & refunds' ? (
            <div>
              <div className="grid grid-cols-3 gap-2 border-b border-[#eee5dd] bg-[#fcf9f6] px-5 py-3 text-xs">
                <div className="rounded-lg border border-[#eadfd5] bg-white px-2.5 py-2"><span className="text-[#88786e]">Refunded</span><p className="font-mono font-bold text-emerald-700">{money(refundBreakdown.settled)}</p></div>
                <div className="rounded-lg border border-[#eadfd5] bg-white px-2.5 py-2"><span className="text-[#88786e]">Pending / Queue</span><p className="font-mono font-bold text-amber-700">{money(refundBreakdown.pending)}</p></div>
                <div className="rounded-lg border border-[#eadfd5] bg-white px-2.5 py-2"><span className="text-[#88786e]">Failed / Retry</span><p className="font-mono font-bold text-rose-700">{money(refundBreakdown.failed)}</p></div>
              </div>
              <div className="max-h-96 space-y-1 overflow-y-auto">{filteredRefunds.slice(0,15).map((r) => <div key={r.id} className="flex justify-between px-5 py-3 text-sm"><span>Refund · {r.orderId}<small className="ml-2 text-[#9b887c]">{r.status.replace(/_/g, ' ')}</small></span><b>{money(r.amount)}</b></div>)}{filteredReturns.slice(0,15).map((r) => <div key={r.id} className="flex justify-between px-5 py-3 text-sm"><span>Return · {r.orderId}<small className="ml-2 text-[#9b887c]">{r.status.replace(/_/g, ' ')}</small></span><b>{money(r.refundedAmount || r.estimatedRefundAmount)}</b></div>)}{!filteredRefunds.length && !filteredReturns.length && <p className="p-6 text-sm text-[#88786e]">No return or refund records in this period.</p>}</div>
            </div>
          ) : kind === 'Customers' ? (
            <div className="max-h-96 space-y-1 overflow-y-auto">{customerReportRows.slice(0,25).map((customer) => <div key={customer.reference} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span className="min-w-0 truncate">{customer.displayName}<small className="ml-2 text-[#9b887c]">{customer.ordersCount} orders · AOV {money(customer.avgOrderValue)}</small></span><b>{money(customer.netSpend)}</b></div>)}{!customerReportRows.length && <p className="p-6 text-sm text-[#88786e]">No customer purchases recorded in this period.</p>}</div>
          ) : (
            <div className="max-h-96 space-y-1 overflow-y-auto">{filteredOrders.slice(0,30).map((order) => <div key={order.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span className="truncate">#{order.id} · {order.status}<small className="ml-2 text-[#9b887c]">{order.paymentMethod} · {order.paymentStatus}</small></span><b>{money(order.total)}</b></div>)}{!filteredOrders.length && <p className="p-6 text-sm text-[#88786e]">No matching records for this selection.</p>}</div>
          )}
        </article>
        <article className="rounded-2xl border border-[#eadfd5] bg-white p-5"><div className="flex items-center gap-2"><ShoppingBag className="h-4 w-4 text-[#9b7541]"/><h3 className="font-serif text-xl text-[#3b191e]">Report coverage</h3></div><div className="mt-4 grid grid-cols-2 gap-3 text-xs">{[['Inventory SKUs', inventory?.summary.totalSkus ?? '—'],['Coupon redemptions', filteredCouponUsages.length],['Return requests', filteredReturns.length],['Refund records', filteredRefunds.length],['Customers', props.range === 'all' ? `${(scopedAnalytics?.kpis ?? analytics.kpis).totalCustomers} registered` : (scopedAnalytics?.comparison ?? analytics.comparison).previousCustomers > 0 ? `${(scopedAnalytics?.comparison ?? analytics.comparison).customersChangePercent ?? '—'}% vs prior` : 'No prior baseline'],['Orders in filters', filteredOrders.length]].map(([label,value])=><div key={label} className="rounded-xl bg-[#faf6f1] p-4"><p className="text-[#8d796e]">{label}</p><p className="mt-1 font-semibold text-[#4d252d]">{value}</p></div>)}</div><div className="mt-4 flex items-center gap-2 rounded-xl border border-[#eee5dd] p-3 text-[11px] leading-5 text-[#79675e]"><Users className="h-4 w-4 shrink-0 text-[#9b7541]"/>Customer breakdown uses order names only. No emails, phone numbers, addresses, or customer IDs are included in report exports.</div><div className="mt-3 flex items-center gap-2 rounded-xl border border-[#eee5dd] p-3 text-[11px] leading-5 text-[#79675e]"><Package className="h-4 w-4 shrink-0 text-[#9b7541]"/>Inventory exports show current stock; movement history remains available in Inventory management.</div></article>
      </div>
    </>}
  </section>;
};
