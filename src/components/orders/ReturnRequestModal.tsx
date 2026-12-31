import React, { useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, X } from 'lucide-react';
import { Order, ReturnReason, ReturnRequest } from '../../types';
import { VYORA_EASE } from '../common/CinematicMotion';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';

interface ReturnRequestModalProps {
  order: Order;
  existingReturns: ReturnRequest[];
  onSubmit: (data: {
    orderId: string;
    reason: ReturnReason;
    description?: string;
    items: { productId: string; quantity: number }[];
  }) => Promise<ReturnRequest | null>;
  onClose: () => void;
}

const RETURN_WINDOW_DAYS = 7;

const RETURN_REASONS: { id: ReturnReason; label: string }[] = [
  { id: 'damaged', label: 'Item arrived damaged' },
  { id: 'defective', label: 'Defective or not working' },
  { id: 'wrong_item', label: 'Wrong item or variant received' },
  { id: 'missing_item', label: 'Missing part or item from package' },
  { id: 'other', label: 'Other reason' }
];

const parseTimestampCandidate = (value: string | undefined, requireIso: boolean): number | undefined => {
  if (!value || typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const hasIsoTime = trimmed.includes('T');
  if (requireIso && !hasIsoTime) return undefined;
  const ms = Date.parse(hasIsoTime ? trimmed : `${trimmed}T12:00:00.000Z`);
  return Number.isNaN(ms) ? undefined : ms;
};

const getRemainingOrderRefundCap = (order: Order, existingReturns: ReturnRequest[]): number => {
  const committedFromRefunds = (order.refunds || [])
    .filter((rf) => rf.status !== 'failed')
    .reduce((sum, rf) => sum + Number(rf.amount || 0), 0);
  const committed = Math.max(
    Number(order.committedRefundAmount || 0),
    Number(order.refundedAmount || 0),
    committedFromRefunds
  );
  let priorOpenObligations = 0;
  for (const rr of existingReturns) {
    if (rr.orderId !== order.id || rr.status === 'rejected') continue;
    const cap = typeof rr.verifiedRefundAmount === 'number'
      ? Math.max(0, rr.verifiedRefundAmount)
      : Math.max(0, Number(rr.estimatedRefundAmount || 0));
    const settled = Math.max(
      Number(rr.refundedAmount || 0),
      (rr.refunds || [])
        .filter((rf) => rf.status !== 'failed')
        .reduce((sum, rf) => sum + Number(rf.amount || 0), 0)
    );
    priorOpenObligations += Math.max(0, cap - settled);
  }
  const baseRemaining = typeof order.remainingRefundable === 'number'
    ? order.remainingRefundable
    : Math.max(0, Number(order.total || 0) - committed);
  return Math.max(0, Math.round((baseRemaining - priorOpenObligations) * 100) / 100);
};

export const getOrderReturnEligibility = (order: Order, existingReturns: ReturnRequest[]) => {
  if (order.status !== 'delivered') {
    return { eligible: false, reason: 'Available after delivery', daysRemaining: 0, remainingByProduct: new Map<string, number>(), remainingRefundCap: 0 };
  }
  if (order.paymentStatus === 'Pending' || order.paymentStatus === 'Pending COD') {
    return {
      eligible: false,
      reason: 'Returns are available once payment or COD collection is confirmed',
      daysRemaining: 0,
      remainingByProduct: new Map<string, number>(),
      remainingRefundCap: 0
    };
  }

  const deliveredEvent = [...(order.statusHistory || [])].reverse().find((ev) => ev.status === 'delivered');
  const deliveredShipmentEvent = [...(order.shipment?.shipmentHistory || [])]
    .reverse()
    .find((event) => event.shipmentStatus === 'delivered');

  const exactCandidates = [
    order.shipment?.actualDeliveryDate,
    order.shipment?.deliveredDate,
    deliveredEvent?.timestamp,
    deliveredShipmentEvent?.actualDeliveryDate,
    deliveredShipmentEvent?.createdAt
  ];
  const dateOnlyCandidates = [
    order.shipment?.actualDeliveryDate,
    order.shipment?.deliveredDate,
    deliveredShipmentEvent?.actualDeliveryDate
  ];
  const deliveredMs =
    exactCandidates.map((d) => parseTimestampCandidate(d, true)).find((ts) => ts !== undefined) ??
    dateOnlyCandidates.map((d) => parseTimestampCandidate(d, false)).find((ts) => ts !== undefined);

  if (deliveredMs === undefined) {
    return {
      eligible: false,
      reason: 'Delivery date unavailable; contact support',
      daysRemaining: 0,
      remainingByProduct: new Map<string, number>(),
      remainingRefundCap: 0
    };
  }
  const eligibleUntilMs = deliveredMs + RETURN_WINDOW_DAYS * 86400000;
  const msRemaining = eligibleUntilMs - Date.now();
  const daysRemaining = Math.max(0, Math.ceil(msRemaining / 86400000));

  const alreadyRequested = new Map<string, number>();
  for (const rr of existingReturns) {
    if (rr.orderId !== order.id || rr.status === 'rejected') continue;
    for (const item of rr.items) {
      alreadyRequested.set(item.productId, (alreadyRequested.get(item.productId) || 0) + item.requestedQuantity);
    }
  }

  const orderedByProduct = new Map<string, number>();
  for (const item of order.items) {
    orderedByProduct.set(item.productId, (orderedByProduct.get(item.productId) || 0) + item.quantity);
  }

  const remainingByProduct = new Map<string, number>();
  let totalRemaining = 0;
  for (const [productId, orderedQty] of orderedByProduct.entries()) {
    const rem = Math.max(0, orderedQty - (alreadyRequested.get(productId) || 0));
    remainingByProduct.set(productId, rem);
    totalRemaining += rem;
  }

  const remainingRefundCap = getRemainingOrderRefundCap(order, existingReturns);

  if (msRemaining < 0) {
    return {
      eligible: false,
      reason: `${RETURN_WINDOW_DAYS}-day return window closed`,
      daysRemaining: 0,
      remainingByProduct,
      remainingRefundCap
    };
  }
  if (totalRemaining <= 0) {
    return {
      eligible: false,
      reason: 'All items already requested for return',
      daysRemaining,
      remainingByProduct,
      remainingRefundCap
    };
  }
  if (remainingRefundCap <= 0) {
    return {
      eligible: false,
      reason: 'No refundable balance remains on this order',
      daysRemaining,
      remainingByProduct,
      remainingRefundCap: 0
    };
  }

  return {
    eligible: true,
    reason: `${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining in return window`,
    daysRemaining,
    remainingByProduct,
    remainingRefundCap
  };
};

export const ReturnRequestModal: React.FC<ReturnRequestModalProps> = ({
  order,
  existingReturns,
  onSubmit,
  onClose
}) => {
  const prefersReducedMotion = useReducedMotion();
  const eligibility = useMemo(
    () => getOrderReturnEligibility(order, existingReturns),
    [order, existingReturns]
  );

  // Deduplicate order items by productId for clean quantity selection
  const consolidatedItems = useMemo(() => {
    const map = new Map<string, { productId: string; name: string; price: number; orderedQty: number }>();
    for (const item of order.items) {
      const existing = map.get(item.productId);
      if (existing) {
        existing.orderedQty += item.quantity;
      } else {
        map.set(item.productId, {
          productId: item.productId,
          name: item.name,
          price: item.price,
          orderedQty: item.quantity
        });
      }
    }
    return Array.from(map.values()).map((it) => ({
      ...it,
      remainingQty: eligibility.remainingByProduct.get(it.productId) || 0
    }));
  }, [order.items, eligibility]);

  const [selectedQty, setSelectedQty] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    const firstEligible = consolidatedItems.find((i) => i.remainingQty > 0);
    if (firstEligible) {
      initial[firstEligible.productId] = 1;
    }
    return initial;
  });
  const [reason, setReason] = useState<ReturnReason>('damaged');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useAccessibleDialog({
    isOpen: true,
    containerRef: dialogRef,
    onClose,
    disableEscape: submitting
  });

  const estimatedRefund = useMemo(() => {
    const units: { productId: string; unitPaise: number; couponEligible: boolean }[] = [];
    const restrictedCategories = order.couponApplicableCategories?.length
      ? new Set(order.couponApplicableCategories)
      : null;

    for (const item of order.items) {
      const qty = Math.max(0, Math.floor(Number(item.quantity || 0)));
      const unitPaise = Math.max(0, Math.round(Number(item.price || 0) * 100));
      const matchesCategory = restrictedCategories
        ? Boolean(item.category && restrictedCategories.has(item.category as never))
        : true;
      for (let i = 0; i < qty; i += 1) {
        units.push({ productId: item.productId, unitPaise, couponEligible: matchesCategory });
      }
    }

    const totalDiscountPaise = Math.max(0, Math.round(Number(order.couponDiscount || 0) * 100));
    let eligibleGrossPaise = units.reduce((s, u) => s + (u.couponEligible ? u.unitPaise : 0), 0);
    const applyAll = eligibleGrossPaise <= 0;
    if (applyAll) {
      eligibleGrossPaise = units.reduce((s, u) => s + u.unitPaise, 0);
    }
    const clampedDiscountPaise = Math.min(totalDiscountPaise, eligibleGrossPaise);

    const discounts = units.map((u) => {
      if ((!u.couponEligible && !applyAll) || eligibleGrossPaise <= 0) {
        return { raw: 0, base: 0, rem: 0 };
      }
      const exact = (clampedDiscountPaise * u.unitPaise) / eligibleGrossPaise;
      const base = Math.floor(exact);
      return { raw: exact, base, rem: exact - base };
    });
    let leftover = clampedDiscountPaise - discounts.reduce((s, d) => s + d.base, 0);
    if (leftover > 0) {
      const ranked = discounts
        .map((d, idx) => ({ idx, rem: d.rem }))
        .sort((a, b) => b.rem - a.rem);
      for (const entry of ranked) {
        if (leftover <= 0) break;
        discounts[entry.idx].base += 1;
        leftover -= 1;
      }
    }

    const unitNetByProduct = new Map<string, number[]>();
    units.forEach((u, idx) => {
      const net = Math.max(0, u.unitPaise - discounts[idx].base);
      const list = unitNetByProduct.get(u.productId) || [];
      list.push(net);
      unitNetByProduct.set(u.productId, list);
    });

    let selectedPaise = 0;
    for (const item of consolidatedItems) {
      const qty = selectedQty[item.productId] || 0;
      const netUnits = unitNetByProduct.get(item.productId) || [];
      for (let i = 0; i < qty && i < netUnits.length; i += 1) {
        selectedPaise += netUnits[i];
      }
    }

    const rawRupees = Math.round(selectedPaise) / 100;
    return Math.max(0, Math.min(eligibility.remainingRefundCap, rawRupees));
  }, [order, consolidatedItems, selectedQty, eligibility.remainingRefundCap]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const items = consolidatedItems
      .map((item) => ({ productId: item.productId, quantity: selectedQty[item.productId] || 0 }))
      .filter((it) => it.quantity > 0);

    if (items.length === 0) {
      setError('Select at least one item and quantity to return.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await onSubmit({
        orderId: order.id,
        reason,
        description: description.trim() || undefined,
        items
      });
      if (created) {
        onClose();
      } else {
        setError('Could not submit return request.');
      }
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not submit return request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      role="presentation"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: prefersReducedMotion ? 0.08 : 0.22, ease: VYORA_EASE }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#1b0c0e]/55 p-3 backdrop-blur-sm sm:p-6"
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="return-request-title"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: prefersReducedMotion ? 0.08 : 0.3, ease: VYORA_EASE }}
        className="my-auto w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#EBE4DD] bg-white p-5 shadow-2xl sm:p-7 focus:outline-none"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[#F3ECE7] pb-4">
            <div className="min-w-0">
              <p className="typo-eyebrow text-[#7A1438]">
                {RETURN_WINDOW_DAYS}-Day Easy Returns
              </p>
              <h2 id="return-request-title" className="typo-h2 mt-1 text-neutral-900 break-all">
                Request Return · #{order.id}
              </h2>
              <p className="typo-caption mt-1 text-neutral-500">{eligibility.reason}</p>
            </div>
            <button
              type="button"
              aria-label="Close return dialog"
              onClick={() => !submitting && onClose()}
              className="rounded-full p-2 text-neutral-500 hover:bg-[#FAF7F5] shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Item Selection */}
          <div className="space-y-2.5">
            <span className="typo-label block text-neutral-600">
              Select Items &amp; Return Quantities *
            </span>
            <div className="divide-y divide-[#F3ECE7] rounded-xl border border-[#EBE4DD] bg-[#FAF7F5]/60">
              {consolidatedItems.map((item) => {
                const qty = selectedQty[item.productId] || 0;
                const disabled = item.remainingQty <= 0;
                return (
                  <div key={item.productId} className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="typo-body-sm font-semibold text-neutral-900 truncate">{item.name}</p>
                      <p className="typo-caption typo-num mt-0.5 text-neutral-500 font-mono">
                        ₹{item.price.toLocaleString('en-IN')} · Ordered: {item.orderedQty} · Eligible: {item.remainingQty}
                      </p>
                    </div>
                    <select
                      aria-label={`Return quantity for ${item.name}`}
                      disabled={disabled}
                      value={qty}
                      onChange={(e) =>
                        setSelectedQty((prev) => ({
                          ...prev,
                          [item.productId]: Number(e.target.value)
                        }))
                      }
                      className="typo-input rounded-lg border border-[#EBE4DD] bg-white px-2.5 py-1.5 font-mono text-neutral-800 outline-none focus:border-[#5B112B] disabled:opacity-50 w-full sm:w-auto"
                    >
                      <option value={0}>Do not return</option>
                      {Array.from({ length: item.remainingQty }, (_, idx) => idx + 1).map((n) => (
                        <option key={n} value={n}>
                          Return {n}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reason & Description */}
          <label className="typo-label block text-neutral-600">
            Reason for Return *
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ReturnReason)}
              className="typo-input mt-1.5 w-full rounded-lg border border-[#EBE4DD] bg-white px-3 py-2.5 text-neutral-900 outline-none focus:border-[#5B112B] normal-case tracking-normal"
            >
              {RETURN_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>

          <label className="typo-label block text-neutral-600">
            Additional Details (Optional)
            <textarea
              rows={3}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue, damage location, or missing piece…"
              className="typo-input mt-1.5 w-full rounded-lg border border-[#EBE4DD] bg-white px-3 py-2 text-neutral-900 outline-none focus:border-[#5B112B] normal-case tracking-normal"
            />
          </label>

          {/* Refund Estimate */}
          <div className="rounded-xl border border-[#EBE4DD] bg-[#FAF7F5] px-4 py-3 typo-body-sm space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-medium text-neutral-700">Estimated Prorated Refund</span>
              <span className="typo-num font-mono text-base font-bold text-[#5B112B]">
                ₹{estimatedRefund.toLocaleString('en-IN')}
              </span>
            </div>
            {(order.deliveryFee > 0 || order.giftWrap || eligibility.remainingRefundCap < order.total) && (
              <p className="typo-caption text-neutral-500">
                Excludes shipping and gift wrap fees; capped at remaining refundable order balance (₹{eligibility.remainingRefundCap.toLocaleString('en-IN')}).
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="typo-caption flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-rose-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-[#F3ECE7] pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="typo-btn rounded-md px-4 py-2.5 text-neutral-600 hover:bg-[#FAF7F5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !eligibility.eligible}
              className="typo-btn inline-flex items-center justify-center gap-2 rounded-md bg-[#5B112B] px-5 py-2.5 text-white hover:bg-[#430C1F] disabled:opacity-55"
            >
              {submitting ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              {submitting ? 'Submitting…' : 'Submit Return Request'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};

export const ReturnStatusTimelineCard: React.FC<{ returnRequest: ReturnRequest }> = ({
  returnRequest
}) => (
  <div className="rounded-xl border border-[#EBE4DD] bg-[#FAF7F5]/70 p-4 typo-caption space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <span className="font-mono font-bold text-[#4A0E17] break-all">{returnRequest.id}</span>
        <span className="ml-2 text-neutral-500">
          · {returnRequest.reason.replace(/_/g, ' ')}
        </span>
      </div>
      <span
        className={`typo-badge rounded border px-2 py-0.5 ${
          returnRequest.status === 'rejected'
            ? 'border-rose-200 bg-rose-50 text-rose-700'
            : returnRequest.status === 'refunded'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-amber-200 bg-amber-50 text-amber-800'
        }`}
      >
        Return: {returnRequest.status.replace(/_/g, ' ')}
      </span>
    </div>

    <div className="flex flex-wrap gap-x-4 gap-y-1 typo-caption text-neutral-600">
      <span>
        Items:{' '}
        {returnRequest.items
          .map((it) => `${it.productName} (×${it.requestedQuantity})`)
          .join(', ')}
      </span>
      <span className="typo-num font-mono font-semibold text-[#4A0E17]">
        Est. Refund: ₹{returnRequest.estimatedRefundAmount.toLocaleString('en-IN')}
      </span>
      {returnRequest.refundedAmount > 0 && (
        <span className="typo-num font-mono font-semibold text-emerald-700">
          Refunded: ₹{returnRequest.refundedAmount.toLocaleString('en-IN')}
        </span>
      )}
    </div>

    {(returnRequest.refunds?.length || 0) > 0 && (
      <div className="rounded-lg border border-[#EBE4DD] bg-white px-3 py-2.5">
        <p className="typo-label text-neutral-500">Refund updates</p>
        <div className="mt-1.5 space-y-1">
          {returnRequest.refunds!.map((refund, index) => (
            <p key={`${refund.createdAt}-${index}`} className="typo-caption flex flex-wrap justify-between gap-x-3 text-neutral-700">
              <span>{refund.status.replace(/_/g, ' ')} · {refund.method.replace(/_/g, ' ')}</span>
              <span className="typo-num font-mono">₹{refund.amount.toLocaleString('en-IN')}</span>
            </p>
          ))}
        </div>
      </div>
    )}

    {returnRequest.adminNotes && (
      <p className="typo-caption rounded-lg border border-[#EBE4DD] bg-white px-3 py-2 text-neutral-700">
        <strong>Store Note:</strong> {returnRequest.adminNotes}
      </p>
    )}

    <div className="space-y-1.5 border-t border-[#EBE4DD] pt-2.5">
      {returnRequest.timeline
        .slice()
        .reverse()
        .map((ev, i) => (
          <div key={`${ev.status}-${ev.timestamp}-${i}`} className="typo-caption flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#7A1438]" />
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-neutral-800">
                {ev.status.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
              </span>
              {ev.note && <span className="text-neutral-600"> — {ev.note}</span>}
              <span className="typo-caption typo-num ml-2 font-mono text-neutral-400">
                {new Date(ev.timestamp).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric'
                })}
              </span>
            </div>
          </div>
        ))}
    </div>
  </div>
);
