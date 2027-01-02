import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Search,
  Heart,
  ShoppingBag,
  Menu,
  X,
  ShieldCheck,
  ChevronDown,
  ArrowUpRight,
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { LocationSelector } from './LocationSelector';
import { ProductImage, getProductImageFitClass, getProductImageSurfaceClass } from './ProductImage';
import { AnimatedNumber } from './AnimatedNumber';
import { CATEGORY_METADATA, resolveCategoryMeta, searchProducts } from '../../data/categories';
import { VYORA_EASE } from './CinematicMotion';

const PRIMARY_CATEGORY_IDS = ['jewellery', 'beauty', 'electronics', 'footwear', 'home', 'bags'];

const POPULAR_SEARCH_CHIPS = [
  'Banarasi Saree',
  'Polki Necklace',
  'Kumkumadi Oil',
  'Bluetooth Speaker',
  'Bridal Juttis',
  'Brass Urli'
];

export const Header: React.FC = () => {
  const {
    products,
    categories,
    activePage,
    setActivePage,
    selectedCategory,
    selectedSubCategory,
    openCategoryPage,
    openProductDetail,
    searchQuery,
    submitSearch,
    cartCount,
    wishlist,
    setIsCartDrawerOpen,
    setIsSearchModalOpen,
    currentUser,
    setIsAuthModalOpen,
    setAuthReturnPage
  } = useStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [inputVal, setInputVal] = useState(searchQuery || '');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const searchDesktopRef = useRef<HTMLDivElement>(null);
  const searchMobileRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Sync header input when global searchQuery updates (e.g. from SearchResultsPage)
  useEffect(() => {
    setInputVal(searchQuery);
  }, [searchQuery]);

  // Keyboard shortcut Cmd/Ctrl + K opens SearchModal or focuses search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setIsSearchModalOpen]);

  // Close live suggestions dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = searchDesktopRef.current?.contains(target);
      const inMobile = searchMobileRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setIsDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isDropdownOpen]);

  // Close mobile navigation drawer on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileMenuOpen]);

  // Close More Categories popover on Escape or outside click/focus
  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleOutside = (e: MouseEvent | FocusEvent) => {
      const target = e.target as Node | null;
      if (target && !moreMenuRef.current?.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const focusInside = Boolean(
          document.activeElement && moreMenuRef.current?.contains(document.activeElement)
        );
        setMoreMenuOpen(false);
        if (focusInside) {
          moreMenuButtonRef.current?.focus();
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('focusin', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('focusin', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [moreMenuOpen]);

  const liveMatches = useMemo(() => {
    if (!inputVal.trim()) return [];
    return searchProducts(products, inputVal);
  }, [products, inputVal]);

  const matchingCategories = useMemo(() => {
    const q = inputVal.trim().toLowerCase();
    if (!q) return [];
    return categories.filter(
      (cat) =>
        cat.label.toLowerCase().includes(q) ||
        cat.id.toLowerCase().includes(q)
    ).slice(0, 3);
  }, [inputVal, categories]);

  const handleSearchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsDropdownOpen(false);
    setMobileMenuOpen(false);
    submitSearch(inputVal);
  };

  const handleClearSearch = () => {
    setInputVal('');
    if (activePage === 'search') {
      submitSearch('');
    }
  };

  const handleAdminLoginClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    if (typeof window !== 'undefined' && window.location.pathname !== '/admin/login') {
      window.history.pushState({}, '', '/admin/login');
    }
    setActivePage('admin_login');
    setIsDropdownOpen(false);
    setMoreMenuOpen(false);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavClick = (page: string, category?: CategoryId, subCategory?: string | null) => {
    if (category) {
      openCategoryPage(category, subCategory ?? null);
    } else {
      setActivePage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setIsDropdownOpen(false);
    setMoreMenuOpen(false);
    setMobileMenuOpen(false);
  };

  const navLinkClass = (isActive: boolean) =>
    `relative whitespace-nowrap shrink-0 py-2 text-[13px] tracking-wide transition-colors cursor-pointer after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-full after:h-[2px] after:origin-left after:bg-gradient-to-r after:from-[#7A1438] after:via-[#D4AF37] after:to-[#7A1438] after:transition-transform after:duration-300 motion-reduce:after:transition-none ${
      isActive
        ? 'text-[#7A1438] font-bold after:scale-x-100'
        : 'text-[#3F332E] font-medium hover:text-[#7A1438] after:scale-x-0 hover:after:scale-x-100'
    }`;

  const renderSuggestionsDropdown = () => {
    const trimmed = inputVal.trim();

    return (
      <AnimatePresence>
        {isDropdownOpen && (
          <motion.div
            key="vyora-header-search-dropdown"
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: VYORA_EASE }}
            className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-[#E5D9CE] overflow-hidden z-50 max-h-[72vh] overflow-y-auto origin-top"
          >
        {!trimmed ? (
          <div className="p-4 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C6D58] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Popular Searches Across Categories</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setInputVal(chip);
                    setIsDropdownOpen(false);
                    submitSearch(chip);
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-[#FAF7F5] hover:bg-[#FAF2EB] text-[#380811] rounded-full border border-[#E5D9CE] transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#F1E8E0]">
            {/* Matching Category Quick Links */}
            {matchingCategories.length > 0 && (
              <div className="p-3 bg-[#FAF7F5]/70 flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8C6D58]">
                  Departments:
                </span>
                {matchingCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleNavClick('shop', cat.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E5D9CE] hover:border-[#7A1438] text-xs font-semibold text-[#4A0E17] transition-colors cursor-pointer"
                  >
                    <span>{cat.label}</span>
                    <ArrowUpRight className="w-3 h-3 text-[#7A1438]" />
                  </button>
                ))}
              </div>
            )}

            {/* Matching Product Suggestions */}
            {liveMatches.length === 0 ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs font-semibold text-neutral-800">
                  No direct matches for “{trimmed}”
                </p>
                <p className="text-[11px] text-neutral-500">
                  Press Enter to view helpful category recommendations, or try “saree”, “jhumka”, “speaker”, “perfume”, or “shoes”.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsDropdownOpen(false);
                    submitSearch(trimmed);
                  }}
                  className="mt-1 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#5B112B] text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Open Search Page</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <div className="p-2 space-y-1">
                  {liveMatches.slice(0, 6).map((prod) => (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        openProductDetail(prod.id);
                      }}
                      className="w-full p-2 rounded-xl hover:bg-[#FAF3EC] flex items-center gap-3 text-left transition-colors cursor-pointer group"
                    >
                      <ProductImage
                        src={prod.primaryImage}
                        alt={prod.name}
                        category={prod.category}
                        compact
                        className={`w-12 h-14 rounded-lg border border-[#E5D9CE] shrink-0 ${getProductImageSurfaceClass(prod.category)} ${getProductImageFitClass(prod.category, { compact: true, paddingClass: 'p-0.5' })}`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#8C6D58] font-semibold truncate">
                          <span className="truncate">
                            {prod.brand} · {resolveCategoryMeta(prod.category, categories).shortLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono lowercase text-neutral-400 shrink-0">
                            {prod.id}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-neutral-900 group-hover:text-[#7A1438] truncate">
                          {prod.name}
                        </p>
                        <div className="flex items-center gap-2 font-mono tabular-nums text-xs mt-0.5">
                          <span className="font-bold text-[#4A0E17]">
                            ₹{prod.discountPrice.toLocaleString('en-IN')}
                          </span>
                          {prod.originalPrice > prod.discountPrice && (
                            <span className="text-[11px] text-neutral-400 line-through">
                              ₹{prod.originalPrice.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-[#7A1438] shrink-0 mr-1" />
                    </button>
                  ))}
                </div>

                {/* View All Search Results Button */}
                <div className="p-2.5 bg-[#FAF7F5]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      submitSearch(trimmed);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#4A0E17] hover:bg-[#380811] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>
                      View All Results ({liveMatches.length} {liveMatches.length === 1 ? 'product' : 'products'}) for “{trimmed}”
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </button>
                </div>
              </>
            )}
          </div>
        )}
          </motion.div>
        )}
      </AnimatePresence>
    );
  };

  return (
    <header
      className={`sticky top-0 z-40 bg-[#FAF7F5]/95 backdrop-blur-md border-b border-[#E6DBD1] transition-shadow duration-300 ${
        isScrolled ? 'shadow-[0_10px_28px_-14px_rgba(45,7,15,0.22)]' : ''
      }`}
    >
      {/* Row 1: Brand Wordmark + Pune Location Selector + Modern Inline Search Bar + Actions */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-12 sm:h-14 lg:h-18 flex items-center justify-between gap-2 sm:gap-3 lg:gap-5">
        {/* Zone 1: Brand + Desktop Location Selector */}
        <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="group flex items-center gap-2 sm:gap-2.5 text-left focus:outline-none cursor-pointer"
          >
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-md bg-gradient-to-br from-[#5B112B] to-[#380811] border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] font-serif text-lg sm:text-xl font-bold shadow-xs transition-transform duration-300 group-hover:scale-105 shrink-0">
              V
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-lg sm:text-2xl font-bold tracking-[0.06em] text-[#4A0E17] leading-none">
                VYORA
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#8C6D58] font-sans font-semibold mt-1 hidden sm:block">
                Indian Luxury Marketplace
              </span>
            </div>
          </button>

          {/* Desktop Location Selector */}
          <div className="hidden lg:block">
            <LocationSelector />
          </div>
        </div>

        {/* Zone 2: Modern Inline Search Bar (Desktop >= 1024px) */}
        <div ref={searchDesktopRef} className="hidden lg:block flex-1 max-w-xl relative">
          <form
            onSubmit={handleSearchFormSubmit}
            role="search"
            aria-label="Search products, brands, and categories"
            className="flex items-center w-full bg-white border border-[#DFD2C5] focus-within:border-[#7A1438] focus-within:ring-2 focus-within:ring-[#7A1438]/15 rounded-full overflow-hidden shadow-2xs transition-[border-color,box-shadow]"
          >
            <div className="pl-3.5 pr-2 text-[#7A1438] flex items-center pointer-events-none">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={inputVal}
              aria-label="Search products, categories, brands, keywords, or ID"
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setInputVal(e.target.value);
                setIsDropdownOpen(true);
              }}
              placeholder="Search products, categories, brands, keywords, or ID..."
              className="w-full py-2.5 text-xs sm:text-[13px] text-neutral-900 placeholder:text-[#8C7A70] bg-transparent focus:outline-none"
            />
            {inputVal && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search query"
                className="p-1.5 mr-1 text-neutral-400 hover:text-neutral-800 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="py-2 px-4 mr-1 my-1 rounded-full bg-[#4A0E17] hover:bg-[#7A1438] text-[#FAF7F5] text-xs font-semibold transition-colors shrink-0 cursor-pointer"
            >
              Search
            </button>
          </form>

          {renderSuggestionsDropdown()}
        </div>

        {/* Zone 3: Wishlist, Bag, Account, Mobile Menu */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('wishlist')}
            aria-label={`Saved wishlist (${wishlist.length} ${wishlist.length === 1 ? 'item' : 'items'})`}
            className="relative min-w-[36px] min-h-[36px] flex items-center justify-center p-1.5 sm:p-2 text-[#4A3E39] hover:text-[#7A1438] transition-colors rounded-full hover:bg-[#F3ECE7] cursor-pointer"
          >
            <Heart className="w-5 h-5" />
            {wishlist.length > 0 && (
              <motion.span
                key={`wl-${wishlist.length}`}
                initial={reduceMotion ? false : { scale: 0.72 }}
                animate={{ scale: 1 }}
                transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 22 }}
                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#9F1239] text-white text-[10px] font-bold flex items-center justify-center font-mono tabular-nums"
              >
                <AnimatedNumber value={wishlist.length} mode="live" />
              </motion.span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(true)}
            aria-label={`Shopping bag (${cartCount} ${cartCount === 1 ? 'item' : 'items'})`}
            className="relative min-w-[36px] min-h-[36px] flex items-center justify-center p-1.5 sm:p-2 text-[#4A3E39] hover:text-[#7A1438] transition-colors rounded-full hover:bg-[#F3ECE7] cursor-pointer"
          >
            <ShoppingBag className="w-5 h-5" />
            {cartCount > 0 && (
              <motion.span
                key={`bag-${cartCount}`}
                initial={reduceMotion ? false : { scale: 0.72 }}
                animate={{ scale: 1 }}
                transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 22 }}
                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#4A0E17] text-[#D4AF37] text-[10px] font-bold flex items-center justify-center font-mono tabular-nums"
              >
                <AnimatedNumber value={cartCount} mode="live" />
              </motion.span>
            )}
          </button>

          {currentUser ? (
            <button
              type="button"
              aria-label="My account profile"
              onClick={() => handleNavClick('profile')}
              className="flex items-center gap-2 p-1 pr-2.5 rounded-full hover:bg-[#F3ECE7] border border-transparent hover:border-[#E6DBD1] transition-colors text-xs font-medium text-[#4A3E39] cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-[#5B112B] text-[#D4AF37] flex items-center justify-center text-xs font-semibold">
                {currentUser.name.charAt(0)}
              </div>
              <span className="hidden xl:inline text-xs font-semibold text-[#4A0E17] max-w-[84px] truncate">
                {currentUser.name.split(' ')[0]}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setAuthReturnPage(null);
                  setIsAuthModalOpen(true);
                }}
                className="py-1.5 px-2.5 sm:py-2 sm:px-3.5 text-[11px] sm:text-xs font-semibold text-[#FAF7F5] bg-[#4A0E17] hover:bg-[#2D0A11] rounded-full transition-colors whitespace-nowrap shadow-xs cursor-pointer"
              >
                <span className="sm:hidden">Sign In</span>
                <span className="hidden sm:inline">Customer Login</span>
              </button>
              <a
                href="/admin/login"
                onClick={handleAdminLoginClick}
                className="hidden sm:inline-flex items-center gap-1.5 py-2 px-3 text-xs font-semibold text-[#4A0E17] bg-white hover:bg-[#F3ECE7] border border-[#DFD2C5] rounded-full transition-colors whitespace-nowrap shadow-2xs cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#7A1438]" />
                <span>Admin Login</span>
              </a>
            </div>
          )}

          {currentUser?.role === 'admin' && (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className="hidden sm:flex items-center gap-1 py-1 px-2.5 text-[11px] font-semibold text-[#854D0E] bg-[#FEF08A]/80 border border-[#FACC15] rounded-full hover:bg-[#FEF08A] transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </button>
          )}

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="lg:hidden min-w-[36px] min-h-[36px] flex items-center justify-center p-1.5 sm:p-2 text-[#4A3E39] hover:text-[#7A1438] shrink-0 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5 sm:w-6 sm:h-6" /> : <Menu className="w-5 h-5 sm:w-6 sm:h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Compact Search Strip (< lg) */}
      <div className="lg:hidden px-3 sm:px-6 pb-2 border-t border-[#EFE5DC] pt-1.5 bg-[#FAF7F5]">
        <div ref={searchMobileRef} className="relative">
          <form
            onSubmit={handleSearchFormSubmit}
            role="search"
            className="flex items-center w-full bg-white border border-[#DFD2C5] focus-within:border-[#7A1438] rounded-full overflow-hidden shadow-2xs"
          >
            <div className="pl-3 pr-1.5 text-[#7A1438]">
              <Search className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              value={inputVal}
              aria-label="Search products, categories, brands, or ID"
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setInputVal(e.target.value);
                setIsDropdownOpen(true);
              }}
              placeholder="Search name, category, brand, or ID..."
              className="w-full py-1.5 text-xs text-neutral-900 placeholder:text-[#8C7A70] bg-transparent focus:outline-none"
            />
            {inputVal && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear mobile search"
                className="p-1 text-neutral-400 hover:text-neutral-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="py-1 px-3 mr-1 my-0.5 rounded-full bg-[#4A0E17] hover:bg-[#7A1438] text-white text-xs font-semibold shrink-0 transition-colors cursor-pointer"
            >
              Go
            </button>
          </form>

          {renderSuggestionsDropdown()}
        </div>
      </div>

      {/* Row 2: Dedicated Category Navigation Bar (Desktop) */}
      <div className="hidden lg:block border-t border-[#EDE3DA] bg-[#F7F1EB]/90">
        <nav
          aria-label="Marketplace categories"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 h-11"
        >
          <div className="flex items-center gap-4 xl:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => handleNavClick('shop', 'all', null)}
              className={navLinkClass(activePage === 'shop' && selectedCategory === 'all')}
            >
              Shop All
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('shop', 'fashion', '__women__')}
              className={navLinkClass(
                activePage === 'shop' &&
                  selectedCategory === 'fashion' &&
                  selectedSubCategory === '__women__'
              )}
            >
              Women
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('shop', 'fashion', '__men__')}
              className={navLinkClass(
                activePage === 'shop' &&
                  selectedCategory === 'fashion' &&
                  selectedSubCategory === '__men__'
              )}
            >
              Men
            </button>
            {categories.filter((category) => PRIMARY_CATEGORY_IDS.includes(category.id)).map((category) => {
              const meta = CATEGORY_METADATA[category.id];
              const isDefaultLabel = !meta || category.label === meta.label;
              const navLabel = isDefaultLabel && meta?.shortLabel ? meta.shortLabel : category.label;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => handleNavClick('shop', category.id, null)}
                  className={navLinkClass(activePage === 'shop' && selectedCategory === category.id)}
                >
                  {navLabel}
                </button>
              );
            })}

            {/* More Categories Mega Popover */}
            <div
              ref={moreMenuRef}
              onMouseEnter={() => setMoreMenuOpen(true)}
              onMouseLeave={() => setMoreMenuOpen(false)}
              className="relative"
            >
              <button
                ref={moreMenuButtonRef}
                type="button"
                aria-expanded={moreMenuOpen}
                aria-controls="header-more-categories-menu"
                aria-haspopup="true"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setMoreMenuOpen(true);
                    window.requestAnimationFrame(() => {
                      const firstItem = moreMenuRef.current?.querySelector<HTMLButtonElement>(
                        '#header-more-categories-menu button'
                      );
                      firstItem?.focus();
                    });
                  }
                }}
                className="flex items-center gap-1 whitespace-nowrap shrink-0 py-2 text-[13px] font-medium text-[#3F332E] hover:text-[#7A1438] transition-colors cursor-pointer"
              >
                <span>More Categories</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 ${
                    moreMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {moreMenuOpen && (
                  <motion.div
                    id="header-more-categories-menu"
                    key="vyora-more-categories-popover"
                    initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -8, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.985 }}
                    transition={{ duration: reduceMotion ? 0 : 0.22, ease: VYORA_EASE }}
                    className="absolute top-full left-0 pt-2 z-50 origin-top-left"
                  >
                    <div className="w-[440px] bg-white rounded-xl shadow-2xl border border-[#E6DBD1] p-4 grid grid-cols-2 gap-1.5">
                  {categories.filter((category) => !PRIMARY_CATEGORY_IDS.includes(category.id)).map((dept) => (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => handleNavClick('shop', dept.id, null)}
                      className="group/item flex items-start justify-between gap-2 text-left p-2.5 rounded-lg hover:bg-[#FAF5F0] focus:bg-[#FAF5F0] transition-colors cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-semibold text-neutral-900 group-hover/item:text-[#7A1438] transition-colors">
                          {dept.label}
                        </p>
                        <p className="text-[11px] text-neutral-500 mt-0.5 line-clamp-1">
                          {dept.description || 'Explore the VYORA collection'}
                        </p>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#D4AF37] opacity-0 group-hover/item:opacity-100 group-focus/item:opacity-100 transition-opacity shrink-0 mt-0.5" />
                    </button>
                  ))}
                  <div className="col-span-2 mt-2 pt-2.5 border-t border-[#F1E8E0] flex items-center justify-between px-2">
                    <button
                      type="button"
                      onClick={() => handleNavClick('about')}
                      className="text-[11px] font-semibold text-[#5B112B] hover:underline cursor-pointer"
                    >
                      Our Artisan Provenance →
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavClick('offers')}
                      className="text-[11px] font-semibold text-[#7A1438] hover:underline cursor-pointer"
                    >
                      Festive Privileges & Codes →
                    </button>
                  </div>
                </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleNavClick('offers')}
            className={`whitespace-nowrap shrink-0 py-1.5 text-[13px] tracking-wide font-semibold transition-colors cursor-pointer ${
              activePage === 'offers'
                ? 'text-[#9F1239] underline underline-offset-8'
                : 'text-[#9F1239] hover:text-[#4A0E17]'
            }`}
          >
            Offers & Coupons
          </button>
        </nav>
      </div>

      {/* Mobile Drawer Menu */}
      <AnimatePresence initial={false}>
        {mobileMenuOpen && (
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: VYORA_EASE }}
            className="lg:hidden border-t border-[#EADFD7] bg-[#FAF7F5] px-4 pt-3 pb-6 space-y-3 max-h-[78vh] overflow-y-auto shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EADFD7]">
              <LocationSelector compact />
              <button
                type="button"
                onClick={() => handleNavClick('offers')}
                className="text-xs font-semibold text-[#9F1239] hover:underline shrink-0 cursor-pointer"
              >
                Festive Offers →
              </button>
            </div>
            <p className="typo-eyebrow text-[#8C6D58] px-2">
              Shop by Category
            </p>
            <div className="grid grid-cols-2 gap-1.5 pb-3 border-b border-[#EADFD7]">
              <button
                type="button"
                onClick={() => handleNavClick('shop', 'all', null)}
                className="vyora-btn-press text-left px-3 py-2 text-xs font-semibold text-[#4A0E17] bg-[#F3ECE7] hover:bg-[#EAE0D7] rounded-md transition-colors cursor-pointer"
              >
                Shop All ({products.length})
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('shop', 'fashion', '__women__')}
                className="vyora-btn-press text-left px-3 py-2 text-xs font-medium text-[#3F332E] hover:bg-[#F1E8E0] hover:text-[#7A1438] rounded-md transition-colors cursor-pointer"
              >
                Women’s Fashion
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('shop', 'fashion', '__men__')}
                className="vyora-btn-press text-left px-3 py-2 text-xs font-medium text-[#3F332E] hover:bg-[#F1E8E0] hover:text-[#7A1438] rounded-md transition-colors cursor-pointer"
              >
                Men’s Ethnic Wear
              </button>
              {categories.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick('shop', item.id, null)}
                  className="vyora-btn-press text-left px-3 py-2 text-xs font-medium text-[#3F332E] hover:bg-[#F1E8E0] hover:text-[#7A1438] rounded-md transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleNavClick('offers')}
                className="vyora-btn-press text-left px-3 py-2 text-xs font-semibold text-[#9F1239] bg-rose-50/70 hover:bg-[#F1E8E0] rounded-md cursor-pointer"
              >
                Festive Offers
              </button>
            </div>

            <div className="flex flex-col gap-1 text-xs text-[#6B584E]">
              <button
                type="button"
                onClick={() => handleNavClick('my_orders')}
                className="text-left py-2 px-3 rounded hover:bg-[#F1E8E0] font-medium cursor-pointer"
              >
                My Orders & Live Tracking
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('about')}
                className="text-left py-2 px-3 rounded hover:bg-[#F1E8E0] font-medium cursor-pointer"
              >
                Our Marketplace Story
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('contact')}
                className="text-left py-2 px-3 rounded hover:bg-[#F1E8E0] font-medium cursor-pointer"
              >
                Concierge & Support
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('faq')}
                className="text-left py-2 px-3 rounded hover:bg-[#F1E8E0] font-medium cursor-pointer"
              >
                Authenticity & Returns Guide
              </button>
              {!currentUser && (
                <div className="pt-2 mt-1 border-t border-[#EADFD7] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setAuthReturnPage(null);
                      setIsAuthModalOpen(true);
                    }}
                    className="vyora-btn-press flex-1 py-2.5 px-3 rounded-lg bg-[#4A0E17] text-white text-xs font-semibold text-center cursor-pointer"
                  >
                    Customer Login
                  </button>
                  <a
                    href="/admin/login"
                    onClick={handleAdminLoginClick}
                    className="vyora-btn-press flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-white border border-[#DFD2C5] text-[#4A0E17] text-xs font-semibold"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#7A1438]" />
                    <span>Admin Login</span>
                  </a>
                </div>
              )}
              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => handleNavClick('admin')}
                  className="text-left py-2 px-3 rounded bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                >
                  Store Admin Console
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
