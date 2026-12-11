# Payday Path MVP

A mobile-first, installable-web-app starter for LedgerLoom Studio.

## Included
- Dashboard and paycheck allocation planner
- Transaction manager
- Bill schedule and paid/unpaid tracking
- Savings goals
- Manual credit-account/utilization tracker and habits checklist
- Spending summary, versioned JSON backup and validated restore, local data reset
- PWA manifest with 192px and 512px app icons
- iPhone `apple-touch-icon`
- Versioned service worker with network-first updates and offline fallback
- Local data normalization on load, guarded storage writes, and JSON restore with file-size, structure, and user-confirmation checks

## Deploy to GitHub Pages
1. For the current test deployment, publish from `payday-path-iphone-test` at `/(root)` in repository Settings → Pages.
2. Keep `main` untouched until a separate release approval is given.
3. Open the published GitHub Pages URL over HTTPS.
4. On iPhone, open the site in Safari, tap Share, then Add to Home Screen.

## Run locally
Open `index.html` in a modern browser. Some PWA installation/offline features require serving the folder over HTTPS or localhost.

## Important limitations
This is an early MVP, not a production financial service. Data is stored in browser localStorage on the current device and is not encrypted, synced, or protected by user accounts. Do not enter sensitive identifiers, bank credentials, or real account numbers. There is no bank connection, payment processing, credit bureau integration, official score calculation, multi-user backend, or cloud backup.

Before inviting real customers, add a secure backend and authentication, access controls, encryption in transit and at rest, tested backup/recovery, privacy policy, terms, data export/deletion workflows, accessibility testing, security review, and appropriate legal/compliance review. Do not market it as improving or guaranteeing a credit score.

No paid services or deployment have been initiated by this package build.

## Stabilization status (2026-12-08)
- Working baseline preserved at commit `f18feddac03082c0ea1cb2ef73c2089a31213cb363875eae8155c92e2cfd6e9a` on branch `payday-path-v1-baseline-20261208`.
- Stabilization changes are being made only on `payday-path-iphone-test`.
- JSON restore accepts version 1 Payday Path backups and legacy raw JSON data objects; imported values are normalized before replacing current local data.
- Project Lead-reported manual regression checks completed successfully on 2026-12-08: iPhone responsive layout, general functionality, JSON backup download, backup restoration, preservation of existing data, rejection of malformed JSON, and the Credit Builder credit-card report hyperlink opening an external credit-card company destination. The external link is a navigation reference only; it does not establish a Payday Path integration with the card issuer, access to credit reports, payment reporting, or credit-bureau connectivity. These are functional checks, not a security certification or production-readiness approval.
- Storage writes now return an explicit success/failure result. Backup restoration reports success only after persistence succeeds; if the write fails, the prior in-memory data is restored. Credit-habits checklist updates use the same guarded save path and revert the checkbox state if persistence fails.

## Optional passkey sign-in (test branch)
- The test branch includes optional Supabase Auth passkey registration, sign-in, listing, and removal using WebAuthn.
- The browser SDK is pinned to @supabase/supabase-js 2.120.0 and explicitly opts in to the experimental passkey API.
- Supabase Dashboard setup is still required: Authentication → Passkeys must be enabled, and the relying-party ID/origin must match the exact HTTPS test deployment hostname. Do not change the relying-party ID after enrolling credentials; doing so invalidates existing passkeys.
- Passkeys may invoke Face ID, Touch ID, a device PIN, or a security key depending on the authenticator. Payday Path does not collect face images or biometric templates.
- Email/password and phone sign-in remain available as fallback methods. Passkey support is experimental and has not been certified for production use.
- No Supabase dashboard settings, production configuration, paid services, or production deployment are changed by this source-code implementation.


## Private account cloud data (test branch)
- `supabase/migrations/20261211000100_user_financial_data.sql` creates one JSONB financial-data record per authenticated user, protected by row-level security.
- The browser uses the Supabase authenticated client; no PostgreSQL connection URL or database password is shipped to the frontend.
- Writes use an expected-version check to prevent silent last-write-wins overwrites across devices. A version conflict pauses cloud writes and preserves the local copy for recovery.
- Apply the migration in the Supabase SQL Editor for project `dvqxaiatokaaxczprhim`. Until that migration is applied and verified, the app reports local-only mode and keeps data on the device.
- The first successful cloud initialization seeds an empty account record from that signed-in user's local data. If a cloud record already exists, it is treated as authoritative and loaded to the device.
- This is a test-branch implementation, not production readiness. Cloud data requires a reviewed privacy policy, retention/deletion process, backup/recovery testing, and security review before real-user use.
