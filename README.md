# Payday Path MVP

A mobile-first, installable-web-app starter for LedgerLoom Studio.

## Included
- Dashboard and paycheck allocation planner
- Transaction manager
- Bill schedule and paid/unpaid tracking
- Savings goals
- Manual credit-account/utilization tracker and habits checklist
- Spending summary, JSON backup, local data reset
- PWA manifest with 192px and 512px app icons
- iPhone `apple-touch-icon`
- Versioned service worker with network-first updates and offline fallback

## Deploy to GitHub Pages
1. Upload the contents of this folder to the root of the repository's `main` branch. Keep the `icons` folder and its two PNG files.
2. In repository Settings → Pages, select **Deploy from a branch**, branch **main**, folder **/(root)**, then Save.
3. Open the published GitHub Pages URL over HTTPS.
4. On iPhone, open the site in Safari, tap Share, then Add to Home Screen.

## Run locally
Open `index.html` in a modern browser. Some PWA installation/offline features require serving the folder over HTTPS or localhost.

## Important limitations
This is an early MVP, not a production financial service. Data is stored in browser localStorage on the current device and is not encrypted, synced, or protected by user accounts. Do not enter sensitive identifiers, bank credentials, or real account numbers. There is no bank connection, payment processing, credit bureau integration, official score calculation, multi-user backend, or cloud backup.

Before inviting real customers, add a secure backend and authentication, access controls, encryption in transit and at rest, tested backup/recovery, privacy policy, terms, data export/deletion workflows, accessibility testing, security review, and appropriate legal/compliance review. Do not market it as improving or guaranteeing a credit score.

No paid services or deployment have been initiated by this package build.