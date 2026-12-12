# WUfix — Campus Maintenance and Service Request Management System

Wallaga University maintenance request system. **Frontend:** vanilla HTML, CSS and ES-module JavaScript with Bootstrap 5.3
(served locally). **Backend:** Node.js + Express with **MongoDB** (Mongoose). One Node process serves both the website and the REST API.

## Quick start
Requirements: **Node.js 20.11+** and **MongoDB 6+** (local, or a free MongoDB Atlas cluster). Full database steps: **[docs/mongodb-setup.md](docs/mongodb-setup.md)**.

```bash
npm install
cp .env.example .env          # Windows: copy .env.example .env   — then edit MONGODB_URI / SESSION_SECRET
npm run seed                  # demo accounts + sample requests (development only)
npm start                     # → http://localhost:3000
```
For a real installation create your own administrator instead of seeding: `npm run create-admin`.
Other commands: `npm run dev` (restart on change), `npm test` (33 automated tests; needs a local MongoDB), `npm run seed -- --reset` (erase and re-seed).

## Works offline
Bootstrap 5.3.3, Bootstrap Icons 1.11.3 and the DM Sans / Manrope fonts are served from `public/vendor/`, so the browser needs no internet. See `public/vendor/README.md`.

## Branding: Wallaga University logo
The university emblem appears with the **WUfix** wordmark (a "brand lockup") on the Hero page menu, badge and footer, the sign-in and
registration screens, the signed-in sidebar, the loading screen, the browser tab (favicon) and the phone home-screen icon.
On the **Hero page only** the emblem is also a large, very faint watermark behind the hero section (`.lp-hero::before` in `public/css/landing.css`;
change `opacity` there to make it stronger or weaker).

| File (in `public/assets/img/`) | Used for |
|---|---|
| `wallaga-university-logo-128.png` | everywhere in the interface (transparent circular cut-out) |
| `wallaga-university-logo.png` | full-size master (222 px) |
| `hero-logo-watermark.webp` | the Hero page watermark (the master enlarged and softened) |
| `favicon-32.png`, `favicon-64.png`, `apple-touch-icon.png` | browser tab and home-screen icons |

To change the logo, replace these files (keep the names). The master is only 222 px, so the enlarged watermark is soft; with a vector (SVG) or a
larger original (1000 px+) the watermark would be perfectly crisp — replace `hero-logo-watermark.webp` with it.

## Hero page: menu highlight and footer
* **Menu highlight:** while scrolling the Hero page, the top menu highlights the section being read (*How it works*, *Requirements*, *Who it's for*, *FAQ*). Logic: `public/js/features/public/landing-nav.js`.
  Nothing is highlighted on the hero itself or once the footer is reached. To add a menu item, add a link with `data-scroll="<section id>"` in `public/html/landing.html`; the highlight picks it up automatically.
* **Footer:** the only footer in WUfix is on the Hero page. The sign-in/register screens and every dashboard and workspace page of every role have none.
  The footer HTML is at the bottom of **`public/html/landing.html`** (the `<footer class="lp-footer">` block, with a comment saying where to edit); its styles are in `public/css/landing.css`.

| Footer item | Value | Where it comes from |
|---|---|---|
| Official website | https://wollegauniversity.edu.et | the university's website |
| Email | info@wollegauniversity.edu.et | the university's website (header) |
| Phone | +251 576 61 79 81 | the university's website (header) |
| Facebook | the university's Corporate Communications page | link on the university's website |
| LinkedIn | https://www.linkedin.com/company/wollega-university/ | a partner listing (**please confirm it opens the right page**) |
| Address | P.O. Box 395, Nekemte, Oromia Region, Ethiopia | public university registries |

## Demo sign-in (Gmail + password)
`npm run seed` creates these accounts (they are also listed under the sign-in form; click one to fill it):

| Role | Gmail | Password |
|---|---|---|
| Student | mekdes@gmail.com | `Student@2026` |
| Staff | tigist@gmail.com | `Staff@2026#` |
| Administrator | abebe@gmail.com | `Admin@2026#` |
| Technician | samuel@gmail.com | `Tech@2026#` |
| Management | hana@gmail.com | `Manager@2026` |
| *Pending student (to try approval)* | dawit@gmail.com | `Dawit@2026#` |

Everything is stored in MongoDB, so data survives page reloads and server restarts.
**Before going live:** do not seed; run `npm run create-admin`; set `SHOW_DEMO_CREDENTIALS = false` in `public/js/config/constants.js`.

## Screens
| Signed out | Signed in |
|---|---|
| **Hero / landing page** | Student & Staff: dashboard, submit request (with photos), my requests, notifications, profile |
| **Sign in** (Gmail + password) | Administrator: registration review, technicians, directory import, all requests (photos, assignment), users, notifications |
| **Create account** (needs admin approval) | Technician: assigned requests with the reporter's photos and completion-photo proof, notifications |
| | Management: read-only dashboard, reports, notifications |

## Key flows
* **Registration review:** a self-registered account stays *Pending* (cannot sign in). When the administrator approves or rejects it, the row leaves the list immediately; a rejected person sees the reason at sign-in.
* **Technicians** are created only by the administrator (full name, Gmail, password; a strong password can be generated and copied once). They can be suspended/restored and have their password reset.
* **Photos:** photos attached by the reporter are visible to the administrator, the assigned technician and the reporter (not Management). Click a thumbnail for the full-size photo.
* **Notifications** (each user sees only their own; the bell and sidebar badges update every 20 s and on actions):

| Event | Who is notified |
|---|---|
| New registration | Administrators |
| Request submitted | Administrators |
| Technician assigned / re-assigned / priority changed | Technician (previous technician on re-assignment), reporter |
| Technician starts work (In Progress) | Reporter |
| Technician marks Resolved | Reporter, administrators |
| Administrator closes the request | Reporter |

## Project structure
```
server/                       Node.js backend (ES modules)
  server.js                     start-up: connect to MongoDB, listen, graceful shutdown
  app.js                        Express app: security headers, sessions, routes, static website
  config/                       env.js (.env), db.js (MongoDB), constants.js (roles, limits)
  models/                       Mongoose models: User, Request, Notification, Feedback, Draft, DirectoryEntry, Reference, Counter
  routes/                       auth, users, requests, feedback, notifications, drafts, directory, reference
  middleware/                   auth (session → user, role guard), csrf, upload, rate limits, error handler
  services/                     files (photo validation + storage), notify (notification rules), passwords, sessions, requestShape
  utils/                        ApiError, ids (auto-increment), validators
  scripts/                      seed.js (demo data), create-admin.js
  seed/                         demo data and placeholder-photo generator
public/                       the website (the ONLY folder the server shows to browsers)
  index.html, html/             entry page and HTML templates fetched at runtime
  css/, js/, assets/, vendor/   styles, ES-module code, logo/favicons, Bootstrap + fonts
    js/services/api.js            the only door from the pages to the server
storage/uploads/              uploaded photos (created automatically, never public, git-ignored)
test/                         automated tests (API rules + the real api.js against the real server)
docs/                         api-reference.md, mongodb-setup.md
samples/                      sample student-directory CSV
.env.example                  settings template (copy to .env)
```
Frontend rule of thumb: **views** build HTML, **features** attach behavior, **core** connects them. To add a button action, add a key to
`public/js/core/actions.js`; to add a page, add a view, register it in `views/index.js` and add it to `config/role-menus.js`.

## Business rules (enforced on the server; the browser repeats them only for convenience)
- **Student ID:** `WU` followed by exactly 7 digits (e.g. `WU1234567`); lowercase input is upper-cased. Same rule for the directory CSV import.
- **Password:** 10–15 characters with upper and lowercase letters, a number and a symbol. Stored only as a bcrypt hash.
- **Gmail:** registration requires a personal `@gmail.com` address and administrator approval. Technician accounts also use Gmail.
- **Photos:** JPG, PNG or WEBP only, checked by file content (SVG/GIF/fake extensions are refused), 5 MB each, up to 5 per request; profile picture 3 MB.
- **Drafts:** one unsent request per Student/Staff member (without photos), restored on **Submit Request** and listed on **My Requests**.
- **Visibility:** reporters see only their requests, technicians only assigned ones, Management sees all requests but never photos, administrators see everything.

## Security summary
HttpOnly + SameSite session cookie (sessions stored in MongoDB; suspending an account or resetting its password signs the person out at once) ·
bcrypt password hashes · CSRF protection (custom header + Origin check) · Helmet security headers with a strict Content-Security-Policy ·
login/registration rate limiting · NoSQL-injection protection (strict input typing + Mongoose `sanitizeFilter`) · uploads kept outside `public/`
and served only to people allowed to see the request · no personal data or internal file names in API answers.
For production put the app behind HTTPS (nginx, Caddy, a hosting platform) and set `NODE_ENV=production`, a long `SESSION_SECRET` and `TRUST_PROXY=1`.

## Documentation
* **[docs/api-reference.md](docs/api-reference.md)** — every endpoint, JSON shape, permission, upload and notification rule.
* **[docs/mongodb-setup.md](docs/mongodb-setup.md)** — installing MongoDB or Atlas, the connection string, collections, indexes, backup, deployment.
