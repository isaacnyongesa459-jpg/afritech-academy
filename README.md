# AfriTech Academy

A mobile-first online learning platform for African learners: browse a
catalogue of technology courses, preview the first module of any course for
free, pay with M-PESA and other local methods via **Pesapal**, learn at your
own pace on a modest phone and a low-bandwidth connection, take a quiz,
submit a portfolio project, and earn a verifiable certificate.

The starter catalogue contains **102 sample courses** across 13 categories —
Programming & Software Engineering, Web Development, Mobile Development,
Artificial Intelligence, Cybersecurity, Robotics & IoT, Cloud & DevOps,
Data Science, Databases, UI/UX Design, Game Development, Blockchain and
Computer Networking — each with 4 modules, 12 written lessons, a
5-question quiz and a portfolio project. Prices are in Kenyan shillings
(KES 1,500–12,000, plus a few free starter courses).

> **Sample content warning.** The seeded catalogue is clearly flagged
> `sample` in the database and the UI. It exists so the whole platform can
> be reviewed end to end. Lesson text is generated from each course's topic
> outline, there are **no videos** (`video_url` is empty — nothing is
> hot-linked or fabricated), and no instructors, reviews or enrolment
> numbers are invented. Replace sample lessons with your own owned/licensed
> material before charging real learners.

## Stack, and why not Next.js + Prisma

| Layer | Choice |
|---|---|
| Runtime | Node.js ≥ 24 |
| Server | Express 4 (single service: API + static frontend) |
| Frontend | Vanilla HTML/CSS/JS single-page app in `public/` (no build step) |
| Database | SQLite via the built-in `node:sqlite` (`DatabaseSync`) |
| Auth | Email/password (scrypt hashes), server-side sessions, HttpOnly cookie |
| Payments | Pesapal API 3.0 (M-PESA, cards, etc.), sandbox-demo fallback for development |
| Certificates | Hand-generated PDF + QR code linking to a public verify page |
| Tests | Built-in `node:test` + `fetch` (no test-framework dependency) |

A Next.js + Prisma + Postgres stack is a fine default for many products,
but it is the wrong trade-off here:

- **One service, one deploy.** Express serves both the API and the static
  frontend, so there is a single process to host, monitor and pay for —
  important for a small academy budget. No separate frontend host, no
  build pipeline, no ORM migrations to run.
- **Low bandwidth.** The frontend is a small hand-written SPA with no
  framework bundle to download. Lessons are text-first, so learning works
  on slow or expensive mobile data; videos are optional per lesson.
- **`node:sqlite` removes a whole dependency class.** Node 24 ships SQLite
  built in, so there is no native module to compile, no database server to
  provision, and backups are a file copy. For a single-instance academy
  (hundreds to a few thousand learners) SQLite in WAL mode is comfortably
  fast enough.
- **Fewer moving parts = fewer failure modes** for a small team: three
  runtime dependencies total (`express`, `helmet`, `qrcode`).

The honest costs of this choice: SQLite and local file uploads assume a
**single server instance with a persistent disk** (see Deployment). If the
academy outgrows that, the migration path is Postgres + object storage
(S3/Cloudflare R2) — the schema is plain SQL and the data-access code is
isolated in `server/`, so this is a contained change, not a rewrite.

## Features

**Learners**
- Register / log in, profile and password management, password reset flow
  (email delivery is stubbed — see Limitations).
- Search, category and level filters, sorting; course detail pages with
  objectives, prerequisites, module/lesson outline.
- Free preview: the first 25% of every course's lessons are open; the rest
  are locked server-side until enrolment (locked lessons return `403`).
- Checkout via Pesapal (KES, or USD at an approximate converted amount);
  free courses enrol instantly. Receipts for completed payments.
- Lesson reader with downloadable PDF notes and attached resources,
  progress tracking, wishlist, dashboard with notifications.
- Per-course quiz (default pass mark 60%), project brief and submission.
- Certificate on 100% lessons + passed quiz: PDF download, QR code, and a
  public verification page (`/verify/<cert-id>`) anyone can check.
- Announcements and a contact form.

**Instructors** (own courses only)
- Add/edit/delete modules and lessons, upload resources (PDF/TXT/MD/PNG/JPG,
  max 5 MB) or link external resources, set the quiz and project brief.
- Review project submissions and leave feedback/grades.

**Admins**
- Everything instructors can do, on any course, plus: create/edit/delete
  courses, manage user roles, view platform stats, transactions,
  certificates and learner progress, publish announcements.

## Demo accounts

Seeded automatically **only when the users table is empty**:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@afritech.academy` | `Admin123!` |
| Instructor | `instructor@afritech.academy` | `Instructor123!` |
| Student | `student@afritech.academy` | `Student123!` |

> ⚠️ **Change these before any public deployment.** Anyone who reads this
> README knows them. Log in as admin, change every demo password (or delete
> the demo accounts and create real ones), and never expose a deployment
> with the default admin password to the internet.

## Install, run, test

Requires **Node.js ≥ 24** (for `node:sqlite`).

```bash
npm install
npm start          # http://localhost:3000
```

On first boot the server creates the SQLite database, seeds the sample
catalogue (idempotent — only when the courses table is empty) and creates
the demo accounts above.

```bash
npm run dev        # restart on file changes (node --watch)
npm test           # node:test API + seed suite, throwaway temp database
```

The test suite boots the real app on an ephemeral port against a temporary
database and covers registration/login, RBAC (student and instructor blocked
from admin), catalogue size/search/filters, free vs locked lessons, sandbox
checkout + duplicate-confirm safety, progress, quiz scoring, certificate
issue/verify/PDF, and admin course creation. It needs no network and moves
no money.

## Environment variables

The app reads plain environment variables (it does not auto-load `.env`;
use your host's env settings, `export`, or `node --env-file=.env
server/index.js`). See `.env.example`.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `NODE_ENV` | — | Set to `production` in production (enables Secure cookies, disables sandbox-demo checkout and reset-token echo) |
| `DATABASE_PATH` | `./data/afritech.db` | SQLite file; parent directory is created. Point at a persistent disk in production |
| `UPLOAD_DIR` | `./uploads` | Uploaded lesson resources (local disk — see Limitations) |
| `APP_BASE_URL` | request origin | Public base URL, used for Pesapal callback/IPN and certificate verify links, e.g. `https://afritech-academy.onrender.com` |
| `PESAPAL_CONSUMER_KEY` | — | Pesapal merchant consumer key (server-side secret) |
| `PESAPAL_CONSUMER_SECRET` | — | Pesapal merchant consumer secret (server-side secret) |
| `PESAPAL_BASE_URL` | `https://cybqa.pesapal.com/pesapalv3` | Sandbox API base. Live: `https://pay.pesapal.com/v3` |
| `PESAPAL_IPN_ID` | — | Optional pre-registered IPN id. If blank, the server registers `${APP_BASE_URL}/api/payments/pesapal/ipn` on first checkout |

## Payments: Pesapal configuration

1. Create a Pesapal merchant account and get sandbox credentials from the
   [Pesapal developer portal](https://developer.pesapal.com).
2. Set `PESAPAL_CONSUMER_KEY` / `PESAPAL_CONSUMER_SECRET`, keep
   `PESAPAL_BASE_URL=https://cybqa.pesapal.com/pesapalv3` (sandbox), and set
   `APP_BASE_URL` to a publicly reachable URL (Pesapal must be able to call
   your IPN endpoint; use a tunnel for local testing).
3. Checkout flow: the server creates a `pending` transaction, submits the
   order to Pesapal, and redirects the learner to Pesapal's hosted page
   (M-PESA prompt, card, etc.). Pesapal then calls the IPN/callback; the
   server **verifies server-side via `GetTransactionStatus`** — it never
   trusts the IPN body — and only then marks the transaction completed and
   unlocks the course. Duplicate IPN/callback deliveries are safe: only a
   `pending` transaction can transition, so a course is never double-unlocked.
4. Go live by swapping in live credentials and
   `PESAPAL_BASE_URL=https://pay.pesapal.com/v3`, then test with a real
   small payment end to end before announcing.

### Sandbox-demo checkout (development only)

With **no Pesapal credentials configured and `NODE_ENV` not set to
`production`**, checkout runs in a clearly labelled *sandbox-demo* mode:
no real payment is taken, and the UI confirms via
`POST /api/payments/sandbox/confirm` to simulate a verified provider
callback. This exists so the full learner journey can be demoed and tested
offline.

> ⚠️ **Never use sandbox-demo in production.** It unlocks courses without
> payment. The server already refuses it when `NODE_ENV=production`
> (checkout returns `503` until Pesapal is configured) and disables the
> confirm endpoint once real credentials exist — keep it that way, and
> always set `NODE_ENV=production` on the live deployment.

## GitHub Pages (static demo)

GitHub Pages cannot run the Express backend, so the Pages site
(`https://isaacnyongesa459-jpg.github.io/afritech-academy/`) serves the
root `index.html`, which loads the same SPA from `public/`. When the SPA
finds `/api/*` unreachable it switches to a clearly banner-labelled
**demo mode**: the catalogue comes from `public/demo-data.json`
(generated from the seed with `npm run export-demo` — re-run it after
changing `db/seed.js`), and accounts, progress, wishlist, sandbox
checkout and certificates live in the browser's localStorage only.
Demo logins: `student@afritech.academy / Student123!`,
`instructor@afritech.academy / Instructor123!`,
`admin@afritech.academy / Admin123!`. No real money, accounts or
certificates are involved; the Render deployment above is the real
platform, and there the API answers first so demo mode never activates.

## Deployment (Render)

A `render.yaml` blueprint is included:

1. Push this repo to GitHub and create a **Blueprint** (or Web Service) on
   [Render](https://render.com) pointing at it.
2. The blueprint provisions a Node web service with a **1 GB persistent
   disk** mounted at `/var/data`; `DATABASE_PATH` and `UPLOAD_DIR` point
   there, and the health check is `/api/health`.
3. Set the secret env vars in the Render dashboard: `APP_BASE_URL` (your
   Render/custom domain), `PESAPAL_CONSUMER_KEY`,
   `PESAPAL_CONSUMER_SECRET`, and optionally `PESAPAL_IPN_ID`.
   `NODE_ENV=production` and the live Pesapal base URL are already in the
   blueprint.
4. Deploy, open the site, **change the demo account passwords immediately**,
   then run a real small Pesapal payment to verify IPN unlocking.

Notes:

- The persistent disk requires a paid instance type. Without a disk, the
  SQLite database and uploads are wiped on every deploy/restart — fine for
  a throwaway demo, not for real learners.
- One instance only: SQLite + local uploads do not support horizontal
  scaling. Scale vertically first; migrate to Postgres + object storage
  before running multiple instances.
- Back up `/var/data/afritech.db` regularly (e.g. a scheduled job copying
  it to object storage). A database file you have not backed up is a
  liability, not an asset.

## Course management guide

- **Create a course** (admin): Admin → Courses → New. Set title, category,
  level, description, price in KES (0 = free), duration, objectives and
  prerequisites (one per line), and published/sample flags. The slug is
  generated from the title.
- **Build the outline**: add modules, then lessons inside them. Lesson
  content is plain text (blank line = new paragraph). A lesson may carry a
  `video_url` — **only use videos you own or are licensed to use** (see
  Limitations on YouTube). Attach resources as uploads (≤ 5 MB) or links.
- **Free previews are automatic**: the first 25% of lessons (in module/lesson
  order) are marked free whenever the outline changes; the rest require
  enrolment. Reorder lessons with sort order and the free set recomputes.
- **Quiz**: one quiz per course; add questions with four options and the
  correct index. Default pass mark is 60%. Correct answers are never sent
  to the learner's browser.
- **Project**: one project brief per course (title, description,
  requirements). Learners submit a link and/or text; instructors review and
  leave feedback/grades from their dashboard.
- **Roles**: admins assign instructor/admin roles from Admin → Users.
  Instructors can only edit courses assigned to them; the seeded catalogue
  is assigned to the demo instructor so it can be edited immediately.
- **Replacing sample content**: edit lessons in place, or delete sample
  courses and create real ones. When a course's content is genuinely yours,
  untick its `sample` flag. To reseed from scratch, delete the database
  file and restart (this also resets users — only do it before launch).
- **Announcements**: Admin → Announcements; shown to all visitors.

## Security

- Passwords hashed with `scrypt` and per-user salts; session and
  password-reset tokens are random, stored only as SHA-256 hashes, and
  expire (sessions 7 days, resets 1 hour).
- Session cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- Role-based access control on every admin/instructor route; instructors
  are scoped to their own courses; locked lesson content, resources and
  PDF notes are checked server-side on every request, not just hidden in
  the UI.
- Payments are verified server-side with the provider before unlocking;
  transaction completion is idempotent; Pesapal secrets live only in
  server environment variables.
- `helmet` security headers, JSON body size limits, upload type/size
  limits, and per-IP rate limiting on auth and API routes.
- Known hardening TODO: the Content-Security-Policy is currently disabled
  for the SPA's inline assets — tighten it once the frontend is final, and
  add a real email provider before relying on password reset (below).

## Limitations (read before launch)

- **Email is stubbed.** Password-reset tokens are generated and stored, but
  no email is sent. In non-production the token is returned in the API
  response so the demo flow works; in production a learner who forgets
  their password cannot recover it until you wire up a mail provider
  (e.g. Resend, SES, Mailgun) in the forgot-password handler.
- **Uploads are local files.** Resource uploads live on the server's disk
  (`UPLOAD_DIR`). They need the persistent disk on Render and do not
  survive multi-instance deployments. For production scale, move to
  S3/Cloudflare R2/GCS and store only the object URL.
- **Sample catalogue.** As warned above: generated lesson text, no videos,
  template quizzes/projects. It demonstrates the platform; it is not a
  sellable curriculum until instructors replace it with real material.
- **Video licensing.** Only embed/link videos you created or have a licence
  to use commercially. Linking to other people's YouTube videos inside a
  paid course can violate YouTube's Terms of Service and the creator's
  copyright, and embeds can be disabled or removed without notice. If you
  use YouTube, upload your own unlisted/public videos to your own channel
  and check current YouTube terms for paid-course use.
- **Single-instance SQLite.** Great for launch; plan the Postgres +
  object-storage migration before high concurrency or multiple instances.
- **USD pricing is approximate** (KES ÷ 130, rounded). Set deliberate USD
  prices if you market internationally.
- **Certificate QR** is served as a separate PNG endpoint rather than
  embedded in the PDF; the PDF prints the verification URL and cert ID.

## Adding Flutterwave / Paystack later

The payment code is structured so a second provider is an addition, not a
rewrite:

- `transactions` already records `mode` (`sandbox-demo`, `pesapal`, …),
  `reference`, `amount`, `currency` and `status`, and completion goes
  through one idempotent transition (`pending → completed/failed`) that
  unlocks the enrolment exactly once.
- Add `server/flutterwave.js` / `server/paystack.js` beside
  `server/pesapal.js`, each exposing the same shape: `hasCreds()`,
  create-checkout (returns a redirect URL), and verify-by-reference.
- In `POST /api/payments/checkout`, pick the provider from the request
  (e.g. `{ courseId, provider: 'paystack' }`) or a `PAYMENT_PROVIDER` env
  var, store it in `transactions.mode`, and redirect as today.
- Add each provider's webhook route (`/api/payments/flutterwave/webhook`,
  `/api/payments/paystack/webhook`). **Verify every webhook**: check the
  provider's signature/secret hash, then re-fetch the transaction from the
  provider's API by reference and confirm amount + currency + status
  before completing — exactly as the Pesapal IPN handler does. Never
  unlock from the webhook body or the browser redirect alone.
- Keep provider secrets in env vars (`FLUTTERWAVE_SECRET_KEY`,
  `PAYSTACK_SECRET_KEY`, webhook secrets), test in each provider's sandbox
  first, and keep sandbox-demo disabled in production regardless of which
  providers are configured.

## Project layout

```
public/          Vanilla SPA (index.html, styles.css, app.js)
server/
  index.js       Entry point (PORT)
  app.js         Express app: auth, courses, learning, payments, admin
  db.js          Opens SQLite, applies schema, seeds, demo accounts
  pesapal.js     Pesapal API 3.0 client (server-side only)
  pdf.js         Minimal PDF generator (certificates, lesson notes)
db/
  schema.sql     SQLite schema
  seed.js        Sample catalogue seed (102 courses; idempotent)
tests/           node:test API + seed suites
render.yaml      Render blueprint (web service + persistent disk)
.env.example     Environment variable reference
```
