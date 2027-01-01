import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Landmark,
  Lock,
  Plus,
  Gift,
  MapPin,
  Check,
  ShieldCheck,
  Smartphone,
  X,
  XCircle
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Address } from '../../types';
import { api } from '../../lib/api';
import { ProductImage, getVariantProductImage } from '../common/ProductImage';
import {
  CinematicChapterParallax,
  CinematicDepthReveal,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import { CinematicMaskLine } from '../common/CinematicTypography';
import {
  SELECTABLE_INDIAN_LOCATIONS,
  formatLocationLabel,
  findLocationByCityOrState,
  formatEstimatedDate
} from '../../data/locations';

interface RazorpayPaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckout {
  open: () => void;
  on: (event: 'payment.failed', handler: (response: { error?: { description?: string } }) => void) => void;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: { name: string; email: string; contact: string };
  notes: { preferredPaymentMethod: string };
  config: {
    display: {
      blocks: Record<string, { name: string; instruments: { method: string }[] }>;
      sequence: string[];
      preferences: { show_default_blocks: boolean };
    };
  };
  theme: { color: string };
  handler: (response: RazorpayPaymentResponse) => void;
  modal: { ondismiss: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayCheckout;
  }
}

const loadRazorpayCheckout = async () => {
  if (window.Razorpay) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Razorpay checkout. Check your connection and try again.'));
    document.body.appendChild(script);
  });
  if (!window.Razorpay) throw new Error('Razorpay checkout did not initialize. Please try again.');
};

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    cartSubtotal,
    cartTotal,
    cartDiscount,
    couponDiscountAmount,
    appliedCoupon,
    currentUser,
    updateUserAddresses,
    createOrder,
    registerPlacedOrder,
    setActivePage,
    selectedLocation,
    setSelectedLocation,
    addToast
  } = useStore();

  const prefersReducedMotion = useReducedMotion();
  const savedAddresses: Address[] = Array.isArray(currentUser?.addresses) ? currentUser.addresses : [];

  const initialAddr =
    savedAddresses.find(
      (a) => a.city.toLowerCase() === selectedLocation.city.toLowerCase()
    ) ||
    savedAddresses.find((a) => a.isDefault) ||
    savedAddresses[0];

  const [selectedAddressId, setSelectedAddressId] = useState(initialAddr?.id || '');
  const [deliverySpeed, setDeliverySpeed] = useState<'standard' | 'express'>('standard');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'Netbanking' | 'Wallet' | 'COD'>('COD');
  const checkoutRequestId = useRef(crypto.randomUUID());
  const [isAddingNewAddress, setIsAddingNewAddress] = useState(!savedAddresses.length);
  const [isGiftWrap, setIsGiftWrap] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [addressFormError, setAddressFormError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [paymentConfig, setPaymentConfig] = useState<{
    configured: boolean;
    mode?: string;
    simulated?: boolean;
    simulationMode?: string;
    error?: string;
  } | null>(null);
  const [simulatedSession, setSimulatedSession] = useState<{
    razorpayOrderId: string;
    amountPaise: number;
    keyId: string;
    paymentMethod: 'UPI' | 'Card' | 'Netbanking' | 'Wallet';
  } | null>(null);
  const [simulatedInstrumentInput, setSimulatedInstrumentInput] = useState('customer@okaxis');
  const [simulatedFailureBanner, setSimulatedFailureBanner] = useState('');
  const [isSimulatingOutcome, setIsSimulatingOutcome] = useState(false);

  useEffect(() => {
    let active = true;
    api.paymentConfig()
      .then((cfg) => {
        if (active) setPaymentConfig(cfg);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // New Address Form state (Defaulted to Pune, Maharashtra, India)
  const [newFullName, setNewFullName] = useState(currentUser?.name || '');
  const [newPhone, setNewPhone] = useState(currentUser?.phone || '');
  const [newCity, setNewCity] = useState(selectedLocation.city || 'Pune');
  const [newState, setNewState] = useState(selectedLocation.state || 'Maharashtra');
  const [newStreet, setNewStreet] = useState(formatLocationLabel(selectedLocation));
  const [newPincode, setNewPincode] = useState('');
  const [newType, setNewType] = useState<'Home' | 'Work'>('Home');

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="typo-h2 text-neutral-800">
          Your shopping bag is empty
        </h2>
        <p className="typo-caption text-neutral-500">
          Please select items before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={() => setActivePage('shop')}
          className="typo-btn-sm py-2.5 px-6 text-white bg-[#5B112B] rounded-md cursor-pointer"
        >
          Explore Collections
        </button>
      </div>
    );
  }

  const selectedAddress =
    savedAddresses.find((a) => a.id === selectedAddressId) ||
    savedAddresses[0] || {
      id: 'checkout-draft',
      fullName: '',
      phone: '',
      pincode: '',
      city: selectedLocation.city,
      state: selectedLocation.state,
      street: '',
      type: 'Home' as const,
      isDefault: true
    };

  const addrLoc =
    findLocationByCityOrState(`${selectedAddress.city}, ${selectedAddress.state}`) ||
    selectedLocation;

  const handleSelectAddressCard = (addr: Address) => {
    setSelectedAddressId(addr.id);
    setCheckoutError('');
    const matched = findLocationByCityOrState(`${addr.city}, ${addr.state}`);
    if (matched) {
      setSelectedLocation(matched);
    }
  };

  const handleLocationPresetChange = (locId: string) => {
    const found = SELECTABLE_INDIAN_LOCATIONS.find((l) => l.id === locId);
    if (!found) return;
    setSelectedLocation(found);
    setNewCity(found.city);
    setNewState(found.state);
    setNewStreet(formatLocationLabel(found));
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newFullName.trim();
    const trimmedPhone = newPhone.trim();
    const trimmedCity = newCity.trim();
    const trimmedState = newState.trim();
    const trimmedPincode = newPincode.trim();
    const trimmedStreet = newStreet.trim();

    if (!trimmedName) {
      setAddressFormError('Please enter the recipient full name.');
      return;
    }
    if (!/^[0-9]{10,15}$/.test(trimmedPhone)) {
      setAddressFormError('Please enter a valid 10 to 15 digit contact number.');
      return;
    }
    if (!trimmedCity || !trimmedState) {
      setAddressFormError('Please provide both delivery city and state.');
      return;
    }
    if (!/^[0-9]{6}$/.test(trimmedPincode)) {
      setAddressFormError('Please enter a valid 6-digit postal PIN code.');
      return;
    }
    if (!trimmedStreet) {
      setAddressFormError('Please provide complete delivery address details.');
      return;
    }
    setAddressFormError('');

    const formattedLoc = formatLocationLabel({
      city: trimmedCity,
      state: trimmedState,
      country: 'India'
    });

    const newAddr: Address = {
      id: `addr-${Date.now()}`,
      fullName: trimmedName,
      phone: trimmedPhone,
      pincode: trimmedPincode,
      city: trimmedCity,
      state: trimmedState,
      street: trimmedStreet || formattedLoc,
      type: newType,
      isDefault: false
    };

    const updated = [...savedAddresses, newAddr];
    const saved = await updateUserAddresses(updated);
    if (!saved) {
      setAddressFormError('Unable to save this address right now. Please try again.');
      return;
    }
    setSelectedAddressId(newAddr.id);
    setCheckoutError('');

    const matched = findLocationByCityOrState(`${newAddr.city}, ${newAddr.state}`);
    if (matched) setSelectedLocation(matched);

    setIsAddingNewAddress(false);
    addToast(`Delivery destination saved: ${formattedLoc}`);
  };

  const defaultInstrumentForMethod = (method: 'UPI' | 'Card' | 'Netbanking' | 'Wallet') => {
    if (method === 'Card') return '4242 •••• •••• 4242';
    if (method === 'Netbanking') return 'HDFC Bank Retail';
    if (method === 'Wallet') return 'Paytm Wallet';
    return 'customer@okaxis';
  };

  const handleSimulatedOutcome = async (outcome: 'success' | 'failure' | 'pending') => {
    if (!simulatedSession) return;
    setIsSimulatingOutcome(true);
    try {
      const result = await api.completeSimulatedPayment({
        razorpayOrderId: simulatedSession.razorpayOrderId,
        outcome,
        paymentMethod: simulatedSession.paymentMethod,
        ...(outcome === 'pending' ? { idempotencyKey: checkoutRequestId.current } : {}),
        ...(outcome === 'failure'
          ? { failureReason: `Simulated ${simulatedSession.paymentMethod} authorization declined (${simulatedInstrumentInput || 'test instrument'})` }
          : {})
      });

      if (result.outcome === 'success') {
        await createOrder({
          address: selectedAddress,
          paymentMethod: simulatedSession.paymentMethod,
          deliverySpeed,
          idempotencyKey: checkoutRequestId.current,
          giftWrap: isGiftWrap,
          razorpay_order_id: result.razorpay_order_id,
          razorpay_payment_id: result.razorpay_payment_id,
          razorpay_signature: result.razorpay_signature
        });
        setSimulatedSession(null);
        setSimulatedFailureBanner('');
        setActivePage('order_confirmation');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (result.outcome === 'pending') {
        registerPlacedOrder(result.order, selectedAddress);
        setSimulatedSession(null);
        setSimulatedFailureBanner('');
        setActivePage('order_confirmation');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      checkoutRequestId.current = crypto.randomUUID();
      setSimulatedSession(null);
      setSimulatedFailureBanner(result.reason);
      addToast(`Payment failed: ${result.reason} No order was placed.`, 'warning');
    } catch (error) {
      addToast(`Simulated payment error: ${(error as Error).message}`, 'warning');
    } finally {
      setIsSimulatingOutcome(false);
      setIsProcessing(false);
    }
  };

  const handlePlaceOrder = async () => {
    setCheckoutError('');
    if (isAddingNewAddress || savedAddresses.length === 0) {
      setCheckoutError('Please save your delivery address in Step 1 before placing your order.');
      addToast('Please save your delivery address first.', 'warning');
      return;
    }
    if (
      !selectedAddress.fullName.trim() ||
      !selectedAddress.city.trim() ||
      !selectedAddress.state.trim() ||
      !/^[0-9]{10,15}$/.test(selectedAddress.phone.trim()) ||
      !/^[0-9]{6}$/.test(selectedAddress.pincode.trim())
    ) {
      setCheckoutError('Selected delivery address is incomplete. Please edit or add a valid address with a 10-digit phone and 6-digit PIN code.');
      addToast('Selected delivery address is incomplete.', 'warning');
      return;
    }

    setIsProcessing(true);
    setSimulatedFailureBanner('');
    let waitingForGateway = false;
    try {
      if (paymentMethod === 'COD') {
        await createOrder({
          address: selectedAddress,
          paymentMethod,
          deliverySpeed,
          idempotencyKey: checkoutRequestId.current,
          giftWrap: isGiftWrap
        });
        setActivePage('order_confirmation');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const gatewayOrder = await api.createPaymentOrder({
        address: selectedAddress,
        paymentMethod,
        deliverySpeed,
        couponCode: appliedCoupon?.code,
        giftWrap: isGiftWrap
      });

      if (gatewayOrder.simulated) {
        waitingForGateway = true;
        setSimulatedInstrumentInput(defaultInstrumentForMethod(paymentMethod));
        setSimulatedSession({
          razorpayOrderId: gatewayOrder.razorpayOrderId,
          amountPaise: gatewayOrder.amount,
          keyId: gatewayOrder.keyId,
          paymentMethod
        });
        return;
      }

      await loadRazorpayCheckout();
      if (!window.Razorpay) throw new Error('Razorpay checkout is unavailable. Please try Cash on Delivery.');

      waitingForGateway = true;
      const gatewayMethods = [
        { id: 'UPI', method: 'upi', name: 'UPI · Apps, Intent & QR' },
        { id: 'Card', method: 'card', name: 'Credit / Debit Cards' },
        { id: 'Netbanking', method: 'netbanking', name: 'Net Banking' },
        { id: 'Wallet', method: 'wallet', name: 'Wallets' }
      ];
      const preferredGatewayMethod = gatewayMethods.find((method) => method.id === paymentMethod);
      if (!preferredGatewayMethod) throw new Error('Choose a supported Razorpay payment method.');
      const orderedGatewayMethods = [
        preferredGatewayMethod,
        ...gatewayMethods.filter((method) => method.id !== paymentMethod)
      ];
      let paymentResultHandled = false;
      const checkout = new window.Razorpay({
        key: gatewayOrder.keyId,
        amount: gatewayOrder.amount,
        currency: gatewayOrder.currency,
        name: 'VYORA',
        description: `Secure ${paymentMethod} payment`,
        order_id: gatewayOrder.razorpayOrderId,
        prefill: {
          name: selectedAddress.fullName,
          email: currentUser?.email || '',
          contact: selectedAddress.phone
        },
        notes: { preferredPaymentMethod: paymentMethod },
        config: {
          display: {
            blocks: Object.fromEntries(orderedGatewayMethods.map((method) => [
              method.id.toLowerCase(),
              { name: method.name, instruments: [{ method: method.method }] }
            ])),
            sequence: orderedGatewayMethods.map((method) => `block.${method.id.toLowerCase()}`),
            preferences: { show_default_blocks: false }
          }
        },
        theme: { color: '#5B112B' },
        handler: async (payment) => {
          paymentResultHandled = true;
          try {
            await createOrder({
              address: selectedAddress,
              paymentMethod,
              deliverySpeed,
              idempotencyKey: checkoutRequestId.current,
              giftWrap: isGiftWrap,
              razorpay_order_id: payment.razorpay_order_id,
              razorpay_payment_id: payment.razorpay_payment_id,
              razorpay_signature: payment.razorpay_signature
            });
            setActivePage('order_confirmation');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } catch (error) {
            paymentResultHandled = true;
            addToast(`Payment could not be verified and no order was confirmed: ${(error as Error).message}`, 'warning');
          } finally {
            setIsProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
            if (!paymentResultHandled) {
              addToast('Payment was cancelled. No order has been placed; you can retry or choose Cash on Delivery.', 'info');
            }
          }
        }
      });
      checkout.on('payment.failed', (response) => {
        paymentResultHandled = true;
        addToast(`Payment failed: ${response.error?.description || 'Please try again or choose Cash on Delivery.'}`, 'warning');
        setIsProcessing(false);
      });
      checkout.open();
    } catch (error) {
      addToast(`Could not place your order: ${(error as Error).message}`, 'warning');
    } finally {
      if (!waitingForGateway) setIsProcessing(false);
    }
  };

  const stdDays = addrLoc ? addrLoc.standardDays : 4;
  const expDays = addrLoc ? addrLoc.expressDays : 2;
  const stdDateLabel = formatEstimatedDate(stdDays);
  const expDateLabel = formatEstimatedDate(expDays);

  const deliveryFee = deliverySpeed === 'express' ? 149 : cartSubtotal > 999 ? 0 : 99;
  const giftWrapFee = isGiftWrap ? 99 : 0;
  const finalPayable = Math.max(
    0,
    cartSubtotal - couponDiscountAmount + deliveryFee + giftWrapFee
  );

  const activeAddressLabel = formatLocationLabel({
    city: selectedAddress.city,
    state: selectedAddress.state,
    country: 'India'
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
      {/* Editorial Atelier Checkout Header */}
      <CinematicReveal immediate variant="fade-up" duration={0.42}>
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2A070F] via-[#4A0E17] to-[#5E122C] text-white p-5 sm:p-6 border border-[#C9A24B]/30 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <CinematicChapterParallax offsetY={14} className="relative z-10">
            <span className="typo-eyebrow text-[#D4AF37]">
              Vyora Secure Checkout
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white mt-0.5">
              <CinematicTextReveal text="Delivery & Payment Concierge" immediate stagger={0.04} />
            </h1>
            <CinematicMaskLine immediate delay={0.12} direction="up">
              <div className="flex flex-wrap items-center gap-3 mt-3 text-[11px] font-medium text-rose-100/85">
                <span className="text-[#D4AF37] font-semibold">01 Delivery</span>
                <span aria-hidden="true" className="text-white/35">·</span>
                <span>02 Payment</span>
                <span aria-hidden="true" className="text-white/35">·</span>
                <span>03 Confirmation</span>
              </div>
            </CinematicMaskLine>
          </CinematicChapterParallax>
          <div className="typo-caption flex items-center gap-2 text-rose-100 bg-white/10 py-2 px-3.5 rounded-full border border-white/20 shrink-0">
            <Lock className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span>Your order details are validated by the VYORA server</span>
          </div>
          <CinematicLightTrail className="absolute inset-x-0 bottom-0" />
        </div>
      </CinematicReveal>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left 7 Columns: Checkout Steps */}
        <div className="lg:col-span-7 space-y-5">
          {/* STEP 1: Delivery Location & Address */}
          <CinematicReveal immediate variant="slide-left" delay={0.04} duration={0.44}>
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-[#EBE4DD] shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-full bg-[#5B112B] text-white flex items-center justify-center typo-caption font-bold font-mono shrink-0">
                  1
                </div>
                <div>
                  <h2 className="typo-h3 text-neutral-900">
                    Delivery Location & Address
                  </h2>
                  <p className="typo-caption text-neutral-500">
                    Default & Active Location: <strong>{formatLocationLabel(selectedLocation)}</strong>
                  </p>
                </div>
              </div>
              {!isAddingNewAddress && (
                <button
                  type="button"
                  onClick={() => setIsAddingNewAddress(true)}
                  className="typo-btn-sm flex items-center gap-1 text-[#5B112B] hover:text-[#4A0E17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Location / Address</span>
                </button>
              )}
            </div>

            {/* Quick Location Switcher right inside Checkout */}
            <div className="p-3 bg-[#FAF7F5] rounded-lg border border-[#E5D9CE] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4A0E17] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#7A1438]" />
                <span>Shopping & Delivery City:</span>
              </span>
              <select
                value={selectedLocation.id}
                onChange={(e) => {
                  const found = SELECTABLE_INDIAN_LOCATIONS.find((l) => l.id === e.target.value);
                  if (found) {
                    setSelectedLocation(found);
                    const matchingSaved = savedAddresses.find(
                      (a) => a.city.toLowerCase() === found.city.toLowerCase()
                    );
                    if (matchingSaved) {
                      setSelectedAddressId(matchingSaved.id);
                    }
                    addToast(`Checkout delivery location set to ${formatLocationLabel(found)}`);
                  }
                }}
                aria-label="Select checkout delivery city"
                className="text-xs py-1.5 px-3 bg-white border border-[#EBE4DD] rounded-md font-medium text-neutral-900 focus:outline-none focus:border-[#7A1438] cursor-pointer"
              >
                {SELECTABLE_INDIAN_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {formatLocationLabel(loc)}
                    {loc.isPune ? ' (Default)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Address Cards */}
            <AnimatePresence mode="wait" initial={false}>
            {!isAddingNewAddress ? (
              <motion.div
                key="saved-addresses"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: prefersReducedMotion ? 0.08 : 0.24, ease: VYORA_EASE }}
              >
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {savedAddresses.map((addr) => {
                    const cardLocLabel = formatLocationLabel({
                      city: addr.city,
                      state: addr.state,
                      country: 'India'
                    });
                    const matchedCity =
                      findLocationByCityOrState(`${addr.city}, ${addr.state}`) ||
                      selectedLocation;
                    const estLabel = formatEstimatedDate(matchedCity.expressDays);

                    return (
                      <button
                        key={addr.id}
                        type="button"
                        aria-pressed={selectedAddressId === addr.id}
                        onClick={() => handleSelectAddressCard(addr)}
                        className={`w-full text-left p-4 rounded-lg border cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] ${
                          selectedAddressId === addr.id
                            ? 'border-[#7A1438] bg-[#FAF2EB] shadow-xs'
                            : 'border-[#EBE4DD] bg-white hover:border-neutral-400'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-neutral-900">
                            {addr.fullName}
                          </span>
                          <span className="text-[10px] uppercase font-bold text-[#7A1438] bg-white px-2 py-0.5 rounded border border-[#EBE4DD]">
                            {addr.type}
                          </span>
                        </div>
                        {addr.street && addr.street !== cardLocLabel && (
                          <p className="text-xs text-neutral-600 line-clamp-2">{addr.street}</p>
                        )}
                        <p className="text-xs text-neutral-800 font-semibold mt-0.5">
                          {cardLocLabel}
                          {addr.pincode ? ` · ${addr.pincode}` : ''}
                        </p>
                        {addr.phone && (
                          <p className="text-[11px] text-neutral-500 font-mono mt-1">
                            Contact: {addr.phone}
                          </p>
                        )}
                        <p className="text-[11px] text-emerald-800 font-medium mt-1.5 flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          <span>Est. arrival by {estLabel}</span>
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
              </motion.div>
            ) : (
              <motion.div
                key="new-address-form"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: prefersReducedMotion ? 0.08 : 0.24, ease: VYORA_EASE }}
              >
              {/* Add New Address Form */}
              <form onSubmit={handleSaveNewAddress} noValidate className="space-y-3 pt-2">
                <div className="p-3 bg-[#FAF7F5] rounded-lg border border-[#E5D9CE] space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#7A1438] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Choose City Location (Default: Pune, Maharashtra, India)</span>
                  </label>
                  <select
                    onChange={(e) => handleLocationPresetChange(e.target.value)}
                    defaultValue={selectedLocation.id}
                    className="w-full text-xs p-2 bg-white border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                  >
                    {SELECTABLE_INDIAN_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {formatLocationLabel(loc)} · {loc.expressLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Recipient Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      placeholder="Enter recipient name"
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Contact Number *
                    </label>
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{10,15}"
                      maxLength={15}
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="10-digit mobile number"
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCity}
                      onChange={(e) => setNewCity(e.target.value)}
                      placeholder="Pune"
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      State *
                    </label>
                    <select
                      value={newState}
                      onChange={(e) => setNewState(e.target.value)}
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                    >
                      {[
                        'Maharashtra',
                        'Karnataka',
                        'Delhi',
                        'Tamil Nadu',
                        'West Bengal',
                        'Rajasthan',
                        'Telangana',
                        'Gujarat',
                        'Kerala'
                      ].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Postal Code *
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={newPincode}
                      onChange={(e) => setNewPincode(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit PIN"
                      className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438] font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Delivery Address Details *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={newStreet}
                    onChange={(e) => setNewStreet(e.target.value)}
                    placeholder="Pune, Maharashtra, India"
                    className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus:border-[#7A1438]"
                  />
                </div>

                <div className="flex items-center gap-4 pt-1">
                  <span className="text-xs font-semibold text-neutral-700">Type:</span>
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="addressType"
                      checked={newType === 'Home'}
                      onChange={() => setNewType('Home')}
                      className="accent-[#7A1438]"
                    />
                    <span>Home (All Day Delivery)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="addressType"
                      checked={newType === 'Work'}
                      onChange={() => setNewType('Work')}
                      className="accent-[#7A1438]"
                    />
                    <span>Work (10 AM - 6 PM)</span>
                  </label>
                </div>

                {addressFormError && (
                  <p
                    role="alert"
                    aria-live="assertive"
                    className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
                    <span>{addressFormError}</span>
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  {savedAddresses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsAddingNewAddress(false)}
                      className="min-h-[44px] px-4 text-xs text-neutral-600 hover:text-neutral-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 text-xs font-semibold text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md cursor-pointer"
                  >
                    Save & Deliver Here
                  </button>
                </div>
              </form>
              </motion.div>
            )}
            </AnimatePresence>
          </section>
          </CinematicReveal>

          {/* STEP 2: Location-Aware Delivery Speed Option */}
          <CinematicReveal immediate variant="slide-left" delay={0.1} duration={0.44}>
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-[#EBE4DD] shadow-2xs space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-full bg-[#5B112B] text-white flex items-center justify-center typo-caption font-bold font-mono shrink-0">
                2
              </div>
              <div>
                <h2 className="typo-h3 text-neutral-900">
                  Choose Delivery Speed for {activeAddressLabel}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label
                className={`p-3.5 rounded-lg border cursor-pointer flex items-start gap-3 transition-all focus-within:ring-2 focus-within:ring-[#7A1438] ${
                  deliverySpeed === 'standard'
                    ? 'border-[#7A1438] bg-[#FAF2EB]'
                    : 'border-[#EBE4DD] bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="speed"
                  checked={deliverySpeed === 'standard'}
                  onChange={() => setDeliverySpeed('standard')}
                  className="mt-0.5 accent-[#7A1438]"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="typo-caption font-bold text-neutral-900">Standard Insured</span>
                    <span className="typo-badge text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
                      {cartSubtotal > 999 ? 'FREE' : '₹99'}
                    </span>
                  </div>
                  <p className="typo-caption text-neutral-600 mt-0.5">
                    Est. by <strong>{stdDateLabel}</strong> ({stdDays} business days)
                  </p>
                </div>
              </label>

              <label
                className={`p-3.5 rounded-lg border cursor-pointer flex items-start gap-3 transition-all focus-within:ring-2 focus-within:ring-[#7A1438] ${
                  deliverySpeed === 'express'
                    ? 'border-[#7A1438] bg-[#FAF2EB]'
                    : 'border-[#EBE4DD] bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="speed"
                  checked={deliverySpeed === 'express'}
                  onChange={() => setDeliverySpeed('express')}
                  className="mt-0.5 accent-[#7A1438]"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="typo-caption font-bold text-neutral-900">
                      {addrLoc?.isPune ? 'Pune Priority Dispatch' : 'Priority Air VIP'}
                    </span>
                    <span className="typo-badge text-[#7A1438] bg-rose-50 px-1.5 py-0.5 rounded font-mono">
                      ₹149
                    </span>
                  </div>
                  <p className="typo-caption text-neutral-600 mt-0.5">
                    Est. by <strong>{expDateLabel}</strong> ({expDays}{' '}
                    {expDays === 1 ? 'day' : 'days'})
                  </p>
                </div>
              </label>
            </div>
          </section>
          </CinematicReveal>

          {/* STEP 3: Payment Method */}
          <CinematicReveal variant="slide-left" delay={0.12} duration={0.44}>
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-[#EBE4DD] shadow-2xs space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-full bg-[#5B112B] text-white flex items-center justify-center typo-caption font-bold font-mono shrink-0">
                3
              </div>
              <h2 className="typo-h3 text-neutral-900">
                Select Payment Mode
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-1">
              {[
                { id: 'UPI', label: 'UPI', icon: Smartphone },
                { id: 'Card', label: 'Credit / Debit Card', icon: CreditCard },
                { id: 'Netbanking', label: 'Net Banking', icon: Landmark },
                { id: 'Wallet', label: 'Wallets', icon: Smartphone },
                { id: 'COD', label: 'Cash on Delivery', icon: Banknote }
              ].map((m) => {
                const Icon = m.icon;
                const isSelected = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as 'UPI' | 'Card' | 'Netbanking' | 'Wallet' | 'COD')}
                    className={`typo-btn-sm p-3 rounded-lg border text-center sm:text-left flex flex-col items-center sm:items-start gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#7A1438] bg-[#FAF2EB] text-[#4A0E17]'
                        : 'border-[#EBE4DD] bg-white text-neutral-700 hover:border-neutral-400'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${isSelected ? 'text-[#7A1438]' : 'text-neutral-500'}`}
                    />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-4 bg-[#FAF7F5] rounded-lg border border-[#EBE4DD] mt-3">
              {paymentMethod === 'COD' ? <div className="space-y-2 text-xs">
                <div className="flex items-center gap-2 text-amber-900 font-semibold">
                  <Banknote className="w-4 h-4 text-amber-700" />
                  <span>Cash on Delivery</span>
                </div>
                <p className="text-neutral-600 leading-relaxed">
                  Pay the delivery partner when your order arrives at {activeAddressLabel}.
                </p>
              </div> : <div className="space-y-2 text-xs text-neutral-700">
                <p className="font-semibold text-[#4A0E17]">
                  {paymentConfig && !paymentConfig.configured
                    ? 'Online payments are currently unavailable'
                    : paymentConfig?.simulated
                      ? 'Simulated Razorpay Test-Mode Checkout'
                      : 'Secure payment powered by Razorpay'}
                </p>
                <p className="leading-relaxed">
                  {paymentConfig && !paymentConfig.configured
                    ? `${paymentConfig.error || 'Live payment gateway credentials are not configured on the server.'} Please select Cash on Delivery or try again later.`
                    : paymentConfig?.simulated
                      ? `Complete your ${paymentMethod} payment in VYORA's simulated Razorpay test-mode checkout. Test success, failure, and pending scenarios safely without initiating any real financial charge.`
                      : `Complete your ${paymentMethod} payment in Razorpay’s secure checkout. Supported UPI apps (such as Google Pay, PhonePe or Paytm), UPI intent or QR, cards, banks and wallets appear only when enabled for the merchant account and supported by your device. VYORA does not collect or store payment credentials.`}
                </p>
                <p className="text-[11px] text-neutral-500">
                  {paymentConfig && !paymentConfig.configured
                    ? 'Cash on Delivery remains available for completing your order.'
                    : paymentConfig?.simulated
                      ? 'Simulated test mode active · Transaction IDs are recorded safely as simulated test payments.'
                      : paymentConfig?.mode === 'test'
                        ? 'Razorpay Test Mode active · Complete checkout safely using Razorpay test cards, UPI, or netbanking.'
                        : 'Live payments require RAZORPAY_MODE=live with valid Razorpay keys on the server.'}
                </p>
              </div>}
            </div>
          </section>
          </CinematicReveal>
        </div>

        {/* Right 5 Columns: Order Summary & Action */}
        <CinematicDepthReveal immediate tiltAxis="y" direction="right" delay={0.14} className="lg:col-span-5 lg:sticky lg:top-32 space-y-6">
        <div className="space-y-6">
          <div className="bg-white p-5 sm:p-6 rounded-xl border border-[#EBE4DD] shadow-2xs space-y-5">
            <h2 className="typo-h3 text-neutral-900 border-b border-[#EBE4DD] pb-3">
              Order Receipt ({cart.length} {cart.length === 1 ? 'creation' : 'creations'})
            </h2>

            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={item.id} className="flex gap-3 typo-caption">
                  <ProductImage
                    src={getVariantProductImage(item.product, item.selectedColor)}
                    alt={item.product.name}
                    category={item.product.category}
                    compact
                    className="w-12 h-14 object-contain object-center p-0.5 rounded-md bg-[#FCFBF9] border border-[#EBE4DD] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-neutral-900 truncate">{item.product.name}</h3>
                    <p className="text-[11px] text-neutral-500">
                      Qty: {item.quantity}
                      {item.selectedSize ? ` · Size: ${item.selectedSize}` : ''}
                      {item.selectedColor ? ` · ${item.selectedColor}` : ''}
                    </p>
                    <p className="font-mono typo-num font-bold text-[#4A0E17] mt-0.5">
                      ₹{(item.product.discountPrice * item.quantity).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 bg-[#FAF7F5] rounded-lg border border-[#EBE4DD] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Gift className="w-4 h-4 text-[#BE185D] shrink-0" />
                <div>
                  <p className="typo-caption font-semibold text-neutral-900">
                    Artisan Gift Wrapping (+₹99)
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Includes handmade paper & gold ribbon
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={isGiftWrap}
                onChange={(e) => setIsGiftWrap(e.target.checked)}
                className="w-4 h-4 accent-[#7A1438] rounded shrink-0"
              />
            </div>

            <div className="space-y-2 typo-caption font-mono typo-num pt-3 border-t border-[#F3ECE7]">
              <div className="flex justify-between text-neutral-600">
                <span>Items Subtotal</span>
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
                  <span>Voucher ({appliedCoupon?.code})</span>
                  <span>-₹{couponDiscountAmount.toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-600">
                <span>Delivery ({activeAddressLabel})</span>
                <span>
                  {deliveryFee === 0 ? (
                    <strong className="text-emerald-700 font-sans">FREE</strong>
                  ) : (
                    `₹${deliveryFee}`
                  )}
                </span>
              </div>
              {isGiftWrap && (
                <div className="flex justify-between text-neutral-600">
                  <span>Gift Box & Card</span>
                  <span>₹99</span>
                </div>
              )}
              <div className="typo-h4 flex justify-between text-[#4A0E17] pt-3 border-t border-[#EBE4DD] font-sans">
                <span>Total Amount</span>
                <span className="font-mono typo-num">
                  ₹{finalPayable.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {simulatedFailureBanner && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Online Payment Failed</p>
                  <p>{simulatedFailureBanner} Your shopping bag is intact — retry online payment or choose Cash on Delivery.</p>
                </div>
              </div>
            )}

            {checkoutError && (
              <div
                role="alert"
                className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>{checkoutError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handlePlaceOrder}
              disabled={isProcessing}
              className="typo-btn w-full py-3.5 px-4 text-white bg-[#5B112B] hover:bg-[#430C1F] disabled:bg-neutral-400 rounded-md transition-all flex items-center justify-center gap-2 shadow-md transform hover:-translate-y-0.5 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Placing your order...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>
                    {paymentMethod === 'COD' ? 'Place COD Order' : `Continue with ${paymentMethod}`} · ₹{finalPayable.toLocaleString('en-IN')}
                  </span>
                </>
              )}
            </button>

            <div className="space-y-1 text-center typo-caption text-neutral-500">
              <p>100% Purchase Protection Guarantee</p>
              <p>Delivering to {activeAddressLabel}</p>
            </div>
          </div>
        </div>
        </CinematicDepthReveal>
      </div>

      {simulatedSession && (
        <div
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSimulatingOutcome) {
              setSimulatedSession(null);
              setIsProcessing(false);
              addToast('Simulated payment was dismissed. No order was placed.', 'info');
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="sim-razorpay-title"
            className="w-full max-w-md rounded-2xl border border-[#EBE4DD] bg-[#FAF7F5] shadow-2xl overflow-hidden"
          >
            <div className="relative bg-[#4A0E17] px-6 py-5 text-white">
              <button
                type="button"
                disabled={isSimulatingOutcome}
                aria-label="Close payment simulator"
                onClick={() => {
                  setSimulatedSession(null);
                  setIsProcessing(false);
                  addToast('Simulated payment was cancelled. No order was placed.', 'info');
                }}
                className="absolute right-4 top-4 rounded-full p-1.5 text-rose-200 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#E4C986]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Razorpay Test Mode · Simulated Checkout</span>
              </div>
              <h2 id="sim-razorpay-title" className="mt-1.5 font-serif text-xl font-bold">
                VYORA Atelier Payment
              </h2>
              <div className="mt-3 flex items-baseline justify-between border-t border-white/15 pt-3">
                <span className="text-xs text-rose-100/80">
                  Method: <strong className="text-white">{simulatedSession.paymentMethod}</strong>
                </span>
                <span className="font-mono text-lg font-bold text-[#E4C986]">
                  ₹{(simulatedSession.amountPaise / 100).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-xl border border-[#EBE4DD] bg-white p-3.5 text-xs space-y-1">
                <p className="text-neutral-500">
                  Gateway Order ID:{' '}
                  <strong className="font-mono text-[#4A0E17]">{simulatedSession.razorpayOrderId}</strong>
                </p>
                <p className="text-neutral-500">
                  Key ID: <span className="font-mono text-neutral-700">{simulatedSession.keyId}</span>
                </p>
              </div>

              <label className="block text-xs">
                <span className="mb-1.5 block font-semibold text-neutral-700">
                  {simulatedSession.paymentMethod === 'UPI'
                    ? 'Test UPI ID / VPA'
                    : simulatedSession.paymentMethod === 'Card'
                      ? 'Test Card Reference'
                      : simulatedSession.paymentMethod === 'Netbanking'
                        ? 'Test Bank Selection'
                        : 'Test Wallet Account'}
                </span>
                <input
                  type="text"
                  value={simulatedInstrumentInput}
                  onChange={(event) => setSimulatedInstrumentInput(event.target.value)}
                  className="w-full rounded-lg border border-[#EBE4DD] bg-white px-3 py-2.5 text-xs font-mono text-neutral-800 outline-none focus:border-[#7A1438]"
                />
              </label>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  data-testid="sim-pay-success"
                  disabled={isSimulatingOutcome}
                  onClick={() => void handleSimulatedOutcome('success')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5B112B] px-4 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#430C1F] disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#E4C986]" />
                  <span>
                    Pay ₹{(simulatedSession.amountPaise / 100).toLocaleString('en-IN')} (Simulate Success)
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="sim-pay-pending"
                  disabled={isSimulatingOutcome}
                  onClick={() => void handleSimulatedOutcome('pending')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                >
                  <Clock className="w-4 h-4" />
                  <span>Simulate Payment Pending</span>
                </button>

                <button
                  type="button"
                  data-testid="sim-pay-failure"
                  disabled={isSimulatingOutcome}
                  onClick={() => void handleSimulatedOutcome('failure')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Simulate Payment Failure</span>
                </button>
              </div>

              <p className="text-center text-[11px] leading-relaxed text-neutral-500">
                Simulated test environment only — no real bank or card charge is initiated.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
