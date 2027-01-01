import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CheckCircle2, Truck, Download } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductImage, getVariantProductImage, getProductImageFitClass, getProductImageSurfaceClass } from '../common/ProductImage';
import { downloadOrderReceipt } from '../../lib/orderReceipt';
import {
  CinematicAmbientDivider,
  CinematicDepthReveal,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import { CinematicMaskLine } from '../common/CinematicTypography';

export const OrderConfirmationPage: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const { currentOrder, products, trackOrder, setActivePage, addToast } = useStore();

  if (!currentOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="typo-h2 text-neutral-900">No active order</h1>
        <button
          onClick={() => setActivePage('shop')}
          className="typo-btn py-2.5 px-6 text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors"
        >
          Explore Collections
        </button>
      </div>
    );
  }

  const handleDownloadInvoice = () => {
    downloadOrderReceipt(currentOrder);
    addToast(`Receipt for order ${currentOrder.id} downloaded.`);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <CinematicDepthReveal immediate tiltAxis="x" duration={0.68}>
      <div className="bg-white rounded-2xl border border-[#EBE4DD] p-5 sm:p-7 shadow-lg text-center space-y-5">
        
        {/* Success / Pending Icon */}
        <motion.div
          initial={prefersReducedMotion ? false : { scale: 0.72, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: prefersReducedMotion ? 0.08 : 0.52, delay: prefersReducedMotion ? 0 : 0.08, ease: VYORA_EASE }}
          className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-xs ${
            currentOrder.paymentStatus === 'Pending'
              ? 'bg-amber-100 text-amber-700'
              : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          <CheckCircle2 className="w-9 h-9" />
        </motion.div>

        {/* Heading */}
        <div className="space-y-1.5">
          <CinematicMaskLine immediate delay={0.05} direction="up">
            <p className="typo-eyebrow text-[#7A1438]">
              {currentOrder.paymentStatus === 'Paid'
                ? currentOrder.isSimulatedPayment
                  ? 'Simulated Payment Verified'
                  : 'Payment Verified'
                : currentOrder.paymentStatus === 'Pending'
                  ? 'Payment Awaiting Confirmation'
                  : 'Order Placed'}
            </p>
          </CinematicMaskLine>
          <h1 className="typo-h1 text-neutral-900">
            <CinematicTextReveal
              immediate
              stagger={0.04}
              text={
                currentOrder.paymentStatus === 'Paid'
                  ? 'Order Confirmed Successfully!'
                  : currentOrder.paymentStatus === 'Pending'
                    ? 'Order Placed · Payment Pending'
                    : 'Your COD Order Is Confirmed'
              }
            />
          </h1>
          <CinematicMaskLine immediate delay={0.16} direction="up">
            <p className="typo-body-sm text-neutral-600 max-w-md mx-auto">
              {currentOrder.paymentStatus === 'Paid'
                ? currentOrder.isSimulatedPayment
                  ? 'Your simulated Razorpay test-mode payment was verified and your order is confirmed.'
                  : 'Your payment was verified by the payment provider and your order is confirmed.'
                : currentOrder.paymentStatus === 'Pending'
                  ? 'Your order has been created with a pending simulated payment. You can complete or cancel it anytime from Order Tracking.'
                  : 'Your order has been saved. Payment is due when it is delivered.'}
            </p>
          </CinematicMaskLine>
        </div>

        <CinematicLightTrail />

        <div className="typo-body-sm grid grid-cols-2 gap-x-4 gap-y-2 border-y border-[#F3ECE7] py-4 text-left">
          <span className="text-neutral-500">Items subtotal</span>
          <span className="typo-num text-right font-mono">₹{currentOrder.subtotal.toLocaleString('en-IN')}</span>
          <span className="text-neutral-500">Discounts</span>
          <span className="typo-num text-right font-mono text-emerald-700">−₹{(currentOrder.discount + currentOrder.couponDiscount).toLocaleString('en-IN')}</span>
          {currentOrder.giftWrap && <>
            <span className="text-neutral-500">Gift wrap</span>
            <span className="typo-num text-right font-mono">₹99</span>
          </>}
          <span className="text-neutral-500">Delivery</span>
          <span className="typo-num text-right font-mono">{currentOrder.deliveryFee ? `₹${currentOrder.deliveryFee.toLocaleString('en-IN')}` : 'Free'}</span>
          <span className="font-bold text-neutral-900">Total</span>
          <span className="typo-num text-right font-mono font-bold text-[#4A0E17]">₹{currentOrder.total.toLocaleString('en-IN')}</span>
        </div>

        {/* Order Identifier Strip */}
        <CinematicReveal immediate variant="slide-left" delay={0.12}>
        <div className="bg-[#FAF7F5] p-4 rounded-xl border border-[#EBE4DD] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono tabular-nums text-left sm:text-center">
          <div className="min-w-0">
            <span className="typo-label text-neutral-500 block">Order Identifier</span>
            <span className="font-bold text-[#4A0E17] text-sm break-all">{currentOrder.id}</span>
          </div>
          <div className="min-w-0">
            <span className="typo-label text-neutral-500 block">Payment Mode</span>
            <span className="font-semibold text-neutral-800">{currentOrder.paymentMethod} ({currentOrder.paymentStatus})</span>
            {currentOrder.isSimulatedPayment && (
              <span className="typo-caption block text-[#7A1438] mt-0.5">
                Simulated Test Mode
              </span>
            )}
            {currentOrder.paymentId && (
              <span className="typo-caption block text-neutral-500 mt-0.5 break-all">
                Ref: {currentOrder.paymentId}
              </span>
            )}
          </div>
          <div>
            <span className="typo-label text-neutral-500 block">Est. Delivery</span>
            <span className="font-semibold text-emerald-800">{currentOrder.estimatedDeliveryDate}</span>
          </div>
          <div>
            <span className="typo-label text-neutral-500 block">Order Total</span>
            <span className="font-bold text-[#4A0E17] text-sm">₹{currentOrder.total.toLocaleString('en-IN')}</span>
          </div>
        </div>
        </CinematicReveal>

        {/* Item preview */}
        <CinematicReveal immediate variant="slide-right" delay={0.18}>
        <div className="border-t border-b border-[#F3ECE7] py-4 text-left space-y-3">
          <h2 className="typo-eyebrow text-neutral-700">
            Package Contents ({currentOrder.items.length})
          </h2>
          <div className="space-y-2.5">
            {currentOrder.items.map((item, idx) => {
              const matchedProd = products.find((p) => p.id === item.productId);
              const imgSrc = matchedProd
                ? getVariantProductImage(matchedProd, item.color)
                : item.image;
              return (
                <div key={idx} className="flex items-center justify-between gap-2 typo-body-sm">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <ProductImage
                      src={imgSrc}
                      alt={item.name}
                      category={matchedProd?.category}
                      compact
                      className={`w-12 h-14 rounded shrink-0 ${getProductImageSurfaceClass(matchedProd?.category)} ${getProductImageFitClass(matchedProd?.category, { compact: true, paddingClass: 'p-0.5' })}`}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-neutral-900 truncate">{item.name}</p>
                      <p className="typo-caption text-neutral-500">
                        Qty: {item.quantity} {item.size && `· Size: ${item.size}`} {item.color && `· ${item.color}`}
                      </p>
                    </div>
                  </div>
                  <span className="typo-num font-mono font-bold text-[#4A0E17] shrink-0">
                    ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        </CinematicReveal>

        <CinematicAmbientDivider />

        {/* Delivery Address Details */}
        <CinematicReveal immediate variant="slide-left" delay={0.24}>
        <div className="text-left typo-body-sm bg-[#FAF7F5] p-4 rounded-xl border border-[#EBE4DD] space-y-1">
          <p className="typo-h6 text-neutral-900">Delivering to</p>
          <p className="text-neutral-700 font-medium">
            {currentOrder.shippingAddress.fullName}
            {currentOrder.shippingAddress.phone ? ` · ${currentOrder.shippingAddress.phone}` : ''}
          </p>
          <p className="typo-caption text-neutral-600">
            {currentOrder.shippingAddress.street &&
            currentOrder.shippingAddress.street !==
              `${currentOrder.shippingAddress.city}, ${currentOrder.shippingAddress.state}, India`
              ? `${currentOrder.shippingAddress.street}, `
              : ''}
            {currentOrder.shippingAddress.city}, {currentOrder.shippingAddress.state}, India
            {currentOrder.shippingAddress.pincode
              ? ` · ${currentOrder.shippingAddress.pincode}`
              : ''}
          </p>
        </div>
        </CinematicReveal>

        {/* Action Buttons */}
        <CinematicReveal immediate variant="fade-up" delay={0.3}>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => trackOrder(currentOrder.id)}
            className="typo-btn w-full sm:w-auto py-3 px-6 text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors flex items-center justify-center gap-2 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
          >
            <Truck className="w-4 h-4" />
            <span>Track Order Status</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadInvoice}
            className="typo-btn w-full sm:w-auto py-3 px-6 text-neutral-800 bg-white hover:bg-[#F3ECE7] border border-[#EBE4DD] rounded-md transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Receipt</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('shop')}
            className="typo-btn w-full sm:w-auto py-3 px-6 text-[#5B112B] hover:underline rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>
        </CinematicReveal>
      </div>
      </CinematicDepthReveal>
    </div>
  );
};
