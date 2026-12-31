import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Ban, Download, Package, RefreshCw, RotateCcw, Truck, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { api } from '../../lib/api';
import { downloadOrderReceipt } from '../../lib/orderReceipt';
import { Order } from '../../types';
import { ProductImage, getVariantProductImage } from '../common/ProductImage';
import {
  CinematicAmbientDivider,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import { CinematicMaskLine } from '../common/CinematicTypography';
import {
  ReturnRequestModal,
  ReturnStatusTimelineCard,
  getOrderReturnEligibility
} from './ReturnRequestModal';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';

export const MyOrdersPage: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const {
    orders,
    returns,
    rollbackRefunds,
    products,
    refreshOrders,
    refreshReturns,
    createReturnRequest,
    trackOrder,
    setActivePage,
    addToast,
    addToCart,
    setIsCartDrawerOpen
  } = useStore();
  const [filter, setFilter] = useState<'all' | 'active' | 'delivered'>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [returnTargetOrder, setReturnTargetOrder] = useState<Order | null>(null);
  const [cancelTargetOrder, setCancelTargetOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelDetail, setCancelDetail] = useState('');
  const cancelDialogRef = useRef<HTMLElement>(null);

  useAccessibleDialog({
    isOpen: Boolean(cancelTargetOrder),
    containerRef: cancelDialogRef,
    onClose: () => setCancelTargetOrder(null)
  });
  const [cancellationRequests, setCancellationRequests] = useState<{ id: string; order_id: string; reason: string; status: string; admin_note: string; created_at: string }[]>([]);
  const [savingCancellation, setSavingCancellation] = useState(false);

  const refreshCancellationRequests = async () => {
    const response = await api.cancellationRequests();
    setCancellationRequests(response.requests);
  };

  useEffect(() => {
    void refreshCancellationRequests().catch((error: Error) => {
      addToast(`Could not load cancellation requests: ${error.message}`, 'warning');
    });
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshOrders(), refreshReturns(), refreshCancellationRequests()]);
      addToast('Your order and return history is up to date.');
    } catch (error) {
      addToast(`Could not refresh orders: ${(error as Error).message}`, 'warning');
    } finally {
      setIsRefreshing(false);
    }
  };

  const submitCancellationRequest = async () => {
    if (!cancelTargetOrder || !cancelReason) return;
    const reason = `${cancelReason}${cancelDetail.trim() ? `: ${cancelDetail.trim()}` : ''}`;
    if (reason.length < 8) { addToast('Please add a little more detail to your reason.', 'warning'); return; }
    setSavingCancellation(true);
    try {
      await api.createCancellationRequest(cancelTargetOrder.id, reason);
      await refreshCancellationRequests();
      addToast('Cancellation request sent for review. Your order remains active until it is approved.');
      setCancelTargetOrder(null); setCancelReason(''); setCancelDetail('');
    } catch (error) {
      addToast(`Could not submit cancellation request: ${(error as Error).message}`, 'warning');
    } finally { setSavingCancellation(false); }
  };

  const filteredOrders = orders.filter((o) => {
    if (filter === 'active') return o.status !== 'delivered' && o.status !== 'cancelled';
    if (filter === 'delivered') return o.status === 'delivered';
    return true;
  });

  const handleReorder = (order: typeof orders[0]) => {
    let added = 0;
    for (const item of order.items) {
      const product = products.find((candidate) => candidate.id === item.productId);
      if (!product || !product.inStock || product.isActive === false) continue;
      addToCart(product, item.quantity, item.size, item.color);
      added += 1;
    }
    if (added === 0) {
      addToast('These products are no longer available to reorder.', 'warning');
      return;
    }
    setActivePage('shop');
    setIsCartDrawerOpen(true);
    if (added < order.items.length) addToast('Some order items are no longer available.', 'warning');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
      {/* Header */}
      <CinematicReveal immediate>
      <div className="border-b border-[#EBE4DD] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3.5">
        <div>
          <CinematicMaskLine immediate delay={0.04} direction="left">
            <p className="typo-eyebrow text-[#7A1438]">
              Patron Records
            </p>
          </CinematicMaskLine>
          <h1 className="typo-h1 text-neutral-900 mt-1">
            <CinematicTextReveal text="My Orders & Consignments" immediate stagger={0.045} />
          </h1>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="typo-btn-sm inline-flex items-center gap-1.5 rounded-lg border border-[#EBE4DD] bg-white px-3 py-2 text-[#5B112B] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <div className="flex flex-wrap items-center gap-1.5 bg-[#FAF7F5] p-1 rounded-lg border border-[#EBE4DD]">
            {([
              { id: 'all', label: `All Orders (${orders.length})` },
              { id: 'active', label: `Active (${orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length})` },
              { id: 'delivered', label: `Delivered (${orders.filter((o) => o.status === 'delivered').length})` }
            ] as const).map((tab) => {
              const isSelected = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`relative typo-btn-sm px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                    isSelected ? 'text-white shadow-xs' : 'text-neutral-600 hover:text-black'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="vyora-orders-filter-pill"
                      transition={{ duration: 0.28, ease: VYORA_EASE }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-md bg-[#5B112B]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      </CinematicReveal>
      <CinematicLightTrail />

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white p-10 sm:p-12 rounded-xl border border-[#EBE4DD] text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center mx-auto">
            <Package className="w-7 h-7" />
          </div>
          <h2 className="typo-h3 text-neutral-900">No orders found</h2>
          <p className="typo-caption text-neutral-500">You haven&apos;t placed any orders in this category yet.</p>
          <button
            onClick={() => setActivePage('shop')}
            className="typo-btn-sm py-2.5 px-6 text-white bg-[#5B112B] rounded-md hover:bg-[#430C1F] cursor-pointer"
          >
            Start Shopping
          </button>
        </div>
      ) : (
        <AnimatePresence mode="wait">
        <motion.div
          key={filter}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: prefersReducedMotion ? 0.08 : 0.24, ease: VYORA_EASE }}
          className="space-y-6"
        >
          {filteredOrders.map((ord, ordIdx) => {
            const orderReturns = returns.filter((r) => r.orderId === ord.id);
            const eligibility = getOrderReturnEligibility(ord, returns);
            const cancelRequest = cancellationRequests.find((request) => request.order_id === ord.id && ['pending', 'approved', 'rejected'].includes(request.status));
            const canRequestCancellation = ['placed', 'confirmed', 'processing', 'packed'].includes(ord.status);
            const courier = ord.shipment?.courierName || ord.courierName;
            const tracking = ord.shipment?.trackingNumber || ord.trackingNumber;
            const actualDel = ord.shipment?.actualDeliveryDate || ord.shipment?.deliveredDate;

            return (
              <motion.div
                key={ord.id}
                initial={prefersReducedMotion ? false : { opacity: 0, x: ordIdx % 2 === 0 ? -24 : 24, y: 10 }}
                whileInView={{ opacity: 1, x: 0, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{
                  duration: prefersReducedMotion ? 0.08 : 0.46,
                  delay: prefersReducedMotion ? 0 : Math.min(ordIdx, 4) * 0.055,
                  ease: VYORA_EASE
                }}
                className="bg-white rounded-xl border border-[#EBE4DD] overflow-hidden shadow-2xs hover:shadow-xs transition-shadow"
              >
                {/* Card Header Strip */}
                <div className="bg-[#FAF7F5] px-4 sm:px-5 py-3.5 border-b border-[#EBE4DD] flex flex-wrap items-center justify-between gap-3 typo-caption font-mono typo-num">
                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <span className="typo-label text-neutral-400 font-sans block">Order ID</span>
                      <span className="font-bold text-[#4A0E17]">{ord.id}</span>
                    </div>
                    <div>
                      <span className="typo-label text-neutral-400 font-sans block">Placed On</span>
                      <span className="text-neutral-700">{ord.date}</span>
                    </div>
                    <div>
                      <span className="typo-label text-neutral-400 font-sans block">Total Amount</span>
                      <span className="font-bold text-neutral-900">₹{ord.total.toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`typo-badge px-2 py-0.5 rounded border ${
                        ord.status === 'cancelled'
                          ? 'text-rose-800 bg-rose-50 border-rose-200'
                          : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {ord.status.replace(/_/g, ' ')}
                    </span>
                    {eligibility.eligible && (
                      <button
                        type="button"
                        onClick={() => setReturnTargetOrder(ord)}
                        className="typo-btn-sm py-1 px-3 text-[#7A1438] hover:text-white bg-white hover:bg-[#7A1438] border border-[#EBE4DD] rounded-md transition-colors flex items-center gap-1.5 font-sans cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Request Return</span>
                      </button>
                    )}
                    {canRequestCancellation && !cancelRequest && (
                      <button type="button" onClick={() => setCancelTargetOrder(ord)} className="typo-btn-sm py-1 px-3 text-[#742D49] hover:text-white bg-white hover:bg-[#742D49] border border-[#EBE4DD] rounded-md transition-colors flex items-center gap-1.5 font-sans cursor-pointer">
                        <Ban className="w-3.5 h-3.5" /><span>Request Cancellation</span>
                      </button>
                    )}
                    <button
                      onClick={() => { void trackOrder(ord.id); }}
                      className="typo-btn-sm py-1 px-3 text-[#5B112B] hover:text-white bg-white hover:bg-[#5B112B] border border-[#EBE4DD] rounded-md transition-colors flex items-center gap-1.5 font-sans cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Details &amp; Track</span>
                    </button>
                  </div>
                </div>

                {/* Items List */}
                <div className="p-4 sm:p-5 divide-y divide-[#F3ECE7] space-y-4">
                  {ord.items.map((it, idx) => {
                    const matchedProd = products.find((p) => p.id === it.productId);
                    const imgSrc = matchedProd
                      ? getVariantProductImage(matchedProd, it.color)
                      : it.image;
                    return (
                      <div key={idx} className="pt-3 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <ProductImage
                            src={imgSrc}
                            alt={it.name}
                            category={matchedProd?.category}
                            compact
                            className="w-16 h-20 object-cover rounded-md bg-[#FAF7F5] shrink-0"
                          />
                          <div>
                            <h2 className="typo-h5 text-neutral-900">{it.name}</h2>
                            {/* Zero-Pill discipline: unboxed metadata */}
                            <div className="typo-caption flex flex-wrap items-center gap-2 text-neutral-500 mt-1">
                              <span>Qty: {it.quantity}</span>
                              {it.size && (
                                <>
                                  <span>·</span>
                                  <span>Size: {it.size}</span>
                                </>
                              )}
                              {it.color && (
                                <>
                                  <span>·</span>
                                  <span>Color: {it.color}</span>
                                </>
                              )}
                            </div>
                            {ord.status === 'cancelled' ? (
                              <p className="text-xs text-rose-700 font-medium mt-1">
                                Order cancelled{ord.cancellationReason ? ` · ${ord.cancellationReason}` : ''}
                              </p>
                            ) : ord.status === 'delivered' ? (
                              <p className="text-xs text-emerald-800 font-medium mt-1">
                                Delivered{actualDel ? ` on ${actualDel}` : ''} · {eligibility.reason}
                              </p>
                            ) : (
                              <p className="text-xs text-emerald-800 font-medium mt-1">
                                Estimated Delivery by {ord.estimatedDeliveryDate}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2">
                          <span className="font-mono tabular-nums font-bold text-sm text-[#4A0E17]">
                            ₹{(it.price * it.quantity).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Submitted Returns & Refunds for this Order */}
                {orderReturns.length > 0 && (
                  <div className="px-5 pb-4 space-y-2.5">
                    {orderReturns.map((rr) => (
                      <ReturnStatusTimelineCard key={rr.id} returnRequest={rr} />
                    ))}
                  </div>
                )}
                {(ord.refunds?.filter((rf) => !rf.returnId).length || 0) > 0 && (
                  <div className="mx-5 mb-3 rounded-xl border border-[#EBE4DD] bg-[#FAF7F5]/70 px-4 py-3 typo-caption space-y-1.5">
                    <p className="typo-label text-[#7A1438]">Order Refund Updates</p>
                    {ord.refunds!.filter((rf) => !rf.returnId).map((rf) => (
                      <p key={rf.id} className="flex flex-wrap justify-between gap-2 text-neutral-700">
                        <span>{rf.status.replace(/_/g, ' ')} · {rf.method.replace(/_/g, ' ')} {rf.gatewayRefundId || rf.referenceId ? `(${rf.gatewayRefundId || rf.referenceId})` : ''}</span>
                        <span className="typo-num font-mono font-semibold">₹{rf.amount.toLocaleString('en-IN')}</span>
                      </p>
                    ))}
                  </div>
                )}
                {cancelRequest && (
                  <div className="mx-5 mb-3 rounded-xl bg-[#F8F3EF] px-4 py-3 text-xs text-[#5B112B]">
                    <span className="font-semibold">Cancellation {cancelRequest.status}</span>
                    <span className="ml-2 text-neutral-600">{cancelRequest.reason}</span>
                    {cancelRequest.admin_note && <p className="mt-1 text-neutral-600">Store note: {cancelRequest.admin_note}</p>}
                  </div>
                )}

                {/* Footer Strip */}
                <div className="typo-caption bg-[#FAF7F5]/50 px-4 sm:px-5 py-3 border-t border-[#F3ECE7] flex flex-wrap items-center justify-between gap-2 text-neutral-500">
                  <span>
                    {ord.paymentMethod} · {ord.paymentStatus} · {ord.items.length} item{ord.items.length === 1 ? '' : 's'}
                    {courier ? ` · ${courier}` : ''}
                    {tracking ? ` (AWB: ${tracking})` : ''}
                  </span>
                  <div className="flex items-center gap-4">
                    <button type="button" onClick={() => { downloadOrderReceipt(ord); addToast(`Receipt for order ${ord.id} downloaded.`); }} className="typo-btn-sm inline-flex items-center gap-1.5 text-[#5B112B] hover:text-[#32101E] cursor-pointer">
                      <Download className="h-3.5 w-3.5" /> Receipt
                    </button>
                    <button
                      onClick={() => handleReorder(ord)}
                      className="typo-btn-sm text-[#7A1438] hover:text-[#5B112B] underline cursor-pointer"
                    >
                      Buy Again
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
        </AnimatePresence>
      )}

      {rollbackRefunds.length > 0 && (
        <CinematicReveal className="mt-8 space-y-5">
          <CinematicAmbientDivider />
          <div className="rounded-xl border border-[#EBE4DD] bg-[#FAF7F5]/80 p-5 space-y-3">
          <div>
            <p className="typo-eyebrow text-[#7A1438]">Payment Protection</p>
            <h2 className="typo-h3 text-neutral-900 mt-0.5">Automatic Checkout Rollback Refunds</h2>
          </div>
          <div className="space-y-2">
            {rollbackRefunds.map((rb) => (
              <div key={rb.id} className="rounded-lg border border-[#EBE4DD] bg-white px-4 py-3 typo-caption flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono font-semibold text-[#4A0E17]">{rb.id} · Payment {rb.paymentId}</p>
                  <p className="text-neutral-600 mt-0.5">
                    Status: <span className="font-semibold uppercase">{rb.status}</span>
                    {rb.gatewayRefundId ? ` · Gateway Ref: ${rb.gatewayRefundId}` : ''}
                  </p>
                </div>
                <span className="typo-num font-mono font-bold text-[#4A0E17]">₹{rb.amount.toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
        </CinematicReveal>
      )}

      {returnTargetOrder && (
        <ReturnRequestModal
          order={returnTargetOrder}
          existingReturns={returns}
          onSubmit={createReturnRequest}
          onClose={() => setReturnTargetOrder(null)}
        />
      )}

      {cancelTargetOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#24151a]/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCancelTargetOrder(null); }}>
          <section
            ref={cancelDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-order-title"
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-2xl focus:outline-none"
          >
            <div className="flex items-start justify-between gap-4">
              <div><p className="typo-eyebrow text-[#9A7555]">Order {cancelTargetOrder.id}</p><h2 id="cancel-order-title" className="typo-h3 mt-1 text-[#32101E]">Request cancellation</h2></div>
              <button type="button" onClick={() => setCancelTargetOrder(null)} aria-label="Close" className="rounded-full p-2 text-neutral-500 hover:bg-[#F6F1EC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <p className="typo-body-sm mt-3 text-neutral-600">Your order stays active until the store reviews this request. Approved paid orders may require a separate refund.</p>
            <label className="typo-caption mt-5 block font-semibold text-[#4e3438]">Reason
              <select value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} className="typo-input mt-1.5 w-full rounded-xl border border-[#e8ddd5] bg-white px-3 py-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]">
                <option value="">Choose a reason</option><option>Ordered by mistake</option><option>Delivery is taking too long</option><option>Found another option</option><option>Need to change order details</option><option>Other</option>
              </select>
            </label>
            <label className="typo-caption mt-3 block font-semibold text-[#4e3438]">Additional details <span className="font-normal text-neutral-500">(optional)</span>
              <textarea value={cancelDetail} onChange={(event) => setCancelDetail(event.target.value)} maxLength={300} rows={3} className="typo-input mt-1.5 w-full resize-y rounded-xl border border-[#e8ddd5] px-3 py-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]" placeholder="Add context for our team" />
            </label>
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setCancelTargetOrder(null)} className="typo-btn-sm rounded-full px-4 py-2 text-neutral-600 hover:bg-[#F6F1EC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer">Keep order</button><button type="button" onClick={() => void submitCancellationRequest()} disabled={savingCancellation || !cancelReason} className="typo-btn-sm rounded-full bg-[#5B112B] px-4 py-2 text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer">{savingCancellation ? 'Submitting…' : 'Send request'}</button></div>
          </section>
        </div>
      )}
    </div>
  );
};
