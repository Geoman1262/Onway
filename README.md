# ONWAY — Cloudflare Pages package

This folder is a static-hosting package for the current ONWAY visual/interaction prototype.

## Deploy to Cloudflare Pages
1. Create a GitHub repository named `onway` (or choose another repository name).
2. Upload the **contents of this folder** to the repository root (so `index.html` is at the root).
3. In Cloudflare: Workers & Pages → Create → Pages → Connect to Git.
4. Select the repository and production branch (usually `main`).
5. Framework preset: `None`.
6. Build command: leave empty.
7. Build output directory: `/` (repository root; if the UI requires a relative value, use `.`).
8. Save and deploy. Cloudflare will provide a `*.pages.dev` URL and redeploy after pushes to the connected branch.

## Important scope note
This is a **front-end prototype**, not the live ONWAY service. Account data is stored in this browser's localStorage. QR payloads are demo identifiers. Request handling, visitor pages, accept/reject queue, real-time chat, push notifications, server-side expiry/freezing, and secure server-side deletion are not implemented. The scheduled pause is only saved locally and does not run automatically. Do not use this prototype for real private communications or real user data.

The PWA shell and service worker are included for installability and caching of the static app shell. The QR library is currently loaded from a CDN, so QR generation still needs an internet connection.
