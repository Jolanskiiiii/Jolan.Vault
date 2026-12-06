# JOLAN.VAULT

One Next.js app with two halves: a **public portfolio** (`/`, `/about`, `/projects`, `/skills`,
`/achievements`, `/contact`) and a **private single-owner workspace** (`/dashboard/…`) holding the
vault, projects, tasks, notes, journal, learning log, snippets, calendar, settings and inbox.

**Tagline:** Your world. Under one roof. · **Palette:** Midnight & Platinum · **Timezone:** Asia/Manila

---

## Stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, `cacheComponents`, typed routes) + React 19 |
| Language | TypeScript strict |
| Styling | Tailwind CSS 4 (CSS-first `@theme`, no config file) |
| Data / auth / files | Firebase: Auth, Firestore (Native), Cloud Storage |
| Server access | `firebase-admin` service account, never the browser key |
| Forms | React Hook Form + Zod (schemas shared by client and server) |
| Editor | TipTap 3, stored as Markdown |
| Dates | date-fns + date-fns-tz, all maths in `Asia/Manila` |
| Code highlight | Shiki, server-side only |
| Animation | Framer Motion, reduced-motion aware |
| Icons | Lucide |
| Tests | Vitest + Testing Library (jsdom) |

---

## 1. Local setup

```bash
npm install
cp .env.example .env.local     # then fill it in — see below
npm run dev                          # http://localhost:3000
```

Other scripts: `npm run build`, `npm run start`, `npm run typecheck`, `npm run lint`,
`npm test`, `npm run test:watch`, `npm run deploy:rules`.

## 2. Firebase console checklist

Project used while building: `jolansvault` (Spark plan, Firestore in `asia-southeast1`).

1. **Authentication → Sign-in method → enable `Email/Password`.** No other provider is needed;
   the session handshake only accepts a Firebase ID token from this provider.
2. **Firestore Database → Native mode** (already created as `default`). Aggregate queries
   (`count`, `sum`) require Native mode.
3. **Storage → Get started.** The default bucket name is what goes in
   `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` (`jolansvault.firebasestorage.app` for this project).
4. **Project settings → Your apps → Web app** — copy the six public values into `.env.local`.
5. **Project settings → Service accounts → Generate new private key.** Save it as
   `secrets/firebase-service-account.json` (that path is git-ignored) and set
   `FIREBASE_SERVICE_ACCOUNT_FILE=./secrets/firebase-service-account.json`.
   On Vercel, use the contents instead: `FIREBASE_SERVICE_ACCOUNT_JSON`.
6. **Deploy the rules and indexes** before you sign in, otherwise the browser SDK and the
   dashboard both fail:

   ```bash
   npm run deploy:rules        # firestore.rules + storage.rules
   ```

   Indexes: `firebase deploy --only firestore:indexes` (≈70 composite indexes generated from the
   queries in `lib/data/*`). Until they exist, Firestore returns a build-index link per failing
   query — follow it once and it is done.

## 3. Environment variables

Copy `.env.example` to `.env.local`. Nothing in this repo contains a real credential.

| Variable | Server-visible | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | no — ships to the browser | Web SDK config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | no | Web SDK config |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | no | Web SDK config |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | no | Upload target |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | no | Web SDK config |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | no | Web SDK config |
| `SESSION_SECRET` | **yes** | HMAC key for the session cookie, min 32 chars |
| `OWNER_EMAILS` | **yes** | Comma-separated allowlist; the only accounts that can sign in |
| `FIREBASE_SERVICE_ACCOUNT_FILE` | **yes** | Path to the admin key (local) |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | **yes** | Inline key (Vercel) — use one of the two |
| `NEXT_PUBLIC_SITE_URL` | no | `metadataBase`, sitemap and OG URLs |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`OWNER_EMAILS` is enforced server-side on every dashboard request *and* in the security rules.
If it is empty, sign-in refuses everyone — that is the intended failure, not a bug to route around.

## 4. How the private half is protected

- `app/api/auth/session` verifies the Firebase ID token with Admin, checks the email against
  `OWNER_EMAILS`, then writes a signed HttpOnly `SameSite=Lax` cookie. Bad token and
  not-allowed email return the *same* 401 shape so the endpoint cannot be used to enumerate
  allowlisted addresses.
- `proxy.ts` only redirects on cookie *presence*; `lib/auth/dal.ts` is the real gate — it
  re-reads the cookie signature, then calls `authAdmin().getUser()` every request, so disabling
  or revoking the account in the console ends the session immediately.
- Every Server Action re-checks ownership; `lib/data/firestore.ts` scopes every read and write by
  `ownerId`, and `firestore.rules` independently refuses any document whose `ownerId` is not the
  caller's. Storage is `owners/{uid}/…` with a 250 MB per-file cap.
- Uploaded bytes go browser → Storage (resumable) to stay under Vercel's body limit; the Server
  Action writes the Firestore record afterwards and deletes the object if that write fails.
- Snippets are never executed — Shiki only colourises text.
- Public pages never read a cookie. They render only `publishedToPortfolio === true` projects and
  the single `siteContent/main` document. Journal entries, notes, files and the inbox have no
  public route, and `robots.ts` plus `noindex` headers keep `/dashboard` out of search engines.
- Rich text is stored as Markdown and rendered by `components/editor/markdown-body.tsx`, which
  builds React nodes from a whitelisted subset instead of injecting stored HTML. `javascript:` and
  `data:` URLs are dropped at render time and blocked again by TipTap at edit time.

## 5. Deploying to Vercel

1. Import the repository, framework preset **Next.js**.
2. Add every variable from the table above. Paste the service account JSON into
   `FIREBASE_SERVICE_ACCOUNT_JSON` (do not commit the file), leave
   `FIREBASE_SERVICE_ACCOUNT_FILE` unset.
3. Add your production URL to the Firebase Auth **Authorized domains** list.
4. Set `NEXT_PUBLIC_SITE_URL` to the deployed origin.
5. Deploy, then run `npm run deploy:rules` and the index deploy from a machine with the Firebase
   CLI if you have not already.

Firestore, Storage and Auth are all external to Vercel: nothing needs to be migrated when the app
redeploys.

## 6. Tests

`npm test` runs Vitest over the parts where a mistake is expensive: Manila date maths and byte
formatting, session signing (round-trip, tampered payload, extended expiry, foreign secret,
aged-out cookie), the Markdown renderer's XSS surface, the shared Zod schemas, the Server-Action
result contract, and the vault tree helpers (breadcrumb cycles, subtree collection).

The suite deliberately covers pure logic only. **Live Firebase behaviour is not tested here** —
see below.

## 7. What has not been verified

Stated plainly rather than assumed:

- **No end-to-end run against live Firebase has been completed in this environment.** Auth domain
  and storage-bucket probes returned 404 when the project was still being created, and there is no
  service account key in the repo. Signing in, uploading, and the aggregate counts therefore
  depend on the console checklist above being finished.
- Composite indexes are written to `firestore.indexes.json` but not yet deployed.
- Rules are written but not yet exercised against a real project; `npx firebase-tools emulators:start` gives an
  offline Auth/Firestore/Storage suite if you want to test before touching the live project.
- Vercel deployment has not been performed from here.

## 8. Brand & design system

This repository also holds the brand kit the interface is built from. Its tokens are mirrored in
`app/globals.css` via Tailwind 4's `@theme`, and `data-theme="dark"` is set on `<html>` before
paint by `public/theme.js`.

- `styles/tokens.css` — CSS design tokens and dark/light theme variables
- `styles/fonts.css` — font-family declarations and Google Fonts import
- `docs/brand-guidelines.md` — palette, typography, UI assignments, and visual rules
- `docs/tailwind-reference.ts` — Tailwind theme extension reference

Typography: Cormorant Garamond (display), Inter (interface/body), JetBrains Mono (code).
Themes: dark is the default; `light` forces the platinum-on-midnight inverse, and `system` is
resolved in the browser and applied as one of the two.
