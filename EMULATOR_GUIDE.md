# Firebase Emulator Guide

This guide covers the two local development modes available in SwiftCause, when to use each one, and how to set up the emulator from scratch after pulling this branch.

---

## Overview

|                               | Mode 1: Full Emulator              | Mode 2: Functions-Only                  |
| ----------------------------- | ---------------------------------- | --------------------------------------- |
| Firebase Auth                 | Local (emulated)                   | Production                              |
| Firestore                     | Local (emulated)                   | Production                              |
| Functions                     | Local                              | Local                                   |
| Storage                       | Local (emulated)                   | Production                              |
| Data persists across restarts | Yes (`emulator-data/`)             | Yes (it's production)                   |
| Risk to production data       | None                               | Yes — functions write to real Firestore |
| Login                         | `admin@test.local` / `password123` | Your real Firebase account              |
| Stripe Connect onboarding     | Skipped (seed data pre-fills it)   | Depends on real org Stripe state        |

---

## Mode 1 — Full Emulator (Isolated)

Use this when:

- Building new features
- Testing signup / onboarding flows
- Testing Firestore writes without touching production
- Reproducing bugs safely
- Any time you want a clean, controlled environment

### Terminals

**Terminal 1 — start emulator:**

```
npm run emulator
```

**Terminal 2 — start frontend:**

```
npm run dev
```

**First time only — seed test data (Terminal 3, after emulator is running):**

```
npm run emulator:seed
```

After the first seed, `emulator-data/` saves all state on exit and restores it on the next start. You do not need to re-seed unless you do a fresh start (see below).

### Seeded test credentials

| Field               | Value              |
| ------------------- | ------------------ |
| Email               | `admin@test.local` |
| Password            | `password123`      |
| Kiosk 1 access code | `TEST1234`         |
| Kiosk 2 access code | `TEST5678`         |

### Seeded data

- 1 organisation: **Test Charity** (Stripe pre-marked as connected — onboarding skipped)
- 6 campaigns: Emergency Food Aid, Winter Warmth Appeal, Clean Water for All, Children's Education Fund, Mental Health Awareness, Elderly Companion Programme
- 2 kiosks: Entrance Kiosk, Hall Kiosk — all 6 campaigns assigned to both

### Wiping state and starting fresh

```
npm run emulator:fresh
```

This starts without importing `emulator-data/`. Run `npm run emulator:seed` again afterwards to repopulate.

---

## Mode 2 — Functions-Only (Real Data)

Use this when:

- Debugging a function against real production data shapes
- Testing webhook behaviour with real Stripe events
- You need real Firebase Auth (no test account friction)
- You want to verify something works exactly as it does in production

### Terminals

**Terminal 1 — start functions emulator:**

```
npm run emulator:functions
```

**Terminal 2 — start frontend:**

```
npm run dev:functions-only
```

Auth and Firestore go to production Firebase. Only function calls are intercepted locally at `localhost:5001`.

> **Warning:** your local function code can read and write to production Firestore in this mode. Be careful when testing write-heavy flows.

---

## Stripe Payments

### Payment initiation only (no webhook needed)

Creating payment intents and charging test cards works in both modes with no extra setup. The `STRIPE_SECRET_KEY` in `backend/functions/.env.local` handles this.

Use Stripe test cards:

- Success: `4242 4242 4242 4242`
- Decline: `4000 0000 0000 0002`
- Requires auth: `4000 0025 0000 3155`

### Full payment flow (webhook confirmation → Firestore update)

When a payment completes, Stripe fires a webhook back to your function to update Firestore (mark donation as confirmed, update raised amount, etc.). Stripe cannot reach `localhost:5001` on its own — you need the Stripe CLI.

**Terminal 3 — forward Stripe webhooks:**

```
stripe listen --forward-to localhost:5001/swiftcause-app/us-central1/handlePaymentCompletedStripeWebhook
```

The CLI will print a signing secret:

```
> Ready! Your webhook signing secret is whsec_XXXXXXXXXXXXXX
```

Update `backend/functions/.env.local` with that value:

```
STRIPE_WEBHOOK_SECRET_ACCOUNT=whsec_XXXXXXXXXXXXXX
STRIPE_WEBHOOK_SECRET_PAYMENT=whsec_XXXXXXXXXXXXXX
```

Restart the functions emulator after updating `.env.local`.

### When to rotate the webhook secret

The Stripe CLI generates a new signing secret **every time** you run `stripe listen`. You need to update `backend/functions/.env.local` and restart the functions emulator whenever:

- You restart `stripe listen`
- You start a new terminal session
- Your functions are rejecting webhooks with a signature verification error

You do **not** need to rotate it if you are only testing payment initiation and do not need the webhook to fire.

---

## First-Time Setup (after pulling this branch)

Follow these steps once on a new machine.

### 1. Install dependencies

```
npm install
npm --prefix backend/functions install
```

### 2. Install Firebase CLI

```
npm install -g firebase-tools
firebase login
```

### 3. Install Java (required by Firebase emulator)

The Firestore emulator requires Java 11+. Download from https://adoptium.net and verify:

```
java -version
```

### 4. Install Stripe CLI (optional — only needed for webhook testing)

Download from https://stripe.com/docs/stripe-cli and log in:

```
stripe login
```

### 5. Service account key (required for Mode 2 only)

The functions Admin SDK needs credentials to reach production Firebase when running in functions-only mode.

1. Go to **Firebase Console → Project Settings → Service accounts**
2. Click **Generate new private key** and download the JSON file
3. Save it as `backend/serviceAccountKey.json`
4. Create `backend/functions/.env.local` (this file is gitignored and never deployed):
   ```
   GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/SwiftCause_Mono/backend/serviceAccountKey.json
   ```

Both files are already in `.gitignore` and must never be committed.

> **Why `.env.local` and not `.env`?** Firebase CLI deploys everything in `.env` to the cloud as runtime environment variables. `.env.local` is only read by the local emulator — it is never deployed.

### 6. Verify your local env files are complete

**`backend/functions/.env`** — deployed to the cloud, contains only non-secret config:

```
TERMS_VERSION_HASH=...
PRIVACY_VERSION_HASH=...
MARKETING_VERSION_HASH=...
```

**`backend/functions/.env.local`** — local emulator only, never deployed, already gitignored:

```
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET_ACCOUNT=whsec_...
STRIPE_WEBHOOK_SECRET_PAYMENT=whsec_...
GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/serviceAccountKey.json
```

Ask a team member for the Stripe test keys if you do not have them.

> **Why not `.env`?** Stripe keys are managed via `defineSecret()` and Google Cloud Secret Manager in production. Putting them in `.env` causes a conflict on deploy and breaks Stripe functions. `.env.local` is read by the local emulator only and is never pushed to the cloud.

### 7. Start the emulator and seed

```
npm run emulator
```

Once running, in a second terminal:

```
npm run emulator:seed
npm run dev
```

You're ready.

---

## Quick Reference

| What you want               | Commands (all from `SwiftCause_Mono/`)                                                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full isolated dev           | `npm run emulator` + `npm run dev`                                                                                                                                                           |
| Seed test data (first time) | `npm run emulator:seed`                                                                                                                                                                      |
| Wipe and start clean        | `npm run emulator:fresh` + `npm run emulator:seed`                                                                                                                                           |
| Functions against real data | `npm run emulator:functions` + `npm run dev:functions-only`                                                                                                                                  |
| Full payment flow locally   | Add `stripe listen --forward-to localhost:5001/swiftcause-app/us-central1/handlePaymentCompletedStripeWebhook` as a third terminal, update webhook secrets in `backend/functions/.env.local` |
| Payment initiation only     | No Stripe CLI needed — `STRIPE_SECRET_KEY` is enough                                                                                                                                         |
