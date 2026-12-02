# XTRIO MOVIES — Streaming Platform

Full-stack movie and series streaming platform built with React, Vite, Tailwind CSS, Express, HLS.js, and Firebase (Authentication, Cloud Firestore, Storage, and Cloud Functions).

## Architecture Overview

- **Frontend (`src/`)**: Netflix-inspired dark streaming User Panel, HLS/MP4 Video Player (`hls.js`), Membership & Account Panel, and Admin Control Panel.
- **Backend Proxy (`server.ts` & `functions/index.js`)**: Verifies Firebase ID tokens server-side, validates membership tiers via Firestore, enforces per-user rate limiting and TTL caching, and proxies RapidAPI / TMDB requests without ever exposing secret API keys to the browser.
- **Database & Rules (`firebase-blueprint.json`, `firestore.rules`, `storage.rules`)**: Hardened Firestore & Storage rules covering `users`, `admins`, `movies`, `series`, `episodes`, `categories`, `subscriptions`, `watchHistory`, `favorites`, `notifications`, `settings`, and membership-gated `streamingSources`.

## Required Environment Secrets (Server-Side Only)

Configure these in your AI Studio Secrets panel or Firebase Functions secrets (never in client code):

- `RAPIDAPI_KEY` — Your RapidAPI subscription key
- `RAPIDAPI_HOST` — Your RapidAPI provider host (e.g., `your-provider.p.rapidapi.com`)
- `TMDB_API_KEY` — Optional TMDB API key / read token for fallback metadata search
- `BOOTSTRAP_ADMIN_EMAIL` — Initial verified administrator email

## Configuring Your RapidAPI Endpoints

1. Sign in as an administrator and open **Admin → API Diagnostics**.
2. Enter your RapidAPI documentation's relative paths (e.g., search path, query param name, details path, series/episodes paths, and sources path) and click **Save & Sync Endpoint Mappings**.
3. Use **Admin → RapidAPI Import** to search and import metadata, and **Admin → Streaming Sources** to attach authorized HLS (`.m3u8`), MP4, embed, or external links.

## Firebase Hosting & Cloud Functions Deployment

```bash
npm install
npm run build
firebase deploy --only firestore:rules,storage,hosting,functions
```
