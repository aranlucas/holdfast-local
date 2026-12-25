# Offline use and phone width

After the first load the app works without a network, and it fits a phone.

## Sub-features

- A service worker that serves the whole app offline
- Reading, saving and exporting without a network
- Layout at 390 px

## How to get to it (user POV)

Open the app once and wait for **Ready to work offline**. Then turn the network off, or open it on a phone.

## Driving it with playwright-cli

Preconditions: `doctor 0`, and the shared steps from [README.md](README.md).

1. Go offline, reload, and add a purchase. Expect an empty shelf, then the bag.

   ```sh
   fresh
   act 'await page.waitForFunction(() => navigator.serviceWorker.controller); await page.context().setOffline(true); return await page.evaluate(() => fetch("/health", { cache: "no-store" }).then(() => "ONLINE", () => "offline"))'
   shelf; add_bag; shelf
   ```

2. Export the packet offline and go back online. Expect the file name, then the bag.

   ```sh
   tap 'Open Commuter bag'; save 'Export proof packet' offline.zip; evidence unzip -l offline.zip
   act 'await page.context().setOffline(false); return "online"'; shelf
   ```

3. Check the phone layout on the shelf and in the purchase. Expect `true` twice: no sideways scroll.

   ```sh
   act 'await page.setViewportSize({ width: 390, height: 844 }); return await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)'
   shot phone-shelf
   tap 'Open Commuter bag'
   act 'return await page.getByRole("dialog").evaluate(d => d.scrollWidth <= d.clientWidth)'
   act 'await page.screenshot({ path: "phone-detail.png" }); return "saved"'
   ```

4. Read the console. Expect no errors.

   ```sh
   ready && cli console warning
   ```

## Gotchas

- The offline page comes from the last build this browser saw. A change shows only after a new `fresh`.
- Chrome treats `*.localhost` as secure, so the service worker works over plain HTTP here. On a real address it needs HTTPS.
