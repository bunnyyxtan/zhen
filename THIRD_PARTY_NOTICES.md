# Third-party notices

Zhen's own code is under the [MIT License](LICENSE). It includes or loads the following third-party work.

## Bundled in this repository

### taste-skill design kit

`apps/web/public/assets/` (`system.css`, `system.js`, `layout/`, `motion/`, `backgrounds/`, `moments/`, `icons/`,
`ui/base.css`, `ui/cards.css`, `ui/ui.js`, `ui/window/fragment.css`) comes from the taste-skill design kit, adapted
for Zhen. `page.css` and `app.css` in the same folder are Zhen's own.

```
MIT License

Copyright (c) 2026 Leonxlnx

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Loaded at runtime

- **Funnel Display, Funnel Sans and DM Mono** are served by Google Fonts under the SIL Open Font License 1.1.

## Dependencies

npm dependencies keep their own licenses, recorded in `package-lock.json` and each package's `node_modules`
folder. The main ones: Next.js and React (MIT), viem (MIT), @noble/hashes (MIT), OpenZeppelin Contracts (MIT),
Hardhat (MIT), Vitest (MIT).

## Data

Zhen reads public data: the TapeOut contracts on X Layer and FabX's public PoD data. It does not redistribute
either beyond the facts shown in verdicts.
