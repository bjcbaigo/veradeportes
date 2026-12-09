# Architecture rules

- Keep pre-upload photo compression in the shared browser-side image optimizer used by both upload screens; this reduces storage without changing server uploads or product approval.
- Normalize new catalog uploads to square canvases without upscaling source pixels; report low-resolution sources rather than implying recovered detail, and preserve existing stored photos.
- Keep legacy photo background corrections in source-URL-keyed presentation copies; this preserves originals and automatically respects replacement photos from the product panel.