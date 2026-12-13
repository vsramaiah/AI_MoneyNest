# MoneyNest Code, Fonts, and Colors

This is a quick technical/design reference for the implementation in this repository. It separates colors defined in the app theme from the semantic palette used for consistent future UI work.

## Code languages and runtime

| Language / technology | Where it is used |
|---|---|
| HTML | `moneynest-app.html` contains the main app UI; `index.html` is the PWA entry point; `offline.html` is the offline fallback. |
| CSS | App styles are primarily in the `<style>` block in `moneynest-app.html`; component and responsive styles are scoped by screen and component classes. |
| JavaScript | Browser app logic and data utilities live in the root `.js` modules and `fonts/icons.js`. The app uses browser APIs and vanilla DOM JavaScript; it is not built with React or another UI framework. |
| Service Worker JavaScript | `service-worker.js` manages the offline app shell and cached assets. `pwa.js` handles install/update and browser lifecycle behavior. |
| Node.js | `tests/` uses Node's built-in test runner (`node --test`); `scripts/bump-version.mjs` fingerprints app assets for releases. |
| PowerShell | `serve-moneynest.ps1` starts a local development server on Windows. |

There is no front-end bundler step. Local fonts, icons, and app modules are loaded directly by the PWA.

## Font files and roles

Font faces are declared in `moneynest-app.html`; the font files are in `fonts/`.

| Font | Local asset | Role | Declared weights |
|---|---|---|---|
| **Instrument Sans** | `fonts/InstrumentSans-Variable.ttf` | General UI: body copy, controls, labels, navigation, and buttons. | 400–700 |
| **Alata** | `fonts/Alata-Regular.ttf` | Display/headline styling, brand wordmark, and prominent currency values. Currency values use tabular numerals where possible. | 400 |
| **Spline Sans Mono** | `fonts/SplineSansMono-Variable.ttf` | Purposeful monospaced fields such as date/time inputs and compact technical values; not the general body font. | 400–600 |
| **Material Symbols Rounded** | `fonts/MaterialSymbolsRounded-MoneyNest-v2.woff2` | Locally bundled Material Symbols icon font. | 100–700 |

Use **Instrument Sans** as the default body font and **Alata** for display and monetary figures. Keep amounts and dates aligned with tabular numerals. Do not add remote font requests.

## Core theme colors

The main CSS custom properties are in the `:root` block in `moneynest-app.html`.

| Color name / token | Hex | Meaning |
|---|---|---|
| Deep navy / `--primary` | `#102359` | Brand navy, page headers, primary navigation, selected states, and major actions. |
| Deepest navy / `--navy-deep` | `#000E3A` | High-emphasis navy text and icon contrast. |
| Action green / `--accent` | `#07804A` | Agreed primary Save and Export action color; use white text. |
| Income/process green / `--income` | `#006D39` | Positive amounts, process/progress bars, and grocery price trends. |
| Expense / `--expense` | `#B3361B` | Expense and negative transaction amounts. |
| Transfer / `--blue` | `#2457C5` | Transfer amounts and Account identity accents. |
| Page background / `--background` | `#F7F6F2` | Warm alabaster page surface. |
| Surface / `--surface` | `#FFFFFF` | Cards, fields, and clean content surfaces. |
| Main text / `--text-primary` | `#1B2333` | Main text on light surfaces. |
| Muted text / `--text-secondary` | `#5B6577` | Secondary labels and helper text. |
| Hairline border / `--border` | `#D5D4CE` | Card and control outlines/dividers. |
| Strong border / `--border-strong` | `#B7B5AC` | Higher-contrast outlines when needed. |

### Supporting surface colors

| Use | Hex |
|---|---|
| Soft navy/blue container | `#E4ECFB` |
| Soft emerald container | `#E3F2EA` |
| Soft expense/error container | `#F8E6E1` |
| Lavender surface | `#E9EAF2` |
| Lavender outline | `#D9DCE7` |
| Soft neutral outline | `#E2E6DF` |
| Warm warning surface | `#FBF0D2` |
| Warning text | `#6B5A1E` |
| Gold accent | `#E3A317` |
| Dark gold foreground | `#765300` |

## Account and transaction colors

Keep account identity distinct from transaction type. Use the same account name, icon, and color in Home, Add, List, Reports, and Settings.

| Account | Icon | Foreground | Soft background |
|---|---|---|---|
| Cash | `payments` | `#B88718` | `#FBF0D2` |
| Account | `account_balance` | `#2457C5` | `#E4ECFB` |
| Credit Card | `credit_card` | `#B3361B` | `#F8E6E1` |

Default account order is **Cash → Account → Credit Card**. Between-my-accounts transfers need a visually distinct directional treatment and should not suggest that the transfer itself is a new account type.

| Transaction value | Color |
|---|---|
| Income / positive | `#006D39` |
| Expense / negative | `#B3361B` |
| Transfer | `#2457C5` |

Keep the Home **Monthly Net Cashflow** hero's existing presentation; do not recolor it when applying transaction-list colors elsewhere.

## Brand and status accents

| Use | Color |
|---|---|
| Approved logo coin face | `#102359` |
| Approved logo rupee and inner rim highlights | Gold range `#D9B468`–`#B68938` |
| Approved nest ribbons | `#006D39`, with restrained `#07804A` highlights |
| Dark-header wordmark highlight | `#34D399` |
| Reminder upcoming / lavender status | Background `#DCE1FF`; text `#000E3A` |
| Reminder overdue / error status | Background `#FFDAD6`; text `#93000A` |
| Paid/success soft state | Background `#E8F5EE`; text `#005229` |

Gold is an accent, not a default body-text color. Use a dark, contrast-safe foreground on gold surfaces.

## Icon source and shapes

- The icon registry and category mappings are in `fonts/icons.js`.
- Prefer the locally bundled Material Symbols and registered SVG fallbacks so icons work offline.
- Add or update icon names and SVG paths in the shared registry, rather than embedding raw path data in app markup.
- Keep icon weight, optical centering, size, and color consistent in a control group. Avoid mixing heavy filled icons with thin outlined icons without a clear reason.
- Use the shared **squircle** shape for colored icon badges. Keep the badge size and corner treatment consistent across screens.
- The logo is a brand mark, not a generic action icon.

## Layout and surfaces

- Use warm alabaster `#F7F6F2` behind white `#FFFFFF` cards.
- Prefer a single hairline border `#D5D4CE` and subtle elevation; avoid duplicate nested boxes around one input.
- Use rounded cards, medium-rounded controls, and pill shapes for compact status or segmented controls where appropriate.
- Use a navy-forward `#102359` for page headers and a consistent translucent squircle back-button treatment.
- Primary Save and Export actions use agreed action green `#07804A`; process/progress bars use `#006D39`.
- Use lavender for selected or grouped surfaces, not as a replacement for the main page background.

## Source-of-truth files

| Topic | Source |
|---|---|
| Main UI, styles, and font declarations | `moneynest-app.html` |
| Shared icon names, category mappings, and SVG fallbacks | `fonts/icons.js` |
| Account formatting and balance logic | `accounts.js`, `money.js` |
| Grocery price and unit logic | `price-utils.js`, `grocery-catalog.js` |
| Reminder recurrence rules | `reminder-utils.js` |
| Report calculations | `report-utils.js` |
| Offline asset list and cache version | `service-worker.js` |
| User-facing screen guide | `README.md` |
| Approved logo mark and visual identity rules | `BRAND_GUIDE.md` |

The tables above document the core palette and semantic roles, not every one-off historical CSS literal. When standardizing an older component, use the semantic colors in this reference and update the component's styles deliberately.
