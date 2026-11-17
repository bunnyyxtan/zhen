# Zhen web design brief

The source is the approved promo (`../../zhen-video/src/ui.tsx`). The website must look like the same brand.

## Look

| Element | Choice |
|---|---|
| Field | Dark `#08070A`. One vermilion light field rising from the bottom (radial `#FF4B2B` → `#D62814` → `#780A0A` → transparent), plus film grain (`public/grain.png`, 5%, screen blend). |
| Ink | `#F5F2EE` for text, `#8E8882` for secondary. Card `rgba(28,24,26,0.72)` with a 20px backdrop blur, hairline `rgba(255,255,255,0.09)`. |
| Accent | Vermilion `#FF4B2B` is the only hue. `#FF8A4C` and `#FFC9A8` are tints of it, not new colours. No violet, no gradients on text. |
| Severity | `danger` vermilion, `caution` `#FF8A4C`, `info`/`clear` ink with a hairline. Colour is never the only signal: each finding also carries its word. |
| Type | Geist (400/500/600) for UI and headings, Geist Mono for addresses, ids, hashes and labels. Tight tracking on large sizes (-0.03em). |
| Mark | 真 in Noto Sans SC 700, white, on a vermilion tile (`#FF8A4C` → `#FF4B2B` → `#E0331A`), radius 26%, beside the lowercase wordmark "zhen". |

## Product rules

- The home page is the tool. The first screen holds the h1, the check box, three real example chips and the result card.
- Results are real API data from the index snapshot and show `checkedAtBlock`.
- Never print "safe" or "don't pay". The worst level reads "Issues found"; clear reads "No issues found in these checks".
- A seller's netlist never leaves the browser; only hashes are sent.
- Name findings come from deployer evidence. Never claim which same-named processor is "real" beyond the known FabX processor.
- Keep GC-098 / `POD_WEAK_VECTORS` out of public copy until the user decides on disclosure to FabX.

## Motion

- Use `motion` only.
- The hero enters once on load. Result rows stagger in at 40ms each, eased out (`0.16, 1, 0.3, 1`), lasting 300ms.
- Buttons step on hover and press to scale 0.97 on click. Chips lift 1px on hover.
- No scroll-linked motion, smooth-scroll hijack or WebGL.
- Respect `prefers-reduced-motion`.
