# MoneyNest — User Guide

**MoneyNest Expense and Smart Grocery Tracker** is a private, local-first money tracker for everyday spending, income, transfers, household purchases, budgets, and grocery price history. This guide explains the app screen by screen and describes what its totals mean.

> **Your records are stored on this device.** MoneyNest does not sync them to an online account. Download backups regularly so you can recover your data if browser storage is cleared or the device is replaced.

## Contents

1. [Getting started](#getting-started)
2. [Home](#home)
3. [Add entries](#add-entries)
4. [List and Calendar View](#list-and-calendar-view)
5. [Reports](#reports)
6. [Settings](#settings)
7. [How totals work](#how-totals-work)
8. [Privacy, backup, and restore](#privacy-backup-and-restore)
9. [Troubleshooting](#troubleshooting)
10. [Install, run, and publish](#install-run-and-publish)
11. [Project notes](#project-notes)

## Getting started

### First launch

On the welcome screen, choose one of these actions:

- **Start fresh** creates a new private tracker on this device.
- **Restore a backup** loads a JSON backup previously exported from MoneyNest. Restore replaces the current data after you confirm; see [Restore a backup](#restore-a-backup).

MoneyNest does not require an account or sign-in. Choose a name in Settings if you want it shown in the Home greeting.

### Main navigation

The bottom navigation has five screens:

| Tab | Use it for |
|---|---|
| **Home** | Monthly cashflow, account activity, scheduled reminders, and frequently purchased grocery items. |
| **Reports** | Overview, spending, account, and grocery reports for a selected month. |
| **Add** | Enter an expense, income, or transfer; open Favourites and Categories & Limits. |
| **List** | Search, filter, edit, and review transactions in Past Sessions or Calendar View. |
| **Settings** | Manage accounts, reminders, category labels and limits, backup, CSV export, and app preferences. |

The month controls on Home, Reports, and List share the selected month. Changing the month in one of these views updates the others.

### Install and offline use

MoneyNest is a Progressive Web App (PWA). Open the hosted site in a supported browser and use its **Install app** option. On iPhone or iPad, open the site in Safari, tap **Share**, then choose **Add to Home Screen**. After the app shell has loaded successfully, the PWA can reopen offline; features that depend on browser file access may still require browser support and permission.

## Home

### Monthly Net Cashflow

The hero card shows the selected month and its net cashflow, with income and expense summaries. Use the month arrows to move between months. **How is this calculated?** explains the summary in the app.

This is a monthly flow summary, **not** the amount currently held in your accounts.

### Quick actions

- **Add Income** opens the Add tab in Income mode.
- **Add Expense** opens the Add tab in Expense mode.
- **Transfer** opens the Add tab in Transfer mode.

### Account Activity

This section summarizes Cash and bank activity and Credit Card activity for the selected month, then lists the accounts. Use the month shown in the heading to understand which month's activity is displayed. Opening and prior-month balances are not carried into the selected month's Account Balances report; carry-forward balances are a separate concept.

### Scheduled Reminders

Home shows up to three upcoming reminders. **Mark paid** advances a plain reminder. For a typed recurring entry, the action asks you to confirm and save the prefilled transaction. **Skip** advances the reminder without recording a transaction. The reminder actions do not send push notifications.

### Top Items and grocery alerts

**Top Items** highlights frequently purchased grocery items; choose **Details** to open Groceries. Grocery alerts can appear when recorded prices meet the app's comparison rules.

## Add entries

The Add screen has **Expense**, **Income**, and **Transfer** modes. Choose the category or direction first, then complete the fields shown for that entry. The total and amount are shown before saving.

### Expense

1. Choose a category and, where offered, a sub-category.
2. Enter the date and time, account/payment option, and **Paid By** name.
3. Complete the fields shown for the selected category and choose **Save Entry**.

Common fields include amount, notes, date and time, and payment method. The saved built-in payment/account labels are **Cash**, **Account**, and **Credit Card**; payment options such as UPI or Debit Card may also be available where applicable.

For grocery-style categories, choose a store (**Dmart**, **RelianceMart**, **Local Shop**, or **Other**) and an entry mode:

- **Single Item** records one item with its name, quantity, unit, and price.
- **Bulk Entry** records multiple item rows and updates the bill total as you enter them.

Available grocery units include g, kg, ml, litre, box, bottle, dozen, piece, and pack. Some categories show specialized fields—for example, Vehicle → Fuel can include litres and odometer; Health entries may include hospital/clinic or medicine details. The fields depend on the selected category.

### Income

Choose an income category, then enter the amount, date and time, account, and any optional details shown. Built-in income categories include Salary, Business, Interest, Dividends, Gifts, Refunds, Rewards, and Coupons.

### Transfer

Choose the transfer kind:

- **With a person** records a transfer to or from a person. Enter the person and whether the money was **Sent** or **Receive**.
- **Between my accounts** moves money between your own accounts. Choose the **From** and **To** accounts. UPI is not an account destination.

Own-account transfers do not count as income or spending. A sent person transfer counts as spending; a received person transfer counts as income.

### Favourites

Use **Favourites** at the top of Add to reopen a saved transaction template. Review its values before saving; a favourite is a shortcut, not a new transaction by itself.

### Editing an entry

Open a transaction from List or a report to edit it. The editing banner offers **Change Category** when relevant and **Cancel** to abandon the edit. Saving applies the change to the existing entry rather than adding a duplicate.

## List and Calendar View

### Past Sessions

Past Sessions groups transactions by date. Use search to find a title, category, note, or person. Open the filter button to narrow the list by **Paid by**, **Transaction type**, and **Account**. The summary shows Income, Expense, and Net for the filtered results.

Use the month navigation to move through transaction history. A selected calendar date can filter Past Sessions to that day. **Clear date** removes that day filter and returns to the month's full transaction list; it does not delete data.

### Calendar View

Calendar View displays the selected month's transactions on a calendar. Amounts are shown with a plus or minus sign and the rupee symbol. Tap a date to open Past Sessions filtered to that day.

- **Delete Day** removes all transactions for the selected date. It is shown only while a date is selected.
- **Delete Month** removes all transactions in the displayed month.

Both delete actions are destructive. Check the selected date or month before confirming.

## Reports

Use the month control at the top of Reports. The report sections are **Overview**, **Spending**, **Accounts**, and **Groceries**.

### Overview

- **This Month Overview** compares spending with the monthly budget limit, when one is set.
- **Income vs expense · 6 months** compares monthly inflows and expenses.
- **Net worth · 12 months** shows month-end account position over time; the month-end balances detail is available below the chart.
- **Recent Transactions** provides a shortcut to the List.

### Spending

Spending reports organize expense activity by category and account. **Spending by Person** groups expenses by the Paid By name. It is an expense breakdown; income and transfers are not included in that calculation. Choose **View expense categories** to open the category breakdown.

### Accounts

The **Account Balances** report is for the selected month. It shows account activity and In/Out totals for that month, including flow bars where there is activity. It is not a carry-forward balance sheet: a month with no account transactions can show zero activity even when the account had money before that month.

**Spending by Account** answers how expenses were allocated across accounts. It is separate from the Accounts report's monthly In/Out view.

### Groceries

Groceries reports and the Groceries tab use saved grocery purchases to show item price history, store comparisons, and trends where enough comparable purchases exist. Purchases count as expenses once; linking an item to the catalog does not create a second expense.

## Settings

### Accounts

The default accounts appear in this order: **Cash**, **Account**, **Credit Card**. You can add custom accounts and choose a type. Set each opening balance to the balance from **before** the transactions you have entered, not today's balance. For a credit card, a negative opening balance represents money owed.

Saved Accounts shows the opening balance. Use the row controls to edit, archive, reorder, or delete an eligible unused account. Archived accounts remain in historical records and totals but are not offered for new entries. Accounts with linked records may not be deletable until those links are resolved.

### Recurring Reminders

Create a reminder with a name, next due date, and frequency: weekly, monthly, half-yearly, or yearly. The type can be **Reminder only**, **Expense**, **Income**, or **Transfer**. An amount is optional for a plain reminder and can be included for a typed recurring entry; typed entries can also store the applicable account and category details.

- **Reminder only:** Mark paid to advance the next due date; it does not create a transaction.
- **Expense, Income, or Transfer:** Confirm and save the prefilled entry; this creates the transaction and advances the schedule.
- **Skip:** Advance to the next scheduled occurrence without creating a transaction.
- **Edit / Delete:** Change or remove the saved reminder.

Reminders are shown in the app; they do not trigger operating-system notifications. Monthly/yearly dates near the end of a month adjust to the last valid day when necessary.

### Categories & Limits

Expand only the categories you want to edit. Rename a category or sub-category, set its monthly limit, and save. The page shows the combined monthly limit and lets you apply one limit across categories. Renaming labels changes their display while retaining saved entry data. Built-in expense categories include:

```text
Bills
Entertainment
Essentials
Finance
Food & Drinks
Gifts
Health
Home
Insurance
Others
Rent
Shopping
Transport
Vehicle
```

Available sub-categories depend on the category and can be managed in this screen.

### Device Backup

- **Choose folder** selects a folder for backup files on browsers that support folder access. MoneyNest remembers the folder handle on this device; the browser may ask for permission again later. **Forget** removes the saved folder selection.
- **Download** creates a JSON snapshot of MoneyNest data. If folder access is unavailable, the browser uses its normal download location.
- **Import** selects a JSON backup to restore.

Automatic scheduled backups are **not available**. You must choose **Download** to create a backup. The **Last backup** status shows the most recently completed download.

Restore replaces the current saved data. Before replacement, MoneyNest offers **Cancel**, **Replace**, or **Back up & Replace**. It stores a temporary undo snapshot; after a successful restore, use **Undo restore** promptly if you need to return to the previous data. Keep a separate downloaded backup as your durable copy.

### Export CSV

CSV export is for spreadsheet use, not a full restore backup. Choose a period—**All**, **This Month**, **Last Month**, **3 Months**, or **Custom**—and optionally select a custom date range. Filter by **Paid By** and **Accounts**, then choose which transaction types to include: **Expense**, **Income**, and/or **Transfer**. Select **Export CSV** to download the matching rows.

### Other settings

- **Default Payer** prefills the Paid By field on new expenses; it can be changed per entry.
- **Transfer review** lists person transfers whose direction needs review.
- **App Lock Reminder** is only a reminder setting. It does not provide a PIN, biometrics, encryption, or app access control.
- **Install MoneyNest** offers the browser install action when available, and iOS installation guidance otherwise.
- **Clear Local Data** permanently removes MoneyNest data stored on this device. Download a backup first if you want to keep a copy.
- The About area displays the app version and VISIRA credit.

## How totals work

| Name | Meaning |
|---|---|
| **Monthly Net Cashflow** | Selected-month income minus selected-month expenses. Person transfers count as income when received and expenses when sent; own-account transfers are excluded. |
| **Monthly budget remaining** | The monthly budget limit minus spending counted against that budget. A budget must be set before a remaining amount is available. |
| **Home Account Activity** | Selected-month activity summarized as Cash and bank and Credit Card, with account rows below. It is not the same as net cashflow. |
| **Reports → Accounts** | Per-account In/Out activity for the selected month. It does not include balances carried forward from earlier months. |
| **Spending by Person** | Expenses attributed to the Paid By field; it does not group income or transfers. |
| **Grocery price history** | Comparable unit prices from saved purchase lines. Units must be compatible for meaningful price comparisons. |

Amounts are stored as integer paise and displayed as Indian rupees with Indian-style digit grouping. For example, `₹1,00,000.00` is one lakh rupees.

## Privacy, backup, and restore

- MoneyNest has no login, cloud user account, server sync, ads, or analytics. Records are stored in browser storage on the current device. The selected backup-folder handle is stored locally in IndexedDB.
- The app shell, fonts, and icon assets are bundled for offline use. The service worker caches the application files; it is not a cloud backup of your records.
- Data leaves the device only when you export/download/share it or otherwise choose a file operation.
- Clearing browser site data, resetting MoneyNest, or uninstalling the app may remove local records. Export a JSON backup regularly and keep it somewhere separate from the device.
- Restoring an older backup replaces the current data with the contents of that backup. Review the confirmation and make a safety backup first if you want to preserve the current state.

### Recommended backup routine

1. Open **Settings**, then select **Device Backup**.
2. Optionally choose a backup folder if your browser offers folder access.
3. Select **Download** after important changes or on a regular schedule you choose.
4. Confirm the Last backup time updates and keep the JSON file in a safe location.
5. Periodically verify that you can locate the saved file; restore only when you intend to replace the current tracker.

## Troubleshooting

### My data is missing

Check that you opened MoneyNest in the same browser profile and on the same device. Browser storage is device- and profile-specific; it does not automatically move with the app installation. If you have a JSON backup, use **Settings → Device Backup → Import**.

### The app will not start

The recovery screen can download raw local data, restore a backup, or reset local data. Download raw data first if you need a copy. Reset is permanent.

### Backup folder or file access is unavailable

Folder selection depends on browser support and permission. If unavailable, use the browser's standard download location and select a JSON file using the normal file picker when restoring.

### The app appears not to update

Connect to the internet, reopen the hosted app, and allow the service worker to install the latest version. Close and reopen the installed PWA if it still shows an older shell. The app's Update action may appear when a new version is ready.

## Install, run, and publish

### Run locally on Windows

From the project folder, run:

```powershell
.\serve-moneynest.ps1
```

Or use Python:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`. A local HTTP server is needed for service workers and PWA testing; opening the HTML file directly is not an equivalent test.

### Run the automated tests

```bash
node --test
```

### Publish with GitHub Pages

1. Put the contents of the project folder at the root of a GitHub repository.
2. Push the files to the `main` branch.
3. In repository **Settings → Pages**, choose **Deploy from a branch**.
4. Select `main` and `/(root)`, then save.
5. Open the published URL and test the app online and offline.

The URL format is `https://<github-username>.github.io/<repo-name>/`.

Before a release, run `node scripts/bump-version.mjs`, run the tests, verify backup/restore, and confirm `manifest.json`, `service-worker.js`, local fonts, and icon assets are included in the published files.

For Android packaging, PWABuilder can use the live HTTPS URL. iPhone and iPad users can install from Safari using **Add to Home Screen**.

## Project notes

| File / folder | Purpose |
|---|---|
| `index.html` | PWA entry point. |
| `moneynest-app.html` | Main interface, styles, and app event logic. |
| `money.js`, `accounts.js` | Currency and account calculations/migrations. |
| `reminder-utils.js`, `report-utils.js` | Reminder recurrence and report calculations. |
| `price-utils.js`, `grocery-catalog.js` | Grocery price normalization, catalog, and comparisons. |
| `local-store.js`, `app-state.js` | Local data loading, saving, and app state. |
| `backup-restore.js` | Backup validation, export, and restore. |
| `ui-shell.js`, `pwa.js` | Navigation, install/update flow, and browser lifecycle behavior. |
| `fonts/` | Locally bundled fonts, icon registry, and licenses. |
| `manifest.json`, `service-worker.js`, `offline.html` | PWA metadata, offline cache, and fallback page. |
| `tests/` | Node.js automated tests. |

App version: 2.3.4

## Credits

Built by VISIRA.
