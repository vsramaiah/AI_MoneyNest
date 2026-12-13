# MoneyNest Expense and Smart Grocery Tracker

MoneyNest is a local-first Progressive Web App for tracking groceries, household expenses, income, transfers, shopping activity, budgets, and price history. It is designed for one device first: the app stores data in the browser on that device and works offline after the app shell is cached.

## Install Or Run

Open the app in Chrome, Edge, or Safari and use the browser's install option:

```text
https://<github-username>.github.io/<repo-name>/
```

For local testing:

```powershell
.\serve-moneynest.ps1
```

Or:

```bash
python -m http.server 8080
```

Then open:

```text
http://localhost:8080
```

## Features

| Feature | Description |
|---|---|
| Transactions | Add expense, income, and transfer entries |
| Accounts | Track cash, bank and credit-card balances |
| Grocery Tracking | Record grocery items with store, payment mode, quantity, unit, and price |
| Bulk Grocery Entry | Add multiple grocery rows quickly |
| Monthly Budgets | Save budgets month by month |
| Category Limits | Track category-level budget limits per month |
| Cashflow Summary | Show monthly income minus spending, including received and sent transfers |
| Transactions | Review entries by date, month, and type |
| Calendar | Browse entries by day or month and delete selected ranges |
| Reports | View spending, account, grocery, and cashflow summaries |
| Device Backup | Export or restore a local JSON backup |
| Offline PWA | Cache the app shell with a service worker |
| CSV Export | Export purchases, expenses, incomes, and transfers |
| Scheduled Reminders | Manage recurring entries in Settings and review upcoming reminders on Home |
| Quick-add Favourites | Open saved transaction templates using View Favourites in the Add tab |

Monthly net cashflow is income minus expenses for the selected month; it is not an account balance. Monthly budget remaining is the selected month's budget minus spending. Transfers with people count as income when received and spending when sent. Transfers between your own accounts are excluded from both.

## Offline And Privacy Model

- MoneyNest has no login, cloud user account, server sync, analytics, ads, or third-party tracking.
- Data is saved in browser `localStorage` on the current device.
- Instrument Sans, Alata, Spline Sans Mono, and `MaterialSymbolsRounded-MoneyNest-v2.woff2` are bundled locally for offline use. Keep their license texts in `fonts/`.
- App icon names are restricted to the local registry in `fonts/icons.js`; supplied Material SVGs override ligatures where available, and unknown names use a generic SVG rather than rendering raw icon-name text.
- Several open windows stay in sync: when one window saves, the others reload the data automatically.
- Data leaves the device only when you export a backup file or manually share files.
- A Content-Security-Policy in `moneynest-app.html` blocks requests to other sites. Update `connect-src` if you add a backend.
- Clearing browser site data, resetting the app, or uninstalling the PWA can remove local data.
- Export a JSON backup regularly if the data matters.

## App Lock

The current App Lock setting is only a reminder flag in the UI. It does not add a PIN, biometric lock, encryption, or operating-system-level protection. Use your device lock and browser profile protection for real access control.

## Backup And Restore

Backups are JSON files exported from the app, including accounts, account links, the grocery item catalog, recurring reminders and favourites. Restore validates the backup before applying it, repairs fixable problems (unsafe or duplicate IDs, numbers stored as text) and rejects malformed files. If saved data cannot be read at startup, the recovery screen can download the raw data, restore a backup, or reset the app. Restoring an older backup without reminders or favourites replaces those lists with empty ones.

In **Settings → Device Backup**, choose a backup folder to save future backups there and restrict Restore to backup files in that folder. The folder handle is stored locally in IndexedDB and may require permission again later. Folder access depends on browser support and may not be available on some mobile browsers; when unsupported, MoneyNest uses the browser's standard download and file picker.

Existing income is assigned to Account during migration. Cash, UPI, debit cards and credit cards are mapped from their saved payment methods; unknown methods are placed in an Unspecified payment account. Opening balances start at zero and should be reviewed in Settings → Accounts. Enter each balance from before its recorded transactions, not its current balance, to avoid counting transactions twice. Earlier transfers between UPI and Account may map to the same bank account; inspect these in Settings → Transfer review and correct them where needed. A negative credit-card balance means money owed. Archived accounts remain included in the totals but cannot be used for new entries.

Grocery purchases are stored once as purchases and already count toward expenses; the item catalog links purchase lines for price history without creating duplicate expenses. Item price comparisons only include compatible units, and price alerts use the latest price versus the median of up to five earlier comparable purchases.

UPI is a bank payment method, not a separate account type. Previously created UPI-type accounts retain their balances, names and transaction links as separate Bank accounts; they are not merged automatically. Review these accounts if they represent the same real bank balance. Person transfers with an unrecognized direction are listed for review and are not assigned a sent/received effect.

Reminders appear while the app is open; they do not send device notifications. A plain reminder’s **Mark paid** action advances its next due date and does not create a transaction. A recurring entry’s **Confirm** opens the Add form with details prefilled; saving creates the transaction and advances the due date. **Skip** advances without creating a transaction. For monthly and yearly reminders, dates such as the 31st or 29 February use the last available day of shorter months and return to the original day when possible.

Recommended backup flow:

1. Open **Settings**.
2. Open **Device Backup**, optionally choose a backup folder, then choose **Download**.
3. Store the downloaded JSON file somewhere safe.
4. Use **Restore Backup** only with files exported from MoneyNest.

## Expense Categories

Top-level categories in the Add tab:

```text
Bills
Finance
Food & Drinks
Essentials
Health
Home
Entertainment
Gifts
Insurance
Shopping
Others
Rent
Transport
Vehicle
```

Older backups may contain legacy category names such as `Groceries`, `Food & Dining`, `Cleaning Supplies`, or `Personal`. The app normalizes supported legacy names when loading older data.

## Income Categories

```text
Salary
Business
Interest
Dividends
Gifts
Refunds
Rewards
Coupons
```

## Transfer Logic

- Transfers are stored as transaction records.
- Person transfers count as income when received and spending when sent.
- Transfers between your own accounts are neutral, but remain visible in activity and the calendar.
- RuPay credit-card entries and accounts are consolidated into Credit Card. Historical transfers between the merged cards remain visible and have no effect on the combined balance.
- Backups from this version use schema 10 and cannot be read by app versions that do not support schema 10.

## Project Structure

```text
AI_MoneyNest/
|-- index.html              # PWA entry redirect
|-- moneynest-app.html      # Main app layout, styles, and remaining feature logic
|-- money.js               # Paise conversion and transfer accounting
|-- accounts.js            # Account migration and balance calculations
|-- reminder-utils.js      # Reminder recurrence date calculations
|-- report-utils.js        # Reporting calculations
|-- grocery-catalog.js     # Grocery item catalog and unit price metrics
|-- app-state.js            # Local state, profile, and backup status helpers
|-- backup-restore.js       # Backup validation, export, and restore logic
|-- local-store.js          # localStorage load/save/normalize helpers
|-- ui-shell.js             # Tab navigation and modal open/close UI logic
|-- pwa.js                  # Install prompt, online/offline events, and SW update flow
|-- manifest.json           # PWA manifest, icons, screenshots, and shortcuts
|-- service-worker.js       # Offline app-shell and runtime caching
|-- offline.html            # Offline fallback page
|-- serve-moneynest.ps1     # Local dev server for Windows PowerShell
|-- fonts/                  # Instrument Sans, Alata, Spline Sans Mono, Material Symbols subset (.woff2) and licenses
|-- screenshot-wide.svg     # PWA wide screenshot preview
|-- screenshot-narrow.svg   # PWA mobile screenshot preview
|-- icon-192.png            # 192px app icon
|-- icon-512.png            # 512px app icon
|-- icon-maskable.png       # Maskable PNG icon
|-- apple-touch-icon.png    # iOS home screen icon
`-- .nojekyll               # Disables Jekyll on GitHub Pages
```

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vanilla HTML, CSS, and JavaScript |
| Storage | Browser `localStorage` |
| Offline | Service Worker and Cache API |
| PWA | Web App Manifest and install prompt |
| Packaging | GitHub Pages and optional PWABuilder |

## Deploy To GitHub Pages

MoneyNest works with GitHub Pages using **Deploy from a branch**.

1. Create a GitHub repository.
2. Upload the contents of this folder to the repository root.
3. Commit the files to the `main` branch.
4. Open GitHub **Settings > Pages**.
5. Set **Source** to **Deploy from a branch**.
6. Select branch `main` and folder `/ (root)`.
7. Save and wait for the site to publish.

Live URL format:

```text
https://<github-username>.github.io/<repo-name>/
```

## Release Checklist

Before sharing a new version:

1. Run `node scripts/bump-version.mjs` before every deploy.
2. Open the app online and refresh twice so the latest service worker installs.
3. Confirm the app still opens after going offline.
4. Add a test expense, income, and transfer.
5. Export a backup and restore it.
6. Confirm the app install prompt and icons still work.
7. Confirm `manifest.json`, `service-worker.js` and the `fonts/` folder are included in the deployed root.

## PWABuilder Android Packaging

After the GitHub Pages URL is live:

1. Open the live MoneyNest URL.
2. Confirm the app loads and works offline after refresh.
3. Go to `https://www.pwabuilder.com/`.
4. Paste the live URL.
5. Review the PWA checks.
6. Generate the Android package.
7. Follow PWABuilder's signing and export steps.

Notes:

- PWABuilder needs a live `https://` URL, not localhost.
- Android users can install either the PWA or the packaged app.
- iPhone users install from Safari using **Add to Home Screen**.

## License

Personal and family use. Not for redistribution.

## Credits

Built by VISIRA.

App version: 2.3.4
