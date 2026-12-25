# Device backup, clear and restore

All records live in one browser. A person downloads a backup, clears the device and restores from the file.

## Sub-features

- Full backup as a ZIP
- Clear this device, with a second confirmation
- Restore, with a check of the file before anything is written

## How to get to it (user POV)

Choose **My device** in the side menu.

## Driving it with playwright-cli

Preconditions: `doctor 0`, and the shared steps from [README.md](README.md).

1. Back up one purchase, then clear the device. Expect the bag, then `shelf is empty`.

   ```sh
   fresh; add_bag; shelf
   tap 'My device'; save 'Download device backup' backup.zip; evidence unzip -l backup.zip
   tap 'Clear this device' && tap 'Yes, clear this device'; see 'This device cabinet is now empty.'
   shelf
   ```

2. Restore half a file, then a file that is not a backup. Each must show an alert, and the shelf must stay empty.

   ```sh
   evidence node -e 'const b = fs.readFileSync("backup.zip"); fs.writeFileSync("half.zip", b.subarray(0, b.length / 2)); fs.writeFileSync("not.zip", "hello")'
   alert() { act 'const a = page.getByRole("alert"); await a.waitFor(); return await a.innerText()'; }
   tap 'My device'; attach 'Backup file' half.zip; alert
   shelf
   tap 'My device'; attach 'Backup file' not.zip; alert
   shelf
   ```

3. Restore the real backup. Expect `Restored 1 purchases`, and the bag with `Mar 17, 2026` after the reload. Restore it again: there must still be one bag.

   ```sh
   tap 'My device'; attach 'Backup file' backup.zip; see 'Restored 1 purchases'
   shelf
   tap 'My device'; attach 'Backup file' backup.zip; see 'Restored 1 purchases'
   shelf
   ```

## Gotchas

- A restore adds to the shelf and updates records with the same ID. It does not remove others.
- A backup over the volume limit has several files. This journey covers one file; `test/e2e/backup.e2e.ts` covers sets.
