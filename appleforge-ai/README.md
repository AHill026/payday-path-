# Appleforge AI

Appleforge AI is a mobile-first software project workspace with explicit approval controls.

## Repository isolation

This application lives entirely in the `appleforge-ai/` directory of the shared repository and is intended to build from that directory as its own Cloudflare Worker. Payday Path files at the repository root are not part of this application.

- Git branch: `appleforge-ai`
- Application root: `appleforge-ai/`
- Cloudflare Worker name: `appleforge-ai-preview`
- Production deployment: not configured or authorized

## First milestone

The current interface is a browser-local demo. It includes:
- Overview dashboard and project list
- Seeded Payday Path pilot record
- Proposal submission and approve/reject decisions
- Snapshot metadata and a guarded rollback placeholder
- Settings and integration status

Important limitations:
- Browser localStorage is the only persistence.
- Approval decisions do not apply code changes.
- Snapshot records do not contain source files.
- Rollback does not restore code.
- GitHub is not connected yet; the Payday Path repository is only a read-only integration target in the interface.
- No authentication, multi-user storage, repository writes, or deployments are enabled.

These limitations are intentionally visible in the interface. Do not treat this milestone as production-ready.

## Local development

Requires Node.js 20.9 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Cloudflare preview

This project uses the Next.js App Router and the OpenNext Cloudflare adapter.

```bash
npm install
npm run cf:preview
```

The preview command runs locally in the Cloudflare Workers runtime. It does not publish the application.

Deployment is intentionally separate and is not authorized by this initial commit:

```bash
npm run cf:deploy
```

Do not run the deploy command without explicit approval.

## Environment variables

Copy `.env.example` to `.env.local` only if a later server-side GitHub read-only integration requires it. Never commit real tokens or secrets.

## Next milestones

1. Install dependencies and verify a production build.
2. Add authenticated user identity and durable storage.
3. Implement read-only GitHub repository inspection.
4. Replace snapshot metadata with actual versioned source snapshots.
5. Implement an enforceable approval service before any mutating operation.
6. Add explicit, separately permissioned deployment workflows.

Every external write, merge, or production deployment must remain behind a separate approval boundary.