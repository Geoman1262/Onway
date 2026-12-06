# ONWAY — Cloudflare Worker foundation

This branch adds the first Worker entry point and the initial D1 schema. The production branch is unchanged.

## Current status
- The existing PWA remains the static asset shell.
- `src/index.js` handles `/api/*` before static assets.
- `GET /api/health` is a non-sensitive health check.
- `migrations/0001_initial_schema.sql` defines the initial data model.
- Real accounts, contact requests, live messaging, push notifications, and scheduled pause execution are **not live yet**.

## Database separation
- `onway-db` is reserved for the production Worker.
- `onway-preview-db` is reserved for Worker Previews and staging tests.
- Never point a Preview at the production database. Previews sharing a D1 database ID also share its rows and schema.

Create both databases in Cloudflare D1 if they do not already exist. Configure the production D1 binding as `DB` using `onway-db`. Configure the Preview D1 binding as `DB` using `onway-preview-db`, then copy the Preview binding configuration into `wrangler.jsonc` under `previews.d1_databases`.

## Apply the schema
Apply the migration to the Preview database first:

```bash
npx wrangler d1 migrations apply onway-preview-db --remote
```

After staging is verified, apply it separately to production:

```bash
npx wrangler d1 migrations apply onway-db --remote
```

The migration folder is `migrations/`. Verify the tables in Cloudflare D1 before proceeding.

## Deploy and test staging
The Git-connected build command is currently empty and deploy command is `npx wrangler preview`. Ensure the build runs from the repository root and that this `wrangler.jsonc` is used.

Then test:

```bash
curl https://YOUR-STAGING-WORKER.workers.dev/api/health
```

Do not merge this branch into `main` until staging is verified. Do not use real user data with this foundation.
