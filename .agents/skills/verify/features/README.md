# Holdfast features

| Feature | File |
| --- | --- |
| Add a receipt, confirm the facts, get a return date | [add-receipt.md](add-receipt.md) |
| Proof packet and calendar file | [proof-and-calendar.md](proof-and-calendar.md) |
| Device backup, clear and restore | [backup-and-restore.md](backup-and-restore.md) |
| Offline use and phone width | [offline-and-phone.md](offline-and-phone.md) |

## Helpers

```sh
ready() { [ -n "${CHECKED:-}" ] && [ "$CHECKED" = "${RUN:-}" ] || { echo "REFUSED: Doctor has not passed"; return 1; }; }
cli() { in_run "$EVIDENCE" "$RUN/cli/node_modules/.bin/playwright-cli" --raw -s="$(basename "$RUN")" "$@" < /dev/null; }
js() { jq -n --arg text "$1" '$text'; }
act() { local out; ready || return 1; out=$(cli run-code "async page => { page.setDefaultTimeout(10000); $1 }" 2>&1) && echo "$out" || { echo "FAILED: $1"; echo "$out"; return 1; }; }
tap() { act "await page.getByRole('button', { name: $(js "$1") }).click(); return 'tapped'"; }
tick() { act "await page.getByRole('checkbox', { name: $(js "$1") }).check(); return 'ticked'"; }
fill() { act "const f = page.getByLabel($(js "$1"), { exact: true }); await f.fill($(js "$2")); return await f.inputValue()"; }
pick() { act "const f = page.getByLabel($(js "$1"), { exact: true }); await f.selectOption($(js "$2")); return await f.inputValue()"; }
attach() { act "await page.getByLabel($(js "$1"), { exact: true }).setInputFiles($(js "$EVIDENCE/$2")); return 'attached'"; }
save() { act "const d = page.waitForEvent('download'); await page.getByRole('button', { name: $(js "$1") }).click(); await (await d).saveAs($(js "$EVIDENCE/$2")); return (await d).suggestedFilename()"; }
see() { act "const t = page.getByText($(js "$1")).first(); await t.waitFor(); return await t.innerText()"; }
shelf() { act "await page.reload(); await page.getByRole('heading', { name: 'Your shelf' }).waitFor(); await page.getByText('Opening your local cabinet').waitFor({ state: 'hidden' }); return (await page.getByRole('button', { name: /^Open / }).allInnerTexts()).join(' | ').replace(/\\s+/g, ' ') || 'shelf is empty'"; }
shot() { act "await page.screenshot({ path: $(js "$EVIDENCE/$1.png"), fullPage: true }); return 'saved'"; }
evidence() { ready && (cd "$EVIDENCE" && "$@"); }
fresh() { local out daemon; ready || return 1; daemon=$(verify_run close) || return 1; if [ -n "$daemon" ]; then cli close > /dev/null || return 1; fi; out=$(in_run "$EVIDENCE" "$RUN/cli/node_modules/.bin/playwright-cli" -s="$(basename "$RUN")" open "$URL/" < /dev/null 2>&1); verify_run browser "$(echo "$out" | sed -n 's/.*opened with pid \([0-9]*\).*/\1/p')" || return 1; see 'Ready to work offline' || echo "$out"; }
```

Every helper prints what the page shows. A `FAILED:` or `REFUSED:` line is a finding. `fresh` opens a new browser with an empty cabinet: records live in that browser only, so closing it wipes them.

## Before each file

Doctor has passed and the helpers are defined. Then define the two shared steps below once. Each file starts with `fresh`, so the order does not matter.

```sh
receipt() { tap 'Add receipt' && fill 'Receipt text' "$1" && tap 'Verify three facts'; }
add_bag() {
  receipt $'Merchant: Verify Store\nPurchase date: 2026-03-02\nOrder: SECRET-42\nItem: Commuter bag\nTotal: USD 59.00' &&
    tick 'I checked the merchant, item, and amount.' && tap 'Confirm & continue' &&
    fill 'Delivery / received date' 2026-03-04 && tick 'I checked the purchase date' && tap 'Confirm & continue' &&
    pick 'Return rule' days && fill 'Return window (days)' 14 && pick 'Return window starts on' arrival && tick 'Count the start date as day 1' &&
    fill 'Policy source label' 'Verify receipt' && fill 'Policy text and conditions' '14 days from delivery.' &&
    tick 'I checked the item-specific rule' && tap 'Save to my shelf' && see 'March 17, 2026'
} > /dev/null
```

`add_bag` saves one bag with a 14-day rule. It prints nothing when it works.

## What counts as proof

- The date on the screen matches a date you worked out by hand.
- A record counts as saved only after `shelf`, which reloads the page.
- An export counts only after you read the file.
- A refused input must also leave the shelf as it was.
