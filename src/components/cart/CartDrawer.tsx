import React, { useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X, Trash2, Plus, Minus, ArrowRight, ShieldCheck, Tag, ShoppingBag, MapPin, Lock, LogIn } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductImage, getVariantProductImage, getProductImageFitClass, getProductImageSurfaceClass } from '../common/ProductImage';
import { CinematicLightTrail, VYORA_EASE } from '../common/CinematicMotion';
import { CinematicMaskLine } from '../common/CinematicTypography';
import { formatEstimatedDate, formatLocationLabel } from '../../data/locations';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';

export const CartDrawer: React.FC = () => {
  const {
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    currentUser,
    setIsAuthModalOpen,
    setAuthReturnPage,
    cart,
    cartSubtotal,
    cartTotal,
    cartDiscount,
    couponDiscountAmount,
    appliedCoupon,
    coupons,
    applyCoupon,
    removeCoupon,
    updateCartQuantity,
    removeFromCart,
    savedForLater,
    saveForLater,
    moveToCartFromSaved,
    removeSavedForLater,
    setActivePage,
    openProductDetail,
    selectedLocation,
    requestLocationPicker
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);

  useAccessibleDialog({
    isOpen: isCartDrawerOpen,
    containerRef: dialogRef,
    onClose: () => setIsCartDrawerOpen(false)
  });

  const freeDeliveryThreshold = 999;
  const neededForFreeDelivery = Math.max(0, freeDeliveryThreshold - cartSubtotal);
  const deliveryProgress = Math.min(100, (cartSubtotal / freeDeliveryThreshold) * 100);
  const estDate = formatEstimatedDate(selectedLocation.expressDays);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    if (!couponInput.trim() || applyingCoupon) return;
    setApplyingCoupon(true);
    const res = await applyCoupon(couponInput);
    setApplyingCoupon(false);
    if (!res.success) {
      setCouponError(res.message);
    } else {
      setCouponInput('');
    }
  };

  const handleQuickApplyCoupon = async (code: string) => {
    if (applyingCoupon) return;
    setCouponError('');
    setApplyingCoupon(true);
    const res = await applyCoupon(code);
    setApplyingCoupon(false);
    if (!res.success) {
      setCouponError(res.message);
    }
  };

  const handleCheckout = () => {
    setIsCartDrawerOpen(false);
    setActivePage('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AnimatePresence>
      {isCartDrawerOpen && (
        <motion.div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Bag"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.24, ease: VYORA_EASE }}
          className="fixed inset-0 z-50 overflow-hidden focus:outline-none"
        >
          {/* Backdrop */}
          <div
            onClick={() => setIsCartDrawerOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
          />

          <div className="absolute inset-y-0 right-0 max-w-full flex pl-4 sm:pl-10">
            <motion.div
              initial={reduceMotion ? { opacity: 1 } : { x: '100%' }}
              animate={{ x: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { x: '100%' }}
              transition={{ duration: reduceMotion ? 0 : 0.32, ease: VYORA_EASE }}
              className="relative w-[calc(100vw-1rem)] sm:w-[28rem] max-w-full bg-[#FAF7F5] shadow-[0_24px_80px_rgba(24,4,9,0.36)] flex flex-col border-l border-[#D4AF37]/35"
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-20 w-[2px] bg-gradient-to-b from-transparent via-[#D4AF37]/75 to-transparent" />
          
          {/* Header */}
          <div className="relative p-4 sm:p-5 bg-white border-b border-[#EBE4DD] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#7A1438]" />
              <CinematicMaskLine immediate duration={0.34} delay={0.05} direction="up">
                <h2 className="typo-h3 text-[#4A0E17]">
                  Shopping Bag ({cart.reduce((a, b) => a + b.quantity, 0)})
                </h2>
              </CinematicMaskLine>
            </div>
            <button
              type="button"
              onClick={() => setIsCartDrawerOpen(false)}
              aria-label="Close bag"
              className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <CinematicLightTrail className="absolute inset-x-0 bottom-0" />
          </div>

          {/* Free Shipping + Pune Location Estimate Banner */}
          <div className="bg-[#F6EFEA] px-5 py-3 border-b border-[#EBE4DD] space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#5B112B]">
              <button
                type="button"
                onClick={requestLocationPicker}
                className="inline-flex items-center gap-1 font-medium hover:text-[#7A1438] text-left cursor-pointer truncate"
              >
                <MapPin className="w-3.5 h-3.5 text-[#7A1438] shrink-0" />
                <span className="truncate">
                  Delivering to <strong>{formatLocationLabel(selectedLocation)}</strong>
                </span>
              </button>
              <span className="text-emerald-800 font-semibold shrink-0">Est. {estDate}</span>
            </div>
            {neededForFreeDelivery > 0 ? (
              <p className="text-xs text-[#5B112B] font-medium">
                Add <span className="font-bold font-mono">₹{neededForFreeDelivery.toLocaleString('en-IN')}</span> more for <span className="font-semibold text-emerald-800">FREE Express Delivery</span>
              </p>
            ) : (
              <p className="text-xs text-emerald-800 font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                You've unlocked Complimentary Express Delivery!
              </p>
            )}
            <div className="w-full bg-[#E3D4C7] h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-[#5B112B] h-full w-full origin-left transition-transform duration-300 ease-out rounded-full will-change-transform"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, deliveryProgress / 100))})` }}
              />
            </div>
          </div>

          {/* Item List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {!currentUser ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                <div className="w-16 h-16 rounded-full bg-[#4A0E17] flex items-center justify-center text-[#D4AF37] shadow-sm">
                  <Lock className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7A1438]">
                    Protected Shopping Bag
                  </p>
                  <h3 className="font-serif text-lg font-bold text-[#4A0E17]">
                    Sign in to access your bag
                  </h3>
                  <p className="text-xs text-neutral-600 max-w-xs leading-relaxed">
                    Your shopping bag, saved creations, and checkout are protected by your VYORA customer account.
                  </p>
                </div>
                <div className="flex flex-col w-full max-w-xs gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCartDrawerOpen(false);
                      setAuthReturnPage(null);
                      setIsAuthModalOpen(true);
                    }}
                    className="py-3 px-6 text-xs font-semibold text-white bg-[#4A0E17] hover:bg-[#380811] rounded-full transition-colors inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 text-[#D4AF37]" />
                    <span>Sign In to Your Account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCartDrawerOpen(false)}
                    className="py-2.5 px-6 text-xs font-semibold text-[#4A0E17] bg-white hover:bg-[#F3ECE7] border border-[#DFD2C5] rounded-full transition-colors cursor-pointer"
                  >
                    Continue Browsing
                  </button>
                </div>
              </div>
            ) : cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                <div className="w-16 h-16 rounded-full bg-[#F3ECE7] flex items-center justify-center text-[#7A1438]">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="font-serif text-base font-semibold text-neutral-800">Your bag is empty</h3>
                  <p className="text-xs text-neutral-500 mt-1 max-w-xs">
                    Discover handpicked festive weaves, jewellery, and luxury Ayurvedic beauty.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    setActivePage('shop');
                  }}
                  className="py-2.5 px-6 text-xs font-semibold text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors shadow-xs"
                >
                  Explore Collections
                </button>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {cart.map((item, idx) => (
                  <motion.div
                    key={item.id}
                    layout={!reduceMotion}
                    initial={reduceMotion ? false : { opacity: 0, x: 22 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.3,
                      delay: reduceMotion ? 0 : Math.min(idx, 5) * 0.04,
                      ease: VYORA_EASE
                    }}
                    className="p-3 bg-white rounded-lg border border-[#EBE4DD] flex gap-3.5 shadow-2xs"
                  >
                  {/* Thumbnail */}
                  <button
                    type="button"
                    aria-label={`View ${item.product.name}`}
                    onClick={() => {
                      setIsCartDrawerOpen(false);
                      openProductDetail(item.productId);
                    }}
                    className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer"
                  >
                    <ProductImage
                      src={getVariantProductImage(item.product, item.selectedColor)}
                      alt={item.product.name}
                      category={item.product.category}
                      compact
                      className={`w-20 h-24 rounded-md hover:opacity-90 ${getProductImageSurfaceClass(item.product.category)} ${getProductImageFitClass(item.product.category, { compact: true, paddingClass: 'p-1' })}`}
                    />
                  </button>

                  {/* Details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-semibold text-neutral-900 line-clamp-2">
                          <button
                            type="button"
                            onClick={() => {
                              setIsCartDrawerOpen(false);
                              openProductDetail(item.productId);
                            }}
                            className="text-left hover:text-[#7A1438] focus-visible:outline-none focus-visible:underline cursor-pointer"
                          >
                            {item.product.name}
                          </button>
                        </h4>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          aria-label={`Remove ${item.product.name}`}
                          className="text-neutral-400 hover:text-rose-600 transition-colors p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Variant metadata (Zero-Pill discipline: unboxed text) */}
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#8C7A70] mt-1">
                        {item.selectedSize && <span>Size: {item.selectedSize}</span>}
                        {item.selectedColor && (
                          <span>
                            {item.selectedSize ? '· ' : ''}
                            {item.selectedColor}
                          </span>
                        )}
                      </div>
                    </div>

                      {/* Quantity Stepper & Price */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 mt-1.5 border-t border-[#F5EFEA]">
                        <div className="flex items-center border border-[#EBE4DD] rounded-md bg-[#FAF7F5] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                            aria-label={
                              item.quantity <= 1
                                ? `Remove ${item.product.name} from bag`
                                : `Decrease quantity of ${item.product.name}`
                            }
                            className="p-1.5 text-neutral-600 hover:text-black hover:bg-[#EBE4DD] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7A1438] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <motion.span
                            key={item.quantity}
                            initial={reduceMotion ? false : { opacity: 0.4, y: -3 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.16, ease: VYORA_EASE }}
                            className="w-7 text-center text-xs font-semibold font-mono tabular-nums"
                          >
                            {item.quantity}
                          </motion.span>
                          <button
                            type="button"
                            disabled={item.quantity >= item.product.stockQuantity}
                            onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                            aria-label={`Increase quantity of ${item.product.name}`}
                            className="p-1.5 text-neutral-600 hover:text-black hover:bg-[#EBE4DD] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7A1438] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => saveForLater(item.id)}
                            className="text-[10px] text-neutral-500 hover:text-[#7A1438] underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer whitespace-nowrap"
                          >
                            Save for later
                          </button>
                          <motion.span
                            key={item.product.discountPrice * item.quantity}
                            initial={reduceMotion ? false : { opacity: 0.45, y: -2 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.18, ease: VYORA_EASE }}
                            className="font-mono text-xs tabular-nums font-bold text-[#4A0E17] inline-block"
                          >
                            ₹{(item.product.discountPrice * item.quantity).toLocaleString('en-IN')}
                          </motion.span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}

              {/* Saved For Later Section */}
              {currentUser && savedForLater && savedForLater.length > 0 && (
                <div className="pt-4 border-t border-[#EBE4DD] space-y-3">
                  <h4 className="font-serif text-xs font-bold uppercase tracking-wider text-neutral-700">
                    Saved for Later ({savedForLater.length})
                  </h4>
                  <div className="space-y-2">
                    <AnimatePresence initial={false}>
                      {savedForLater.map((savedItem) => (
                        <motion.div
                          key={savedItem.id}
                          layout={!reduceMotion}
                          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
                          transition={{ duration: reduceMotion ? 0 : 0.22, ease: VYORA_EASE }}
                          className="p-2.5 bg-white rounded-lg border border-[#EBE4DD] flex items-center justify-between gap-3 text-xs"
                        >
                          <ProductImage
                            src={getVariantProductImage(savedItem.product, savedItem.selectedColor)}
                            alt={savedItem.product.name}
                            category={savedItem.product.category}
                            compact
                            className={`w-12 h-14 rounded shrink-0 ${getProductImageSurfaceClass(savedItem.product.category)} ${getProductImageFitClass(savedItem.product.category, { compact: true, paddingClass: 'p-0.5' })}`}
                          />
                          <div className="flex-1 min-w-0">
                            <h5 className="font-semibold text-neutral-900 truncate">{savedItem.product.name}</h5>
                            <p className="font-mono tabular-nums font-bold text-[#4A0E17] text-xs">
                              ₹{savedItem.product.discountPrice.toLocaleString('en-IN')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveToCartFromSaved(savedItem.id)}
                              className="py-1 px-2.5 bg-[#FAF7F5] hover:bg-[#5B112B] hover:text-white border border-[#EBE4DD] rounded text-[11px] font-semibold text-[#5B112B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer"
                            >
                              Move to Bag
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${savedItem.product.name} from saved items`}
                              onClick={() => removeSavedForLater(savedItem.id)}
                              className="text-neutral-400 hover:text-rose-600 p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </div>
              )}
            </div>

          {/* Footer with Calculations and Checkout */}
          {currentUser && cart.length > 0 && (
            <div className="p-4 sm:p-5 bg-white border-t border-[#EBE4DD] space-y-3">
              {/* Promo Coupon Form */}
              <div>
                <AnimatePresence mode="wait" initial={false}>
                {appliedCoupon ? (
                  <motion.div
                    key={`applied-${appliedCoupon.code}`}
                    initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: VYORA_EASE }}
                    className="p-2.5 bg-rose-50 border border-rose-200 rounded-md flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 text-[#7A1438] font-medium">
                      <Tag className="w-3.5 h-3.5 text-[#BE185D]" />
                      <span>Coupon <strong className="font-mono">{appliedCoupon.code}</strong> applied!</span>
                    </div>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="text-xs text-rose-700 hover:text-rose-900 underline font-semibold rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer"
                    >
                      Remove
                    </button>
                  </motion.div>
                ) : (
                  <motion.form
                    key="coupon-form"
                    initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: VYORA_EASE }}
                    onSubmit={(e) => void handleApplyCoupon(e)}
                    className="space-y-1.5"
                  >
                    <div className="flex gap-2">
                      <input
                        type="text"
                        aria-label="Promo code"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder={coupons[0] ? `Promo code (e.g. ${coupons[0].code})` : 'Enter promo code'}
                        className="typo-input typo-num flex-1 py-1.5 px-3 uppercase bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438] focus:ring-2 focus:ring-[#7A1438]/15"
                      />
                      <button
                        type="submit"
                        disabled={applyingCoupon}
                        className="typo-btn py-1.5 px-3 text-white bg-[#5B112B] hover:bg-[#430C1F] disabled:opacity-50 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                      >
                        {applyingCoupon ? '...' : 'Apply'}
                      </button>
                    </div>
                    {couponError && <p className="typo-caption text-rose-700">{couponError}</p>}
                    {coupons.length > 0 && (
                      <div className="typo-caption flex flex-wrap items-center gap-2 text-neutral-500">
                        <span>Try:</span>
                        {coupons.slice(0, 2).map((offer, idx) => (
                          <React.Fragment key={offer.code}>
                            {idx > 0 && <span>·</span>}
                            <button
                              type="button"
                              disabled={applyingCoupon}
                              onClick={() => void handleQuickApplyCoupon(offer.code)}
                              className="underline font-mono text-[#7A1438] hover:text-[#5B112B] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer disabled:opacity-50"
                            >
                              {offer.code}
                            </button>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </motion.form>
                )}
                </AnimatePresence>
              </div>

              {/* Price Calculation */}
              <div className="typo-num space-y-1.5 text-xs text-neutral-600 pt-2 border-t border-[#F3ECE7]">
                <div className="flex justify-between">
                  <span>Bag Subtotal</span>
                  <span>₹{cartSubtotal.toLocaleString('en-IN')}</span>
                </div>
                {cartDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Retail Savings</span>
                    <span>-₹{cartDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {couponDiscountAmount > 0 && (
                  <div className="flex justify-between text-[#BE185D]">
                    <span>Coupon Savings</span>
                    <span>-₹{couponDiscountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Pan-India Delivery</span>
                  <span>{neededForFreeDelivery === 0 ? <strong className="text-emerald-700">FREE</strong> : '₹99'}</span>
                </div>
                <div className="h-px w-full bg-gradient-to-r from-transparent via-[#D4AF37]/60 to-transparent pt-0.5" aria-hidden="true" />
                <div className="flex justify-between text-sm font-bold text-[#4A0E17] pt-2">
                  <span>Total Payable</span>
                  <motion.span
                    key={cartTotal}
                    initial={reduceMotion ? false : { opacity: 0.45, y: -2 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: VYORA_EASE }}
                    className="typo-num inline-block"
                  >
                    ₹{cartTotal.toLocaleString('en-IN')}
                  </motion.span>
                </div>
              </div>

              {/* Checkout CTA */}
              <button
                type="button"
                onClick={handleCheckout}
                className="vyora-btn-press typo-btn w-full py-3 px-4 text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
              >
                <span>Proceed to Secure Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="typo-caption flex items-center justify-center gap-1.5 text-neutral-500 text-center">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>100% Authentic Indian Craft · 7-Day Easy Returns · Secure order placement</span>
              </div>
            </div>
          )}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
