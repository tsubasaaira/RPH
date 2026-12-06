# RPH Smart Praktikum — Firebase + Cloudflare Pages

A multi-user practicum workspace for primary-school teachers. This version follows the lightweight architecture used by the Misi Pulau SKUAD project, but uses a **separate Firebase project** (`rph-smart-praktikum`). It does not use Cloudflare D1, Cloudflare R2, Firebase Storage, or a service-account JSON file.

## Included modules

- Email/password registration and login using Firebase Authentication.
- User-private RPH records for Bahasa Melayu and Pendidikan Seni Visual, Tahun 1–6.
- AI-assisted RPH drafting using Gemini.
- RPH Kokurikulum.
- PBD records and CSV export (TP is entered/verified by the teacher).
- Practicum calendar.
- Catatan tindakan susulan.
- Refleksi harian.
- Jurnal mingguan.
- RPT, DSKP and RPH-template reference records.
- Word-compatible RPH export and browser print-to-PDF.
- Original uploaded reference files saved in browser IndexedDB; pasted document text saved in Firestore and sent to Gemini as context.

## Architecture

- Frontend: React + TypeScript + Vite
- Hosting: Cloudflare Pages
- Backend: Cloudflare Pages Functions
- User accounts: Firebase Authentication (Email/Password)
- Database: Firebase Firestore
- AI: Gemini API called server-side from `functions/api/ai.ts`
- Original uploaded documents: IndexedDB in the current browser profile/device

No Cloudflare D1 or R2 resources are required.

## 1. Firebase project setup

This repository is configured for Firebase project ID `rph-smart-praktikum`.

In Firebase Console:

1. Authentication → Sign-in method → enable **Email/Password**.
2. Firestore Database → create a database (Production mode).
3. Firestore → Rules → paste the rules from `firestore.rules` and click Publish.
4. Authentication → Settings → Authorized domains → add your Cloudflare Pages domain, e.g. `rph-smart-praktikum.pages.dev` after the Pages project has been created.

The Firebase Web configuration is in `src/lib/firebase.ts`. Firebase Web API keys identify the project and are not service-account private keys. Firestore Security Rules are essential: do not use open/test rules for a public deployment.

### Firestore data structure

```text
users/{firebaseUid}/records/{recordId}
users/{firebaseUid}/resources/{resourceId}
```

The provided rules allow an authenticated user to access only their own `/users/{uid}/...` documents.

## 2. Install dependencies

Node.js 20+ is recommended.

```bash
npm install
```

## 3. Configure Gemini AI

Create a Gemini API key in Google AI Studio. In Cloudflare Dashboard:

Workers & Pages → `rph-smart-praktikum` → Settings → Variables and Secrets → Add a **secret**:

- Name: `GEMINI_API_KEY`
- Value: your Gemini API key

Optional plain-text variable:

- `GEMINI_MODEL` = `gemini-2.5-flash-lite`

Do not put the Gemini API key in `src/`, a `VITE_*` variable, or GitHub. The AI endpoint verifies the Firebase ID token before calling Gemini. The Firebase project ID used by the endpoint is set to `rph-smart-praktikum` in `functions/api/ai.ts`.

For local Pages Functions testing, copy `.dev.vars.example` to `.dev.vars` and enter the key. `.dev.vars` is ignored by Git.

## 4. Deploy to Cloudflare Pages

Push this project to a GitHub repository, then in Cloudflare:

Workers & Pages → Create → Pages → Connect to Git.

Build settings:

- Framework preset: Vite
- Build command: `npm run build`
- Build output directory: `dist`
- Production branch: `main` (or the branch used by your repository)

The `wrangler.toml` file sets the Pages output directory. No D1 or R2 binding is needed.

Alternatively, deploy with Wrangler:

```bash
npx wrangler login
npx wrangler pages project create rph-smart-praktikum
npm run build
npx wrangler pages deploy dist --project-name rph-smart-praktikum
```

After the first deployment, add the exact `*.pages.dev` hostname to Firebase Authentication → Settings → Authorized domains.

## 5. Local development

```bash
npm run dev
```

For local testing of the Pages Function, create `.dev.vars` based on `.dev.vars.example` and use:

```bash
npm run build
npx wrangler pages dev dist
```

## Storage behavior and limitations

- RPH, PBD, calendar, reflections, journals, follow-up notes, co-curricular plans and document reference text are stored in Firestore under the signed-in user's UID.
- The original uploaded PDF/Word/Excel/PowerPoint file is stored only in IndexedDB in the current browser profile/device. It is not uploaded to the cloud and will not automatically appear on another device. Clearing browser site data may remove it.
- This version does not automatically extract text from PDF/DOCX. Copy relevant text from the document and paste it into the reference text field so it can be saved in Firestore and used as AI context.
- Each saved reference text is limited to 100,000 characters. Up to eight matching-subject documents, 12,000 characters each, are included in an AI request.
- AI-generated RPH content is a draft. Verify all SK/SP codes against the official DSKP. AI must not determine a pupil's TP.
- The Word export is a Word-compatible `.doc` file. PDF export uses the browser print dialog → Save as PDF.

## Cost notes

Cloudflare Pages has a free tier. Firebase Authentication and Firestore have free quotas subject to Firebase plan limits and usage. Gemini API access may have separate free quotas or charges depending on model, region and current Google AI Studio terms. Check each provider's current limits before public or high-volume use.

## Security notes

- Firebase Authentication handles password storage; this application does not store raw passwords.
- Firestore Rules isolate each user's documents by Firebase UID.
- Gemini API key is stored as a Cloudflare secret and is not sent to the browser.
- The AI endpoint verifies Firebase ID tokens using Google's public signing keys.
- Before public launch, consider email verification, account recovery, abuse protection/rate limiting, and a privacy notice.

## API

- `POST /api/ai` — authenticated Gemini generation endpoint.

## Main structure

```text
rph-smart-firebase/
├── functions/api/ai.ts
├── firestore.rules
├── src/lib/firebase.ts
├── src/main.tsx
├── src/style.css
├── index.html
├── package.json
├── vite.config.ts
└── wrangler.toml
```
