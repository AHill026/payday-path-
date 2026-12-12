# Appleforge AI

Appleforge AI is a mobile-first software project workspace with explicit approval controls.

## Repository isolation

This application lives entirely in the `appleforge-ai/` directory of the shared repository and is intended to build from that directory as its own Cloudflare Worker. Payday Path files at the repository root are not part of this application.

- Git branch: `appleforge-ai`
- Application root: `appleforge-ai/`
- Cloudflare Worker name: `appleforge-ai-preview`
- Production deployment: not configured or authorized

## Current interface milestone

The current interface is a browser-local demo. It includes:
- Overview dashboard and project list
- Seeded Payday Path pilot record
- Proposal submission and approve/reject decisions
- Snapshot metadata and a guarded rollback placeholder
- Settings and integration status

Approvals do not apply code changes. Snapshot records do not yet contain source files. GitHub is not connected yet.

## Supabase setup (separate Appleforge project only)

Create a dedicated Supabase project for Appleforge AI. Do not apply this migration to Payday Path's database.

1. In the Appleforge Supabase project's SQL Editor, run `supabase/migrations/0001_appleforge_core.sql`.
2. In the project API settings, copy the Project URL and publishable/anon key.
3. Add them to local environment variables using `.env.example` as the template.
4. Never use a service-role key in a `NEXT_PUBLIC_*` variable or commit any secret.

The migration creates only `appleforge_*` tables and enables row-level security. Each authenticated user can access only their own projects, proposals, and snapshots.

The Supabase client helper is in `lib/supabase.ts`. The current dashboard remains in local-demo mode until the dedicated Supabase project is provisioned and authentication/data loading is connected and tested.

## Local development

Requires Node.js 20.9 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Cloudflare preview

This project uses the Next.js App Router and OpenNext Cloudflare adapter.

```bash
npm install
npm run cf:preview
```

This previews locally in the Cloudflare Workers runtime; it does not publish the app.

Deployment is intentionally separate and is not authorized:

```bash
npm run cf:deploy
```

Do not run the deploy command without explicit approval.

## Environment variables

Use a dedicated Appleforge Supabase project for `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. These are public client configuration values; the anon/publishable key is protected by row-level security. Never expose a service-role key.

## Next milestones

1. Provision dedicated Supabase project and apply the isolated schema.
2. Implement and test authentication plus persistent project/approval data.
3. Add read-only GitHub repository inspection.
4. Replace metadata snapshots with actual versioned source snapshots.
5. Implement an enforceable approval service before any mutating operation.
6. Add explicit, separately permissioned deployment workflows.

Every external write, merge, or production deployment must remain behind a separate approval boundary.
