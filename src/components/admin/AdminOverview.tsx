import React from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  CircleAlert,
  Clock,
  Download,
  Eye,
  Layers,
  Package,
  PackageX,
  Plus,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Truck,
  UserPlus,
  Users,
  XCircle
} from 'lucide-react';
import {
  AdminAnalyticsData,
  AnalyticsGranularity,
  AnalyticsRange,
  Order
} from '../../types';

interface AdminOverviewProps {
  analytics: AdminAnalyticsData | null;
  loading: boolean;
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
  recentActivity?: React.ReactNode;
}

const money = (amount: number) =>
  `₹${Math.round(amount).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const humanize = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const dateLabel = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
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
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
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

  const maxBucketRevenue = Math.max(1, ...series.flatMap((bucket) => [bucket.orderRevenue, bucket.collectedRevenue]));
  const revenueLabelInterval = series.length > 24 ? Math.ceil(series.length / 6) : series.length > 14 ? 3 : 1;
  const chartPoints = series.map((bucket, index) => ({
    ...bucket,
    x: series.length < 2 ? 514 : 48 + (index * 932) / (series.length - 1),
    y: 190 - (bucket.orderRevenue / maxBucketRevenue) * 158
  }));
  const revenueLinePath = smoothCurve(chartPoints);
  const collectedPoints = series.map((bucket, index) => ({ x: chartPoints[index].x, y: 190 - (bucket.collectedRevenue / maxBucketRevenue) * 158 }));
  const collectedLinePath = smoothCurve(collectedPoints);
  const revenueAreaPath = chartPoints.length > 1 ? `${revenueLinePath} L 980 190 L 48 190 Z` : '';
  const totalSeriesRevenue = series.reduce((sum, bucket) => sum + bucket.revenue, 0);
  const totalSeriesOrders = series.reduce((sum, bucket) => sum + bucket.orders, 0);
  const categoryColors = ['#5B112B', '#C5A46D', '#9B5D68', '#758C78', '#8B79A5', '#C47D42'];
  const categoryTotal = categorySales.reduce((sum, item) => sum + item.revenue, 0);
  const categorySegments = categorySales.filter((item) => item.revenue > 0).reduce<Array<{ item: typeof categorySales[number]; color: string; offset: number; length: number }>>((segments, item, index) => {
    const length = categoryTotal ? item.revenue / categoryTotal * 100 : 0;
    const offset = segments.length ? segments[segments.length - 1].offset + segments[segments.length - 1].length : 0;
    segments.push({ item, color: categoryColors[index % categoryColors.length], offset, length });
    return segments;
  }, []);

  const exportReport = () => {
    if (!analytics) return;
    const rows: (string | number)[][] = [
      ['VYORA Analytics Report'],
      ['Range', range],
      ['Start date', analytics.startDate || ''],
      ['End date', analytics.endDate || ''],
      [],
      ['Metric', 'Value'],
      ['Gross sales (recorded order value)', analytics.kpis.recordedRevenue],
      ['Net revenue', analytics.kpis.totalRevenue],
      ['Gross revenue', analytics.kpis.grossRevenue],
      ['Discounts', analytics.kpis.totalDiscounts],
      ['Orders', analytics.kpis.totalOrders],
      ['Customers', analytics.kpis.totalCustomers],
      ['Products', analytics.kpis.totalProducts],
      ['Average order value', analytics.kpis.avgOrderValue],
      [],
      ['Revenue trend', 'Order Revenue', 'Collected Revenue', 'Pending Payments', 'Cancelled Value', 'Orders', 'Cancelled orders'],
      ...analytics.revenueSeries.map((item) => [item.label, item.orderRevenue, item.collectedRevenue, item.pendingPayments, item.cancelledRevenue, item.orders, item.cancelled]),
      [],
      ['Category', 'Revenue', 'Units sold', 'Orders'],
      ...analytics.categorySales.map((item) => [item.label, item.revenue, item.unitsSold, item.ordersCount])
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `vyora-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const cardClass =
    'min-w-0 rounded-2xl border border-[#eadfd5] bg-white shadow-[0_8px_24px_rgba(47,20,20,.035)]';
  const primaryKpis = [
    {
      label: 'Order Revenue',
      value: money(kpis?.totalRevenue ?? 0),
      note: 'Paid + pending non-cancelled orders',
      icon: TrendingUp,
      tone: 'bg-[#f5eee0] text-[#987235]',
      delta: comparison?.revenueChangePercent ?? null
    },
    {
      label: 'Collected Revenue',
      value: money(kpis?.collectedRevenue ?? 0),
      note: 'Paid orders only',
      icon: TrendingUp,
      tone: 'bg-[#eaf0e9] text-[#4d7450]'
    },
    {
      label: 'Pending Payments',
      value: money(kpis?.pendingPayments ?? 0),
      note: 'Pending COD + pending payments',
      icon: Clock,
      tone: 'bg-[#fbf0e1] text-[#a76b30]'
    },
    {
      label: 'Completed Refunds',
      value: money(kpis?.completedRefunds ?? 0),
      note: 'Successfully completed refunds',
      icon: ShoppingBag,
      tone: 'bg-[#f6e9eb] text-[#853c4a]'
    },
    {
      label: 'Total Orders',
      value: (kpis?.totalOrders ?? 0).toLocaleString('en-IN'),
      note: `${(kpis?.pendingOrders ?? 0) + (kpis?.processingOrders ?? 0) + (kpis?.shippedOrders ?? 0)} in active fulfillment`,
      icon: ShoppingBag,
      tone: 'bg-[#f6e9eb] text-[#853c4a]',
      delta: comparison?.ordersChangePercent ?? null
    },
    {
      label: 'Total Customers',
      value: (kpis?.totalCustomers ?? 0).toLocaleString('en-IN'),
      note: 'Registered customer accounts',
      icon: Users,
      tone: 'bg-[#eeeaf4] text-[#705a8d]',
      delta: comparison?.customersChangePercent ?? null
    },
    {
      label: 'Total Products',
      value: (kpis?.totalProducts ?? 0).toLocaleString('en-IN'),
      note: `${kpis?.outOfStockProducts ?? 0} out of stock`,
      icon: Package,
      tone: 'bg-[#eaf0e9] text-[#4d7450]'
    },
    {
      label: 'Pending Orders',
      value: (kpis?.pendingOrders ?? 0).toLocaleString('en-IN'),
      note: 'Orders awaiting fulfillment',
      icon: Clock,
      tone: 'bg-[#f6e9eb] text-[#853c4a]',
      onClick: () => onNavigateOrders('placed')
    },
    {
      label: 'Inventory Alerts',
      value: ((kpis?.lowStockProducts ?? 0) + (kpis?.outOfStockProducts ?? 0)).toLocaleString('en-IN'),
      note: 'Products at or below their stock threshold',
      icon: CircleAlert,
      tone: 'bg-[#fbf0e1] text-[#a76b30]',
      onClick: () => onNavigateProducts('low')
    }
  ];

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a88243]">Atelier · live operations</p><h2 className="mt-1 font-serif text-2xl text-[#32101E] sm:text-3xl">Store overview</h2><p className="mt-1 text-xs text-[#88786e]">Sales, customers and catalog health from your store records.</p></div>
        <div className="flex flex-wrap gap-2">
            {canAddProduct && <button
              type="button"
              onClick={onStartNewProduct}
              className="inline-flex items-center gap-2 rounded-full bg-[#d7bd7d] px-4 py-2.5 text-xs font-bold text-[#3b1119] hover:bg-[#e6d5aa]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add product
            </button>}
            {canReviewOrders && <button
              type="button"
              onClick={() => onNavigateOrders('all')}
              className="inline-flex items-center gap-2 rounded-full border border-[#eadfd5] px-4 py-2.5 text-xs font-semibold text-[#5b112b] hover:bg-[#f8f2ec]"
            >
              Review orders
              <ArrowRight className="h-3.5 w-3.5" />
            </button>}
            {canViewLowStock && <button type="button" onClick={() => onNavigateProducts('low')} className="rounded-full border border-[#eadfd5] px-3 py-2 text-[10px] font-semibold text-[#5b112b] hover:bg-[#f8f2ec]">Low stock</button>}
            {allowedQuickTabs.map((target) => <button key={target} type="button" onClick={() => onOpenTab?.(target)} className="rounded-full border border-[#eadfd5] px-3 py-2 text-[10px] font-semibold text-[#5b112b] hover:bg-[#f8f2ec]">{{ reports:'Reports',content:'Story Builder',media:'Upload media',contact:'Contact inquiries' }[target]}</button>)}
        </div>
      </section>

      {/* Date Range & Granularity Filter Bar */}
      <section className={`${cardClass} p-4 sm:px-5`}>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-[#8b786e]">
              <Calendar className="h-3.5 w-3.5 text-[#a88243]" />
              Date range
            </span>
            {rangeOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onRangeChange(option.id)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                  range === option.id
                    ? 'bg-[#5b112b] text-white shadow-xs'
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
                  className="rounded-lg border border-[#e7dbd0] bg-[#fdfbf9] px-2.5 py-1.5 text-xs text-[#3d302b] outline-none focus:border-[#8c3448]"
                />
                <span className="text-[11px] text-[#8d7c73]">to</span>
                <input
                  type="date"
                  aria-label="Analytics end date"
                  value={endDate}
                  onChange={(event) => onEndDateChange(event.target.value)}
                  className="rounded-lg border border-[#e7dbd0] bg-[#fdfbf9] px-2.5 py-1.5 text-xs text-[#3d302b] outline-none focus:border-[#8c3448]"
                />
              </div>
            )}

            <div className="flex items-center gap-1 rounded-full border border-[#eadfd5] bg-[#fbf7f2] p-1">
              {granularityOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onGranularityChange(option.id)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                    granularity === option.id
                      ? 'bg-[#3c111a] text-[#e7ce91]'
                      : 'text-[#74635b] hover:text-[#3c111a]'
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
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e8dcd1] bg-white px-3 py-2 text-[10px] font-semibold text-[#65443d] transition hover:bg-[#f8f2ec] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>
      </section>

      {/* Primary KPI Row */}
      <section className="admin-kpi-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {primaryKpis.map(({ label, value, note, icon: Icon, tone, delta, onClick }) => {
          const content = <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#897970]">{label}</p>
                <p className="mt-2 font-serif text-2xl leading-none text-[#32101E] tabular-nums">{loading && !kpis ? '—' : value}</p>
              </div>
              <span className={`admin-kpi-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="h-[18px] w-[18px]" /></span>
            </div>
            <div className="mt-2 flex min-h-5 flex-wrap items-center gap-2">
              {delta !== undefined && <DeltaBadge value={delta} />}
              <span className="text-[10px] leading-4 text-[#897970]">{note}</span>
            </div>
          </>;
          return onClick
            ? <button key={label} type="button" onClick={onClick} className={`${cardClass} w-full p-5 text-left transition hover:-translate-y-0.5 hover:border-[#C5A46D] hover:shadow-[0_12px_28px_rgba(50,16,30,0.08)]`}>{content}</button>
            : <article key={label} className={`${cardClass} p-4 transition-shadow hover:shadow-[0_12px_28px_rgba(50,16,30,0.08)]`}>{content}</article>;
        })}
      </section>

      {/* Revenue, category mix and live activity */}
      <section className="grid min-w-0 gap-4 xl:grid-cols-[1.45fr_.9fr_.95fr]">
        <div className={`${cardClass} admin-chart-surface p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">
                Revenue & order trends
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#3b191e]">
                {humanize(granularity)} performance
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef4ec] px-2.5 py-1 text-[10px] font-semibold text-[#517553]">
              <Activity className="h-3 w-3" /> Live database
            </span>
          </div>

          {series.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-[#928178]">
              No orders recorded in this date window.
            </div>
          ) : (
            <div className="mt-5 min-w-0 pb-2">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] text-[#78665d]"><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#5B112B]"/>Order revenue</span><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#758C78]"/>Collected</span></div>
                {activeRevenuePoint !== null && chartPoints[activeRevenuePoint] && <div aria-live="polite" className="mb-2 inline-flex flex-wrap items-center gap-x-2 rounded-lg bg-[#3c111a] px-3 py-2 text-[10px] text-white"><span className="text-[#f2dfb4]">{chartPoints[activeRevenuePoint].label}</span><span className="font-semibold">{money(chartPoints[activeRevenuePoint].orderRevenue)} order revenue</span><span>{money(chartPoints[activeRevenuePoint].collectedRevenue)} collected</span><span>{money(chartPoints[activeRevenuePoint].pendingPayments)} pending</span><span>{money(chartPoints[activeRevenuePoint].cancelledRevenue)} cancelled</span><span>{chartPoints[activeRevenuePoint].orders} orders</span></div>}
                <svg viewBox="0 0 1000 220" preserveAspectRatio="none" role="img" aria-label={`${humanize(granularity)} revenue trend; ${totalSeriesOrders} orders and ${money(totalSeriesRevenue)} recorded order value`} className="h-[170px] w-full overflow-visible sm:h-[230px]">
                  <defs><linearGradient id="overviewRevenueFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#8D4054" stopOpacity=".5"/><stop offset="100%" stopColor="#C5A46D" stopOpacity=".16"/></linearGradient></defs>
                  {[0, 1, 2, 3, 4].map((step) => {
                    const y = 32 + step * 39.5;
                    return <g key={step}><line x1="48" x2="980" y1={y} y2={y} stroke="#eee4dc" strokeDasharray={step === 4 ? undefined : '3 5'}/><text x="40" y={y + 4} textAnchor="end" fill="#9a877d" className="text-[24px] sm:text-[11px]">{money(maxBucketRevenue * (4 - step) / 4)}</text></g>;
                  })}
                  {revenueAreaPath && <path d={revenueAreaPath} fill="url(#overviewRevenueFill)"/>}
                  {chartPoints.length > 1 && <path d={revenueLinePath} fill="none" stroke="#5B112B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>}
                  {chartPoints.length > 1 && <path d={collectedLinePath} fill="none" stroke="#758C78" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>}
                  {chartPoints.map((point, index) => (point.orderRevenue > 0 || point.collectedRevenue > 0) && <circle key={point.key} cx={point.x} cy={point.y} r="4" fill="#C5A46D" stroke="#fff" strokeWidth="2" tabIndex={0} role="img" aria-label={`${point.label}: ${money(point.orderRevenue)} revenue`} onMouseEnter={() => setActiveRevenuePoint(index)} onMouseLeave={() => setActiveRevenuePoint((active) => active === index ? null : active)} onFocus={() => setActiveRevenuePoint(index)} onBlur={() => setActiveRevenuePoint((active) => active === index ? null : active)}><title>{`${point.label}: ${money(point.orderRevenue)} revenue · ${point.orders} orders${point.cancelled ? ` · ${point.cancelled} cancelled` : ''}`}</title></circle>)}
                </svg>
              <div className="-mt-1 flex justify-between gap-2 px-2 pt-2 text-[9px] text-[#897970]">
                  {chartPoints.filter((_, index) => index % revenueLabelInterval === 0 || index === chartPoints.length - 1).map((point) => <span key={point.key} className="truncate">{point.label}</span>)}
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8c7b72]">
            <span>
              {totalSeriesOrders} total order{totalSeriesOrders === 1 ? '' : 's'} in selected view
            </span>
            <span className="font-semibold text-[#6d343d]">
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
              <h3 className="mt-1 font-serif text-xl text-[#3b191e]">Category-wise sales</h3>
            </div>
            <span className="text-[10px] font-semibold text-[#8b7a71]">{money(categoryTotal)} total</span>
          </div>

          {categorySales.length === 0 ? <p className="py-12 text-center text-xs text-[#928178]">No completed category sales in this period yet.</p> : <div className="mt-2 flex flex-col items-center gap-3 sm:flex-row"><svg viewBox="0 0 120 120" role="img" aria-label="Category sales share" className="h-36 w-36 shrink-0"><circle cx="60" cy="60" r="43" fill="none" stroke="#f2ebe5" strokeWidth="18"/>{categorySegments.map(({ item, color, offset, length }) => <circle key={item.categoryId} cx="60" cy="60" r="43" fill="none" stroke={color} strokeWidth="18" strokeDasharray={`${length} ${100-length}`} strokeDashoffset={-offset} pathLength="100" transform="rotate(-90 60 60)"><title>{`${item.label}: ${money(item.revenue)} (${Math.round(item.revenue/categoryTotal*100)}%)`}</title></circle>)}<text x="60" y="57" textAnchor="middle" className="fill-[#8b7a71] text-[7px]">CATEGORY SALES</text><text x="60" y="69" textAnchor="middle" className="fill-[#32101E] text-[9px] font-semibold">{money(categoryTotal)}</text></svg><div className="min-w-0 flex-1 space-y-2">{categorySegments.slice(0, 6).map(({ item, color }) => <div key={item.categoryId} className="flex items-center gap-2 text-[10px]"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }}/><span className="min-w-0 flex-1 truncate text-[#624e46]">{item.label}</span><span className="shrink-0 font-semibold text-[#32101E]">{Math.round(item.revenue/categoryTotal*100)}%</span><span className="hidden shrink-0 text-[#8b7a71] sm:inline">{money(item.revenue)}</span></div>)}</div></div>}
        </div>
        {recentActivity || <div className={`${cardClass} p-5`}><h3 className="font-serif text-xl text-[#3b191e]">Recent activity</h3><p className="mt-3 text-xs text-[#928178]">Activity is not available for your current permissions.</p></div>}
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
          <div className="overflow-x-auto">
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
                <img
                  src={product.primaryImage || undefined}
                  alt=""
                  className="h-11 w-11 rounded-lg bg-[#f6f0eb] object-cover shrink-0"
                />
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
          <div className="overflow-x-auto">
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
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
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
            <UserPlus className="h-5 w-5 text-[#705a8d]" />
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
