# Architecture rules

- Keep pre-upload photo compression in the shared browser-side image optimizer used by both upload screens; this reduces storage without changing server uploads or product approval.
- Normalize new catalog uploads to square canvases without upscaling source pixels; report low-resolution sources rather than implying recovered detail, and preserve existing stored photos.
- Keep legacy photo background corrections in source-URL-keyed presentation copies; this preserves originals and automatically respects replacement photos from the product panel.
- Clean dirty photo backgrounds inside the shared image optimizer, only when the photo border is light, neutral and uniform, flood-filling from the border; this whitens studio backgrounds without erasing light products or altering scene photos.

- Keep weekly offers driven by the shared offer filter and separate from featured/new product tabs; do not infer promotion expiry dates from the calendar.

- Render legacy admin product photos through a source-keyed, bounded presentation cache using the shared safe background cleaner; preserve stored originals and fall back unchanged when cross-origin pixels are unavailable.
