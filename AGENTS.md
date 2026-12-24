## Verification

Run `pnpm run check:ci` with port 4319 free (about 35 seconds after setup). [One-time browser setup](README.md#verification) installs two Chromium builds. `test:e2e` and `test:journeys` serve the existing build when run separately, so build first. Safari/Firefox, physical devices, real calendar imports and deployment are not covered. Deployment is a separate user-approved action.

## Conventions

- **Scripts:** before adding a script, use the first that works: a flag of a tool the repo already uses, its config, a maintained plugin, a one-line package.json script, or a test in the existing runner for anything that asserts. A custom script is only for behavior specific to this repo. Its first comment names the native option it couldn't use and why, it has a test, and the PR quotes that comment.
- **Libraries:** prefer a maintained, typed library, starting with the ones already installed, over hand-written general-purpose code. Write custom code for domain logic and glue. A PR says why it adds a dependency, or why a library that covers the hand-written code didn't fit. Use idb for IndexedDB, jszip for proof packets, @zip.js/zip.js (native core build) for split-volume backups, pdfjs-dist for PDF text and zod for stored and exported data.

## Tests

- Before adding a test, identify the specific behavior, a credible mistake it should catch, and an independently justified expected result.
- Prefer small, fast tests whose failures identify the broken behavior; use integration/E2E tests for interactions isolated tests cannot establish.
- Protect contracts, not internal structure. Do not reproduce implementation logic in assertions or mocks.
- Keep temporary development scaffolding out of maintained checks. Never delete or weaken a failing test just to make the suite pass.

## Data safety

- Receipt extraction produces suggestions, never verified facts. Unknown policy must remain unknown.
- Escape every user-controlled value in exported HTML and sanitize download names. Avoid logging receipt text, documents or backup contents.
