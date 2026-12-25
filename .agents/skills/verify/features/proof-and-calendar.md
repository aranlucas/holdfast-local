# Proof packet and calendar file

A person opens a purchase and takes the proof with them: a ZIP with the original receipt and the facts, and a calendar file with the recorded dates.

## Sub-features

- Proof packet (ZIP) with receipt text, facts, policy, checklist and attachments
- Printable summary
- Calendar file for one item or for the timeline

## How to get to it (user POV)

Open a purchase on the shelf. Choose **Export proof packet** or **Export this item’s dates (.ics)**. **Timeline** exports all visible dates.

## Driving it with playwright-cli

Preconditions: `doctor 0`, and the shared steps from [README.md](README.md).

1. Attach a note and export the packet. It must hold the receipt, the note, and `Commuter bag` in the summary.

   ```sh
   fresh; add_bag
   file node -e 'fs.writeFileSync("condition.txt", "Unopened, with <script>alert(1)</script> tag")'
   attach 'Evidence file' condition.txt; see 'condition.txt'
   act 'await page.getByLabel("Condition / preparation notes").fill("<img src=x onerror=alert(1)>"); return "noted"'
   tap 'Save notes'; see 'Notes saved'
   save 'Export proof packet' packet.zip
   file unzip -l packet.zip
   file unzip -p packet.zip receipt.txt; echo
   file unzip -p packet.zip 'evidence/*'; echo
   ```

2. The markup in the note must be escaped in the summary. Expect `true true false`: the item is there, the escaped note is there, the raw tag is not.

   ```sh
   file sh -c 'unzip -p packet.zip proof-packet.html | node -e "const h = fs.readFileSync(0, \"utf8\"); console.log(h.includes(\"Commuter bag\"), h.includes(\"&lt;img src=x\"), h.includes(\"<img src=x\"))"'
   ```

3. Export the dates. Expect one event on `20260317`, and `0` lines with the order number or the receipt text.

   ```sh
   save 'Export this item' dates.ics
   file grep -E 'BEGIN:VEVENT|DTSTART|SUMMARY' dates.ics
   file grep -c -E 'SECRET-42|59.00|Unopened|onerror' dates.ics
   ```

## Gotchas

- `grep -c` exits 1 when it counts `0`. That is the good result here.
- Without a confirmed date the calendar button is disabled. A purchase with an unknown rule must not get a date.
