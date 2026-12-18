import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Wallet,
  X,
  XCircle
} from 'lucide-react';
import {
  AdminRefundSummary,
  RefundMethod,
  RefundRecord,
  RefundStatus,
  ReturnRequest
} from '../../types';
import { AdminConfirmModal } from './AdminConfirmModal';
import { ModuleDistribution } from './AdminModuleCharts';

interface ActionOutcome {
  ok: boolean;
  error?: string;
  verifiedAbsent?: boolean;
}

interface AdminRefundsProps {
  data: AdminRefundSummary | null;
  loadError?: string | null;
  returns: ReturnRequest[];
  loading: boolean;
  preselectedReturn?: ReturnRequest | null;
  onClearPreselectedReturn?: () => void;
  onProcessRefund: (payload: {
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
  }) => Promise<ActionOutcome>;
  onUpdateRefund: (
    refundId: string,
    payload: {
      status: Extract<RefundStatus, 'manually_completed' | 'failed'>;
      referenceId?: string;
      notes?: string;
    }
  ) => Promise<ActionOutcome>;
  onSyncRazorpayRefund: (
    refundId: string,
    options?: { verifyOnly?: boolean; simulateAdvance?: 'processed' | 'failed' }
  ) => Promise<ActionOutcome>;
  onReconcileRollbackRefund: (rollbackId: string) => Promise<ActionOutcome>;
  onReconcileUnmatchedRefund: (
    gatewayRefundId: string,
    payload: { refundId?: string; orderId?: string; returnId?: string }
  ) => Promise<ActionOutcome>;
}

const money = (amount: number) =>
  `₹${Math.round(amount * 100) / 100}`.includes('.')
    ? `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `₹${Math.round(amount).toLocaleString('en-IN')}`;

const humanize = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());

const dateTimeLabel = (value?: string) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
};

const statusBadge = (status: RefundStatus) => {
  switch (status) {
    case 'successful':
    case 'manually_completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'processing':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'pending':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'failed':
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
};

const createIdempotencyKey = () =>
  `RFD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

export const AdminRefunds: React.FC<AdminRefundsProps> = ({
  data,
  loadError,
  returns,
  loading,
  preselectedReturn,
  onClearPreselectedReturn,
  onProcessRefund,
  onUpdateRefund,
  onSyncRazorpayRefund,
  onReconcileRollbackRefund,
  onReconcileUnmatchedRefund
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RefundStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedReturnId, setSelectedReturnId] = useState('');
  const [mode, setMode] = useState<'razorpay' | 'manual'>('manual');
  const [method, setMethod] = useState<RefundMethod>('manual_cod');
  const [amountInput, setAmountInput] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [notes, setNotes] = useState('');
  const [markCompleted, setMarkCompleted] = useState(true);
  const [reconcileCodCollection, setReconcileCodCollection] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [completeTarget, setCompleteTarget] = useState<RefundRecord | null>(null);
  const [failTarget, setFailTarget] = useState<RefundRecord | null>(null);
  const [inspectRefundId, setInspectRefundId] = useState<string | null>(null);
  const [reconcileUnmatchedId, setReconcileUnmatchedId] = useState<string | null>(null);
  const [unmatchedOrderInput, setUnmatchedOrderInput] = useState('');
  const [unmatchedRefundInput, setUnmatchedRefundInput] = useState('');
  const [reconcilingExtraId, setReconcilingExtraId] = useState('');
  const [outcomeBanner, setOutcomeBanner] = useState<{
    tone: 'success' | 'warning' | 'error';
    title: string;
    detail: string;
  } | null>(null);
  const [updatingRefundId, setUpdatingRefundId] = useState('');

  const refunds = data?.refunds || [];
  const rollbackRefunds = data?.rollbackRefunds || [];
  const unmatchedGatewayRefunds = data?.unmatchedGatewayRefunds || [];
  const refundableOrders = data?.refundableOrders || [];
  const stats = data?.stats;
  const razorpayConfigured = Boolean(data?.razorpayConfigured);
  const inspectedRefund = useMemo(
    () => refunds.find((item) => item.id === inspectRefundId) || null,
    [refunds, inspectRefundId]
  );

  const getReturnVerifiedCap = (ret: ReturnRequest) => {
    if (typeof ret.verifiedRefundAmount === 'number') {
      return Math.max(0, ret.verifiedRefundAmount);
    }
    const quantityField = ret.reason === 'missing_item' ? 'requestedQuantity' : 'receivedQuantity';
    const requestedGross = ret.items.reduce((sum, item) => sum + item.unitPrice * item.requestedQuantity, 0);
    const ratio = requestedGross > 0 ? Math.min(1, Math.max(0, ret.estimatedRefundAmount / requestedGross)) : 1;
    const verifiedGross = ret.items.reduce((sum, item) => sum + item.unitPrice * item[quantityField], 0);
    return Math.min(ret.estimatedRefundAmount, Math.round(verifiedGross * ratio * 100) / 100);
  };

  const eligibleReturns = useMemo(
    () => returns.filter((ret) => {
      if (ret.status !== 'inspected' && !(ret.status === 'approved' && ret.reason === 'missing_item')) return false;
      const order = refundableOrders.find((candidate) => candidate.orderId === ret.orderId);
      if (!order || order.remainingRefundable <= 0) return false;
      const verifiedCap = getReturnVerifiedCap(ret);
      const committed = refunds.filter((refund) => refund.returnId === ret.id && refund.status !== 'failed').reduce((sum, refund) => sum + refund.amount, 0);
      return Math.min(order.remainingRefundable, verifiedCap - committed) > 0;
    }),
    [returns, refunds, refundableOrders]
  );

  const selectedOrderSummary = useMemo(
    () => refundableOrders.find((o) => o.orderId === selectedOrderId) || null,
    [refundableOrders, selectedOrderId]
  );
  const selectedReturnSummary = useMemo(
    () => eligibleReturns.find((ret) => ret.id === selectedReturnId) || null,
    [eligibleReturns, selectedReturnId]
  );
  const selectedReturnBalance = useMemo(() => {
    if (!selectedReturnSummary) return null;
    const verifiedCap = getReturnVerifiedCap(selectedReturnSummary);
    const committed = refunds
      .filter((refund) => refund.returnId === selectedReturnSummary.id && refund.status !== 'failed')
      .reduce((sum, refund) => sum + refund.amount, 0);
    return Math.max(0, Math.round((verifiedCap - committed) * 100) / 100);
  }, [selectedReturnSummary, refunds]);
  const amountValue = Number(amountInput);
  const maxRefundAmount = selectedOrderSummary
    ? Math.min(selectedOrderSummary.remainingRefundable, selectedReturnBalance ?? selectedOrderSummary.remainingRefundable)
    : 0;
  const validRefundAmount = Number.isFinite(amountValue) && amountValue > 0 && amountValue <= maxRefundAmount;

  const canUseRazorpayForOrder = (ord: { paymentMethod?: string; paymentStatus?: string; paymentId?: string } | null | undefined) =>
    Boolean(
      razorpayConfigured &&
      ord &&
      ord.paymentMethod !== 'COD' &&
      (ord.paymentStatus === 'Paid' || ord.paymentStatus === 'Partially Refunded') &&
      ord.paymentId
    );

  const openModalForReturn = (ret?: ReturnRequest | null) => {
    setFormError('');
    setReferenceId('');
    setReconcileCodCollection(false);
    setIdempotencyKey(createIdempotencyKey());
    if (ret) {
      setSelectedReturnId(ret.id);
      setSelectedOrderId(ret.orderId);
      const ord = refundableOrders.find((o) => o.orderId === ret.orderId);
      const canRazorpay = canUseRazorpayForOrder(ord);
      setMode(canRazorpay ? 'razorpay' : 'manual');
      setMethod(
        canRazorpay
          ? 'razorpay'
          : ord?.paymentMethod === 'COD'
            ? 'manual_cod'
            : 'manual_bank'
      );
      const verifiedCap = getReturnVerifiedCap(ret);
      const alreadyCommitted = refunds
        .filter((refund) => refund.returnId === ret.id && refund.status !== 'failed')
        .reduce((sum, refund) => sum + refund.amount, 0);
      const verifiedOutstanding = Math.max(0, Math.round((verifiedCap - alreadyCommitted) * 100) / 100);
      const capped = ord
        ? Math.min(verifiedOutstanding, ord.remainingRefundable)
        : verifiedOutstanding;
      setAmountInput(String(capped));
      if (capped <= 0) {
        setFormError('This return already has pending, processing, or completed refunds covering its full verified balance.');
      }
      setNotes(`Refund for return ${ret.id} (${humanize(ret.reason)})`);
      setMarkCompleted(true);
    } else {
      const firstEligible = refundableOrders.find((o) => o.remainingRefundable > 0);
      setSelectedReturnId('');
      setSelectedOrderId(firstEligible?.orderId || '');
      const canRazorpay = canUseRazorpayForOrder(firstEligible);
      setMode(canRazorpay ? 'razorpay' : 'manual');
      setMethod(
        canRazorpay
          ? 'razorpay'
          : firstEligible?.paymentMethod === 'COD'
            ? 'manual_cod'
            : 'manual_bank'
      );
      setAmountInput(firstEligible ? String(firstEligible.remainingRefundable) : '');
      setNotes('');
      setMarkCompleted(true);
    }
    setModalOpen(true);
  };

  useEffect(() => {
    if (preselectedReturn) {
      openModalForReturn(preselectedReturn);
      onClearPreselectedReturn?.();
    }
  }, [preselectedReturn]);

  const handleOrderSelect = (orderId: string) => {
    setSelectedOrderId(orderId);
    setFormError('');
    setReconcileCodCollection(false);
    setIdempotencyKey(createIdempotencyKey());
    const matchedReturn = eligibleReturns.find((r) => r.orderId === orderId);
    setSelectedReturnId(matchedReturn?.id || '');
    const ord = refundableOrders.find((o) => o.orderId === orderId);
    if (ord) {
      const canRazorpay = canUseRazorpayForOrder(ord);
      setMode(canRazorpay ? 'razorpay' : 'manual');
      setMethod(canRazorpay ? 'razorpay' : ord.paymentMethod === 'COD' ? 'manual_cod' : 'manual_bank');
      let suggested = ord.remainingRefundable;
      if (matchedReturn) {
        const verifiedCap = getReturnVerifiedCap(matchedReturn);
        const committed = refunds
          .filter((rf) => rf.returnId === matchedReturn.id && rf.status !== 'failed')
          .reduce((sum, rf) => sum + rf.amount, 0);
        suggested = Math.min(Math.max(0, Math.round((verifiedCap - committed) * 100) / 100), ord.remainingRefundable);
      }
      setAmountInput(String(suggested));
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!selectedOrderSummary) {
      setFormError('Select an eligible order to refund.');
      return;
    }
    const amt = Number(amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Enter a valid positive refund amount.');
      return;
    }
    if (amt > selectedOrderSummary.remainingRefundable) {
      setFormError(
        `Amount cannot exceed remaining refundable balance (${money(selectedOrderSummary.remainingRefundable)}).`
      );
      return;
    }
    if (selectedReturnBalance !== null && amt > selectedReturnBalance) {
      setFormError(`Amount cannot exceed this inspected return’s outstanding verified balance (${money(selectedReturnBalance)}).`);
      return;
    }
    if (
      selectedOrderSummary.paymentMethod === 'COD' &&
      selectedOrderSummary.paymentStatus === 'Pending COD' &&
      !reconcileCodCollection
    ) {
      setFormError('Confirm COD cash collection on this delivered order before issuing a manual refund.');
      return;
    }
    if (mode === 'manual' && markCompleted) {
      const trimmedRef = referenceId.trim();
      const trimmedNotes = notes.trim();
      if (method === 'manual_bank' && trimmedRef.length < 3) {
        setFormError('Provide a valid bank / NEFT / UPI transaction reference ID (at least 3 characters).');
        return;
      }
      const hasExplicitNote = trimmedNotes.length >= 5 && !/^Refund for return\s+/i.test(trimmedNotes);
      if (method === 'manual_cod' && trimmedRef.length < 3 && !hasExplicitNote) {
        setFormError('Provide a payout reference ID (at least 3 characters) or an explicit completion note.');
        return;
      }
    }

    setSubmitting(true);
    const result = await onProcessRefund({
      orderId: selectedOrderSummary.orderId,
      returnId: selectedReturnId || undefined,
      mode,
      method,
      amount: amt,
      idempotencyKey,
      referenceId: referenceId.trim() || undefined,
      notes: notes.trim() || undefined,
      markCompleted: mode === 'manual' ? markCompleted : undefined,
      reconcileCodCollection: reconcileCodCollection || undefined
    });
    setSubmitting(false);
    if (result.ok) {
      setOutcomeBanner({
        tone: mode === 'razorpay' ? 'warning' : markCompleted ? 'success' : 'warning',
        title:
          mode === 'razorpay'
            ? `Razorpay refund submitted for Order #${selectedOrderSummary.orderId}`
            : markCompleted
              ? `Manual refund of ${money(amt)} completed`
              : `Manual refund of ${money(amt)} queued as Pending`,
        detail:
          mode === 'razorpay'
            ? 'Use Reconcile Status in the ledger below if gateway confirmation remains processing.'
            : `Order #${selectedOrderSummary.orderId} · Key ${idempotencyKey}`
      });
      setModalOpen(false);
    } else {
      const exactError = result.error || 'Refund submission was rejected or remains unconfirmed. Check the refund ledger before retrying.';
      setFormError(exactError);
      setOutcomeBanner({
        tone: 'error',
        title: `Refund request for Order #${selectedOrderSummary.orderId} could not be confirmed`,
        detail: exactError
      });
    }
  };

  const handleCompleteManual = async (refAndNote: string) => {
    if (!completeTarget) return;
    setUpdatingRefundId(completeTarget.id);
    const trimmed = refAndNote.trim();
    const result = await onUpdateRefund(completeTarget.id, {
      status: 'manually_completed',
      referenceId: trimmed.slice(0, 80),
      notes: trimmed
    });
    setUpdatingRefundId('');
    if (result.ok) {
      setOutcomeBanner({
        tone: 'success',
        title: `Refund ${completeTarget.id} marked manually completed`,
        detail: `Payout of ${money(completeTarget.amount)} recorded for Order #${completeTarget.orderId}.`
      });
      setCompleteTarget(null);
    } else if (result.error) {
      setOutcomeBanner({
        tone: 'error',
        title: `Could not complete refund ${completeTarget.id}`,
        detail: result.error
      });
    }
  };

  const handleFailRefund = async (reason: string) => {
    if (!failTarget) return;
    setUpdatingRefundId(failTarget.id);
    const result = await onUpdateRefund(failTarget.id, {
      status: 'failed',
      notes: reason.trim()
    });
    setUpdatingRefundId('');
    if (result.ok) {
      setOutcomeBanner({
        tone: 'warning',
        title: `Refund ${failTarget.id} marked failed`,
        detail: `Eligible balance for Order #${failTarget.orderId} has been released for retry.`
      });
      setFailTarget(null);
    } else {
      setOutcomeBanner({
        tone: 'error',
        title: `Could not mark refund ${failTarget.id} as failed`,
        detail: result.error || 'Verify refund state via Reconcile Status before closing.'
      });
      setFailTarget(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return refunds.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return [
        r.id,
        r.orderId,
        r.returnId || '',
        r.customerName,
        r.customerEmail,
        r.paymentId || '',
        r.gatewayRefundId || '',
        r.referenceId || ''
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [refunds, search, statusFilter]);

  const cardClass =
    'min-w-0 rounded-2xl border border-[#eadfd5] bg-white shadow-[0_8px_24px_rgba(47,20,20,.035)]';
  if (loadError && !data && !loading) {
    return <section role="alert" className="rounded-2xl bg-rose-50 p-5 text-sm text-rose-900">
      <h2 className="font-semibold">Refund records could not be loaded</h2>
      <p className="mt-1">{loadError}</p>
    </section>;
  }
  const refundStatuses = (['pending', 'processing', 'successful', 'manually_completed', 'failed'] as const).map((status) => ({
    label: humanize(status), value: refunds.filter((refund) => refund.status === status).length,
    color: status === 'failed' ? 'bg-rose-600' : status === 'successful' || status === 'manually_completed' ? 'bg-emerald-600' : 'bg-[#742D49]'
  }));
  const monthlyRefunds = Object.entries(refunds.reduce<Record<string, number>>((totals, refund) => {
    if (refund.status !== 'successful' && refund.status !== 'manually_completed') return totals;
    const date = new Date(refund.completedAt || refund.createdAt);
    if (!Number.isNaN(date.getTime())) {
      const month = date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      totals[month] = (totals[month] || 0) + refund.amount;
    }
    return totals;
  }, {})).map(([label, value]) => ({ label, value: Math.round(value), color: 'bg-[#C5A46D]' }));
  const channelRefundVolume = Object.entries(refunds.reduce<Record<string, number>>((totals, refund) => {
    const channelLabel = humanize(refund.method);
    totals[channelLabel] = (totals[channelLabel] || 0) + Number(refund.amount || 0);
    return totals;
  }, {})).map(([label, value]) => ({ label, value: Math.round(value), color: 'bg-[#C5A46D]' }));

  return (
    <>
      {loadError && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Showing the last loaded refund data. Refresh failed: {loadError}</p>}
      {/* KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className={`${cardClass} p-5`}>
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#96847a]">Total Refunded</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#3b191e]">
            {loading && !stats ? '—' : money(stats?.totalRefundedAmount ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#8b7a71]">
            {(stats?.successfulRefunds ?? 0) + (stats?.manualCompletedRefunds ?? 0)} settled payouts
          </p>
        </article>
        <article className={`${cardClass} p-5`}>
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#96847a]">Pending / Processing</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-700">
            {loading && !stats ? '—' : (stats?.pendingRefunds ?? 0) + (stats?.processingRefunds ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#8b7a71]">
            {stats?.processingRefunds ?? 0} awaiting gateway · {stats?.pendingRefunds ?? 0} manual pending
          </p>
        </article>
        <article className={`${cardClass} p-5`}>
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#96847a]">Returns Ready for Refund</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#5b112b]">
            {eligibleReturns.length}
          </p>
          <p className="mt-1 text-[11px] text-[#8b7a71]">
            {eligibleReturns.length === 0 && (stats?.pendingRefunds ?? 0) > 0
              ? `${stats?.pendingRefunds} queued refund awaiting payout confirmation`
              : 'Inspected returns awaiting payout'}
          </p>
        </article>
        <article className={`${cardClass} p-5`}>
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#96847a]">Razorpay Refund API</p>
          <p className={`mt-2 text-base font-bold ${razorpayConfigured ? 'text-emerald-700' : 'text-amber-800'}`}>
            {razorpayConfigured ? 'Razorpay Gateway Ready' : 'Manual Fallback Active'}
          </p>
          <p className="mt-1 text-[11px] text-[#8b7a71]">
            {razorpayConfigured ? 'Direct gateway & manual COD tracking' : 'Configure .env keys for live Razorpay API'}
          </p>
        </article>
      </section>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <ModuleDistribution title="Refund status distribution" items={refundStatuses} />
        <ModuleDistribution
          title={monthlyRefunds.length > 0 ? 'Settled refunds by month' : 'Refund exposure by channel'}
          items={monthlyRefunds.length > 0 ? monthlyRefunds : channelRefundVolume}
          unit="₹"
        />
      </div>

      {outcomeBanner && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
            outcomeBanner.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : outcomeBanner.tone === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <div>
            <p className="font-semibold">{outcomeBanner.title}</p>
            <p className="mt-0.5 text-[11px] opacity-85">{outcomeBanner.detail}</p>
          </div>
          <button
            type="button"
            aria-label="Dismiss refund notice"
            onClick={() => setOutcomeBanner(null)}
            className="rounded-full p-1 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <section className={cardClass}>
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">
              Verified payouts &amp; COD tracking
            </p>
            <h2 className="mt-1 font-serif text-2xl text-[#3b191e]">Refund ledger &amp; processing</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(search || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e7dbd0] px-3 py-1.5 text-[11px] font-semibold text-[#6b5a52] hover:bg-[#faf4ef]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => {
                const csvCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
                const rows = [
                  ['Refund ID', 'Order ID', 'Return ID', 'Customer', 'Method', 'Amount', 'Status', 'Payment ID', 'Gateway Refund ID', 'Gateway Status', 'Reference ID', 'Idempotency Key', 'Processed By', 'Created At', 'Completed At'],
                  ...filtered.map((r) => [
                    r.id,
                    r.orderId,
                    r.returnId || '',
                    r.customerName,
                    humanize(r.method),
                    r.amount,
                    humanize(r.status),
                    r.paymentId || '',
                    r.gatewayRefundId || '',
                    r.gatewayStatus || '',
                    r.referenceId || '',
                    r.idempotencyKey,
                    r.processedBy || '',
                    r.createdAt,
                    r.completedAt || ''
                  ])
                ];
                const blob = new Blob([`\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = `vyora-refunds-${new Date().toISOString().slice(0, 10)}.csv`;
                anchor.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e7dbd0] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#5b112b] hover:bg-[#faf4ef] disabled:opacity-45"
            >
              <Download className="h-3 w-3" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => openModalForReturn(null)}
              className="inline-flex items-center gap-2 rounded-full bg-[#5b112b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#42101f]"
            >
              <Plus className="h-3.5 w-3.5" />
              Issue refund
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col gap-3 border-y border-[#eee4dc] bg-[#fdfbf9] p-4 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9c8980]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search refund ID, order ID, return ID, customer or gateway ref…"
              className="w-full rounded-full border border-[#e9ded5] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#9a5d69]"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'pending', 'processing', 'successful', 'manually_completed', 'failed'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                    statusFilter === st
                      ? 'bg-[#5b112b] text-white'
                      : 'border border-[#e9ded5] bg-white text-[#6a5850] hover:bg-[#faf4ef]'
                  }`}
                >
                  {st === 'all' ? 'All' : humanize(st)}
                </button>
              )
            )}
          </div>
        </div>

        {/* Refund Ledger Mobile Cards (< md) */}
        <div className="divide-y divide-[#f1e9e2] md:hidden">
          {loading && !data ? (
            <p className="px-4 py-12 text-center text-xs text-[#8e7d74]">Loading refund ledger…</p>
          ) : filtered.length === 0 && refunds.length === 0 && !search && statusFilter === 'all' ? (
            <p className="px-4 py-12 text-center text-xs text-[#8e7d74]">
              No refund records yet. Process a refund from an inspected return or click &ldquo;Issue refund&rdquo;.
            </p>
          ) : filtered.length === 0 ? (
            <p className="px-4 py-12 text-center text-xs text-[#8e7d74]">
              No refund records match the current search or status filter.
            </p>
          ) : (
            filtered.map((r) => (
              <article key={r.id} className="space-y-3 p-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-[#4c2226]">{r.id}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[#7c6a61]">
                      Order #{r.orderId}
                      {r.returnId ? ` · ${r.returnId}` : ''}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#9a887e]">{dateTimeLabel(r.createdAt)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusBadge(r.status)}`}
                    >
                      {humanize(r.status)}
                    </span>
                    {r.gatewayStatus && (
                      <p className="mt-1 text-[10px] text-[#8c7b72]">GW: {r.gatewayStatus}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#3d302b]">{r.customerName}</p>
                    <p className="mt-0.5 truncate text-[10px] text-[#8d7c72]">{r.customerEmail || '—'}</p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-[#3d302b]">
                    {money(r.amount)}
                  </span>
                </div>

                <div className="rounded-xl bg-[#faf6f2] px-3 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#3d302b]">{humanize(r.method)}</span>
                    <span className="font-mono text-[10px] text-[#7c6a61]">
                      {r.gatewayRefundId || r.referenceId || r.paymentId || 'No external ref'}
                    </span>
                  </div>
                  {r.notes && <p className="mt-1 text-[#594842]">{r.notes}</p>}
                  {(r.completedAt || r.processedBy) && (
                    <p className="mt-0.5 text-[10px] text-[#9a887e]">
                      {r.completedAt ? `Completed ${dateTimeLabel(r.completedAt)}` : `By ${r.processedBy}`}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setInspectRefundId(r.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#e7dbd0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5b112b] hover:bg-[#faf4ef]"
                  >
                    <Eye className="h-3 w-3" />
                    Details
                  </button>
                  {r.method === 'razorpay' &&
                    (r.status === 'processing' || (r.status === 'failed' && Boolean(r.gatewayRefundId || r.gatewayStatus === 'unconfirmed'))) && (
                    <>
                      <button
                        type="button"
                        disabled={updatingRefundId === r.id}
                        onClick={async () => {
                          setUpdatingRefundId(r.id);
                          const result = await onSyncRazorpayRefund(r.id);
                          setUpdatingRefundId('');
                          setOutcomeBanner(
                            result.ok
                              ? {
                                  tone: 'success',
                                  title: `Reconciled gateway status for ${r.id}`,
                                  detail: 'Latest Razorpay refund status has been synced with the ledger.'
                                }
                              : {
                                  tone: 'error',
                                  title: `Could not sync ${r.id} with Razorpay`,
                                  detail: result.error || 'The refund remains safely locked until Razorpay confirms status.'
                                }
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-55"
                      >
                        <RefreshCw className={`h-3 w-3 ${updatingRefundId === r.id ? 'animate-spin' : ''}`} />
                        Reconcile Status
                      </button>
                      {r.status === 'processing' && !r.gatewayRefundId && r.gatewayStatus === 'unconfirmed' && (
                        <button
                          type="button"
                          disabled={updatingRefundId === r.id}
                          onClick={() => setFailTarget(r)}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-55"
                        >
                          <XCircle className="h-3 w-3" />
                          Mark Failed
                        </button>
                      )}
                    </>
                  )}
                  {r.method !== 'razorpay' && (r.status === 'pending' || r.status === 'processing') && (
                    <button
                      type="button"
                      disabled={updatingRefundId === r.id}
                      onClick={() => setCompleteTarget(r)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#5b112b] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#42101f] disabled:opacity-55"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Complete Payout
                    </button>
                  )}
                  {r.method !== 'razorpay' && (r.status === 'pending' || r.status === 'processing') && (
                    <button
                      type="button"
                      disabled={updatingRefundId === r.id}
                      onClick={() => setFailTarget(r)}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-55"
                    >
                      <XCircle className="h-3 w-3" />
                      Mark Failed
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </div>

        {/* Refund Ledger Table (Desktop >= md) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[900px] text-left">
            <thead className="border-b border-[#eee4dc] bg-[#fcf9f6] text-[10px] uppercase tracking-[.14em] text-[#897970]">
              <tr>
                <th className="px-4 py-3 font-semibold">Refund / Order</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Method &amp; Reference</th>
                <th className="px-4 py-3 font-semibold text-right">Amount</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Notes &amp; Audit</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1e9e2]">
              {loading && !data ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-xs text-[#8e7d74]">
                    Loading refund ledger…
                  </td>
                </tr>
              ) : filtered.length === 0 && refunds.length === 0 && !search && statusFilter === 'all' ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-xs text-[#8e7d74]">
                    No refund records yet. Process a refund from an inspected return or click &ldquo;Issue refund&rdquo;.
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-xs text-[#8e7d74]">
                    No refund records match the current search or status filter.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="text-xs transition hover:bg-[#fdfaf7]">
                    <td className="px-4 py-3.5">
                      <p className="font-mono font-bold text-[#4c2226]">{r.id}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#7c6a61]">
                        Order #{r.orderId}
                        {r.returnId ? ` · ${r.returnId}` : ''}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#9a887e]">{dateTimeLabel(r.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#3d302b]">{r.customerName}</p>
                      <p className="mt-0.5 text-[10px] text-[#8d7c72]">{r.customerEmail || '—'}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#3d302b]">{humanize(r.method)}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#7c6a61]">
                        {r.gatewayRefundId || r.referenceId || r.paymentId || 'No external ref'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums text-[#3d302b]">
                      {money(r.amount)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${statusBadge(r.status)}`}
                      >
                        {humanize(r.status)}
                      </span>
                      {r.gatewayStatus && (
                        <p className="mt-1 text-[10px] text-[#8c7b72]">GW: {r.gatewayStatus}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 max-w-[240px]">
                      <p className="line-clamp-2 text-[11px] text-[#594842]">{r.notes || '—'}</p>
                      <p className="mt-0.5 text-[10px] text-[#9a887e]">
                        {r.completedAt
                          ? `Completed ${dateTimeLabel(r.completedAt)}`
                          : r.processedBy
                            ? `By ${r.processedBy}`
                            : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectRefundId(r.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#e7dbd0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5b112b] hover:bg-[#faf4ef]"
                        >
                          <Eye className="h-3 w-3" />
                          Details
                        </button>
                        {r.method === 'razorpay' &&
                          (r.status === 'processing' || (r.status === 'failed' && Boolean(r.gatewayRefundId || r.gatewayStatus === 'unconfirmed'))) && (
                          <>
                            <button
                              type="button"
                              disabled={updatingRefundId === r.id}
                              onClick={async () => {
                                setUpdatingRefundId(r.id);
                                const result = await onSyncRazorpayRefund(r.id);
                                setUpdatingRefundId('');
                                setOutcomeBanner(
                                  result.ok
                                    ? {
                                        tone: 'success',
                                        title: `Reconciled gateway status for ${r.id}`,
                                        detail: 'Latest Razorpay refund status has been synced with the ledger.'
                                      }
                                    : {
                                        tone: 'error',
                                        title: `Could not sync ${r.id} with Razorpay`,
                                        detail: result.error || 'The refund remains safely locked until Razorpay confirms status.'
                                      }
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-55"
                            >
                              <RefreshCw className={`h-3 w-3 ${updatingRefundId === r.id ? 'animate-spin' : ''}`} />
                              Reconcile Status
                            </button>
                            {r.status === 'processing' && !r.gatewayRefundId && r.gatewayStatus === 'unconfirmed' && (
                              <button
                                type="button"
                                disabled={updatingRefundId === r.id}
                                onClick={() => setFailTarget(r)}
                                title="Verify absence on Razorpay and close as failed"
                                className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-55"
                              >
                                <XCircle className="h-3 w-3" />
                                Mark Failed
                              </button>
                            )}
                          </>
                        )}
                        {r.method !== 'razorpay' && (r.status === 'pending' || r.status === 'processing') && (
                          <button
                            type="button"
                            disabled={updatingRefundId === r.id}
                            onClick={() => setCompleteTarget(r)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#5b112b] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#42101f] disabled:opacity-55"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Complete Payout
                          </button>
                        )}
                        {r.method !== 'razorpay' && (r.status === 'pending' || r.status === 'processing') && (
                          <button
                            type="button"
                            disabled={updatingRefundId === r.id}
                            onClick={() => setFailTarget(r)}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-55"
                          >
                            <XCircle className="h-3 w-3" />
                            Mark Failed
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Rollback & Unmatched Gateway Refunds Reconciliation */}
      {(rollbackRefunds.length > 0 || unmatchedGatewayRefunds.length > 0) && (
        <div className="grid gap-4 xl:grid-cols-2">
          {rollbackRefunds.length > 0 && (
            <section className={`${cardClass} p-5 space-y-3`}>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">Checkout failure protection</p>
                <h3 className="mt-1 font-serif text-xl text-[#3b191e]">Automatic payment rollback refunds ({rollbackRefunds.length})</h3>
              </div>
              <div className="space-y-2.5">
                {rollbackRefunds.map((rb) => (
                  <div key={rb.id} className="rounded-xl border border-[#eee4dc] bg-[#fdfbf9] p-3.5 text-xs flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-[#4c2226]">{rb.id} · {money(rb.amount)}</p>
                      <p className="text-[11px] text-[#7c6a61] break-all">
                        Payment: {rb.paymentId} {rb.customerName ? `· ${rb.customerName}` : ''}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#8d7c72]">
                        {rb.gatewayRefundId ? `Gateway: ${rb.gatewayRefundId}` : rb.lastError || `Status: ${rb.status}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${rb.status === 'refunded' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : rb.status === 'failed' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                        {rb.status}
                      </span>
                      {rb.status !== 'refunded' && (
                        <button
                          type="button"
                          disabled={reconcilingExtraId === rb.id}
                          onClick={async () => {
                            setReconcilingExtraId(rb.id);
                            const res = await onReconcileRollbackRefund(rb.id);
                            setReconcilingExtraId('');
                            setOutcomeBanner(
                              res.ok
                                ? { tone: 'success', title: `Rollback refund ${rb.id} reconciled`, detail: 'Gateway status updated.' }
                                : { tone: 'error', title: `Could not reconcile rollback ${rb.id}`, detail: res.error || 'Gateway error' }
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-55"
                        >
                          <RefreshCw className={`h-3 w-3 ${reconcilingExtraId === rb.id ? 'animate-spin' : ''}`} />
                          Reconcile
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {unmatchedGatewayRefunds.length > 0 && (
            <section className={`${cardClass} p-5 space-y-3`}>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#96847a]">Webhook &amp; gateway audit</p>
                <h3 className="mt-1 font-serif text-xl text-[#3b191e]">External Razorpay refunds ({unmatchedGatewayRefunds.length})</h3>
              </div>
              <div className="space-y-2.5">
                {unmatchedGatewayRefunds.map((ext) => (
                  <div key={ext.id} className="rounded-xl border border-[#eee4dc] bg-[#fdfbf9] p-3.5 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono font-bold text-[#4c2226]">{ext.id} · {money(ext.amount)}</p>
                        <p className="text-[11px] text-[#7c6a61] break-all">
                          Payment: {ext.paymentId || '—'} · GW: {ext.gatewayStatus}
                          {ext.orderId ? ` · Order #${ext.orderId}` : ''}
                        </p>
                      </div>
                      {ext.reconciledRefundId ? (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                          Linked → {ext.reconciledRefundId}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReconcileUnmatchedId(ext.id);
                            setUnmatchedOrderInput(ext.orderId || '');
                            setUnmatchedRefundInput('');
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#5b112b] bg-white px-3 py-1 text-[11px] font-semibold text-[#5b112b] hover:bg-[#5b112b] hover:text-white"
                        >
                          Link &amp; Reconcile
                        </button>
                      )}
                    </div>
                    {reconcileUnmatchedId === ext.id && !ext.reconciledRefundId && (
                      <div className="rounded-lg border border-[#e7dbd0] bg-white p-3 space-y-2">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            value={unmatchedRefundInput}
                            onChange={(e) => setUnmatchedRefundInput(e.target.value)}
                            placeholder="Existing Refund ID (RFD-...) optional"
                            className="rounded-lg border border-[#e7dbd0] px-2.5 py-1.5 font-mono text-[11px]"
                          />
                          <input
                            value={unmatchedOrderInput}
                            onChange={(e) => setUnmatchedOrderInput(e.target.value)}
                            placeholder="Or Order ID (VYO-...)"
                            className="rounded-lg border border-[#e7dbd0] px-2.5 py-1.5 font-mono text-[11px]"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReconcileUnmatchedId(null)}
                            className="rounded-full px-3 py-1 text-[11px] text-[#6b5a52] hover:bg-[#f7f1ec]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={reconcilingExtraId === ext.id}
                            onClick={async () => {
                              setReconcilingExtraId(ext.id);
                              const res = await onReconcileUnmatchedRefund(ext.id, {
                                refundId: unmatchedRefundInput.trim() || undefined,
                                orderId: unmatchedOrderInput.trim() || undefined
                              });
                              setReconcilingExtraId('');
                              if (res.ok) {
                                setReconcileUnmatchedId(null);
                                setOutcomeBanner({
                                  tone: 'success',
                                  title: `Reconciled external refund ${ext.id}`,
                                  detail: 'Internal refund ledger and order balance updated.'
                                });
                              } else {
                                setOutcomeBanner({
                                  tone: 'error',
                                  title: `Could not reconcile ${ext.id}`,
                                  detail: res.error || 'Provide a valid internal refund or order ID.'
                                });
                              }
                            }}
                            className="rounded-full bg-[#5b112b] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#42101f]"
                          >
                            Confirm Link
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Process Refund Modal */}
      {modalOpen && (
        <div
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submitting) setModalOpen(false);
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#1b0c0e]/55 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            role="dialog"
            aria-modal="true"
            className="my-auto w-full max-w-xl rounded-2xl border border-white/60 bg-[#fffdfa] p-5 shadow-2xl sm:p-7"
          >
            <form onSubmit={(e) => void handleSubmitRefund(e)} className="space-y-4">
              <div className="flex items-start justify-between gap-4 border-b border-[#eee4dc] pb-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#a88243]">
                    Refund authorization
                  </p>
                  <h3 className="mt-1 font-serif text-2xl text-[#341016]">Issue customer refund</h3>
                </div>
                <button
                  type="button"
                  aria-label="Close refund dialog"
                  onClick={() => !submitting && setModalOpen(false)}
                  className="rounded-full p-2 text-[#806f65] hover:bg-[#f5eee8]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <label className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                Eligible Order *
                <select
                  required
                  value={selectedOrderId}
                  onChange={(e) => handleOrderSelect(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#e7dbd0] bg-[#fdfbf9] px-3 py-2.5 text-xs text-[#30231f] outline-none focus:border-[#8c3448]"
                >
                  <option value="">Select a paid or delivered order…</option>
                  {refundableOrders
                    .filter((o) => o.remainingRefundable > 0)
                    .map((ord) => (
                      <option key={ord.orderId} value={ord.orderId}>
                        #{ord.orderId} — {ord.customerName} ({ord.paymentMethod} · Remaining {money(ord.remainingRefundable)})
                      </option>
                    ))}
                </select>
              </label>

              {selectedOrderSummary && (
                <div className="space-y-3 rounded-xl bg-[#f8f3ee] p-4 text-xs">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-[.08em] text-[#96847a]">Customer</span>
                      <p className="mt-0.5 font-semibold text-[#3d302b]">{selectedOrderSummary.customerName}</p>
                      <p className="mt-0.5 break-all text-[11px] text-[#7c6a61]">{selectedOrderSummary.customerEmail || 'No email recorded'}</p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-[.08em] text-[#96847a]">Payment</span>
                      <p className="mt-0.5 font-semibold text-[#3d302b]">{selectedOrderSummary.paymentMethod} · {selectedOrderSummary.paymentStatus}</p>
                      <p className="mt-0.5 break-all font-mono text-[10px] text-[#7c6a61]">{selectedOrderSummary.paymentId ? `Ref ${selectedOrderSummary.paymentId}` : 'No gateway payment reference'}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-white/80 p-3">
                  <div>
                    <span className="text-[10px] uppercase tracking-[.08em] text-[#96847a]">Order Paid</span>
                    <p className="mt-0.5 font-mono font-bold text-[#3d302b]">
                      {money(selectedOrderSummary.orderTotal)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-[.08em] text-[#96847a]">Already Refunded</span>
                    <p className="mt-0.5 font-mono font-semibold text-emerald-700">
                      {money(selectedOrderSummary.alreadyRefunded + selectedOrderSummary.pendingOrProcessing)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-[.08em] text-[#96847a]">Max Refundable</span>
                    <p className="mt-0.5 font-mono font-bold text-[#5b112b]">
                      {money(selectedOrderSummary.remainingRefundable)}
                    </p>
                  </div>
                  </div>
                </div>
              )}

              {eligibleReturns.some((r) => r.orderId === selectedOrderId) && (
                <label className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                  Linked Return Request (Optional)
                  <select
                    value={selectedReturnId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedReturnId(nextId);
                      const matched = eligibleReturns.find((r) => r.id === nextId);
                      if (!matched && selectedOrderSummary) setAmountInput(String(selectedOrderSummary.remainingRefundable));
                      if (matched && selectedOrderSummary) {
                        const verifiedCap = getReturnVerifiedCap(matched);
                        const committed = refunds
                          .filter((refund) => refund.returnId === matched.id && refund.status !== 'failed')
                          .reduce((sum, refund) => sum + refund.amount, 0);
                        const amountCap = Math.min(
                          selectedOrderSummary.remainingRefundable,
                          Math.max(0, Math.round((verifiedCap - committed) * 100) / 100)
                        );
                        setAmountInput(String(amountCap));
                      }
                    }}
                    className="mt-1.5 w-full rounded-lg border border-[#e7dbd0] bg-[#fdfbf9] px-3 py-2.5 text-xs text-[#30231f] outline-none focus:border-[#8c3448]"
                  >
                    <option value="">Standalone order refund</option>
                    {eligibleReturns
                      .filter((r) => r.orderId === selectedOrderId)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.id} — Est. {money(r.estimatedRefundAmount)} ({humanize(r.reason)})
                        </option>
                      ))}
                  </select>
                </label>
              )}

              {selectedReturnSummary && (
                <div className="rounded-xl bg-[#32101E] p-3 text-xs text-white">
                  <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#e6c98e]">Inspected return balance</p>
                  <div className="mt-2 flex flex-wrap justify-between gap-2">
                    <span>{selectedReturnSummary.id} · {humanize(selectedReturnSummary.reason)} · Estimate {money(selectedReturnSummary.estimatedRefundAmount)}</span>
                    <strong className="font-mono">Available {money(selectedReturnBalance ?? 0)}</strong>
                  </div>
                  <p className="mt-1 text-[10px] text-white/70">Available balance excludes existing pending, processing and completed refunds for this return.</p>
                </div>
              )}

              {/* Execution mode */}
              <div className="space-y-2">
                <span className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                  Refund Method *
                </span>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={!canUseRazorpayForOrder(selectedOrderSummary)}
                    onClick={() => {
                      setMode('razorpay');
                      setMethod('razorpay');
                    }}
                    className={`rounded-xl border p-3 text-left text-xs transition ${
                      mode === 'razorpay'
                        ? 'border-[#5b112b] bg-[#5b112b]/5 text-[#3b191e]'
                        : 'border-[#e7dbd0] bg-white text-[#6f5e56]'
                    } disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CreditCard className="h-3.5 w-3.5 text-[#7a1438]" />
                      Razorpay Gateway
                    </div>
                    <p className="mt-1 text-[10px] text-[#8d7c72]">
                      {!razorpayConfigured
                        ? 'Razorpay keys not configured'
                        : selectedOrderSummary?.paymentMethod === 'COD'
                          ? 'Unavailable for COD orders'
                          : !['Paid', 'Partially Refunded'].includes(selectedOrderSummary?.paymentStatus || '') || !selectedOrderSummary?.paymentId
                            ? 'Requires a captured online payment'
                            : 'Direct Razorpay gateway refund'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('manual');
                      setMethod(selectedOrderSummary?.paymentMethod === 'COD' ? 'manual_cod' : 'manual_bank');
                    }}
                    className={`rounded-xl border p-3 text-left text-xs transition ${
                      mode === 'manual'
                        ? 'border-[#5b112b] bg-[#5b112b]/5 text-[#3b191e]'
                        : 'border-[#e7dbd0] bg-white text-[#6f5e56]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <Wallet className="h-3.5 w-3.5 text-[#7a1438]" />
                      Manual Refund Tracking
                    </div>
                    <p className="mt-1 text-[10px] text-[#8d7c72]">
                      COD payout or manual NEFT / UPI reference
                    </p>
                  </button>
                </div>
              </div>

              {mode === 'manual' && !razorpayConfigured && selectedOrderSummary?.paymentMethod !== 'COD' && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    Razorpay Sandbox credentials are not configured, so automatic gateway refunds are disabled. Manual tracking never fabricates gateway status.
                  </span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                  Refund Amount (₹) *
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    max={maxRefundAmount || undefined}
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    aria-describedby="refund-amount-help"
                    className="mt-1.5 w-full rounded-lg border border-[#e7dbd0] bg-[#fdfbf9] px-3 py-2.5 font-mono text-xs text-[#30231f] outline-none focus:border-[#8c3448]"
                  />
                  <span id="refund-amount-help" className="mt-1 block text-[10px] font-normal normal-case tracking-normal text-[#8d7c72]">Enter a partial or full amount up to {money(maxRefundAmount)}. Amounts above order or verified return balance are rejected.</span>
                </label>

                {mode === 'manual' && (
                  <label className="text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                    Payout Channel
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value as RefundMethod)}
                      className="mt-1.5 w-full rounded-lg border border-[#e7dbd0] bg-[#fdfbf9] px-3 py-2.5 text-xs text-[#30231f] outline-none focus:border-[#8c3448]"
                    >
                      <option value="manual_cod">COD Cash / Store Credit</option>
                      <option value="manual_bank">Manual Bank / UPI Transfer</option>
                    </select>
                  </label>
                )}
              </div>

              {selectedOrderSummary?.paymentMethod === 'COD' && selectedOrderSummary?.paymentStatus === 'Pending COD' && (
                <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs font-medium text-amber-950">
                  <input
                    type="checkbox"
                    checked={reconcileCodCollection}
                    onChange={(e) => setReconcileCodCollection(e.target.checked)}
                    className="mt-0.5 accent-[#6c2134]"
                  />
                  <span>
                    Confirm COD cash collection on delivered Order #{selectedOrderSummary.orderId} before issuing this manual refund.
                  </span>
                </label>
              )}

              {mode === 'manual' && (
                <>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3b191e]">
                    <input
                      type="checkbox"
                      checked={markCompleted}
                      onChange={(e) => setMarkCompleted(e.target.checked)}
                      className="accent-[#6c2134]"
                    />
                    Mark manual payout completed now (otherwise save as Pending)
                  </label>

                  {markCompleted && (
                    <label className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                      Bank / UPI / Payout Reference ID {method === 'manual_bank' ? '*' : '(or explicit note)'}
                      <input
                        value={referenceId}
                        onChange={(e) => setReferenceId(e.target.value)}
                        placeholder="e.g. UTR-41209841 or COD-CASH-009"
                        className="mt-1.5 w-full rounded-lg border border-[#e7dbd0] bg-[#fdfbf9] px-3 py-2.5 font-mono text-xs text-[#30231f] outline-none focus:border-[#8c3448]"
                      />
                    </label>
                  )}
                </>
              )}

              <label className="block text-[10px] font-semibold uppercase tracking-[.11em] text-[#79675e]">
                Admin Refund Notes
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Reason, partial deduction note, or finance audit remarks…"
                  className="mt-1.5 w-full rounded-lg border border-[#e7dbd0] bg-[#fdfbf9] px-3 py-2.5 text-xs text-[#30231f] outline-none focus:border-[#8c3448]"
                />
              </label>

              {formError && (
                <p role="alert" className="flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {formError}
                </p>
              )}

              <div className="rounded-xl bg-[#f8f3ee] p-3 text-xs">
                <div className="flex items-center justify-between gap-3"><span className="text-[#79675e]">Refund amount</span><strong className="font-mono text-[#32101E]">{Number.isFinite(amountValue) && amountValue > 0 ? money(amountValue) : '—'}</strong></div>
                {selectedOrderSummary && <div className="mt-1 flex items-center justify-between gap-3"><span className="text-[#79675e]">Order balance after this refund</span><strong className="font-mono text-[#32101E]">{money(Math.max(0, selectedOrderSummary.remainingRefundable - (Number.isFinite(amountValue) && amountValue > 0 ? amountValue : 0)))}</strong></div>}
                <p className="mt-2 text-[10px] text-[#8d7c72]">A unique request key prevents duplicate submissions. Keep the ledger reference for reconciliation.</p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setModalOpen(false)}
                    className="rounded-full px-4 py-2 text-xs font-semibold text-[#796b63] hover:bg-[#f7f1ec]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !selectedOrderSummary || !validRefundAmount}
                    className="inline-flex items-center gap-2 rounded-full bg-[#5b112b] px-5 py-2 text-xs font-semibold text-white hover:bg-[#42101f] disabled:opacity-60"
                  >
                    {submitting ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Wallet className="h-3.5 w-3.5" />}
                    {submitting ? 'Processing…' : mode === 'razorpay' ? 'Submit Razorpay Refund' : 'Save Refund'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Refund Detail & Audit Modal */}
      {inspectedRefund && (
        <div
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setInspectRefundId(null);
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#1b0c0e]/55 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            role="dialog"
            aria-modal="true"
            className="my-auto w-full max-w-xl rounded-2xl border border-white/60 bg-[#fffdfa] p-5 shadow-2xl sm:p-7 space-y-4"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#eee4dc] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-[.14em] text-[#a88243]">
                    {inspectedRefund.id}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusBadge(inspectedRefund.status)}`}>
                    {humanize(inspectedRefund.status)}
                  </span>
                </div>
                <h3 className="mt-1 font-serif text-2xl text-[#341016]">
                  {money(inspectedRefund.amount)} · Order #{inspectedRefund.orderId}
                </h3>
                <p className="mt-0.5 text-xs text-[#806f65]">
                  {inspectedRefund.customerName}
                  {inspectedRefund.customerEmail ? ` · ${inspectedRefund.customerEmail}` : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close refund details"
                onClick={() => setInspectRefundId(null)}
                className="rounded-full p-2 text-[#806f65] hover:bg-[#f5eee8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 rounded-xl border border-[#eee4dc] bg-[#fdfbf9] p-4 text-xs sm:grid-cols-2">
              <div>
                <span className="text-[10px] uppercase tracking-[.1em] text-[#96847a]">Channel &amp; Return</span>
                <p className="mt-1 font-semibold text-[#3d302b]">{humanize(inspectedRefund.method)}</p>
                <p className="mt-0.5 font-mono text-[11px] text-[#7c6a61]">
                  {inspectedRefund.returnId ? `Return: ${inspectedRefund.returnId}` : 'Standalone order refund'}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-[.1em] text-[#96847a]">Payment Reference</span>
                <p className="mt-1 break-all font-mono text-[11px] font-semibold text-[#3d302b]">
                  {inspectedRefund.paymentId || 'No online payment ID'}
                </p>
                <p className="mt-0.5 text-[10px] text-[#837168]">
                  Gateway status: {inspectedRefund.gatewayStatus || '—'}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-[.1em] text-[#96847a]">Gateway Refund / Payout Ref</span>
                <p className="mt-1 break-all font-mono text-[11px] font-semibold text-[#3d302b]">
                  {inspectedRefund.gatewayRefundId || inspectedRefund.referenceId || 'Pending reference'}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-[.1em] text-[#96847a]">Idempotency Key</span>
                <p className="mt-1 break-all font-mono text-[11px] text-[#594842]">{inspectedRefund.idempotencyKey}</p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-[.1em] text-[#96847a]">Timestamps</span>
                <p className="mt-1 text-[11px] text-[#594842]">Created: {dateTimeLabel(inspectedRefund.createdAt)}</p>
                <p className="text-[11px] text-[#594842]">
                  {inspectedRefund.completedAt
                    ? `Completed: ${dateTimeLabel(inspectedRefund.completedAt)}`
                    : `Updated: ${dateTimeLabel(inspectedRefund.updatedAt)}`}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-[.1em] text-[#96847a]">Processed By</span>
                <p className="mt-1 text-[11px] font-medium text-[#3d302b]">{inspectedRefund.processedBy || 'System'}</p>
              </div>
              {inspectedRefund.notes && (
                <div className="sm:col-span-2 border-t border-[#eee4dc] pt-2.5">
                  <span className="text-[10px] uppercase tracking-[.1em] text-[#96847a]">Audit Notes</span>
                  <p className="mt-1 text-xs text-[#4b3b35]">{inspectedRefund.notes}</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {inspectedRefund.status === 'failed' && (() => {
                const ord = refundableOrders.find((o) => o.orderId === inspectedRefund.orderId);
                if (!ord || ord.remainingRefundable <= 0) return null;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      const matchedRet = returns.find((item) => item.id === inspectedRefund.returnId) || null;
                      setInspectRefundId(null);
                      if (matchedRet) {
                        openModalForReturn(matchedRet);
                      } else {
                        openModalForReturn(null);
                        handleOrderSelect(inspectedRefund.orderId);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#5b112b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#42101f]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry with New Key
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={() => setInspectRefundId(null)}
                className="rounded-full border border-[#e7dbd0] px-4 py-2 text-xs font-semibold text-[#5b4b44] hover:bg-[#faf4ef]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {completeTarget && (
        <AdminConfirmModal
          open={Boolean(completeTarget)}
          title={`Complete Payout ${completeTarget.id}?`}
          description={`Mark ₹${completeTarget.amount.toLocaleString('en-IN')} refund for Order #${completeTarget.orderId} as manually completed.`}
          confirmLabel="Confirm Payout Completed"
          tone="primary"
          busy={updatingRefundId === completeTarget.id}
          inputLabel="Payout Reference / Note *"
          inputPlaceholder="e.g. UTR 9021849102 — NEFT settled"
          inputRequired
          onConfirm={handleCompleteManual}
          onCancel={() => {
            if (!updatingRefundId) setCompleteTarget(null);
          }}
        />
      )}

      {failTarget && (
        <AdminConfirmModal
          open={Boolean(failTarget)}
          title={`Mark Refund ${failTarget.id} Failed?`}
          description={
            failTarget.method === 'razorpay'
              ? `This will query Razorpay first to confirm no refund exists for Payment ${failTarget.paymentId}, then close ${failTarget.id} as failed and release ₹${failTarget.amount.toLocaleString('en-IN')}.`
              : `Recording failure releases the reserved ₹${failTarget.amount.toLocaleString('en-IN')} balance on Order #${failTarget.orderId} so a retry can be issued.`
          }
          confirmLabel="Mark Failed"
          tone="danger"
          busy={updatingRefundId === failTarget.id}
          inputLabel="Failure Reason *"
          inputPlaceholder="e.g. Verified absent on Razorpay / beneficiary bank rejection"
          inputRequired
          onConfirm={handleFailRefund}
          onCancel={() => {
            if (!updatingRefundId) setFailTarget(null);
          }}
        />
      )}
    </>
  );
};
