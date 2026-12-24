---
name: verify
description: Verify Holdfast by driving the production build in a headless browser. Add a receipt, check the return date, export the proof packet, back up, clear, restore and work offline. Use before shipping a change to extraction, dates, storage, backups or exports; skip for docs-only or test-only changes.
---

# Verify Holdfast

`pnpm run check:ci` covers the suites. This uses the built app like a person with a receipt. Use made-up receipts only. No secrets are needed.

## Launch

```sh
OUT=$(mktemp -d); echo $OUT
pnpm install --frozen-lockfile && pnpm run build
PORT=4320 node server.mjs > $OUT/app.log 2>&1 & echo $! > $OUT/app.pid
curl -s --retry 20 --retry-delay 1 --retry-connrefused http://127.0.0.1:4320/health; echo
pw() { (cd $OUT && npx -y @playwright/cli@latest -s=holdfast "$@"); }
tap() { pw --raw click "getByRole('button', { name: '$1' })"; }
tick() { pw --raw check "getByRole('checkbox', { name: '$1' })"; }
fill() { pw --raw fill "getByLabel('$1', { exact: true })" "$2"; }
shelf() { sleep 1; pw --raw find --regex 'button "Open' | grep -o 'button "Open[^"]*"' || echo 'shelf is empty'; }
pw open http://127.0.0.1:4320/
```

Ready when `pw find "Ready to work offline"` matches. Data lives in this browser session's IndexedDB, so closing the session wipes it. A new shell needs `OUT` and the functions again.

## Drive

```sh
# Paste a receipt whose date is ambiguous: the app must leave the date empty
tap 'Add receipt'
fill 'Receipt text' $'Merchant: Verify Store\nDate: 02/03/2026\nItem: Commuter bag\nTotal: USD 59.00'
tap 'Verify three facts' && tick 'I checked the merchant, item, and amount.' && tap 'Confirm & continue'
pw --raw eval '() => "date: " + document.querySelector("input[type=date]").value'
# 14 days from delivery on 4 March, delivery is day 1: the detail must say March 17, 2026
fill 'Purchase date' 2026-03-02 && fill 'Delivery / received date' 2026-03-04
tick 'I checked the purchase date' && tap 'Confirm & continue'
pw --raw select "getByLabel('Return rule', { exact: true })" days && fill 'Return window (days)' 14
pw --raw select "getByLabel('Return window starts on')" arrival && tick 'Count the start date as day 1'
fill 'Policy source label' 'Verify receipt' && fill 'Policy text and conditions' '14 days from delivery.'
tick 'I checked the item-specific rule' && tap 'Save to my shelf'
pw find 'March 17, 2026'
# The packet holds the original receipt and the facts
tap 'Export proof packet'
unzip -l $OUT/.playwright-cli/*.zip && unzip -p $OUT/.playwright-cli/*.zip proof-packet.html | grep -c 'Commuter bag'
pw screenshot --filename=detail.png
# Reload keeps the purchase; back up, clear, restore: it comes back
tap 'Close dialog' && pw --raw reload && shelf
tap 'My device' && tap 'Download device backup' && sleep 2
BACKUP=$(cd $OUT && ls -t .playwright-cli/*.zip | head -1); echo $BACKUP
tap 'Clear this device' && tap 'Yes, clear this device' && pw --raw reload && shelf
tap 'My device' && pw --raw run-code "async page => { await page.locator('input[aria-label=\"Backup file\"]').setInputFiles('$OUT/$BACKUP') }"
pw find 'Restored 1 purchase' && pw --raw reload && shelf
# Offline: the app still loads and opens the purchase
pw network-state-set offline && pw --raw reload && tap 'Open Commuter bag' && pw find 'March 17, 2026'
pw network-state-set online && tap 'Close dialog'
# Phone: true means no sideways scroll
pw resize 390 844
pw --raw eval '() => document.documentElement.scrollWidth <= innerWidth'
pw screenshot --full-page --filename=phone.png
pw console warning
```

Open both screenshots.

Then try to break your change:

- Leave a fact unticked and continue: "Confirm this fact". Leave the return days empty: "Return days must be a whole number".
- Drop a file that is not a receipt (`.html`). Expect an error, and a good file must still work after it.
- Try dates that bend: 29 February, a one-month warranty from 31 January, day 0 against day 1. Work out the answer by hand first.
- **Add receipt**, then **Try a receipt with two items**. Save one, then **Discard remaining items**: only the saved one stays, at its own price and not the receipt total.
- Restore a truncated copy of the backup (`head -c 500`). The shelf must not change.
- Open an item with a confirmed date and use **Export this item’s dates (.ics)**. The file must not hold receipt text, order or serial numbers.

## Clean up

```sh
pw close; kill $(cat $OUT/app.pid)
```

## Report

Give each step you ran, the output that proves it, console errors, and the file paths in `$OUT`. If the build or launch failed, quote the error from `$OUT/app.log`.
