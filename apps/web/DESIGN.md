# Zhen web design brief

The site no longer follows the promo video. The dark field, rising glow and grain were rejected, so none of them return.

## Direction (unslop)

- **Product:** Zhen checks a TapeOut circuit or processor on X Layer for copies, look-alikes and losing mining designs before someone pays for it.
- **Character:** forensic, exact, a little hot.
- **World:** a lab datasheet on white smoke, with heat readings on it.
- **Moments:** the verdict window (live checker and case browser) and the copies bar in the statement section.
- **Signature:** a five-step heat scale beside every verdict level, filled to how hot the verdict is (clear 1, closer look 3, issues 5).

## Palette (the client's board, through `start.mjs brand`)

| Token | Hex | Job |
|---|---|---|
| White smoke | `#F4F4F5` | page ground |
| Peach orange | `#FFB957` | heat step 1, highlighted values in code and panels |
| Coral | `#FF8C40` | heat step 2 |
| Red orange | `#FF5B32` | the one accent: main button (black text, 6.8:1), the copies bar, heat step 3 |
| Firebrick | `#B31D00` | issue labels and danger tags, heat step 4 |
| Pure black | `#000000` | ink, links, focus ring, the API band, heat step 5 |

Red orange, coral and peach fail as text on white smoke, so text is never set in them. Colour is never the only signal: every state also carries its word.

## Type and system

- Funnel Display and Funnel Sans with DM Mono, dealt by the taste skill (it bans Inter, so the board's Inter Display was not adopted).
- Layout, buttons, nav, sections and motion come from the design-taste-frontend kit in `public/assets`; `public/assets/page.css` holds the palette and the visuals only.
- The lit frame and the closing slab carry a faint 32px datasheet grid. No glow, gradient or grain anywhere.

## Product rules

- Zhen is an app, not a one-page demo. Every subject has its own server-rendered page that can be linked and shared: `/c/<processor>/<id>` (circuit), `/p/<processor>` (processor, with its circuits), `/n/<netlistId>` (netlist, with every circuit carrying it). `/check?q=` takes what a buyer pastes and redirects to that page; it works without JavaScript.
- Landing and app are separate. The landing page (`app/(marketing)`) has the marketing nav: section anchors and one "Open app" button. The app (`app/(app)`, styles in `public/assets/app.css`) has its own sidebar frame: brand, a search that works from every page, the app's sections (Overview, Processors, Check) and the index block; "About Zhen" is its only link back. App pages are dense: tables, not card grids; no window chrome, no display-size headings. A section joins the sidebar only once it works.
- The home page explains and routes: the hero window is the check form over a real sample verdict, the case browser shows twelve real verdicts, each linking to its page.
- Hidden findings are stripped on the server (`lib/public-verdict.ts`) for every page and the public API, never in the browser.
- Results are real API data and show `checkedAtBlock`.
- Never print "safe" or "don't pay". Levels read "Issues found", "Worth a closer look", "No issues found in these checks".
- Name findings come from deployer evidence. Never claim which same-named processor is real beyond the known FabX processor.
- Findings that have not been disclosed to the affected party stay out of public copy until they have been.
