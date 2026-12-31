import React, { useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  MapPin,
  Award,
  ShoppingBag,
  Heart,
  ShieldCheck,
  LogOut,
  Plus,
  Trash2,
  Check,
  Truck
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Address } from '../../types';
import {
  SELECTABLE_INDIAN_LOCATIONS,
  formatLocationLabel,
  findLocationByCityOrState,
  formatEstimatedDate
} from '../../data/locations';
import {
  CinematicDepthReveal,
  CinematicLightTrail,
  CinematicReveal,
  CinematicTextReveal,
  VYORA_EASE
} from '../common/CinematicMotion';
import { CinematicMaskLine } from '../common/CinematicTypography';

export const UserProfilePage: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const {
    currentUser,
    logout,
    setActivePage,
    setIsAuthModalOpen,
    updateUserAddresses,
    selectedLocation,
    setSelectedLocation,
    addToast
  } = useStore();

  const [activeTab, setActiveTab] = useState<'profile' | 'addresses' | 'club'>('profile');
  const tabRefs = useRef<Partial<Record<'profile' | 'addresses' | 'club', HTMLButtonElement | null>>>({});
  const PROFILE_TAB_IDS = ['profile', 'addresses', 'club'] as const;
  const handleProfileTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    const count = PROFILE_TAB_IDS.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % count;
    else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + count) % count;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = count - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const nextTab = PROFILE_TAB_IDS[nextIdx];
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };
  const [isAddingAddr, setIsAddingAddr] = useState(false);
  const [fullName, setFullName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [city, setCity] = useState(selectedLocation.city || 'Pune');
  const [state, setState] = useState(selectedLocation.state || 'Maharashtra');
  const [pincode, setPincode] = useState('');
  const [street, setStreet] = useState(formatLocationLabel(selectedLocation));
  const [type, setType] = useState<'Home' | 'Work'>('Home');
  const [addressError, setAddressError] = useState('');

  if (!currentUser) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="font-serif text-2xl font-bold">Please sign in to view your profile</h2>
        <p className="text-xs text-neutral-500">
          Access your saved delivery locations (default: Pune, Maharashtra, India), loyalty points, and consignment records.
        </p>
        <button
          type="button"
          onClick={() => setIsAuthModalOpen(true)}
          className="py-2.5 px-6 text-xs font-semibold text-white bg-[#5B112B] rounded-md shadow-xs cursor-pointer"
        >
          Sign in to your account
        </button>
      </div>
    );
  }

  const handlePresetSelect = (locId: string) => {
    const loc = SELECTABLE_INDIAN_LOCATIONS.find((l) => l.id === locId);
    if (!loc) return;
    setCity(loc.city);
    setState(loc.state);
    setStreet(formatLocationLabel(loc));
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanCity = city.trim();
    const cleanState = state.trim();
    const rawPhone = phone.trim();
    const normalizedPhone = rawPhone.replace(/\D/g, '');
    const cleanPincode = pincode.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
      const msg = 'Please enter a valid recipient full name (at least 2 characters).';
      setAddressError(msg);
      addToast(msg, 'warning');
      return;
    }
    if (rawPhone && (!/^[+\d\s()-]+$/.test(rawPhone) || !/^\d{10,15}$/.test(normalizedPhone))) {
      const msg = 'Please enter a valid 10 to 15 digit phone number (or leave it blank).';
      setAddressError(msg);
      addToast(msg, 'warning');
      return;
    }
    if (cleanCity.length < 2 || cleanCity.length > 100) {
      const msg = 'Please enter a valid city name.';
      setAddressError(msg);
      addToast(msg, 'warning');
      return;
    }
    if (cleanState.length < 2 || cleanState.length > 100) {
      const msg = 'Please enter a valid state name.';
      setAddressError(msg);
      addToast(msg, 'warning');
      return;
    }
    if (cleanPincode && !/^\d{6}$/.test(cleanPincode)) {
      const msg = 'Please enter a valid 6-digit postal PIN code (or leave it blank).';
      setAddressError(msg);
      addToast(msg, 'warning');
      return;
    }

    setAddressError('');
    const cleanLabel = formatLocationLabel({
      city: cleanCity,
      state: cleanState,
      country: 'India'
    });

    const newAddr: Address = {
      id: `addr-${Date.now()}`,
      fullName: cleanName,
      phone: normalizedPhone,
      pincode: cleanPincode,
      city: cleanCity,
      state: cleanState,
      street: street.trim() || cleanLabel,
      type,
      isDefault: currentUser.addresses.length === 0
    };
    const saved = await updateUserAddresses([...currentUser.addresses, newAddr]);
    if (!saved) return;
    setIsAddingAddr(false);
    setAddressError('');
    addToast(`Saved ${cleanLabel} to your address book!`);
  };

  const handleSetDefaultAddress = (addr: Address) => {
    const updated = currentUser.addresses.map((a) => ({
      ...a,
      isDefault: a.id === addr.id
    }));
    updateUserAddresses(updated);
    const matched = findLocationByCityOrState(`${addr.city}, ${addr.state}`);
    if (matched) {
      setSelectedLocation(matched);
    }
    const label = formatLocationLabel({
      city: addr.city,
      state: addr.state,
      country: 'India'
    });
    addToast(`Default shopping location set to ${label}`);
  };

  const handleDeleteAddress = (id: string) => {
    updateUserAddresses(currentUser.addresses.filter((a) => a.id !== id));
    addToast('Address removed', 'info');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
      {/* Luxury Membership Crest Profile Header */}
      <CinematicReveal immediate>
      <div className="relative overflow-hidden bg-gradient-to-br from-[#2B070E] via-[#4A0E17] to-[#61132E] text-white p-5 sm:p-6 rounded-2xl border border-[#D4AF37]/35 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <CinematicLightTrail className="absolute inset-x-0 top-0" delay={0.1} />
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-white/10 text-[#D4AF37] border border-[#D4AF37]/60 flex items-center justify-center font-serif text-2xl font-bold shadow-xs shrink-0">
            {currentUser.name.charAt(0)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-2xl font-bold text-white leading-tight">
                <CinematicTextReveal text={currentUser.name} immediate stagger={0.04} />
              </h1>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F3D77D] border border-[#D4AF37]/40">
                {currentUser.clubTier} Member
              </span>
            </div>
            <CinematicMaskLine immediate delay={0.1} direction="up">
              <p className="text-xs text-rose-100/80 mt-0.5">
                {currentUser.email}
                {currentUser.phone ? ` · ${currentUser.phone}` : ''}
              </p>
              <p className="text-xs text-rose-100/90 font-medium mt-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Shopping Location: {formatLocationLabel(selectedLocation)}</span>
              </p>
            </CinematicMaskLine>
            <div className="flex items-center gap-2 mt-1.5 text-xs text-[#F3D77D] font-mono font-bold">
              <Award className="w-4 h-4 text-[#D4AF37]" />
              <span>
                {currentUser.clubPoints} Vyora Loyalty Points (Value: ₹{currentUser.clubPoints})
              </span>
            </div>
          </div>
        </div>

        {/* Quick Account Actions */}
        <div className="flex flex-wrap gap-2">
          {currentUser.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                setActivePage('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="py-1.5 px-3.5 bg-[#D4AF37] hover:bg-[#e2c258] text-[#2B070E] text-xs font-semibold rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Open Admin Dashboard</span>
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="py-1.5 px-3.5 text-xs font-medium text-white hover:bg-white/15 border border-white/25 rounded-full transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
      </CinematicReveal>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Account profile sections"
        className="flex flex-nowrap items-center gap-1 sm:gap-2 overflow-x-auto border-b border-[#EBE4DD] mb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {([
          { id: 'profile', label: 'Account Overview' },
          { id: 'addresses', label: `Saved Locations & Addresses (${currentUser.addresses.length})` },
          { id: 'club', label: 'The Vyora Privilege Club' }
        ] as const).map((tab, idx) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`profile-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`profile-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleProfileTabKeyDown(e, idx)}
              className={`relative shrink-0 whitespace-nowrap py-2.5 px-3 sm:px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer ${
                isActive ? 'text-[#7A1438]' : 'text-neutral-500 hover:text-black'
              }`}
            >
              <span>{tab.label}</span>
              {isActive && (
                <motion.span
                  layoutId="vyora-profile-tab-underline"
                  transition={{ duration: 0.3, ease: VYORA_EASE }}
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#5B112B] via-[#D4AF37] to-[#5B112B]"
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
      {/* Tab 1: Profile Overview */}
      {activeTab === 'profile' && (
        <motion.div
          key="profile"
          id="profile-panel-profile"
          role="tabpanel"
          aria-labelledby="profile-tab-profile"
          tabIndex={0}
          initial={prefersReducedMotion ? false : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, x: -18 }}
          transition={{ duration: prefersReducedMotion ? 0.08 : 0.3, ease: VYORA_EASE }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] rounded-xl"
        >
          <button
            type="button"
            onClick={() => setActivePage('my_orders')}
            className="w-full text-left p-5 bg-white rounded-xl border border-[#EBE4DD] hover:border-[#7A1438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer transition-[border-color,box-shadow] shadow-2xs group"
          >
            <ShoppingBag className="w-6 h-6 text-[#7A1438] mb-2" />
            <h4 className="text-sm font-bold text-neutral-900 group-hover:text-[#7A1438]">
              My Orders & Packages
            </h4>
            <p className="text-xs text-neutral-500 mt-1">
              Track consignments, invoices, and reorder favourite items.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('wishlist')}
            className="w-full text-left p-5 bg-white rounded-xl border border-[#EBE4DD] hover:border-[#7A1438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer transition-[border-color,box-shadow] shadow-2xs group"
          >
            <Heart className="w-6 h-6 text-[#BE185D] mb-2" />
            <h4 className="text-sm font-bold text-neutral-900 group-hover:text-[#BE185D]">
              My Wishlist Vault
            </h4>
            <p className="text-xs text-neutral-500 mt-1">
              Review saved festive apparel, fine jewellery, electronics, and decor.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('addresses')}
            className="w-full text-left p-5 bg-white rounded-xl border border-[#EBE4DD] hover:border-[#7A1438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] cursor-pointer transition-[border-color,box-shadow] shadow-2xs group"
          >
            <MapPin className="w-6 h-6 text-[#D4AF37] mb-2" />
            <h4 className="text-sm font-bold text-neutral-900 group-hover:text-[#7A1438]">
              Pune & Delivery Locations
            </h4>
            <p className="text-xs text-neutral-500 mt-1">
              Manage Pune, Maharashtra, India and other Indian delivery destinations.
            </p>
          </button>
        </motion.div>
      )}

      {/* Tab 2: Addresses & Location Management */}
      {activeTab === 'addresses' && (
        <motion.div
          key="addresses"
          id="profile-panel-addresses"
          role="tabpanel"
          aria-labelledby="profile-tab-addresses"
          tabIndex={0}
          initial={prefersReducedMotion ? false : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, x: -18 }}
          transition={{ duration: prefersReducedMotion ? 0.08 : 0.3, ease: VYORA_EASE }}
          className="space-y-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438] rounded-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg font-bold text-neutral-900">
                Delivery Address Book ({currentUser.addresses.length})
              </h3>
              <p className="text-xs text-neutral-500">
                Default shopping & delivery location: Pune, Maharashtra, India
              </p>
            </div>
            {!isAddingAddr && (
              <button
                type="button"
                onClick={() => {
                  setAddressError('');
                  setIsAddingAddr(true);
                }}
                className="py-2 px-4 text-xs font-semibold text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-md transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Location</span>
              </button>
            )}
          </div>

          {isAddingAddr && (
            <form
              noValidate
              onSubmit={handleAddAddress}
              className="p-6 bg-white rounded-xl border border-[#EBE4DD] space-y-3 shadow-2xs"
            >
              <h4 className="font-serif text-base font-bold text-[#4A0E17]">
                New Delivery Destination
              </h4>

              {addressError && (
                <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {addressError}
                </p>
              )}

              <div className="p-3 bg-[#FAF7F5] rounded-lg border border-[#E5D9CE] space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#7A1438] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Select Indian City (Default: Pune, Maharashtra, India)</span>
                </label>
                <select
                  onChange={(e) => {
                    if (addressError) setAddressError('');
                    handlePresetSelect(e.target.value);
                  }}
                  defaultValue={SELECTABLE_INDIAN_LOCATIONS[0].id}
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
                <input
                  type="text"
                  aria-label="Recipient full name"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (addressError) setAddressError('');
                  }}
                  placeholder="Recipient Full Name *"
                  className="text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438]"
                />
                <input
                  type="tel"
                  aria-label="Contact number"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (addressError) setAddressError('');
                  }}
                  placeholder="Contact Number (10-15 digits, optional)"
                  className="text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  aria-label="City"
                  required
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    if (addressError) setAddressError('');
                  }}
                  placeholder="City (e.g. Pune) *"
                  className="text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438]"
                />
                <input
                  type="text"
                  aria-label="State"
                  required
                  value={state}
                  onChange={(e) => {
                    setState(e.target.value);
                    if (addressError) setAddressError('');
                  }}
                  placeholder="State (e.g. Maharashtra) *"
                  className="text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438]"
                />
                <input
                  type="text"
                  aria-label="Postal code"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => {
                    setPincode(e.target.value.replace(/\D/g, ''));
                    if (addressError) setAddressError('');
                  }}
                  placeholder="Postal Code (6 digits, optional)"
                  className="text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md font-mono focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438]"
                />
              </div>

              <textarea
                rows={2}
                aria-label="Street address"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="Pune, Maharashtra, India"
                className="w-full text-xs p-2.5 bg-[#FAF7F5] border border-[#EBE4DD] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] focus:border-[#7A1438]"
              />

              <div className="flex items-center gap-4 text-xs">
                <span className="font-semibold text-neutral-700">Address Type:</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="addrType"
                    checked={type === 'Home'}
                    onChange={() => setType('Home')}
                    className="accent-[#7A1438]"
                  />
                  <span>Home</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="addrType"
                    checked={type === 'Work'}
                    onChange={() => setType('Work')}
                    className="accent-[#7A1438]"
                  />
                  <span>Work</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingAddr(false);
                    setAddressError('');
                  }}
                  className="py-2 px-4 text-xs text-neutral-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2 px-5 text-xs font-semibold text-white bg-[#5B112B] rounded-md cursor-pointer"
                >
                  Save Location
                </button>
              </div>
            </form>
          )}

          {/* Saved Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {currentUser.addresses.map((addr) => {
              const cardLabel = formatLocationLabel({
                city: addr.city,
                state: addr.state,
                country: 'India'
              });
              const matched =
                findLocationByCityOrState(`${addr.city}, ${addr.state}`) ||
                selectedLocation;
              const estDate = formatEstimatedDate(matched.expressDays);

              return (
                <div
                  key={addr.id}
                  className={`p-5 bg-white rounded-xl border flex flex-col justify-between gap-3 ${
                    addr.isDefault ? 'border-[#7A1438] bg-[#FAF7F5]' : 'border-[#EBE4DD]'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-neutral-900 text-sm">{addr.fullName}</span>
                        <span className="text-[10px] uppercase font-bold text-[#7A1438] bg-[#FAF2EB] px-2 py-0.5 rounded">
                          {addr.type}
                        </span>
                        {addr.isDefault && (
                          <span className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-semibold">
                            Default Location
                          </span>
                        )}
                      </div>
                      {addr.street && addr.street !== cardLabel && (
                        <p className="text-neutral-600 leading-relaxed">{addr.street}</p>
                      )}
                      <p className="text-neutral-800 font-semibold">
                        {cardLabel}
                        {addr.pincode ? ` · ${addr.pincode}` : ''}
                      </p>
                      {addr.phone && (
                        <p className="text-neutral-500 font-mono">Contact: {addr.phone}</p>
                      )}
                      <p className="text-[11px] text-emerald-800 font-medium flex items-center gap-1 pt-1">
                        <Truck className="w-3.5 h-3.5" />
                        <span>Est. delivery by {estDate}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      aria-label="Delete address"
                      className="text-neutral-400 hover:text-rose-600 p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {!addr.isDefault && (
                    <div className="pt-2 border-t border-[#F1E8E0]">
                      <button
                        type="button"
                        onClick={() => handleSetDefaultAddress(addr)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#7A1438] hover:underline cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Set as Active Delivery Location</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Tab 3: VYORA Privé Privilege Club */}
      {activeTab === 'club' && (() => {
        const tierOrder: ('Silver' | 'Gold' | 'Platinum')[] = ['Silver', 'Gold', 'Platinum'];
        const currentTierIdx = Math.max(0, tierOrder.indexOf(currentUser.clubTier));
        const nextTier = currentTierIdx < 2 ? tierOrder[currentTierIdx + 1] : null;
        const pointsThresholds = { Silver: 0, Gold: 1500, Platinum: 5000 };
        const nextThreshold = nextTier ? pointsThresholds[nextTier] : pointsThresholds.Platinum;
        const progressPct = nextTier
          ? Math.min(100, Math.round((currentUser.clubPoints / nextThreshold) * 100))
          : 100;

        return (
          <motion.div
            key="club"
            id="profile-panel-club"
            role="tabpanel"
            aria-labelledby="profile-tab-club"
            tabIndex={0}
            initial={prefersReducedMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, x: -18 }}
            transition={{ duration: prefersReducedMotion ? 0.08 : 0.3, ease: VYORA_EASE }}
            className="bg-white p-6 sm:p-8 rounded-2xl border border-[#EBE4DD] space-y-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1438]"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#5B112B] to-[#380811] text-[#D4AF37] border border-[#D4AF37]/40 flex items-center justify-center shadow-xs">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7A1438]">
                    VYORA Privé Membership
                  </p>
                  <h3 className="font-serif text-xl font-bold text-neutral-900">
                    The Vyora Privilege Circle
                  </h3>
                  <p className="text-xs text-neutral-500">Active Tier: {currentUser.clubTier} Patron</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('offers');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="py-2 px-4 rounded-full bg-[#4A0E17] hover:bg-[#380811] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  View Privilege Codes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('contact');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="py-2 px-4 rounded-full border border-[#D8C7B8] bg-[#FAF7F5] hover:bg-[#F3ECE7] text-[#4A0E17] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Concierge Desk
                </button>
              </div>
            </div>

            <CinematicDepthReveal immediate tiltAxis="x">
            <div className="p-4 bg-[#FAF7F5] rounded-xl border border-[#EBE4DD] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono tabular-nums">
              <div>
                <span className="text-neutral-500 font-sans block text-[10px]">
                  Total Earned Points
                </span>
                <span className="font-bold text-neutral-900 text-lg">{currentUser.clubPoints}</span>
              </div>
              <div>
                <span className="text-neutral-500 font-sans block text-[10px]">
                  Redeemable Rupee Value
                </span>
                <span className="font-bold text-[#7A1438] text-lg">₹{currentUser.clubPoints}</span>
              </div>
              <div>
                <span className="text-neutral-500 font-sans block text-[10px]">Points Expiry</span>
                <span className="font-semibold text-neutral-700">Never Expires</span>
              </div>
            </div>
            </CinematicDepthReveal>

            {/* Real Points Tier Progression */}
            <div className="rounded-xl border border-[#E8DDD3] bg-[#FDFBF9] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#4A0E17]">
                  {nextTier
                    ? `${Math.max(0, nextThreshold - currentUser.clubPoints).toLocaleString('en-IN')} pts to ${nextTier} Tier`
                    : 'Highest Platinum Privé Tier Unlocked'}
                </span>
                <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                  {currentUser.clubPoints} / {nextThreshold} pts
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#EFE6DD] overflow-hidden">
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#5B112B] via-[#7A1438] to-[#D4AF37] transition-transform duration-500 will-change-transform"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, progressPct / 100))})` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                {tierOrder.map((tier) => {
                  const active = tier === currentUser.clubTier;
                  return (
                    <div
                      key={tier}
                      className={`rounded-lg border px-2.5 py-2 text-center ${
                        active
                          ? 'border-[#7A1438] bg-[#FAF2EB] font-semibold text-[#4A0E17]'
                          : 'border-[#EBE4DD] bg-white text-neutral-500'
                      }`}
                    >
                      <span className="block">{tier}</span>
                      <span className="block text-[10px] font-mono text-neutral-400">
                        {pointsThresholds[tier].toLocaleString('en-IN')}+ pts
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-800">
                Patron Privileges
              </h4>
              <ul className="space-y-2 text-xs text-neutral-600">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-700">✓</span>
                  <span>
                    Complimentary Priority Dispatch in Pune, Maharashtra, India &amp; Express Metro Air Shipping
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-700">✓</span>
                  <span>Priority 24-hour advance access to Limited Edition Handloom Drops</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-700">✓</span>
                  <span>Dedicated Patron Concierge styling consultations</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-700">✓</span>
                  <span>Complimentary artisanal brass gift-boxing on requests</span>
                </li>
              </ul>
            </div>
          </motion.div>
        );
      })()}
      </AnimatePresence>
    </div>
  );
};
