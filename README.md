# ONWAY — Cloudflare Worker foundation

This branch adds the first Worker entry point and the initial D1 schema. The production branch is unchanged.

## Current status
- The existing PWA remains the static asset shell.
- `src/index.js` handles `/api/*` before static assets.
- `GET /api/health` is a non-sensitive health check.
- `migrations/0001_initial_schema.sql` defines the initial data model.
- Real accounts, contact requests, live messaging, push notifications, and scheduled pause execution are **not live yet**.

## Before deployment
1. In Cloudflare Dashboard, open **Workers & Pages → D1 SQL Database → Create database**.
2. Name it `onway-db`.
3. Copy the database ID shown by Cloudflare.
4. Add a D1 binding in the Worker's **Settings → Bindings**:
   - Type: D1 database
   - Variable name: `DB`
   - Database: `onway-db`
5. Configure Git integration to deploy branch `backend-foundation` as a staging/preview Worker, not production `main`.

## Apply the schema
From a local clone of this repository, run:

```bash
npx wrangler d1 migrations apply onway-db --remote
```

The migration folder is `migrations/`. Verify the tables in Cloudflare D1 before proceeding.

## Deploy and test staging
The Git-connected build command is currently empty and deploy command is `npx wrangler deploy`. Ensure the build runs from the repository root and that this `wrangler.jsonc` is used. Deploy only `backend-foundation` to a staging Worker first.

Then test:

```bash
curl https://YOUR-STAGING-WORKER.workers.dev/api/health
```

Expected response:

```json
{"service":"ONWAY API","status":"ready","stage":"backend-foundation"}
```

Do not merge this branch into `main` until staging is verified. Do not use real user data with this foundation.

<!-- Preview build trigger -->
