# Photo to Camera artwork

The [vector master](icon.svg) depicts a tilted warm-ivory Polaroid landscape print locking directly into a satin-bezel optical camera lens on an anodized emerald-pine squircle, paired with an active mint camera indicator LED. High-contrast concentric rings and clean vector primitives ensure crisp legibility across browser toolbars (`16px` and `32px`), the extension popup header (`34px` in light and dark themes), `48px`, `128px`, and the [high-resolution render](concept.png).

## Regenerating icons and store artwork

- Run `node scripts/icons.js` to rasterize `16.png`, `32.png`, `48.png`, and `128.png` under `extension/icons/`.
- Run `node scripts/artwork.js` to regenerate Chrome Web Store promotional tiles and `store/artwork/store-icon.png` (copied to `extension/icons/store.png`).
