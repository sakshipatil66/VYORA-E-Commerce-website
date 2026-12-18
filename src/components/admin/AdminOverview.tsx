import React from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CircleAlert,
  Clock,
  Download,
  Eye,
  Package,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  UserPlus,
  Users,
  Wallet
} from 'lucide-react';
import {
  AdminAnalyticsData,
  AdminRefundSummary,
  AdminReturnSummary,
  AnalyticsGranularity,
  AnalyticsRange,
  AuditLogEntry,
  Order
} from '../../types';

interface AdminOverviewProps {
  analytics: AdminAnalyticsData | null;
  loading: boolean;
  loadError?: string | null;
  onRetry?: () => void;
  range: AnalyticsRange;
  granularity: AnalyticsGranularity;
  startDate: string;
  endDate: string;
  onRangeChange: (range: AnalyticsRange) => void;
  onGranularityChange: (granularity: AnalyticsGranularity) => void;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onStartNewProduct: () => void;
  onNavigateOrders: (statusFilter?: string) => void;
  onNavigateProducts: (stockFilter?: 'all' | 'low' | 'out') => void;
  onInspectOrder: (order: Order) => void;
  onOpenTab?: (tab: 'reports' | 'content' | 'media' | 'contact') => void;
  allowedQuickTabs?: ('reports' | 'content' | 'media' | 'contact')[];
  canAddProduct?: boolean;
  canReviewOrders?: boolean;
  canViewLowStock?: boolean;
  returnStats?: AdminReturnSummary['stats'] | null;
  refundStats?: AdminRefundSummary['stats'] | null;
  canViewReturns?: boolean;
  canViewRefunds?: boolean;
  canViewReports?: boolean;
  onNavigateReturns?: () => void;
  onNavigateRefunds?: () => void;
  auditLogs?: AuditLogEntry[];
  auditLogsLoading?: boolean;
  auditLogsError?: string | null;
  onRetryAuditLogs?: () => void;
  canViewAuditLogs?: boolean;
  onNavigateActivity?: () => void;
  recentActivity?: React.ReactNode;
}

const money = (amount: number) =>
  `₹${Math.round(amount).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const humanize = (value: string) =>
  value.replace(/[._]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const dateLabel = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const dateTimeLabel = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const rangeOptions: { id: AnalyticsRange; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '90d', label: '90 Days' },
  { id: 'thisMonth', label: 'This Month' },
  { id: 'previousMonth', label: 'Previous Month' },
  { id: 'thisYear', label: 'This Year' },
  { id: '1y', label: '1 Year' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' }
];

const csvCell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;

const smoothCurve = (points: { x: number; y: number }[]) => points.reduce((path, point, index) => {
  if (index === 0) return `M ${point.x} ${point.y}`;
  const previous = points[index - 1];
  const before = points[Math.max(0, index - 2)];
  const next = points[index + 1] || point;
  const controlOneX = previous.x + (point.x - before.x) / 6;
  const controlOneY = previous.y + (point.y - before.y) / 6;
  const controlTwoX = point.x - (next.x - previous.x) / 6;
  const controlTwoY = point.y - (next.y - previous.y) / 6;
  const lowY = Math.min(previous.y, point.y);
  const highY = Math.max(previous.y, point.y);
  const boundedControlOneY = Math.max(lowY, Math.min(highY, controlOneY));
  const boundedControlTwoY = Math.max(lowY, Math.min(highY, controlTwoY));
  return `${path} C ${controlOneX} ${boundedControlOneY}, ${controlTwoX} ${boundedControlTwoY}, ${point.x} ${point.y}`;
}, '');

const granularityOptions: { id: AnalyticsGranularity; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' }
];

const DeltaBadge: React.FC<{ value: number | null }> = ({ value }) => {
  if (value === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#f4eee8] px-2 py-0.5 text-[10px] font-medium text-[#8a7970]">
        No prior baseline
      </span>
    );
  }
  const positive = value >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
        positive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
      }`}
    >
      {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {positive ? '+' : ''}
      {value}% vs prev
    </span>
  );
};

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  analytics,
  loading,
  loadError = null,
  onRetry,
  range,
  granularity,
  startDate,
  endDate,
  onRangeChange,
  onGranularityChange,
  onStartDateChange,
  onEndDateChange,
  onStartNewProduct,
  onNavigateOrders,
  onNavigateProducts,
  onInspectOrder,
  onOpenTab,
  allowedQuickTabs = [],
  canAddProduct = true,
  canReviewOrders = true,
  canViewLowStock = true,
  returnStats = null,
  refundStats = null,
  canViewReturns = false,
  canViewRefunds = false,
  canViewReports = true,
  onNavigateReturns,
  onNavigateRefunds,
  auditLogs = [],
  auditLogsLoading = false,
  auditLogsError = null,
  onRetryAuditLogs,
  canViewAuditLogs = false,
  onNavigateActivity,
  recentActivity
}) => {
  const kpis = analytics?.kpis;
  const comparison = analytics?.comparison;
  const series = analytics?.revenueSeries || [];
  const categorySales = analytics?.categorySales || [];
  const bestSellers = analytics?.bestSellers || [];
  const maxBestSellerRevenue = Math.max(1, ...bestSellers.map((item) => item.revenue));
  const recentOrders = analytics?.recentOrders || [];
  const recentCustomers = analytics?.recentCustomers || [];
  const lowStock = analytics?.lowStock || [];
  const [activeRevenuePoint, setActiveRevenuePoint] = React.useState<number | null>(null);
  const [chartMode, setChartMode] = React.useState<'revenue' | 'orders'>('revenue');

  const maxBucketRevenue = Math.max(1, ...series.flatMap((bucket) => [bucket.orderRevenue, bucket.collectedRevenue]));
  const maxBucketOrders = Math.max(1, ...series.map((bucket) => bucket.orders));
  const revenueLabelInterval = series.length > 24 ? Math.ceil(series.length / 6) : series.length > 14 ? 3 : 1;
  const chartPoints = series.map((bucket, index) => ({
    ...bucket,
    x: series.length < 2 ? 514 : 48 + (index * 932) / (series.length - 1),
    y: chartMode === 'revenue'
      ? 190 - (bucket.orderRevenue / maxBucketRevenue) * 158
      : 190 - (bucket.orders / maxBucketOrders) * 158
  }));
  const revenueLinePath = smoothCurve(chartPoints);
  const collectedPoints = series.map((bucket, index) => ({
    x: chartPoints[index].x,
    y: chartMode === 'revenue'
      ? 190 - (bucket.collectedRevenue / maxBucketRevenue) * 158
      : 190 - ((bucket.orders - bucket.cancelled) / maxBucketOrders) * 158
  }));
  const collectedLinePath = smoothCurve(collectedPoints);
  const revenueAreaPath = chartPoints.length > 1 ? `${revenueLinePath} L 980 190 L 48 190 Z` : '';
  const totalSeriesRevenue = series.reduce((sum, bucket) => sum + bucket.revenue, 0);
  const totalSeriesOrders = series.reduce((sum, bucket) => sum + bucket.orders, 0);
  const categoryColors = ['#5B112B', '#C5A46D', '#9B5D68', '#758C78', '#A67C52', '#742D49', '#8E6C88', '#527568'];
  const categoryTotal = categorySales.reduce((sum, item) => sum + item.revenue, 0);
  const categorySegments = categorySales.filter((item) => item.revenue > 0).reduce<Array<{ item: typeof categorySales[number]; color: string; offset: number; length: number }>>((segments, item, index) => {
    const length = categoryTotal ? item.revenue / categoryTotal * 100 : 0;
    const offset = segments.length ? segments[segments.length - 1].offset + segments[segments.length - 1].length : 0;
    segments.push({ item, color: categoryColors[index % categoryColors.length], offset, length });
    return segments;
  }, []);

  const exportReport = () => {
    if (!analytics || !kpis) return;
    const rows: (string | number)[][] = [
      ['VYORA Analytics Report'],
      ['Range', range],
      ['Start date', analytics.startDate || ''],
      ['End date', analytics.endDate || ''],
      [],
      ['Metric', 'Value'],
      ['Gross sales (recorded order value)', kpis.recordedRevenue],
      ['Net revenue', kpis.totalRevenue],
      ['Gross revenue', kpis.grossRevenue],
      ['Discounts', kpis.totalDiscounts],
      ['Orders', kpis.totalOrders],
      ['Customers', kpis.totalCustomers],
      ['Products', kpis.totalProducts],
      ['Average order value', kpis.avgOrderValue],
      [],
      ['Revenue trend', 'Order Revenue', 'Collected Revenue', 'Pending Payments', 'Cancelled Value', 'Orders', 'Cancelled orders'],
      ...series.map((item) => [item.label, item.orderRevenue, item.collectedRevenue, item.pendingPayments, item.cancelledRevenue, item.orders, item.cancelled]),
      [],
      ['Category', 'Revenue', 'Units sold', 'Orders'],
      ...categorySales.map((item) => [item.label, item.revenue, item.unitsSold, item.ordersCount])
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `vyora-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const pendingReturnsCount = returnStats?.pendingReturns ?? 0;
  const openReturnsCount =
    (returnStats?.pendingReturns ?? 0) +
    (returnStats?.approvedReturns ?? 0) +
    (returnStats?.inTransitReturns ?? 0) +
    (returnStats?.receivedReturns ?? 0) +
    (returnStats?.inspectedReturns ?? 0);
  const pendingRefundsCount =
    (refundStats?.pendingRefunds ?? 0) + (refundStats?.processingRefunds ?? 0);

  const cardClass =
    'min-w-0 rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_8px_24px_rgba(50,16,30,.04)]';

  const primaryKpis: Array<{
    label: string;
    value: string;
    note: string;
    icon: React.FC<{ className?: string }>;
    tone: string;
    delta?: number | null;
    onClick?: () => void;
  }> = [
    {
      label: 'Total Revenue',
      value: money(kpis?.totalRevenue ?? 0),
      note: `AOV ${money(kpis?.avgOrderValue ?? 0)} · non-cancelled`,
      icon: TrendingUp,
      tone: 'bg-[#f5eee0] text-[#987235]',
      delta: comparison?.revenueChangePercent ?? null
    },
    {
      label: 'Collected Revenue',
      value: canViewReports ? money(kpis?.collectedRevenue ?? 0) : '—',
      note: canViewReports
        ? `Net ${money(kpis?.netCollectedRevenue ?? 0)} after refunds`
        : 'Reports access restricted',
      icon: Wallet,
      tone: 'bg-[#eaf0e9] text-[#4d7450]'
    },
    {
      label: 'Pending Payments',
      value: canViewReports ? money(kpis?.pendingPayments ?? 0) : '—',
      note: canViewReports ? 'Pending COD + awaiting payment' : 'Reports access restricted',
      icon: Clock,
      tone: 'bg-[#fbf0e1] text-[#a76b30]'
    },
    {
      label: 'Total Orders',
      value: (kpis?.totalOrders ?? 0).toLocaleString('en-IN'),
      note: `${(kpis?.pendingOrders ?? 0) + (kpis?.processingOrders ?? 0) + (kpis?.shippedOrders ?? 0)} in active fulfillment`,
      icon: ShoppingBag,
      tone: 'bg-[#f6e9eb] text-[#5B112B]',
      delta: comparison?.ordersChangePercent ?? null,
      onClick: canReviewOrders ? () => onNavigateOrders('all') : undefined
    },
    {
      label: 'Pending Orders',
      value: (kpis?.pendingOrders ?? 0).toLocaleString('en-IN'),
      note: canViewReports
        ? `${kpis?.processingOrders ?? 0} processing · ${kpis?.deliveredOrders ?? 0} delivered`
        : 'Active fulfillment queue',
      icon: Clock,
      tone: 'bg-[#f6e9eb] text-[#742D49]',
      onClick: canReviewOrders ? () => onNavigateOrders('placed') : undefined
    },
    {
      label: 'Total Customers',
      value: (kpis?.totalCustomers ?? 0).toLocaleString('en-IN'),
      note: 'Registered patron accounts',
      icon: Users,
      tone: 'bg-[#f5eee5] text-[#742D49]',
      delta: comparison?.customersChangePercent ?? null
    },
    {
      label: 'Total Products',
      value: (kpis?.totalProducts ?? 0).toLocaleString('en-IN'),
      note: `${kpis?.outOfStockProducts ?? 0} out of stock`,
      icon: Package,
      tone: 'bg-[#eaf0e9] text-[#4d7450]',
      onClick: canViewLowStock ? () => onNavigateProducts('all') : undefined
    },
    {
      label: 'Low Stock Products',
      value: (kpis?.lowStockProducts ?? 0).toLocaleString('en-IN'),
      note: `${kpis?.outOfStockProducts ?? 0} out of stock · click to review`,
      icon: CircleAlert,
      tone: 'bg-[#fbf0e1] text-[#a76b30]',
      onClick: canViewLowStock ? () => onNavigateProducts('low') : undefined
    },
    {
      label: 'Pending Returns',
      value: canViewReturns ? pendingReturnsCount.toLocaleString('en-IN') : '—',
      note: canViewReturns
        ? `${openReturnsCount} open across return workflow`
        : 'Returns access restricted',
      icon: RotateCcw,
      tone: 'bg-[#f6e9eb] text-[#742D49]',
      onClick: canViewReturns && onNavigateReturns ? onNavigateReturns : undefined
    },
    {
      label: 'Pending Refunds',
      value: canViewRefunds ? pendingRefundsCount.toLocaleString('en-IN') : '—',
      note: canViewRefunds
        ? `${money(range === 'all' ? (refundStats?.totalRefundedAmount ?? kpis?.completedRefunds ?? 0) : (kpis?.completedRefunds ?? refundStats?.totalRefundedAmount ?? 0))} settled · ${refundStats?.failedRefunds ?? 0} failed`
        : 'Refunds access restricted',
      icon: Wallet,
      tone: 'bg-[#f5eee0] text-[#987235]',
      onClick: canViewRefunds && onNavigateRefunds ? onNavigateRefunds : undefined
    }
  ];

  const colSpanClass = 'xl:grid-cols-5';

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#C5A46D]">Atelier · live operations</p>
          <h2 className="mt-1 font-serif text-2xl text-[#32101E] sm:text-3xl">Store overview</h2>
          <p className="mt-1 text-xs text-[#88786e]">Sales, orders, inventory health, returns &amp; customer activity from live store records.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canAddProduct && (
            <button
              type="button"
              onClick={onStartNewProduct}
              className="inline-flex items-center gap-2 rounded-full bg-[#C5A46D] px-4 py-2.5 text-xs font-bold text-[#32101E] shadow-xs transition hover:bg-[#d5b988]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add product
            </button>
          )}
          {canReviewOrders && (
            <button
              type="button"
              onClick={() => onNavigateOrders('all')}
              className="inline-flex items-center gap-2 rounded-full border border-[#E8DDD5] bg-white px-4 py-2.5 text-xs font-semibold text-[#5B112B] transition hover:bg-[#f8f2ec]"
            >
              Review orders
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          {canViewLowStock && (
            <button
              type="button"
              onClick={() => onNavigateProducts('low')}
              className="rounded-full border border-[#E8DDD5] bg-white px-3.5 py-2 text-[11px] font-semibold text-[#5B112B] transition hover:bg-[#f8f2ec]"
            >
              Low stock
            </button>
          )}
          {allowedQuickTabs.map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => onOpenTab?.(target)}
              className="rounded-full border border-[#E8DDD5] bg-white px-3.5 py-2 text-[11px] font-semibold text-[#5B112B] transition hover:bg-[#f8f2ec]"
            >
              {{ reports: 'Reports', content: 'Story Builder', media: 'Upload media', contact: 'Contact inquiries' }[target]}
            </button>
          ))}
        </div>
      </section>

      {/* Date Range & Granularity Filter Bar */}
      <section className={`${cardClass} p-4 sm:px-5`}>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-[#8b786e]">
              <Calendar className="h-3.5 w-3.5 text-[#C5A46D]" />
              Date range
            </span>
            {rangeOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onRangeChange(option.id)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                  range === option.id
                    ? 'bg-[#5B112B] text-white shadow-xs'
                    : 'bg-[#f8f3ee] text-[#6d5b53] hover:bg-[#efe6dd]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {range === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="date"
                  aria-label="Analytics start date"
                  value={startDate}
                  onChange={(event) => onStartDateChange(event.target.value)}
                  className="rounded-lg border border-[#E8DDD5] bg-[#fdfbf9] px-2.5 py-1.5 text-xs text-[#32101E] outline-none focus:border-[#742D49]"
                />
                <span className="text-[11px] text-[#8d7c73]">to</span>
                <input
                  type="date"
                  aria-label="Analytics end date"
                  value={endDate}
                  onChange={(event) => onEndDateChange(event.target.value)}
                  className="rounded-lg border border-[#E8DDD5] bg-[#fdfbf9] px-2.5 py-1.5 text-xs text-[#32101E] outline-none focus:border-[#742D49]"
                />
              </div>
            )}

            <div className="flex items-center gap-1 rounded-full border border-[#E8DDD5] bg-[#F6F1EC] p-1">
              {granularityOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onGranularityChange(option.id)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                    granularity === option.id
                      ? 'bg-[#32101E] text-[#e7ce91]'
                      : 'text-[#74635b] hover:text-[#32101E]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!analytics}
              onClick={exportReport}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E8DDD5] bg-white px-3 py-2 text-[10px] font-semibold text-[#5B112B] transition hover:bg-[#f8f2ec] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>
      </section>

      {/* Error Alert or Honest Empty-Store Status Banner */}
      {loadError && !loading && !kpis && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs text-rose-900"
        >
          <div>
            <p className="font-semibold">Overview analytics could not be loaded</p>
            <p className="mt-0.5 text-rose-800">{loadError}</p>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#5B112B] px-3.5 py-2 text-[11px] font-semibold text-white hover:bg-[#32101E]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry
            </button>
          )}
        </div>
      )}
      {loadError && kpis && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <span>Showing previously loaded analytics. Refresh failed: {loadError}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            >
              <RotateCcw className="h-3 w-3" /> Retry
            </button>
          )}
        </div>
      )}

      {/* Primary KPI Grid (10 focused metrics = 2 balanced rows on XL) */}
      <section className={`admin-kpi-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${colSpanClass}`}>
        {primaryKpis.map(({ label, value, note, icon: Icon, tone, delta, onClick }) => {
          const content = (
            <>
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#897970]">{label}</p>
                  <p className="mt-2 font-serif text-2xl leading-none text-[#32101E] tabular-nums">
                    {(loading || loadError) && !kpis ? '—' : value}
                  </p>
                </div>
                <span className={`admin-kpi-icon grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone}`}>
                  <Icon className="h-[17px] w-[17px]" />
                </span>
              </div>
              <div className="mt-2.5 flex min-h-5 flex-wrap items-center gap-1.5">
                {delta !== undefined && <DeltaBadge value={delta} />}
                <span className="text-[10px] leading-4 text-[#897970]">{note}</span>
              </div>
            </>
          );
          return onClick ? (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className={`${cardClass} w-full p-4 text-left transition hover:-translate-y-0.5 hover:border-[#C5A46D] hover:shadow-[0_12px_28px_rgba(50,16,30,0.08)]`}
            >
              {content}
            </button>
          ) : (
            <article
              key={label}
              className={`${cardClass} p-4 transition-shadow hover:shadow-[0_12px_28px_rgba(50,16,30,0.08)]`}
            >
              {content}
            </article>
          );
        })}
      </section>

      {/* Revenue/Orders Interactive Trend, Category Breakdown, and Recent Admin Activity / Smart Alerts */}
      <section className="grid min-w-0 gap-4 xl:grid-cols-[1.45fr_.9fr_.95fr]">
        <div className={`${cardClass} admin-chart-surface p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">
                Revenue &amp; order trends
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#32101E]">
                {humanize(granularity)} {chartMode === 'revenue' ? 'sales analytics' : 'order volume'}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-full border border-[#E8DDD5] bg-[#F6F1EC] p-0.5 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setChartMode('revenue')}
                  className={`rounded-full px-2.5 py-1 transition ${
                    chartMode === 'revenue' ? 'bg-[#5B112B] text-white' : 'text-[#74635b] hover:text-[#32101E]'
                  }`}
                >
                  Revenue
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('orders')}
                  className={`rounded-full px-2.5 py-1 transition ${
                    chartMode === 'orders' ? 'bg-[#5B112B] text-white' : 'text-[#74635b] hover:text-[#32101E]'
                  }`}
                >
                  Orders
                </button>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef4ec] px-2.5 py-1 text-[10px] font-semibold text-[#517553]">
                <Activity className="h-3 w-3" /> Live database
              </span>
            </div>
          </div>

          {series.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-[#928178]">
              No orders recorded in this date window.
            </div>
          ) : (
            <div className="mt-4 min-w-0 pb-2">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] text-[#78665d]">
                  {chartMode === 'revenue' ? (
                    <>
                      <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#5B112B]" />Order revenue</span>
                      <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#758C78]" />Collected</span>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#5B112B]" />Total orders</span>
                      <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#758C78]" />Active (non-cancelled)</span>
                    </>
                  )}
                </div>
                {activeRevenuePoint !== null && chartPoints[activeRevenuePoint] && (
                  <div aria-live="polite" className="mb-2 inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg bg-[#32101E] px-3 py-2 text-[10px] text-white">
                    <span className="font-semibold text-[#e7ce91]">{chartPoints[activeRevenuePoint].label}</span>
                    <span className="font-semibold tabular-nums">{money(chartPoints[activeRevenuePoint].orderRevenue)} order revenue</span>
                    <span className="tabular-nums">{money(chartPoints[activeRevenuePoint].collectedRevenue)} collected</span>
                    <span className="tabular-nums">{money(chartPoints[activeRevenuePoint].pendingPayments)} pending</span>
                    <span className="tabular-nums">{chartPoints[activeRevenuePoint].orders} orders</span>
                  </div>
                )}
                <svg
                  viewBox="0 0 1000 220"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={`${humanize(granularity)} revenue trend; ${totalSeriesOrders} orders and ${money(totalSeriesRevenue)} recorded order value`}
                  className="h-[170px] w-full overflow-visible sm:h-[230px]"
                  onMouseLeave={() => setActiveRevenuePoint(null)}
                >
                  <defs>
                    <linearGradient id="overviewRevenueFill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#742D49" stopOpacity=".45" />
                      <stop offset="100%" stopColor="#C5A46D" stopOpacity=".14" />
                    </linearGradient>
                  </defs>
                  {[0, 1, 2, 3, 4].map((step) => {
                    const y = 32 + step * 39.5;
                    const tickValue = chartMode === 'revenue'
                      ? money((maxBucketRevenue * (4 - step)) / 4)
                      : String(Math.round((maxBucketOrders * (4 - step)) / 4));
                    return (
                      <g key={step}>
                        <line x1="48" x2="980" y1={y} y2={y} stroke="#eee4dc" strokeDasharray={step === 4 ? undefined : '3 5'} />
                        <text x="40" y={y + 4} textAnchor="end" fill="#9a877d" fontSize={12}>{tickValue}</text>
                      </g>
                    );
                  })}
                  {revenueAreaPath && <path d={revenueAreaPath} fill="url(#overviewRevenueFill)" />}
                  {chartPoints.length > 1 && <path d={revenueLinePath} fill="none" stroke="#5B112B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
                  {chartPoints.length > 1 && <path d={collectedLinePath} fill="none" stroke="#758C78" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
                  {activeRevenuePoint !== null && chartPoints[activeRevenuePoint] && (
                    <line
                      x1={chartPoints[activeRevenuePoint].x}
                      x2={chartPoints[activeRevenuePoint].x}
                      y1="26"
                      y2="190"
                      stroke="#C5A46D"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                  )}
                  {chartPoints.map((point, index) => {
                    const slotWidth = chartPoints.length > 1 ? 932 / chartPoints.length : 120;
                    const showDot = activeRevenuePoint === index || point.orderRevenue > 0 || point.collectedRevenue > 0 || point.orders > 0;
                    return (
                      <g key={point.key}>
                        {showDot && (
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r={activeRevenuePoint === index ? '5.5' : '4'}
                            fill={activeRevenuePoint === index ? '#5B112B' : '#C5A46D'}
                            stroke="#fff"
                            strokeWidth="2"
                          />
                        )}
                        <rect
                          x={Math.max(48, point.x - slotWidth / 2)}
                          y="20"
                          width={slotWidth}
                          height="176"
                          fill="transparent"
                          tabIndex={0}
                          role="img"
                          aria-label={`${point.label}: ${money(point.orderRevenue)} revenue, ${point.orders} orders`}
                          onMouseEnter={() => setActiveRevenuePoint(index)}
                          onFocus={() => setActiveRevenuePoint(index)}
                          onBlur={() => setActiveRevenuePoint((active) => (active === index ? null : active))}
                          className="cursor-crosshair outline-none"
                        >
                          <title>{`${point.label}: ${money(point.orderRevenue)} revenue · ${point.orders} orders${point.cancelled ? ` · ${point.cancelled} cancelled` : ''}`}</title>
                        </rect>
                      </g>
                    );
                  })}
                </svg>
                <div className="-mt-1 flex justify-between gap-2 px-2 pt-2 text-[9px] text-[#897970]">
                  {chartPoints
                    .filter((_, index) => index % revenueLabelInterval === 0 || index === chartPoints.length - 1)
                    .map((point) => (
                      <span key={point.key} className="truncate">{point.label}</span>
                    ))}
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f3ece6] pt-3 text-[11px] text-[#8c7b72] tabular-nums">
            <span>
              {totalSeriesOrders} total order{totalSeriesOrders === 1 ? '' : 's'} in selected view
            </span>
            <span className="font-semibold text-[#5B112B]">
              {money(totalSeriesRevenue)} recorded order value
            </span>
          </div>
        </div>

        {/* Category-wise Sales */}
        <div className={`${cardClass} admin-chart-surface p-5 sm:p-6`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">
                Department breakdown
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#32101E]">Category-wise sales</h3>
            </div>
            <span className="text-[10px] font-semibold text-[#8b7a71] tabular-nums">{money(categoryTotal)} total</span>
          </div>

          {categorySales.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#928178]">No completed category sales in this period yet.</p>
          ) : (
            <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row xl:flex-col 2xl:flex-row">
              <svg viewBox="0 0 120 120" role="img" aria-label="Category sales share" className="h-36 w-36 shrink-0">
                <circle cx="60" cy="60" r="43" fill="none" stroke="#f2ebe5" strokeWidth="18" />
                {categorySegments.map(({ item, color, offset, length }) => (
                  <circle
                    key={item.categoryId}
                    cx="60"
                    cy="60"
                    r="43"
                    fill="none"
                    stroke={color}
                    strokeWidth="18"
                    strokeDasharray={`${length} ${100 - length}`}
                    strokeDashoffset={-offset}
                    pathLength="100"
                    transform="rotate(-90 60 60)"
                  >
                    <title>{`${item.label}: ${money(item.revenue)} (${Math.round((item.revenue / categoryTotal) * 100)}%)`}</title>
                  </circle>
                ))}
                <text x="60" y="57" textAnchor="middle" className="fill-[#8b7a71]" fontSize={7.5}>CATEGORY SALES</text>
                <text x="60" y="69" textAnchor="middle" className="fill-[#32101E] font-semibold" fontSize={10}>{money(categoryTotal)}</text>
              </svg>
              <div className="w-full min-w-0 flex-1 space-y-2">
                {categorySegments.map(({ item, color }) => (
                  <div key={item.categoryId} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    <span className="min-w-0 flex-1 truncate text-[#624e46]">{item.label}</span>
                    <span className="shrink-0 font-semibold text-[#32101E] tabular-nums">{Math.round((item.revenue / categoryTotal) * 100)}%</span>
                    <span className="shrink-0 text-[#8b7a71] tabular-nums">{money(item.revenue)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Recent Admin Activity (real audit trail) + Smart Alerts */}
        <div className="space-y-4">
          <div className={`${cardClass} overflow-hidden`}>
            <div className="flex items-center justify-between gap-3 border-b border-[#E8DDD5] bg-[#F6F1EC] px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#32101E] text-[#C5A46D]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-serif text-base text-[#32101E]">Recent admin activity</h3>
                  <p className="text-[10px] text-[#755f56]">Server-recorded audit trail</p>
                </div>
              </div>
              {canViewAuditLogs && onNavigateActivity && (
                <button
                  type="button"
                  onClick={onNavigateActivity}
                  className="rounded-xl border border-[#E8DDD5] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#5B112B] hover:bg-[#efe6dd]"
                >
                  Full log
                </button>
              )}
            </div>
            {!canViewAuditLogs ? (
              <p className="px-4 py-6 text-center text-xs text-[#928178]">
                Audit logs require Activity Log permissions.
              </p>
            ) : auditLogsLoading ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="h-10 animate-pulse rounded-lg bg-[#f3ebe4]" />
                ))}
              </div>
            ) : auditLogsError ? (
              <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-3 text-xs text-rose-800 space-y-2">
                <p className="font-semibold">Unable to load activity log</p>
                <p className="text-[11px] leading-relaxed">{auditLogsError}</p>
                {onRetryAuditLogs && (
                  <button
                    type="button"
                    onClick={onRetryAuditLogs}
                    className="rounded-full border border-rose-300 bg-white px-3 py-1 text-[10px] font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            ) : auditLogs.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#928178]">
                No administrative actions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[#f2eae3]">
                {auditLogs.slice(0, 4).map((entry) => (
                  <div key={entry.id} className="flex items-start justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#32101E]">
                        {humanize(entry.action)}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-[#7f6d65]">
                        {entry.actorName} · {humanize(entry.targetEntity)}{entry.targetId ? ` #${entry.targetId}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className={`inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                        entry.result === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}>
                        {entry.result === 'success' ? 'OK' : 'Failed'}
                      </span>
                      <p className="mt-0.5 text-[9px] text-[#9a897f] tabular-nums">{dateTimeLabel(entry.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {recentActivity || (
            <div className={`${cardClass} p-5`}>
              <h3 className="font-serif text-lg text-[#32101E]">Smart alerts</h3>
              <p className="mt-2 text-xs text-[#928178]">Alerts are not available for your current permissions.</p>
            </div>
          )}
        </div>
      </section>

      {/* Best-Selling Products + Low Stock Watch */}
      <section className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className={cardClass}>
          <div className="flex items-center justify-between p-5 pb-3 sm:px-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">
                Catalog performance
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#3b191e]">Best-selling products</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateProducts('all')}
              className="text-[11px] font-semibold text-[#7d3b49] hover:underline"
            >
              View catalog
            </button>
          </div>
          <div className="divide-y divide-[#f1e9e2] md:hidden">
            {bestSellers.map((item) => (
              <article key={item.productId} className="space-y-2.5 p-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-lg bg-[#f6f0eb] object-cover"
                      />
                    ) : (
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#f6f0eb] text-[#9d8a7f]">
                        <Package className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#40312c]">{item.name}</p>
                      <p className="mt-0.5 text-[11px] text-[#7a685f]">{item.category}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      item.currentStock === 0
                        ? 'bg-rose-50 text-rose-700'
                        : item.currentStock <= 10
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {item.currentStock} in stock
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-[#7a685f]">
                    Units sold: <strong className="font-mono text-[#3d302b]">{item.unitsSold}</strong>
                  </span>
                  <div className="text-right">
                    <span className="font-mono font-semibold text-[#5b112b]">{money(item.revenue)}</span>
                    <div
                      aria-label={`${Math.round(item.revenue / maxBestSellerRevenue * 100)}% of highest product revenue`}
                      className="ml-auto mt-1 h-1 w-24 overflow-hidden rounded-full bg-[#f1e8e2]"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#5b112b] to-[#a05a6b]"
                        style={{ width: `${Math.max(2, item.revenue / maxBestSellerRevenue * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </article>
            ))}
            {!bestSellers.length && (
              <p className="px-4 py-10 text-center text-xs text-[#93837a]">
                No product sales recorded in this period yet.
              </p>
            )}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[540px] text-left">
              <thead className="border-b border-[#eee4dc] bg-[#fcf9f6] text-[10px] uppercase tracking-[.14em] text-[#897970]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold text-right">Units Sold</th>
                  <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                  <th className="px-5 py-3 font-semibold text-right">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e9e2]">
                {bestSellers.map((item) => (
                  <tr key={item.productId} className="text-xs hover:bg-[#fdfaf7]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt=""
                            className="h-10 w-10 rounded-lg bg-[#f6f0eb] object-cover shrink-0"
                          />
                        ) : (
                          <div className="grid h-10 w-10 place-items-center rounded-lg bg-[#f6f0eb] text-[#9d8a7f] shrink-0">
                            <Package className="h-4 w-4" />
                          </div>
                        )}
                        <span className="max-w-[210px] truncate font-semibold text-[#40312c]">
                          {item.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#7a685f]">{item.category}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#3d302b]">
                      {item.unitsSold}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#5b112b]">
                      <span title={`${item.name}: ${money(item.revenue)}`}>{money(item.revenue)}</span>
                      <div aria-label={`${Math.round(item.revenue / maxBestSellerRevenue * 100)}% of highest product revenue`} className="ml-auto mt-1.5 h-1 w-20 max-w-full overflow-hidden rounded-full bg-[#f1e8e2]"><div className="h-full rounded-full bg-gradient-to-r from-[#5b112b] to-[#a05a6b]" style={{ width: `${Math.max(2, item.revenue / maxBestSellerRevenue * 100)}%` }} /></div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.currentStock === 0
                            ? 'bg-rose-50 text-rose-700'
                            : item.currentStock <= 10
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {item.currentStock}
                      </span>
                    </td>
                  </tr>
                ))}
                {!bestSellers.length && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-xs text-[#93837a]">
                      No product sales recorded in this period yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className={`${cardClass} p-5 sm:p-6`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">
                Inventory watch
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#3b191e]">Low stock alerts</h3>
            </div>
            <CircleAlert className="h-5 w-5 text-[#b17041]" />
          </div>
          {kpis && kpis.totalProducts > 0 && <div className="mt-4 flex items-center gap-3 rounded-xl bg-[#fbf8f5] p-3"><div className="grid h-14 w-14 shrink-0 place-items-center rounded-full" style={{background: `conic-gradient(#758C78 ${Math.max(0, kpis.totalProducts - kpis.outOfStockProducts) / kpis.totalProducts * 100}%, #9B5D68 0)`}} role="img" aria-label={`${kpis.totalProducts - kpis.outOfStockProducts} products in stock, ${kpis.outOfStockProducts} out of stock`}><div className="grid h-9 w-9 place-items-center rounded-full bg-white font-serif text-sm text-[#32101E]">{kpis.totalProducts}</div></div><div className="min-w-0 text-[10px]"><p className="font-semibold text-[#49342e]">Inventory health</p><p className="mt-1 text-[#758C78]">{kpis.totalProducts - kpis.outOfStockProducts} in stock <span className="mx-1 text-[#c9b9ad]">·</span><span className="text-[#9B5D68]">{kpis.outOfStockProducts} out of stock</span></p><p className="mt-0.5 text-[#94847a]">Live product counts</p></div></div>}
          <div className="mt-4 space-y-1">
            {lowStock.slice(0, 6).map((product) => (
              <div key={product.id} className="flex items-center gap-3 py-3">
                {product.primaryImage ? (
                  <img
                    src={product.primaryImage}
                    alt=""
                    className="h-11 w-11 rounded-lg bg-[#f6f0eb] object-cover shrink-0"
                  />
                ) : (
                  <div className="grid h-11 w-11 place-items-center rounded-lg bg-[#f6f0eb] text-[#9d8a7f] shrink-0">
                    <Package className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#49342e]">{product.name}</p>
                  <p className="mt-0.5 text-[10px] text-[#94847a]">{product.category}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${
                    product.stockQuantity === 0
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {product.stockQuantity === 0 ? 'Out' : `${product.stockQuantity} left`}
                </span>
              </div>
            ))}
            {!lowStock.length && (
              <p className="py-10 text-center text-xs text-[#918178]">
                All catalog items are sufficiently stocked.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigateProducts('low')}
            className="mt-3 inline-flex items-center gap-2 text-[11px] font-semibold text-[#6b2838] hover:underline"
          >
            Review inventory
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </section>

      {/* Recent Orders & Recent Customer Activity */}
      <section className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <div className={cardClass}>
          <div className="flex items-center justify-between p-5 pb-3 sm:px-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">
                Latest transactions
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#3b191e]">Recent orders</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateOrders('all')}
              className="text-[11px] font-semibold text-[#7d3b49] hover:underline"
            >
              All orders
            </button>
          </div>
          <div className="divide-y divide-[#f1e9e2] md:hidden">
            {recentOrders.map((order) => (
              <article key={order.id} className="space-y-2.5 p-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-[#4c2226]">#{order.id}</p>
                    <p className="mt-0.5 text-[10px] text-[#97867c]">
                      {dateLabel(order.createdAt || order.date)}
                      {order.isSimulatedPayment ? ' · Non-Live Settlement' : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      order.status === 'cancelled'
                        ? 'bg-rose-50 text-rose-700'
                        : order.status === 'delivered'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-[#f6eee6] text-[#6d343d]'
                    }`}
                  >
                    {humanize(order.status)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#3d302b]">
                      {order.customerName || order.shippingAddress.fullName}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#97867c]">{order.shippingAddress.city}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono font-semibold text-[#3d302b]">{money(order.total)}</span>
                    <button
                      type="button"
                      aria-label={`Inspect order ${order.id}`}
                      onClick={() => onInspectOrder(order)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#e7dbd0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5b112b] hover:bg-[#f5ece6]"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                  </div>
                </div>
              </article>
            ))}
            {!recentOrders.length && (
              <p className="px-4 py-10 text-center text-xs text-[#93837a]">
                No orders have been placed yet.
              </p>
            )}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[540px] text-left">
              <thead className="border-b border-[#eee4dc] bg-[#fcf9f6] text-[10px] uppercase tracking-[.14em] text-[#897970]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 text-right font-semibold">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e9e2]">
                {recentOrders.map((order) => (
                  <tr key={order.id} className="text-xs hover:bg-[#fdfaf7]">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-[#4c2226]">#{order.id}</p>
                      <p className="mt-0.5 text-[10px] text-[#97867c]">
                        {dateLabel(order.createdAt || order.date)}
                        {order.isSimulatedPayment ? ' · Non-Live Settlement' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#3d302b]">
                        {order.customerName || order.shippingAddress.fullName}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#97867c]">
                        {order.shippingAddress.city}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          order.status === 'cancelled'
                            ? 'bg-rose-50 text-rose-700'
                            : order.status === 'delivered'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-[#f6eee6] text-[#6d343d]'
                        }`}
                      >
                        {humanize(order.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#3d302b]">
                      {money(order.total)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Inspect order ${order.id}`}
                        onClick={() => onInspectOrder(order)}
                        className="rounded-full p-1.5 text-[#8b6a61] hover:bg-[#f5ece6] hover:text-[#5b112b]"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!recentOrders.length && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#93837a]">
                      No orders have been placed yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Customer Registrations */}
        <div className={`${cardClass} p-5 sm:p-6`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">
                Patron growth
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#3b191e]">Recent customers</h3>
            </div>
            <UserPlus className="h-5 w-5 text-[#742D49]" />
          </div>
          <div className="mt-4 space-y-1">
            {recentCustomers.slice(0, 6).map((customer) => (
              <div key={customer.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-xs font-semibold text-[#3d302b]">{customer.name}</p>
                    <span className="rounded-full bg-[#f5eee0] px-2 py-0.5 text-[9px] font-bold text-[#8d6a35]">
                      {customer.clubTier}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-[#928178]">
                    {customer.email || customer.phone || 'Registered patron'} · Joined{' '}
                    {dateLabel(customer.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-xs font-semibold text-[#4c2226]">
                    {money(customer.totalSpent)}
                  </p>
                  <p className="text-[10px] text-[#928178]">
                    {customer.orderCount} order{customer.orderCount === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
            ))}
            {!recentCustomers.length && (
              <p className="py-10 text-center text-xs text-[#918178]">
                No customer registrations yet.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
