# Add a receipt

A person pastes or uploads a receipt. The app suggests facts, the person confirms them in three steps, and the shelf shows the return date.

## Sub-features

- Reading merchant, item, date and amount from text, PDF or an image
- Three steps to confirm, with an error when a fact is not ticked
- Return rule in days, from purchase or delivery, with or without the start date as day 1
- A receipt with several items

## How to get to it (user POV)

Open the app and choose **Add receipt**. Paste text, or choose a file.

## Driving it with playwright-cli

Preconditions: `doctor 0`.

1. Paste a receipt with an ambiguous date. The date field must stay empty: `""`.

   ```sh
   fresh
   receipt $'Merchant: Verify Store\nDate: 02/03/2026\nItem: Commuter bag\nTotal: USD 59.00'
   tap 'Confirm & continue'; see 'Confirm this fact'
   tick 'I checked the merchant, item, and amount.' && tap 'Confirm & continue'
   act 'return await page.getByLabel("Purchase date", { exact: true }).inputValue()'
   ```

2. Fill in the dates and a 14-day rule that counts delivery on 4 March as day 1. An empty number of days is refused. The last day must be `March 17, 2026`.

   ```sh
   fill 'Purchase date' 2026-03-02 && fill 'Delivery / received date' 2026-03-04
   tick 'I checked the purchase date' && tap 'Confirm & continue'
   pick 'Return rule' days && fill 'Return window (days)' ''
   tick 'I checked the item-specific rule' && tap 'Save to my shelf'; see 'Return days must be a whole number'
   fill 'Return window (days)' 14 && pick 'Return window starts on' arrival && tick 'Count the start date as day 1'
   fill 'Policy source label' 'Verify receipt' && fill 'Policy text and conditions' '14 days from delivery.'
   tick 'I checked the item-specific rule' && tap 'Save to my shelf'
   see 'March 17, 2026'; shot detail
   ```

3. Reload. The shelf must list `Commuter bag`, `$59.00` and `Mar 17, 2026`.

   ```sh
   shelf
   ```

4. Upload a file that is not a receipt, then a good one. The first shows `Other files`; the second must still work.

   ```sh
   fresh
   evidence node -e 'fs.writeFileSync("bad.html", "<h1>x</h1>"); fs.writeFileSync("good.txt", "Merchant: File Store\nPurchase date: 2026-10-01\nItem: Desk clock\nTotal: USD 24.00")'
   tap 'Add receipt' && attach 'Receipt file' bad.html; see 'Other files'
   attach 'Receipt file' good.txt; see 'What did you buy?'
   act 'return await page.getByLabel("Item you are tracking", { exact: true }).inputValue()'
   ```

5. Save one item of a two-item receipt and discard the other. The shelf must hold only the headphones, at `$129.00` and not the receipt total of `$191.16`.

   ```sh
   fresh
   tap 'Add receipt' && tap 'Try a receipt with two items'
   tap 'Verify 2 items'; see 'Item 1 of 2'
   tick 'I checked the merchant, item, and amount.' && tap 'Confirm & continue'
   tick 'I checked the purchase date' && tap 'Confirm & continue'
   tick 'I checked the item-specific rule' && tap 'Save to my shelf'; see 'Item 2 of 2'
   tap 'Discard remaining items'; shelf
   ```

## Gotchas

- A date such as `02/03/2026` is ambiguous on purpose. The app must never guess it.
- Work out bending dates by hand first: 29 February, one month from 31 January, day 0 against day 1.
