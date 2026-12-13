# MoneyNest Brand Reference

Use this guide as the source of truth for future logo and visual-brand changes. Do not replace or redraw the approved mark without checking with the user first.

## Approved Logo

- Primary mark: gold rupee coin on a deep-navy face, with three emerald nest ribbons beneath and cradling it.
- No wordmark or extra lettering inside the mark; the rupee symbol is the only character.
- Coin face: navy `#102359`.
- Coin rim: brushed-gold range, approximately `#D9B468` to `#B68938`, with warm highlights.
- Rupee: gold, matching the coin highlights.
- Nest: MoneyNest emerald `#006D39`, with restrained lighter emerald highlights such as `#07804A`.
- Logo background: white. Preserve clear padding around the coin and ribbons; keep the coin and nest centered and visually balanced.
- The approved reference is the leftmost Option 1 concept: a coin held by three sweeping nest arcs.

## Logo Assets

- `money-nest-mark.png` is the approved full-size source artwork used in the app.
- `icon-32.png` is the browser favicon.
- `icon-192.png` and `icon-512.png` are standard PWA icons.
- `icon-maskable.png` is the maskable PWA icon; keep the artwork inside its safe area.
- `apple-touch-icon.png` is the 180×180 Apple home-screen icon.
- When changing the source mark, regenerate all these variants from the same source so color and proportions remain consistent. Keep the service-worker shell list and cache version in sync.

## Logo Placement

- Home/app header badge: 40×40px white rounded square, `12px` radius; keep the mark centered and padded.
- Onboarding brand badge: 40×40px white rounded square.
- Onboarding hero emblem: 80×80px white rounded square.
- Settings About badge: about 38×38px; Device Backup and Export headers: about 36×36px.
- Keep the wordmark separate from the mark. On light surfaces use “Money” in navy `#102359` and “Nest” in emerald; on dark navy use white “Money” and mint “Nest” (`#34D399`).

## Core UI Palette

- Deep navy: `#102359` — major headers, active tabs, primary dark surfaces, and logo coin face.
- Process emerald: `#006D39` — progress/process bars, price-trend lines, and the nest mark.
- Action green: `#07804A` — primary Save and Export actions, with white text.
- Positive/income green: `#006D39` — positive transaction amounts and income chart series.
- Mint highlight: `#34D399` — restrained brand highlights, especially on dark surfaces.
- Gold: `#D9B468` / `#B68938` — coin rim and rupee; use as an accent, not body text.
- Warm white: `#FFFFFF`; warm alabaster: `#F7F6F2`.
- Main text: `#1B2333`; muted text: `#5B6577`; hairline border: `#D5D4CE`.
- Expense red: `#B3361B`; transfer blue: `#2457C5`.
- Cash identity gold: `#B88718`; Account identity blue: `#2457C5`; Credit Card identity brick red: `#B3361B`.
- Use semantic color consistently across screens. Keep account identity colors separate from transaction-type colors; do not recolor the Home Monthly Net Cashflow hero to match transaction rows.

## Typography

- Body copy, labels, controls, and navigation: **Instrument Sans**.
- Display headings, brand wordmark, and prominent currency figures: **Alata**.
- Currency figures and dates: use tabular numerals so values align; keep Indian rupee formatting and the proper negative sign.
- **Spline Sans Mono** is reserved for compact numeric/date fields that are intentionally monospaced, not used as a general body font.
- Keep font files bundled locally; do not load fonts from a remote service.

## Account Names And Identity

- Preserve the default account names and order everywhere: **Cash**, **Account**, **Credit Card**.
- Use the same icon, semantic color, and label for each default account in Home, Add, List, Reports, and Settings.
- Cash uses `payments` with gold `#B88718`; Account uses `account_balance` with blue `#2457C5`; Credit Card uses `credit_card` with brick red `#B3361B`.
- Custom account names and types remain user-defined. Do not silently rename custom accounts to a default label.
- Between-my-accounts transfers should have a distinct directional treatment, not an account-type color that could imply Cash, Account, or Credit Card.

## Surfaces And Shape Language

- Use warm alabaster `#F7F6F2` for the page background and white `#FFFFFF` for elevated content cards.
- Use a subtle `#D5D4CE` outline for cards and controls, with restrained shadows. Avoid multiple nested borders around one field.
- Use the app's **squircle** treatment for icon badges consistently. Center icons optically and use a consistent size within badges.
- Use rounded-xl card corners, medium-rounded controls, and pill shapes only for compact status/segmented controls where appropriate.
- Navy page headers use white text and a translucent squircle back-button surface. Keep header widths and alignment consistent between Settings and its sub-pages.
- The Welcome hero should use a navy-forward gradient that matches `#102359`; avoid shifting the navy toward teal or bright royal blue.
- Use a soft lavender tint for selected or grouped surfaces where the screen already uses that accent; keep content cards crisp and readable.

## Amount And Status Colors

- Income/positive transaction amounts: emerald `#006D39`.
- Expense/negative transaction amounts: brick red `#B3361B`.
- Transfer amounts: blue `#2457C5`.
- Account identity colors follow the Cash / Account / Credit Card mapping above, regardless of transaction type.
- Preserve the Home Monthly Net Cashflow hero's established income, expense, and net presentation; standardize other amount displays without redesigning that hero.
- Use gold for brand and Cash identity accents, not for small body text on a light surface unless contrast is sufficient.

## Icon Guidance

- Use the centralized local icon registry in `fonts/icons.js` for icon names, mappings, and SVG fallbacks.
- Use locally bundled Material Symbols assets; never depend on Google Fonts or a remote icon service at runtime.
- Add new Material Symbol names and supplied SVG paths to `fonts/icons.js`; check the app's existing icon entry before introducing a duplicate or alternate drawing.
- Do not put raw SVG path data or icon-name interpolation into `moneynest-app.html`. Render through the shared icon helper/registry so icons work offline and display as graphics rather than raw ligature text.
- Prefer simple, legible icons with consistent visual weight, size, and alignment. Avoid mixing heavy filled icons with thin outlined icons in the same control group.
- Pair icons with labels where the action may not be obvious. Do not use the logo mark as a generic action icon.

## Interaction And Content

- Keep labels consistent across screens, especially default account names, transaction types, category names, and action labels.
- Use **Save** and **Export** for primary green actions; use deep navy for navigation and selected states; use error red only for destructive actions or negative states.
- Use a clear distinction between informational actions and destructive actions. Confirm irreversible actions and explain what data is affected.
- Keep tap targets comfortably sized on mobile and preserve visible keyboard focus and text contrast.
- Keep dates, amounts, counts, and account labels consistent in format and casing throughout the app.

## Implementation Notes

- Keep the logo local and available offline; add any new logo asset to `service-worker.js` `APP_SHELL` and refresh the cache version using `node scripts/bump-version.mjs`.
- Keep PNG icon dimensions and manifest metadata accurate.
- Do not introduce remote font, icon, or image dependencies for the logo or app icons.
- Keep the product-facing design aligned with this guide and the usage documentation in `README.md`; do not treat implementation notes as permission to change an approved logo.
