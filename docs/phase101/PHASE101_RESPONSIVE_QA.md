# VYORA — Phase 101 Responsive, Performance & Accessibility QA

**Date:** 2027-01-01  
**Target:** Live Production (`https://vyora-api-b2xc.onrender.com`)  
**Browser:** Genuine Playwright Chromium (`chromium_headless_shell-1247`)  
**Raw Data:** `docs/phase101/browser-qa-results.json`  
**Screenshots:** `docs/phase101/screenshots/` (9 genuine PNG files)

> **Scope note:** Unauthenticated visitors on live production land on the **Private Patron / Management Access** login gateway, and `/admin` cleanly redirects to `/admin/login`. Therefore, screenshots verify the **live public gateway and admin sign-in gate**; authenticated storefront/catalogue/PDP/cart/checkout/admin dashboard views remain `NOT VERIFIED` on live production without test credentials.

---

## 1. Five Required Viewports (Live Production)

| Viewport | Scroll / Client Width | Overflow | Images (Broken) | JS Page Errors | Console Notes | Screenshot | Status |
| --- | :---: | :---: | :---: | :---: | --- | --- | --- |
| **1440×900** (Desktop) | `1440 / 1440` | `0px` | `3` (`0`) | `0` | Expected `/api/auth/me` `401` | `live-home-1440x900.png` | `PASS` |
| **1366×768** (Desktop) | `1366 / 1366` | `0px` | `3` (`0`) | `0` | Expected `/api/auth/me` `401` | `live-home-1366x768.png` | `PASS` |
| **768×1024** (Tablet) | `768 / 768` | `0px` | `3` (`0`) | `0` | Expected `/api/auth/me` `401` | `live-home-768x1024.png` | `PASS` |
| **390×844** (Mobile) | `390 / 390` | `0px` | `3` (`0`) | `0` | Expected `/api/auth/me` `401` | `live-home-390x844.png` | `PASS` *(minor subtitle truncation)* |
| **375×812** (Mobile) | `375 / 375` | `0px` | `3` (`0`) | `0` | Expected `/api/auth/me` `401` | `live-home-375x812.png` | `PASS` |

## 2. Live Route Checks (`1440×900`, Unauthenticated)

| Route | Resulting URL | Overflow | Broken Imgs | Behavior | Screenshot | Status |
| --- | --- | :---: | :---: | --- | --- | --- |
| `/shop` | `.../shop` | `0px` | `0` | Renders Private Patron Access gate | `live-shop-1440x900.png` | `PARTIAL` |
| `/product/vyo-fash-02` | `.../product/vyo-fash-02` | `0px` | `0` | Renders Private Patron Access gate | `live-pdp-1440x900.png` | `PARTIAL` |
| `/contact` | `.../contact` | `0px` | `0` | Renders Private Patron Access gate | `live-contact-1440x900.png` | `PARTIAL` |
| `/admin` | `.../admin/login` | `0px` | `0` | Cleanly redirects to Administrator Sign In | `live-admin-login-1440x900.png` | `PASS` |

---

## 3. Visual Inspection Findings

- **`live-home-1440x900.png`:** Crisp editorial layout, balanced two-column hero + portal cards, sharp typography, bottom trust strip cleanly aligned, zero overlap.
- **`live-home-390x844.png`:** Stacks vertically cleanly with generous touch targets on Customer Login CTA. Minor polish item: subtitle truncates to `INDIAN LUXURY MARKET...` beside the `PORTAL ENTRY` pill button.
- **`live-admin-login-1440x900.png`:** Clean split-panel sign-in gate with password visibility toggle, RBAC notice, and `Back to Login Selection` link.

---

## 4. Performance & Accessibility (Live Production `1440×900`)

| Metric | Value | Assessment |
| --- | --- | --- |
| **TTFB** | `216 ms` | Good |
| **DOMContentLoaded** | `983 ms` | Good |
| **Load** | `983 ms` | Good |
| **FCP** | `1064 ms` | Good |
| **LCP** | `1828 ms` | Good (< 2.5s threshold) |
| **CLS** | `0` | Excellent |
| **INP** | Not measured (read-only static load) | `NOT VERIFIED` |
| **`<title>` / `<meta name="description">`** | Present (`VYORA — Modern Indian Luxury Marketplace`) | `PASS` |
| **`<h1>` Heading** | Present (`The Royal Opulence of Indian Craft, Curated for You`) | `PASS` |
| **Images missing `alt`** | `0` | `PASS` |
| **Unlabeled `<button>`s** | `0` | `PASS` |
| **`prefers-reduced-motion` CSS rule** | Detected active | `PASS` |
| **Lazy image count (login gate)** | `0` (only 3 above-the-fold images) | `NOT VERIFIED` *(catalogue not entered)* |

---

## 5. Remaining Live QA Required (Authenticated)

Using an authorized staging/test customer account, capture and verify: post-login Home hero slider, `/shop` product grid & filters, PDP gallery + pricing + add-to-cart, Cart & Checkout forms, WhatsApp floating button placement (desktop + mobile), Footer layout, and Admin console modules.
