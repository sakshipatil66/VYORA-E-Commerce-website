import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Package,
  Truck,
  MapPin,
  Home,
  RefreshCw,
  RotateCcw,
  MessageSquare,
  ChevronRight,
  XCircle,
  type LucideIcon
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { OrderStatus } from '../../types';
import { ProductImage, getVariantProductImage, getProductImageFitClass, getProductImageSurfaceClass } from '../common/ProductImage';
import {
  CinematicAmbientDivider,
  CinematicDepthReveal,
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

export const OrderTrackingPage: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const {
    currentOrder,
    orders,
    returns,
    products,
    refreshOrder,
    refreshReturns,
    createReturnRequest,
    simulateOrderPayment,
    setActivePage,
    addToast
  } = useStore();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);

  const order = currentOrder || orders[0];

  if (!order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="typo-h2 text-neutral-900">No orders found</h1>
        <button
          onClick={() => setActivePage('shop')}
          className="typo-btn py-2.5 px-6 text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors"
        >
          Explore Collections
        </button>
      </div>
    );
  }

  const orderReturns = returns.filter((r) => r.orderId === order.id);
  const eligibility = getOrderReturnEligibility(order, returns);

  const statusProgress: Record<OrderStatus, number> = {
    placed: 0,
    confirmed: 2,
    processing: 2,
    packed: 3,
    shipped: 4,
    out_for_delivery: 5,
    delivered: 6,
    cancelled: -1
  };
  const isCancelled = order.status === 'cancelled';
  const isPaymentSettled = ['Paid', 'Partially Refunded', 'Refunded'].includes(order.paymentStatus);
  const statusProgressIndex = statusProgress[order.status];
  const activeIdx = isCancelled ? -1 : Math.max(statusProgressIndex, isPaymentSettled ? 1 : 0);
  const courierName = order.shipment?.courierName || order.courierName;
  const trackingNumber = order.shipment?.trackingNumber || order.trackingNumber;
  const dispatchDate = order.shipment?.dispatchDate;
  const actualDeliveryDate = order.shipment?.actualDeliveryDate || order.shipment?.deliveredDate;
  const shipmentHistory = order.shipment?.shipmentHistory || [];
  const steps: { label: string; desc: string; icon: LucideIcon; isComplete: boolean }[] = [
    { label: 'Order Placed', desc: `Placed ${order.date}`, icon: Clock, isComplete: true },
    {
      label: 'Payment Confirmed',
      desc: isPaymentSettled
        ? (order.paymentStatus === 'Refunded'
          ? 'Payment refunded'
          : order.paymentStatus === 'Partially Refunded'
            ? 'Paid · Partially refunded'
            : order.isSimulatedPayment
              ? 'Verified (Simulated Test Mode)'
              : 'Payment verified')
        : order.paymentStatus === 'Pending COD'
          ? 'Cash due on delivery'
          : 'Awaiting payment confirmation',
      icon: CheckCircle2,
      isComplete: isPaymentSettled
    },
    { label: 'Processing', desc: 'Order is being prepared', icon: Package, isComplete: statusProgressIndex >= 2 },
    { label: 'Packed', desc: 'Order packed for dispatch', icon: Package, isComplete: statusProgressIndex >= 3 },
    { label: 'Shipped', desc: 'Dispatched by the store', icon: Truck, isComplete: statusProgressIndex >= 4 },
    { label: 'Out for Delivery', desc: 'Order is out for delivery', icon: MapPin, isComplete: statusProgressIndex >= 5 },
    { label: 'Delivered', desc: actualDeliveryDate ? `Delivered ${actualDeliveryDate}` : 'Delivery completed', icon: Home, isComplete: statusProgressIndex >= 6 }
  ];
  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshOrder(order.id), refreshReturns()]);
      addToast('Order and return progress refreshed.');
    } catch (error) {
      addToast(`Could not refresh order progress: ${(error as Error).message}`, 'warning');
    } finally {
      setIsRefreshing(false);
    }
  };
  const handleSimulatedPaymentUpdate = async (outcome: 'success' | 'failure') => {
    setIsUpdatingPayment(true);
    await simulateOrderPayment(order.id, outcome);
    setIsUpdatingPayment(false);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="typo-caption flex flex-wrap items-center gap-2 text-neutral-500 mb-4 font-medium">
        <button onClick={() => setActivePage('home')} className="hover:text-neutral-900 cursor-pointer">
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
        <button onClick={() => setActivePage('my_orders')} className="hover:text-neutral-900 cursor-pointer">
          My Orders
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
        <span className="text-neutral-900 font-semibold font-mono break-all">Consignment #{order.id}</span>
      </nav>

      {/* Main Tracking Card */}
      <CinematicDepthReveal immediate tiltAxis="x">
      <div className="relative overflow-hidden bg-white rounded-2xl border border-[#EBE4DD] p-4 sm:p-6 shadow-xs space-y-5">
        <CinematicLightTrail className="absolute inset-x-0 top-0" delay={0.1} />
        {/* Header Strip */}
        <CinematicReveal immediate variant="fade-up" duration={0.4} delay={0.06}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EBE4DD]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="typo-h2 break-all text-neutral-900">
                <CinematicTextReveal text={`Tracking Order #${order.id}`} immediate stagger={0.04} />
              </h1>
              <span
                className={`typo-badge px-2 py-0.5 rounded border ${
                  isCancelled
                    ? 'text-rose-800 bg-rose-50 border-rose-200'
                    : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                }`}
              >
                {order.status.replace(/_/g, ' ')}
              </span>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="typo-btn-sm inline-flex items-center gap-1 rounded-md border border-[#EBE4DD] px-2.5 py-1 text-[#5B112B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            <CinematicMaskLine immediate delay={0.12} direction="up">
              <p className="typo-caption text-neutral-500 mt-1">
                Placed on {order.date} · Order ID: <strong className="font-mono break-all">{order.id}</strong>
              </p>
            </CinematicMaskLine>
          </div>

          {eligibility.eligible && (
            <button
              type="button"
              onClick={() => setReturnModalOpen(true)}
              className="typo-btn-sm inline-flex items-center justify-center gap-1.5 rounded-md bg-[#5B112B] px-4 py-2 text-white hover:bg-[#430C1F] shrink-0 w-full sm:w-auto cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Request Return
            </button>
          )}
        </div>
        </CinematicReveal>

        {/* Multi-Step Timeline or Cancelled Notice */}
        {isCancelled ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-5 space-y-2">
            <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
              <XCircle className="w-5 h-5 shrink-0" />
              <span>This order has been cancelled</span>
            </div>
            {order.cancellationReason && (
              <p className="text-xs text-rose-900/80">
                Reason: {order.cancellationReason}
              </p>
            )}
            {order.cancelledAt && (
              <p className="text-[11px] text-rose-700">
                Cancelled on{' '}
                {new Date(order.cancelledAt).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric'
                })}
              </p>
            )}
          </div>
        ) : (
          <div className="relative pt-4 pb-2">
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-9 left-[7.15%] right-[7.15%] h-[2px] bg-[#EFE6DD] rounded-full overflow-hidden"
            >
              <motion.div
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{
                  scaleX: Math.max(0, Math.min(1, statusProgressIndex / Math.max(1, steps.length - 1)))
                }}
                transition={{ duration: prefersReducedMotion ? 0.08 : 0.9, delay: prefersReducedMotion ? 0 : 0.15, ease: VYORA_EASE }}
                className="h-full w-full origin-left bg-gradient-to-r from-[#5B112B] via-[#D4AF37] to-emerald-600"
              />
            </div>
            <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
              {steps.map((step, idx) => {
                const Icon = step.icon;
                const isCompleted = step.isComplete;
                const isCurrent = idx === activeIdx;

                return (
                  <motion.div
                    key={step.label}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: -16, y: 12 }}
                    animate={{ opacity: 1, x: 0, y: 0 }}
                    transition={{ duration: prefersReducedMotion ? 0.08 : 0.38, delay: prefersReducedMotion ? 0 : idx * 0.055, ease: VYORA_EASE }}
                    className="flex flex-col items-center text-center relative group"
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-[transform,background-color,color,box-shadow] ${
                        isCurrent
                          ? 'bg-[#7A1438] text-white ring-4 ring-rose-100 scale-110 shadow-md'
                          : isCompleted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#F3ECE7] text-neutral-400 border border-[#EBE4DD]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <h2 className={`typo-h6 mt-2.5 ${isCompleted || isCurrent ? 'text-neutral-900' : 'text-neutral-400'}`}>
                      {step.label}
                    </h2>
                    <p className="typo-caption text-neutral-500 mt-0.5 leading-tight max-w-[130px]">
                      {step.desc}
                    </p>
                  </motion.div>
                );
              })}
            </div>

            {(courierName || trackingNumber || dispatchDate || actualDeliveryDate) ? (
              <div className="mt-8 rounded-lg border border-[#EBE4DD] bg-[#FAF7F5] p-3.5 text-xs text-neutral-700 flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
                {courierName && (
                  <span>Courier: <strong className="text-[#4A0E17]">{courierName}</strong></span>
                )}
                {trackingNumber && (
                  <span>AWB / Tracking ID: <strong className="font-mono text-[#4A0E17]">{trackingNumber}</strong></span>
                )}
                {dispatchDate && (
                  <span>Dispatched: <strong className="font-mono">{dispatchDate}</strong></span>
                )}
                {actualDeliveryDate && (
                  <span>Delivered: <strong className="font-mono text-emerald-800">{actualDeliveryDate}</strong></span>
                )}
              </div>
            ) : (
              <p className="mt-8 rounded-lg border border-[#EBE4DD] bg-[#FAF7F5] p-3 text-center text-xs text-neutral-600">
                This timeline reflects the latest order status recorded by VYORA. Courier tracking details will appear here once dispatched.
              </p>
            )}
          </div>
        )}

        {/* Courier Shipment History */}
        {shipmentHistory.length > 0 && (
          <div className="border-t border-[#EBE4DD] pt-5 space-y-3">
            <h2 className="typo-eyebrow text-[#7A1438]">
              Shipment Tracking History
            </h2>
            <div className="space-y-2 rounded-xl border border-[#EBE4DD] bg-[#FAF7F5]/60 p-4">
              {shipmentHistory
                .slice()
                .reverse()
                .map((ev, evIdx) => (
                  <motion.div
                    key={ev.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: -14 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{ duration: prefersReducedMotion ? 0.08 : 0.34, delay: prefersReducedMotion ? 0 : Math.min(evIdx, 5) * 0.045, ease: VYORA_EASE }}
                    className="typo-caption flex flex-wrap items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-neutral-900">
                        {ev.shipmentStatus.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                      </span>
                      {ev.courierName && <span className="text-neutral-600"> · {ev.courierName}</span>}
                      {ev.trackingNumber && <span className="inline-block font-mono text-neutral-600 whitespace-nowrap"> ({ev.trackingNumber})</span>}
                      {ev.notes && <p className="typo-caption text-neutral-500 mt-0.5">{ev.notes}</p>}
                    </div>
                    <span className="typo-caption typo-num font-mono text-neutral-500 shrink-0">
                      {new Date(ev.createdAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </span>
                  </motion.div>
                ))}
            </div>
          </div>
        )}

        {/* Returns & Refunds Status Section */}
        {(order.status === 'delivered' || orderReturns.length > 0 || (order.refunds?.length || 0) > 0 || (order.rollbackRefunds?.length || 0) > 0) && (
          <div className="border-t border-[#EBE4DD] pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="typo-eyebrow text-[#7A1438]">
                  Returns &amp; Refunds
                </h2>
                <p className="typo-caption text-neutral-500 mt-0.5">
                  {order.status === 'delivered'
                    ? eligibility.reason
                    : 'Refunds and reverse-payment updates for this order'}
                </p>
              </div>
              {eligibility.eligible && (
                <button
                  type="button"
                  onClick={() => setReturnModalOpen(true)}
                  className="typo-btn-sm inline-flex items-center gap-1.5 rounded-md border border-[#EBE4DD] bg-white px-3 py-1.5 text-[#5B112B] hover:bg-[#FAF7F5]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Initiate Return
                </button>
              )}
            </div>
            {orderReturns.length > 0 && (
              <div className="space-y-2.5">
                {orderReturns.map((rr) => (
                  <ReturnStatusTimelineCard key={rr.id} returnRequest={rr} />
                ))}
              </div>
            )}
            {(order.refunds?.length || 0) > 0 && (
              <div className="rounded-xl border border-[#EBE4DD] bg-[#FAF7F5]/70 p-4 space-y-2 typo-caption">
                <p className="typo-label text-[#7A1438]">Order Refund Transactions</p>
                {order.refunds!.map((rf) => (
                  <div key={rf.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EBE4DD] bg-white px-3 py-2">
                    <div>
                      <p className="font-mono font-semibold text-[#4A0E17]">{rf.id} · {rf.method.replace(/_/g, ' ')}</p>
                      <p className="text-neutral-500">
                        {rf.status.replace(/_/g, ' ')}
                        {rf.gatewayRefundId ? ` · Ref: ${rf.gatewayRefundId}` : rf.referenceId ? ` · Ref: ${rf.referenceId}` : ''}
                      </p>
                    </div>
                    <span className="typo-num font-mono font-bold text-[#4A0E17]">₹{rf.amount.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
            {(order.rollbackRefunds?.length || 0) > 0 && (
              <div className="rounded-xl border border-[#EBE4DD] bg-[#FAF7F5]/70 p-4 space-y-2 typo-caption">
                <p className="typo-label text-[#7A1438]">Automatic Payment Rollback Refunds</p>
                {order.rollbackRefunds!.map((rb) => (
                  <div key={rb.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EBE4DD] bg-white px-3 py-2">
                    <div>
                      <p className="font-mono font-semibold text-[#4A0E17]">{rb.id} · {rb.status}</p>
                      <p className="text-neutral-500">
                        {rb.gatewayRefundId ? `Gateway Ref: ${rb.gatewayRefundId}` : rb.lastError || 'Gateway reconciliation in progress'}
                      </p>
                    </div>
                    <span className="typo-num font-mono font-bold text-[#4A0E17]">₹{rb.amount.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
            {orderReturns.length === 0 && (order.refunds?.length || 0) === 0 && (order.rollbackRefunds?.length || 0) === 0 && (
              <p className="typo-caption rounded-lg border border-[#EBE4DD] bg-[#FAF7F5] px-4 py-3 text-neutral-600">
                No return requests submitted for this order.
              </p>
            )}
          </div>
        )}

        <div className="typo-body-sm grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#EBE4DD] pt-5">
          <span className="text-neutral-500">Items subtotal</span>
          <span className="typo-num text-right font-mono">₹{order.subtotal.toLocaleString('en-IN')}</span>
          <span className="text-neutral-500">Discounts</span>
          <span className="typo-num text-right font-mono text-emerald-700">−₹{(order.discount + order.couponDiscount).toLocaleString('en-IN')}</span>
          {order.giftWrap && <>
            <span className="text-neutral-500">Gift wrap</span>
            <span className="typo-num text-right font-mono">₹99</span>
          </>}
          <span className="text-neutral-500">Delivery</span>
          <span className="typo-num text-right font-mono">{order.deliveryFee ? `₹${order.deliveryFee.toLocaleString('en-IN')}` : 'Free'}</span>
          <span className="font-bold text-neutral-900">Order total</span>
          <span className="typo-num text-right font-mono font-bold text-[#4A0E17]">₹{order.total.toLocaleString('en-IN')}</span>
          <span className="text-neutral-500">Payment</span>
          <span className="text-right font-semibold">
            {order.paymentMethod} · {order.paymentStatus}
            {order.isSimulatedPayment ? ' (Simulated Test)' : ''}
            {order.paymentId ? ` · Ref: ${order.paymentId}` : ''}
          </span>
        </div>

        {order.isSimulatedPayment && order.paymentStatus === 'Pending' && !isCancelled && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[#4A0E17]">Simulated Payment Pending</p>
              <p className="text-xs text-neutral-600">
                Complete or fail the simulated Razorpay test payment for order #{order.id}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                disabled={isUpdatingPayment}
                onClick={() => void handleSimulatedPaymentUpdate('success')}
                className="typo-btn-sm rounded-md bg-emerald-700 px-3.5 py-2 text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {isUpdatingPayment ? 'Updating…' : 'Complete Simulated Payment'}
              </button>
              <button
                type="button"
                disabled={isUpdatingPayment}
                onClick={() => void handleSimulatedPaymentUpdate('failure')}
                className="typo-btn-sm rounded-md border border-rose-200 bg-white px-3.5 py-2 text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
              >
                Simulate Failure & Cancel
              </button>
            </div>
          </div>
        )}

        <CinematicAmbientDivider />

        {/* Items & Shipping Address Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {/* Destination */}
          <CinematicReveal variant="slide-left" className="h-full">
          <div className="p-4 h-full bg-[#FAF7F5] rounded-xl border border-[#EBE4DD] space-y-2 typo-caption">
            <div className="typo-eyebrow flex items-center gap-2 text-[#7A1438]">
              <MapPin className="w-4 h-4" />
              <span>Consignment Destination</span>
            </div>
            <p className="typo-h5 text-neutral-900">{order.shippingAddress.fullName}</p>
            <p className="typo-body-sm text-neutral-700">
              {order.shippingAddress.street &&
              order.shippingAddress.street !==
                `${order.shippingAddress.city}, ${order.shippingAddress.state}, India`
                ? `${order.shippingAddress.street}, `
                : ''}
              {order.shippingAddress.city}, {order.shippingAddress.state}, India
              {order.shippingAddress.pincode ? ` · ${order.shippingAddress.pincode}` : ''}
            </p>
            {order.shippingAddress.phone && (
              <p className="typo-caption typo-num text-neutral-500 font-mono">Contact: {order.shippingAddress.phone}</p>
            )}
            {!isCancelled && (
              <div className="pt-2 text-emerald-800 font-medium">
                {actualDeliveryDate ? (
                  <>Delivered On: <strong className="typo-num">{actualDeliveryDate}</strong></>
                ) : (
                  <>Estimated Delivery: <strong className="typo-num">{order.estimatedDeliveryDate}</strong></>
                )}
              </div>
            )}
          </div>
          </CinematicReveal>

          {/* Package items */}
          <CinematicReveal variant="slide-right" delay={0.08} className="h-full">
          <div className="p-4 h-full bg-[#FAF7F5] rounded-xl border border-[#EBE4DD] space-y-3 typo-caption">
            <div className="typo-eyebrow flex items-center gap-2 text-[#7A1438]">
              <Package className="w-4 h-4" />
              <span>Package Summary ({order.items.length})</span>
            </div>
            <div className="space-y-2.5">
              {order.items.map((it, i) => {
                const matchedProd = products.find((p) => p.id === it.productId);
                const imgSrc = matchedProd
                  ? getVariantProductImage(matchedProd, it.color)
                  : it.image;
                return (
                  <div key={i} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <ProductImage
                        src={imgSrc}
                        alt={it.name}
                        category={matchedProd?.category}
                        compact
                        className={`w-10 h-10 rounded shrink-0 ${getProductImageSurfaceClass(matchedProd?.category)} ${getProductImageFitClass(matchedProd?.category, { compact: true, paddingClass: 'p-0.5' })}`}
                      />
                      <div className="min-w-0">
                        <p className="typo-body-sm font-semibold text-neutral-900 truncate">{it.name}</p>
                        <p className="typo-caption text-neutral-500">
                          Qty: {it.quantity}
                          {it.size ? ` · Size: ${it.size}` : ''}
                          {it.color ? ` · ${it.color}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="typo-num font-mono font-bold text-[#4A0E17] shrink-0">
                      ₹{(it.price * it.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          </CinematicReveal>
        </div>

        {/* Concierge Support */}
        <div className="pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 typo-body-sm text-neutral-600">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Need assistance with delivery reschedule or doorstep inspection?</span>
          </div>
          <button
            onClick={() => setActivePage('contact')}
            className="typo-btn-sm w-full sm:w-auto py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] shrink-0 cursor-pointer"
          >
            Contact VYORA Support
          </button>
        </div>
      </div>
      </CinematicDepthReveal>

      {returnModalOpen && (
        <ReturnRequestModal
          order={order}
          existingReturns={returns}
          onSubmit={createReturnRequest}
          onClose={() => setReturnModalOpen(false)}
        />
      )}
    </div>
  );
};
