# Holdfast

**Keep the proof. Lose the paper pile.** A private, local-first receipt cabinet that turns a receipt into a transparent return/warranty timeline and a ready-to-export proof packet.

## Run

Use the Node.js version in `.node-version` and the pnpm version pinned in `package.json`. No account, credentials, AI service, database server, or environment secrets.

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm start
```

Open **http://127.0.0.1:4319**. The production build works offline after its first successful load. Keep the same browser and address/port to use the same cabinet. For development, run `pnpm run dev` and open **https://holdfast.localhost** (no offline caching); [Portless](https://github.com/vercel-labs/portless) may ask for `sudo` on first run.

To run a portable build without installing dependencies, copy `dist/` and `server.mjs` together and run `node server.mjs` from that directory.

## Use

- Add pasted text, TXT/Markdown, text-layer PDFs, PNG, JPEG, or WebP. Photos and scanned PDFs need manual fact entry. Limits: 12 MiB per document, 20 PDF pages, 100,000 receipt-text characters, 10 attachments per purchase.
- Extracted facts are suggestions. Verify all of them. No universal merchant rule or legal entitlement is inferred.
- Return dates mean **the user’s recorded planning date**. Check product/seller eligibility, condition, fees, final-day cutoff, holidays, shipping/receipt requirements, and coverage yourself.
- **My device** exports and restores a complete backup. Large backups contain numbered ZIP volumes and a required index; download every file, keep the filenames, and select them together to restore. “Clear this device” is permanent without a backup.

## Privacy

Records and original files live only in this browser origin’s IndexedDB. There is no inbox access, analytics, external AI/OCR, cloud synchronization, background upload, or merchant submission. Static assets are the only network requests.

Local storage is **not an encrypted vault**. Anyone using this browser profile can access it. Private browsing, browser-data clearing, storage eviction, or a different origin can remove/separate data. Export backups. Downloaded packets/backups contain the receipt data and documents you added; share them intentionally.

## Verification

Run `pnpm run check:ci` with port 4319 free. First install both headless Chromium builds (add `--with-deps` on Linux if system libraries are missing):

```sh
pnpm exec playwright install chromium --only-shell                  # browser tests
pnpm dlx playwright-core@1.65.1 install chromium --only-shell       # journeys
```

Screenshots and sample exports go to `/tmp/holdfast-qa`; override with `HOLDFAST_EVIDENCE_DIR`. Safari/Firefox, real mobile devices and real calendar imports remain unverified.

## Deploy

- **Railway**: uses `Dockerfile` and `railway.json`; the server honors `PORT` and offers `/health`. Configure access controls before a release.
- **Cloudflare**: `pnpm run build:cloudflare` builds the Worker from `cloudflare.config.ts`; `pnpm run deploy:cloudflare` deploys it.
