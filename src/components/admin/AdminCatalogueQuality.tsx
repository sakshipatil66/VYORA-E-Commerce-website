import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  Filter,
  ImageOff,
  Lock,
  RotateCcw,
  Search,
  X
} from 'lucide-react';
import { Product } from '../../types';
import {
  buildCatalogueQualityRecords,
  buildQualityOverviewCounts,
  exportCatalogueQualityCsv,
  type CatalogueQualityRecord,
  type QualityApprovalStatus,
  type QualityDataset,
  type QualityImageStatus,
  type QualityPricingStatus,
  type QualityStockStatus
} from '../../data/catalogueQualityAudit';

interface AdminCatalogueQualityProps {
  liveProducts: Product[];
}

type ViewTab = 'all' | QualityDataset | 'photoCases' | 'overlaps';
const PAGE_SIZE = 25;

const APPROVAL_META: Record<QualityApprovalStatus, { label: string; cls: string }> = {
  READY: { label: 'READY', cls: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  PENDING: { label: 'PENDING', cls: 'text-amber-900 bg-amber-50 border-amber-200' },
  ARCHIVED: { label: 'ARCHIVED', cls: 'text-stone-700 bg-stone-100 border-stone-300' }
};

const DATASET_META: Record<QualityDataset, { label: string; cls: string }> = {
  LIVE: { label: 'LIVE', cls: 'text-[#5B112B] bg-[#FAF1F4] border-[#E4C7D2]' },
  HISTORICAL: { label: 'HISTORICAL', cls: 'text-[#5A463B] bg-[#FAF6F1] border-[#E2D3C3]' },
  STAGE4: { label: 'STAGE 4 · INACTIVE', cls: 'text-[#4A3B22] bg-[#FCF8EE] border-[#E5D5B2]' }
};

const IMAGE_LABELS: Record<QualityImageStatus, string> = {
  VERIFIED: 'Verified',
  STUDIO_REVIEW: 'Studio Review',
  MISSING_PENDING: 'Missing / Pending',
  OVERLAP_WARNING: 'Overlap Warning'
};

export const AdminCatalogueQuality: React.FC<AdminCatalogueQualityProps> = ({ liveProducts }) => {
  const allRecords = useMemo(() => buildCatalogueQualityRecords(liveProducts), [liveProducts]);
  const counts = useMemo(() => buildQualityOverviewCounts(allRecords), [allRecords]);

  const [viewTab, setViewTab] = useState<ViewTab>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [imageFilter, setImageFilter] = useState<'all' | QualityImageStatus>('all');
  const [pricingFilter, setPricingFilter] = useState<'all' | QualityPricingStatus>('all');
  const [stockFilter, setStockFilter] = useState<'all' | QualityStockStatus>('all');
  const [approvalFilter, setApprovalFilter] = useState<'all' | QualityApprovalStatus>('all');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<CatalogueQualityRecord | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected]);

  const departments = useMemo(
    () => Array.from(new Set(allRecords.map((r) => r.department))).sort((a, b) => a.localeCompare(b)),
    [allRecords]
  );
  const categories = useMemo(
    () => Array.from(new Set(allRecords.map((r) => r.category))).sort((a, b) => a.localeCompare(b)),
    [allRecords]
  );
  const batches = useMemo(
    () => Array.from(new Set(allRecords.map((r) => r.batchLabel))).sort((a, b) => a.localeCompare(b)),
    [allRecords]
  );

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allRecords.filter((r) => {
      if (viewTab === 'LIVE' && r.dataset !== 'LIVE') return false;
      if (viewTab === 'HISTORICAL' && r.dataset !== 'HISTORICAL') return false;
      if (viewTab === 'STAGE4' && r.dataset !== 'STAGE4') return false;
      if (viewTab === 'photoCases' && !r.isPendingPhotographyCase) return false;
      if (viewTab === 'overlaps' && !r.overlapClassification) return false;

      if (departmentFilter !== 'all' && r.department !== departmentFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (batchFilter !== 'all' && r.batchLabel !== batchFilter) return false;
      if (imageFilter !== 'all' && r.imageStatus !== imageFilter) return false;
      if (pricingFilter !== 'all' && r.pricingStatus !== pricingFilter) return false;
      if (stockFilter !== 'all' && r.stockStatus !== stockFilter) return false;
      if (approvalFilter !== 'all' && r.approvalStatus !== approvalFilter) return false;

      if (q) {
        const hay = `${r.id} ${r.sku} ${r.name} ${r.department} ${r.category} ${r.subCategory} ${r.overlapWarning || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRecords, viewTab, searchTerm, departmentFilter, categoryFilter, batchFilter, imageFilter, pricingFilter, stockFilter, approvalFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, safePage]);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    departmentFilter !== 'all' ||
    categoryFilter !== 'all' ||
    batchFilter !== 'all' ||
    imageFilter !== 'all' ||
    pricingFilter !== 'all' ||
    stockFilter !== 'all' ||
    approvalFilter !== 'all';

  const resetFilters = () => {
    setSearchTerm('');
    setDepartmentFilter('all');
    setCategoryFilter('all');
    setBatchFilter('all');
    setImageFilter('all');
    setPricingFilter('all');
    setStockFilter('all');
    setApprovalFilter('all');
    setPage(1);
  };

  const handleExportCsv = () => {
    const csv = exportCatalogueQualityCsv(filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vyora-catalogue-quality-${viewTab.toLowerCase()}-${filteredRecords.length}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & Strict Read-Only Guardrail */}
      <div className="rounded-xl border border-[#E5D7C8] bg-[#FFFDF9] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7A1438]">
            <Lock className="w-3.5 h-3.5 text-[#B8922E]" />
            <span>Read-Only Quality Monitor</span>
          </div>
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#2D0A11]">
            Catalogue Quality &amp; Review Dashboard
          </h2>
          <p className="text-xs sm:text-sm text-[#6B584E] max-w-2xl">
            Centralized audit view of live, historical, and proposed inactive products. No activation, pricing, stock, or database writes can be executed from this screen.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg bg-[#4A0E17] hover:bg-[#380811] px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV ({filteredRecords.length})</span>
          </button>
        </div>
      </div>

      {/* Overview KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {[
          { label: 'Existing Live Products', value: counts.liveCount, sub: 'Active production snapshot', accent: 'text-[#5B112B]', tab: 'LIVE' as ViewTab },
          { label: 'Historical Repository', value: counts.historicalCount, sub: 'Phases 71–77 audited', accent: 'text-[#5A463B]', tab: 'HISTORICAL' as ViewTab },
          { label: 'Stage 4 Proposed', value: counts.stage4Count, sub: 'Strictly inactive · 6 batches', accent: 'text-[#8C641F]', tab: 'STAGE4' as ViewTab },
          { label: 'Pending Photography', value: counts.pendingPhotographyCount, sub: 'Phase 78/79 intake queue', accent: 'text-amber-800', tab: 'photoCases' as ViewTab },
          { label: 'Archived Duplicates', value: counts.archivedDuplicateCount, sub: 'Kept archived safely', accent: 'text-stone-700', tab: 'overlaps' as ViewTab }
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => {
              setViewTab(kpi.tab);
              setPage(1);
            }}
            className={`text-left rounded-xl border p-3.5 sm:p-4 transition-colors cursor-pointer ${
              viewTab === kpi.tab
                ? 'border-[#7A1438] bg-[#FAF3F5]'
                : 'border-[#E6DAD0] bg-white hover:border-[#C9B3A2]'
            }`}
          >
            <p className="text-[11px] font-medium text-[#7A675D]">{kpi.label}</p>
            <p className={`mt-1 font-serif text-2xl sm:text-3xl font-bold tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </p>
            <p className="mt-1 text-[11px] text-[#8E7C72]">{kpi.sub}</p>
          </button>
        ))}
      </div>

      {/* View Switch Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#E6DAD0] pb-2 [scrollbar-width:none]">
        {(
          [
            ['all', `All Records (${counts.totalRecords})`],
            ['LIVE', `Live (${counts.liveCount})`],
            ['HISTORICAL', `Historical (${counts.historicalCount})`],
            ['STAGE4', `Stage 4 Inactive (${counts.stage4Count})`],
            ['photoCases', `Photography Queue (${counts.pendingPhotographyCount})`],
            ['overlaps', 'Overlaps & Duplicates']
          ] as [ViewTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setViewTab(id);
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              viewTab === id
                ? 'bg-[#4A0E17] text-white'
                : 'bg-white text-[#5A463B] border border-[#E6DAD0] hover:border-[#7A1438]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-[#E6DAD0] bg-white p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#8C6D58] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search catalogue quality records"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, SKU, product name, subcategory, or warning..."
              className="w-full rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] py-2 pl-9 pr-3 text-xs text-[#2D0A11] placeholder:text-[#9A877B] focus:outline-none focus:border-[#7A1438]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersMobile((v) => !v)}
            className="inline-flex md:hidden items-center gap-1.5 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] px-3 py-2 text-xs font-semibold text-[#4A0E17] cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCCBB8] bg-[#FAF2EB] hover:bg-[#4A0E17] hover:text-white px-3 py-2 text-xs font-semibold text-[#4A0E17] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className={`${showFiltersMobile ? 'grid' : 'hidden'} md:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5`}>
          <select aria-label="Filter by department" value={departmentFilter} onChange={(e) => { setDepartmentFilter(e.target.value); setPage(1); }} className="w-full min-w-0 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] px-2.5 py-2 text-xs text-[#2D0A11] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]/40">
            <option value="all">All Departments</option>
            {departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select aria-label="Filter by category" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} className="w-full min-w-0 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] px-2.5 py-2 text-xs text-[#2D0A11] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]/40">
            <option value="all">All Categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label="Filter by batch" value={batchFilter} onChange={(e) => { setBatchFilter(e.target.value); setPage(1); }} className="w-full min-w-0 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] px-2.5 py-2 text-xs text-[#2D0A11] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]/40">
            <option value="all">All Batches</option>
            {batches.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <select aria-label="Filter by image status" value={imageFilter} onChange={(e) => { setImageFilter(e.target.value as 'all' | QualityImageStatus); setPage(1); }} className="w-full min-w-0 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] px-2.5 py-2 text-xs text-[#2D0A11] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]/40">
            <option value="all">All Image Statuses</option>
            <option value="VERIFIED">Verified</option>
            <option value="STUDIO_REVIEW">Studio Review</option>
            <option value="MISSING_PENDING">Missing / Pending</option>
            <option value="OVERLAP_WARNING">Overlap Warning</option>
          </select>
          <select aria-label="Filter by pricing status" value={pricingFilter} onChange={(e) => { setPricingFilter(e.target.value as 'all' | QualityPricingStatus); setPage(1); }} className="w-full min-w-0 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] px-2.5 py-2 text-xs text-[#2D0A11] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]/40">
            <option value="all">All Pricing</option>
            <option value="LIVE_VERIFIED">Live Verified</option>
            <option value="NEEDS_VENDOR_VERIFICATION">Needs Vendor Verification</option>
          </select>
          <select aria-label="Filter by stock status" value={stockFilter} onChange={(e) => { setStockFilter(e.target.value as 'all' | QualityStockStatus); setPage(1); }} className="w-full min-w-0 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] px-2.5 py-2 text-xs text-[#2D0A11] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]/40">
            <option value="all">All Stock States</option>
            <option value="CONFIRMED_IN_STOCK">Confirmed In Stock</option>
            <option value="UNCONFIRMED_ZERO">Unconfirmed / Zero</option>
          </select>
          <select aria-label="Filter by approval status" value={approvalFilter} onChange={(e) => { setApprovalFilter(e.target.value as 'all' | QualityApprovalStatus); setPage(1); }} className="w-full min-w-0 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] px-2.5 py-2 text-xs text-[#2D0A11] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]/40">
            <option value="all">All Approvals</option>
            <option value="READY">READY</option>
            <option value="PENDING">PENDING</option>
            <option value="ARCHIVED">ARCHIVED</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A675D]">
          <span className="font-mono tabular-nums">
            Showing {pagedRows.length} of {filteredRecords.length} matching records (Page {safePage} / {totalPages})
          </span>
          <span className="inline-flex items-center gap-3 font-mono tabular-nums">
            <span>READY: {filteredRecords.filter((r) => r.approvalStatus === 'READY').length}</span>
            <span>PENDING: {filteredRecords.filter((r) => r.approvalStatus === 'PENDING').length}</span>
            <span>ARCHIVED: {filteredRecords.filter((r) => r.approvalStatus === 'ARCHIVED').length}</span>
          </span>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden lg:block overflow-x-auto rounded-xl border border-[#E6DAD0] bg-white">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF6F2] border-b border-[#E6DAD0] text-[11px] font-semibold uppercase tracking-wider text-[#6B584E]">
              <th className="py-3 px-3.5">Product</th>
              <th className="py-3 px-3">Source / Batch</th>
              <th className="py-3 px-3">Image &amp; Vendor Status</th>
              <th className="py-3 px-3">Pricing / Stock</th>
              <th className="py-3 px-3">Warnings</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3 text-right">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0E7DF] text-xs">
            {pagedRows.map((row) => (
              <tr key={row.uid} className="hover:bg-[#FCF9F6] transition-colors">
                <td className="py-3 px-3.5">
                  <div className="flex items-center gap-3 max-w-[300px]">
                    {row.primaryImage ? (
                      <img src={row.primaryImage} alt={row.name} className="w-11 h-11 rounded-lg object-cover border border-[#E6DAD0] shrink-0 bg-[#FAF6F2]" loading="lazy" />
                    ) : (
                      <div className="w-11 h-11 rounded-lg border border-dashed border-[#D6C2B2] bg-[#FAF6F2] flex items-center justify-center text-[#A08A7A] shrink-0">
                        <ImageOff className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-[#2D0A11] truncate">{row.name}</p>
                      <p className="text-[11px] text-[#7A675D] font-mono truncate">{row.id} · {row.sku}</p>
                      <p className="text-[11px] text-[#8E7C72] truncate">{row.department} / {row.subCategory}</p>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold ${DATASET_META[row.dataset].cls}`}>
                    {DATASET_META[row.dataset].label}
                  </span>
                  <p className="mt-1 text-[11px] text-[#6B584E]">{row.batchLabel}</p>
                </td>
                <td className="py-3 px-3 max-w-[210px]">
                  <p className="font-semibold text-[#2D0A11]">{IMAGE_LABELS[row.imageStatus]}</p>
                  <p className="text-[11px] text-[#7A675D] line-clamp-2">{row.vendorPhotoStatus}</p>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <p className="font-mono font-semibold text-[#2D0A11]">₹{row.priceDisplay.toLocaleString('en-IN')}</p>
                  <p className="text-[11px] text-[#7A675D]">
                    {row.pricingStatus === 'LIVE_VERIFIED' ? 'Live price' : 'Indicative only'}
                  </p>
                  <p className="text-[11px] text-[#7A675D]">
                    {row.stockStatus === 'CONFIRMED_IN_STOCK' ? `Stock: ${row.stockQuantity}` : 'Stock: Unconfirmed'}
                  </p>
                </td>
                <td className="py-3 px-3 max-w-[210px]">
                  {row.overlapWarning ? (
                    <span className="inline-flex items-start gap-1 text-[11px] text-amber-900">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                      <span className="line-clamp-2">{row.overlapWarning}</span>
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#8E7C72]">
                      {row.missingInfo.length > 0 ? `${row.missingInfo.length} spec item(s) missing` : 'Clean'}
                    </span>
                  )}
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold ${APPROVAL_META[row.approvalStatus].cls}`}>
                    {row.approvalStatus === 'READY' && <CheckCircle2 className="w-3 h-3" />}
                    {row.approvalStatus === 'PENDING' && <Clock className="w-3 h-3" />}
                    {row.approvalStatus === 'ARCHIVED' && <Archive className="w-3 h-3" />}
                    {APPROVAL_META[row.approvalStatus].label}
                  </span>
                </td>
                <td className="py-3 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setSelected(row)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCCBB8] bg-white hover:bg-[#4A0E17] hover:text-white px-2.5 py-1.5 text-[11px] font-semibold text-[#4A0E17] transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Review</span>
                  </button>
                </td>
              </tr>
            ))}
            {pagedRows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-[#7A675D]">
                  No products match your current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile / Tablet Card List */}
      <div className="lg:hidden space-y-2.5">
        {pagedRows.map((row) => (
          <div key={row.uid} className="rounded-xl border border-[#E6DAD0] bg-white p-3.5 space-y-2.5">
            <div className="flex items-start gap-3">
              {row.primaryImage ? (
                <img src={row.primaryImage} alt={row.name} className="w-14 h-14 rounded-lg object-cover border border-[#E6DAD0] shrink-0" loading="lazy" />
              ) : (
                <div className="w-14 h-14 rounded-lg border border-dashed border-[#D6C2B2] bg-[#FAF6F2] flex items-center justify-center text-[#A08A7A] shrink-0">
                  <ImageOff className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${DATASET_META[row.dataset].cls}`}>
                    {DATASET_META[row.dataset].label}
                  </span>
                  <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${APPROVAL_META[row.approvalStatus].cls}`}>
                    {row.approvalStatus}
                  </span>
                </div>
                <p className="font-semibold text-sm text-[#2D0A11] leading-snug">{row.name}</p>
                <p className="text-[11px] font-mono text-[#7A675D]">{row.id} · {row.sku}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-[#6B584E] border-t border-[#F2EAE2] pt-2">
              <span>Image: <strong className="text-[#2D0A11]">{IMAGE_LABELS[row.imageStatus]}</strong></span>
              <span>Price: <strong className="font-mono text-[#2D0A11]">₹{row.priceDisplay.toLocaleString('en-IN')}</strong></span>
              <span>Batch: <strong className="text-[#2D0A11]">{row.batchLabel}</strong></span>
              <span>Missing: <strong className="text-[#2D0A11]">{row.missingInfo.length} item(s)</strong></span>
            </div>
            <button
              type="button"
              onClick={() => setSelected(row)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DCCBB8] bg-[#FAF7F5] py-2 text-xs font-semibold text-[#4A0E17] cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Open Read-Only Review</span>
            </button>
          </div>
        ))}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCCBB8] bg-white px-3.5 py-2 text-xs font-semibold text-[#4A0E17] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <span className="text-xs font-mono tabular-nums text-[#6B584E]">Page {safePage} of {totalPages}</span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCCBB8] bg-white px-3.5 py-2 text-xs font-semibold text-[#4A0E17] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Detailed Read-Only Product Review Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onClick={() => setSelected(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Read-only review for ${selected.name}`}
            className="relative w-full max-w-xl bg-[#FFFDF9] h-full overflow-y-auto border-l border-[#E2D3C3] shadow-2xl p-5 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EAE0D6] pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${DATASET_META[selected.dataset].cls}`}>
                    {DATASET_META[selected.dataset].label}
                  </span>
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${APPROVAL_META[selected.approvalStatus].cls}`}>
                    {selected.approvalStatus}
                  </span>
                </div>
                <h3 className="font-serif text-xl font-bold text-[#2D0A11] leading-tight">{selected.name}</h3>
                <p className="text-xs font-mono text-[#7A675D]">{selected.id} · SKU: {selected.sku} · {selected.batchLabel}</p>
              </div>
              <button
                type="button"
                aria-label="Close review drawer"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-[#DCCBB8] p-2 text-[#5A463B] hover:bg-[#FAF2EB] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#E6DAD0] bg-[#FAF6F2] px-3 py-2 text-[11px] text-[#5A463B] flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-[#7A1438] shrink-0" />
              <span>Strict Read-Only Review — No edit, activate, or database actions exist here.</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-4">
              {selected.primaryImage ? (
                <img src={selected.primaryImage} alt={selected.name} className="w-full sm:w-[150px] aspect-[3/4] object-cover rounded-xl border border-[#E6DAD0] bg-white" />
              ) : (
                <div className="w-full sm:w-[150px] aspect-[3/4] rounded-xl border border-dashed border-[#D6C2B2] bg-[#FAF6F2] flex flex-col items-center justify-center gap-1.5 text-[#8E7C72] text-xs p-3 text-center">
                  <ImageOff className="w-6 h-6" />
                  <span>Image Pending Verification</span>
                </div>
              )}
              <div className="space-y-2 text-xs text-[#4A3B34]">
                <p><strong className="text-[#2D0A11]">Department:</strong> {selected.department}</p>
                <p><strong className="text-[#2D0A11]">Category / Sub:</strong> {selected.category} / {selected.subCategory}</p>
                <p><strong className="text-[#2D0A11]">Material:</strong> {selected.material}</p>
                <p><strong className="text-[#2D0A11]">Price:</strong> <span className="font-mono">₹{selected.priceDisplay.toLocaleString('en-IN')}</span> ({selected.pricingStatus === 'LIVE_VERIFIED' ? 'Live' : 'Indicative — unverified'})</p>
                <p><strong className="text-[#2D0A11]">Stock:</strong> {selected.stockStatus === 'CONFIRMED_IN_STOCK' ? `${selected.stockQuantity} confirmed` : '0 / unconfirmed'}</p>
                <p><strong className="text-[#2D0A11]">Colors:</strong> {selected.colors.length ? selected.colors.join(', ') : '—'}</p>
                <p><strong className="text-[#2D0A11]">Sizes:</strong> {selected.sizes.length ? selected.sizes.join(', ') : '—'}</p>
              </div>
            </div>

            {selected.description && (
              <div className="space-y-1">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#7A1438]">Description</h4>
                <p className="text-xs text-[#5A463B] leading-relaxed">{selected.description}</p>
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-[#E6DAD0] bg-white p-4">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#7A1438]">Image &amp; Vendor Verification</h4>
              <p className="text-xs text-[#2D0A11]"><strong>Status:</strong> {IMAGE_LABELS[selected.imageStatus]} · {selected.vendorPhotoStatus}</p>
              {selected.overlapWarning && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  <strong>Overlap / Audit Warning:</strong> {selected.overlapWarning}
                  {selected.counterpartId ? ` (Counterpart: ${selected.counterpartId})` : ''}
                </p>
              )}
              {selected.reviewNotes.map((note, i) => (
                <p key={i} className="text-xs text-[#6B584E]">• {note}</p>
              ))}
            </div>

            {selected.missingInfo.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#E6DAD0] bg-white p-4">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#7A1438]">
                  Missing Information ({selected.missingInfo.length})
                </h4>
                <ul className="space-y-1 text-xs text-[#5A463B] list-disc pl-4">
                  {selected.missingInfo.map((m) => <li key={m}>{m}</li>)}
                </ul>
              </div>
            )}

            {selected.requiredShots.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#E6DAD0] bg-white p-4">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#7A1438]">
                  Required Photography Shots
                </h4>
                <ul className="space-y-1 text-xs text-[#5A463B] list-disc pl-4">
                  {selected.requiredShots.map((s) => <li key={s}>{s}</li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
