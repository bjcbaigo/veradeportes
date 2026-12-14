# Architecture rules

- Keep pre-upload photo compression in the shared browser-side image optimizer used by both upload screens; this reduces storage without changing server uploads or product approval.
- Normalize new catalog uploads to square canvases without upscaling source pixels; report low-resolution sources rather than implying recovered detail, and preserve existing stored photos.
- Keep legacy photo background corrections in source-URL-keyed presentation copies; this preserves originals and automatically respects replacement photos from the product panel.
- Clean dirty photo backgrounds inside the shared image optimizer, only when the photo border is light, neutral and uniform, flood-filling from the border; this whitens studio backgrounds without erasing light products or altering scene photos.

- Keep weekly offers driven by the shared offer filter and separate from featured/new product tabs; do not infer promotion expiry dates from the calendar.

- Render legacy admin product photos through a source-keyed, bounded presentation cache using the shared safe background cleaner; preserve stored originals and fall back unchanged when cross-origin pixels are unavailable.

- Parse, format and compare prices only through `src/lib/money.ts`; mixed ad-hoc parsers read the Argentine thousands dot differently in store and cart.
- Decide "is an offer" only in `src/lib/offer-rule.ts`, used by the storefront and by the panel cleanup; cleanups delete only the rows confirmed in the server preview, so the list shown equals what is removed.
- Link each panel record to its publication through the record ID stored in the last `Productos` column (`Ficha_ID`); publishing, Studio/Instagram links and definitive deletion resolve by it, and slug lookup keeps accepting SKU and publication ID so shared URLs survive renames.
- Build cart lines only with `productToCartItem` in `src/lib/cart.ts`; a second builder splits the same size into two lines.
- Keep seasonal ornaments in a shared, aria-hidden, pointer-events-none presentation component with global color tokens; decoration must never block storefront controls or modify catalog data.
- Gate temporary home corner accents with the single switch in the shared seasonal component, independently of the existing logo hat; no site-wide administrator decoration setting exists, so avoid adding database or local-only controls.
- Use CDN-hosted, alpha-transparent photographic tree, logo hat and gift assets in the shared seasonal component; keep drawn accents disabled and gifts independently switchable to respect realistic temporary decoration.
