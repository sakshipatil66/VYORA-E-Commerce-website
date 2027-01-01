# WhatsApp Click-to-Chat Verification Guide

Matches `src/lib/whatsapp.ts`, `src/components/common/WhatsAppFloatButton.tsx`, `Footer.tsx`, and `ContactPage.tsx`. No WhatsApp Cloud API or automated messaging is used.

- **Business number:** `917507559161` (`VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`)
- **Expected base URL:** `https://wa.me/917507559161`
- **Expected default prefilled URL:** `https://wa.me/917507559161?text=Hello%20VYORA%2C%20I%20need%20help%20with%20my%20order.`

## Verification Steps on Deployed Netlify Staging URL
1. **Desktop (`1440×900`):** Hover/click the floating green WhatsApp button in the bottom-right corner → confirm it links directly to `https://wa.me/917507559161?text=...` (opens new tab with `rel="noopener noreferrer"`).
2. **Footer & Contact page:** Scroll to Footer → click **WhatsApp Concierge**; open Contact page → click **Chat on WhatsApp**. Confirm both open `https://wa.me/917507559161?text=...`.
3. **Mobile (`390×844` / real phone):** Confirm the floating button does not overlap text or checkout controls and opens WhatsApp / web link with the prefilled message intact.
4. If clicking opens a *"not configured yet"* popover instead of `wa.me`, verify `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` is set as a **build-time** variable in Netlify and trigger a fresh rebuild.
