import React, { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  ThumbsUp,
  Trash2,
  X
} from 'lucide-react';
import { AdminReviewSummary, Review, ReviewModerationStatus } from '../../types';
import { AdminConfirmModal } from './AdminConfirmModal';
import { ModuleDistribution } from './AdminModuleCharts';

interface AdminReviewsProps {
  data: AdminReviewSummary | null;
  loading: boolean;
  loadError?: string | null;
  onModerateReview: (
    reviewId: string,
    status: ReviewModerationStatus,
    adminNote?: string
  ) => Promise<boolean>;
  onDeleteReview?: (reviewId: string) => Promise<boolean>;
}

const STATUS_LABELS: Record<ReviewModerationStatus, string> = {
  pending: 'Pending Review',
  approved: 'Approved Live',
  rejected: 'Rejected',
  hidden: 'Hidden'
};

const STATUS_BADGE: Record<ReviewModerationStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  approved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-100 text-rose-800 border-rose-200',
  hidden: 'bg-stone-200 text-stone-700 border-stone-300'
};

const dateLabel = (iso?: string) => {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

export const AdminReviews: React.FC<AdminReviewsProps> = ({
  data,
  loading,
  loadError,
  onModerateReview,
  onDeleteReview
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReviewModerationStatus>('all');
  const [ratingFilter, setRatingFilter] = useState<'all' | '5' | '4' | '3' | 'low'>('all');
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [draftStatus, setDraftStatus] = useState<ReviewModerationStatus>('approved');
  const [draftNote, setDraftNote] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reviews = data?.reviews || [];
  const stats = data?.stats;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((review) => {
      const status = review.status || 'pending';
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (ratingFilter === '5' && review.rating !== 5) return false;
      if (ratingFilter === '4' && review.rating !== 4) return false;
      if (ratingFilter === '3' && review.rating !== 3) return false;
      if (ratingFilter === 'low' && review.rating > 2) return false;
      if (!q) return true;
      return [
        review.userName,
        review.userCity,
        review.productName || '',
        review.productId || '',
        review.title,
        review.comment
      ].some((value) => value.toLowerCase().includes(q));
    });
  }, [reviews, search, statusFilter, ratingFilter]);

  const distribution = useMemo(
    () => [
      { label: 'Approved', value: stats?.approvedReviews ?? 0, color: 'emerald' },
      { label: 'Pending', value: stats?.pendingReviews ?? 0, color: 'amber' },
      { label: 'Hidden', value: stats?.hiddenReviews ?? 0, color: 'violet' },
      { label: 'Rejected', value: stats?.rejectedReviews ?? 0, color: 'rose' }
    ],
    [stats]
  );

  const openModal = (review: Review) => {
    setSelectedReview(review);
    setDraftStatus(review.status || 'pending');
    setDraftNote(review.adminNote || '');
  };

  const quickModerate = async (
    review: Review,
    status: ReviewModerationStatus,
    note?: string
  ) => {
    if (savingId) return;
    setSavingId(review.id);
    try {
      const ok = await onModerateReview(review.id, status, note);
      if (ok && selectedReview?.id === review.id) {
        setSelectedReview(null);
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleModalSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedReview) return;
    await quickModerate(selectedReview, draftStatus, draftNote.trim());
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !onDeleteReview || deleting) return;
    setDeleting(true);
    try {
      const ok = await onDeleteReview(deleteTarget.id);
      if (ok) {
        if (selectedReview?.id === deleteTarget.id) setSelectedReview(null);
        setDeleteTarget(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  const cardClass =
    'min-w-0 rounded-2xl border border-[#E8DDD5] bg-white shadow-[0_8px_24px_rgba(47,20,20,.035)]';

  return (
    <div className="space-y-6">
      {loadError && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {loadError}
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className={`${cardClass} p-5`}>
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#96847a]">Total Reviews</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#3b191e]">
            {loading && !stats ? '—' : stats?.totalReviews ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#8b7a71]">Across store catalog creations</p>
        </article>
        <article className={`${cardClass} p-5`}>
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#96847a]">Pending Moderation</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-700">
            {loading && !stats ? '—' : stats?.pendingReviews ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#8b7a71]">Awaiting concierge approval</p>
        </article>
        <article className={`${cardClass} p-5`}>
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#96847a]">Approved Live</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {loading && !stats ? '—' : stats?.approvedReviews ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#8b7a71]">Published on product pages</p>
        </article>
        <article className={`${cardClass} p-5`}>
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#96847a]">Average Rating</p>
          <div className="mt-2 flex items-center gap-2">
            <p className="font-mono text-2xl font-bold tabular-nums text-[#5b112b]">
              {loading && !stats ? '—' : (stats?.averageRating ?? 0).toFixed(1)}
            </p>
            <Star className="h-5 w-5 fill-[#C5A46D] text-[#C5A46D]" />
          </div>
          <p className="mt-1 text-[11px] text-[#8b7a71]">Weighted patron sentiment</p>
        </article>
      </section>

      {/* Distribution + Product Highlights */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <ModuleDistribution
            title="Review Status Breakdown"
            items={distribution}
            unit="reviews"
          />
        </div>
        <article className={`${cardClass} p-5 sm:p-6 lg:col-span-7`}>
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#C5A46D]">Top Reviewed Creations</p>
          <h2 className="mt-1 font-serif text-xl text-[#32101E]">Catalog Rating Summary</h2>
          <div className="mt-4 space-y-2.5">
            {(data?.productSummaries || []).slice(0, 4).map((item) => (
              <div
                key={item.productId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F0E6DE] bg-[#FAF7F5] px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#32101E]">{item.productName}</p>
                  <p className="mt-0.5 text-[11px] text-[#837168]">
                    {item.approvedCount} approved · {item.pendingCount} pending
                  </p>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-xs font-bold tabular-nums text-[#5B112B]">
                  <Star className="h-3.5 w-3.5 fill-[#C5A46D] text-[#C5A46D]" />
                  <span>{item.averageRating.toFixed(1)}</span>
                </div>
              </div>
            ))}
            {(!data?.productSummaries || data.productSummaries.length === 0) && (
              <p className="rounded-xl border border-dashed border-[#E8DDD5] px-4 py-6 text-center text-xs text-[#8d7c72]">
                No product review summaries recorded yet.
              </p>
            )}
          </div>
        </article>
      </section>

      {/* Reviews Registry & Moderation */}
      <section className={cardClass}>
        <div className="flex flex-col gap-3 border-b border-[#E8DDD5] p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">Patron Feedback</p>
            <h2 className="mt-1 font-serif text-2xl text-[#3b191e]">Reviews &amp; Ratings Moderation</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-0 w-full flex-1 sm:w-64 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#96847a]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, creation, comment..."
                aria-label="Search reviews"
                className="w-full rounded-xl border border-[#E8DDD5] bg-[#FAF7F5] py-2 pl-9 pr-3 text-xs text-[#32101E] outline-none focus:border-[#742D49]"
              />
            </div>

            <select
              aria-label="Filter by moderation status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ReviewModerationStatus)}
              className="rounded-xl border border-[#E8DDD5] bg-[#FAF7F5] px-3 py-2 text-xs font-medium text-[#32101E] outline-none focus:border-[#742D49]"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending review</option>
              <option value="approved">Approved live</option>
              <option value="hidden">Hidden</option>
              <option value="rejected">Rejected</option>
            </select>

            <select
              aria-label="Filter by star rating"
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value as 'all' | '5' | '4' | '3' | 'low')}
              className="rounded-xl border border-[#E8DDD5] bg-[#FAF7F5] px-3 py-2 text-xs font-medium text-[#32101E] outline-none focus:border-[#742D49]"
            >
              <option value="all">All ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="low">1-2 Stars</option>
            </select>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-[#F1E7DF] md:hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8d7c72]">
              {loading ? 'Loading customer reviews…' : 'No reviews match the selected filters.'}
            </div>
          ) : (
            filtered.map((rev) => {
              const status = rev.status || 'pending';
              return (
                <article key={rev.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#32101E]">{rev.productName || rev.productId}</p>
                      <p className="text-[11px] text-[#7b6a61]">
                        {rev.userName} · {rev.userCity}
                      </p>
                    </div>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[status]}`}>
                      {STATUS_LABELS[status]}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-[#5B112B]">
                      {rev.rating}.0 <Star className="h-3.5 w-3.5 fill-[#C5A46D] text-[#C5A46D]" />
                    </span>
                    <span className="font-semibold text-[#32101E]">{rev.title}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#5c4c45]">{rev.comment}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-[#8d7c72]">
                      {dateLabel(rev.createdAt || rev.date)} · {rev.helpfulCount} helpful
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {status !== 'approved' && (
                        <button
                          type="button"
                          disabled={savingId === rev.id}
                          onClick={() => void quickModerate(rev, 'approved')}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Approve
                        </button>
                      )}
                      {status === 'approved' && (
                        <button
                          type="button"
                          disabled={savingId === rev.id}
                          onClick={() => void quickModerate(rev, 'hidden')}
                          className="rounded-lg border border-[#E8DDD5] px-2.5 py-1.5 text-[11px] font-semibold text-[#6b5951] hover:bg-[#FAF7F5] disabled:opacity-60"
                        >
                          Hide
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openModal(rev)}
                        className="rounded-lg border border-[#5B112B]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#5B112B] hover:bg-[#FAF7F5]"
                      >
                        Inspect
                      </button>
                      {onDeleteReview && (
                        <button
                          type="button"
                          disabled={savingId === rev.id}
                          onClick={() => setDeleteTarget(rev)}
                          aria-label={`Delete review by ${rev.userName}`}
                          className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#EFE5DC] bg-[#FAF7F5] text-[10px] font-semibold uppercase tracking-[.14em] text-[#8d7c72]">
                <th className="px-5 py-3.5">Patron</th>
                <th className="px-4 py-3.5">Creation</th>
                <th className="px-4 py-3.5">Rating &amp; Feedback</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Date</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE6] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-[#8d7c72]">
                    {loading ? 'Loading customer reviews…' : 'No reviews match the current filter criteria.'}
                  </td>
                </tr>
              ) : (
                filtered.map((rev) => {
                  const status = rev.status || 'pending';
                  const busy = savingId === rev.id;
                  return (
                    <tr key={rev.id} className="transition hover:bg-[#FCF9F6]">
                      <td className="px-5 py-4 align-top">
                        <p className="font-semibold text-[#32101E]">{rev.userName}</p>
                        <p className="mt-0.5 text-[11px] text-[#8b7a71]">{rev.userCity}</p>
                        {rev.verifiedPurchase && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <ShieldCheck className="h-3 w-3" /> Verified Buyer
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 align-top">
                        <p className="font-medium text-[#32101E]">{rev.productName || rev.productId}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-[#8d7c72]">{rev.productId}</p>
                      </td>
                      <td className="max-w-md px-4 py-4 align-top">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#FAF7F5] px-2 py-0.5 font-mono text-[11px] font-bold text-[#5B112B]">
                            {rev.rating}.0 <Star className="h-3 w-3 fill-[#C5A46D] text-[#C5A46D]" />
                          </span>
                          <span className="font-semibold text-[#32101E]">{rev.title || 'Patron review'}</span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 leading-relaxed text-[#62524a]">{rev.comment}</p>
                        <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-[#8d7c72]">
                          <ThumbsUp className="h-3 w-3" /> {rev.helpfulCount} helpful
                        </p>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[status]}`}>
                          {STATUS_LABELS[status]}
                        </span>
                        {rev.adminNote && (
                          <p className="mt-1.5 max-w-[160px] truncate text-[10px] text-[#8d7c72]" title={rev.adminNote}>
                            Note: {rev.adminNote}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4 align-top font-mono text-[11px] text-[#7a6960]">
                        {dateLabel(rev.createdAt || rev.date)}
                      </td>
                      <td className="px-5 py-4 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {status !== 'approved' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void quickModerate(rev, 'approved')}
                              title="Approve & publish review"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" /> Approve
                            </button>
                          )}
                          {status === 'approved' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void quickModerate(rev, 'hidden')}
                              title="Hide review from storefront"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E8DDD5] px-2.5 py-1.5 text-[11px] font-semibold text-[#6b5951] hover:bg-[#FAF7F5] disabled:opacity-50"
                            >
                              <EyeOff className="h-3 w-3" /> Hide
                            </button>
                          ) : status !== 'rejected' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void quickModerate(rev, 'rejected')}
                              title="Reject review"
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openModal(rev)}
                            title="Inspect review & add moderator note"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#5B112B]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#5B112B] hover:bg-[#FAF7F5]"
                          >
                            <Eye className="h-3 w-3" /> Inspect
                          </button>
                          {onDeleteReview && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDeleteTarget(rev)}
                              title="Delete review permanently"
                              aria-label={`Delete review by ${rev.userName}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Moderation Modal */}
      {selectedReview && (
        <div
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingId) setSelectedReview(null);
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#1b0c0e]/55 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            role="dialog"
            aria-modal="true"
            className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/60 bg-[#fffdfa] p-5 shadow-2xl sm:p-7 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E8DDD5] pb-4">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#C5A46D]">
                  Review moderation
                </p>
                <h2 className="mt-1 font-serif text-xl text-[#32101E]">
                  {selectedReview.productName || selectedReview.productId}
                </h2>
                <p className="mt-1 text-xs text-[#806f65]">
                  By {selectedReview.userName} ({selectedReview.userCity}) ·{' '}
                  {dateLabel(selectedReview.createdAt || selectedReview.date)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close review modal"
                onClick={() => !savingId && setSelectedReview(null)}
                className="rounded-full p-2 text-[#806f65] hover:bg-[#f5eee8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-[#E8DDD5] bg-[#FAF7F5] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-[#5B112B]">
                  {selectedReview.rating} / 5 <Star className="h-3.5 w-3.5 fill-[#C5A46D] text-[#C5A46D]" />
                </span>
                {selectedReview.verifiedPurchase && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" /> Verified Buyer
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold text-[#32101E]">{selectedReview.title || 'Customer Review'}</p>
              <p className="text-xs leading-relaxed text-[#5c4c45]">{selectedReview.comment}</p>
            </div>

            <form onSubmit={(e) => void handleModalSubmit(e)} className="space-y-4">
              <label className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                Moderation Decision
                <select
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as ReviewModerationStatus)}
                  className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#FAF7F5] px-3 py-2.5 text-xs text-[#32101E] outline-none focus:border-[#742D49]"
                >
                  <option value="approved">Approved Live (Visible on product page)</option>
                  <option value="pending">Pending Moderation</option>
                  <option value="hidden">Hidden (Removed from storefront)</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>

              <label className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5 text-[#C5A46D]" /> Internal Moderator Note
                </span>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Optional internal audit note (reason for hiding/rejecting or verification context)..."
                  className="mt-1.5 w-full rounded-lg border border-[#E8DDD5] bg-[#FAF7F5] px-3 py-2.5 text-xs text-[#32101E] outline-none focus:border-[#742D49]"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8DDD5] pt-4">
                <div>
                  {onDeleteReview && (
                    <button
                      type="button"
                      disabled={Boolean(savingId)}
                      onClick={() => setDeleteTarget(selectedReview)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete review
                    </button>
                  )}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={Boolean(savingId)}
                    onClick={() => setSelectedReview(null)}
                    className="rounded-full px-4 py-2.5 text-xs font-semibold text-[#796b63] hover:bg-[#f7f1ec]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(savingId)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#5B112B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#32101E] disabled:opacity-60"
                  >
                    {savingId ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    {savingId ? 'Saving…' : 'Save Decision'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <AdminConfirmModal
          open
          title="Delete customer review?"
          description={`Permanently remove the ${deleteTarget.rating}-star review by "${deleteTarget.userName}" on "${deleteTarget.productName || deleteTarget.productId}"? Storefront ratings will recalculate automatically.`}
          confirmLabel="Delete review"
          tone="danger"
          busy={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => !deleting && setDeleteTarget(null)}
        />
      )}
    </div>
  );
};
