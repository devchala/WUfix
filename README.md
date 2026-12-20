# WUfix — Campus Maintenance and Service Request Management System

Wallaga University maintenance request system. **Frontend:** vanilla HTML, CSS and ES-module JavaScript with Bootstrap 5.3
(served locally). **Backend:** Node.js + Express with **MongoDB** (Mongoose). One Node process serves both the website and the REST API.

## Quick start
Requirements: **Node.js 20.11+** and **MongoDB 6+** (local, or a free MongoDB Atlas cluster). Full database steps: **[docs/mongodb-setup.md](docs/mongodb-setup.md)**.

```bash
npm install
cp .env.example .env          # Windows: copy .env.example .env   — then edit MONGODB_URI / SESSION_SECRET
npm run create-admin          # asks for the name, Gmail and password of the first administrator
npm start                     # → http://localhost:3000
```
The database starts empty: sign in with the administrator you just created, then add people in any of three ways — **Students** page (one by one), **Bulk Student Import** (CSV or Excel), or let them register on the Hero page and approve them under **Registration Review**. Technicians are added on the **Technicians** page.
Other commands: `npm run dev` (restart on change), `npm test` (automated tests; needs a local MongoDB).

## Deployment (Render free + MongoDB Atlas free, optional Vercel front end)
Pictures live **inside MongoDB** (no disk needed), so the app runs on Render's free plan. Plan: **MongoDB Atlas** (database) → **Render** (website + API) → optional **Vercel** (front door).

### 1. MongoDB Atlas (free M0)
1. cloud.mongodb.com → *Build a database* → **M0 Free**. *Database Access* → create a user (username + strong password).
2. *Network Access* → add **`0.0.0.0/0`** (Render's free plan has no fixed IP address; the database user and password are what protect it).
3. *Connect → Drivers* → copy the string and add the database name: `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/wufix?retryWrites=true&w=majority` (URL-encode special characters in the password, `@` → `%40`).

### 2. Render (the whole app: website + API)
1. Push this project to a GitHub repository (the `.env` file is git-ignored; never commit it).
2. Render → **New → Blueprint** → choose the repository. Render reads **`render.yaml`** (free plan, health check `/api/health`, random `SESSION_SECRET`).
3. Fill the asked values: `MONGODB_URI` (from step 1) and `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (your first administrator; Gmail address, password 10–15 characters with upper/lowercase, number and symbol).
   The administrator is created automatically on the first start (only when no administrator exists yet). Afterwards you may delete `ADMIN_PASSWORD` in Render → *Environment*.
4. Open `https://<your-service>.onrender.com` and sign in. That alone is a complete deployment.

Manual setup instead of the Blueprint: *New → Web Service*, Runtime **Node**, Build `npm ci --omit=dev`, Start `npm start`, Health check `/api/health`, and the environment variables of `.env.example` (`NODE_ENV=production`, `SESSION_SECRET`, `MONGODB_URI`, `TRUST_PROXY=1`).

**Free-plan behaviour:** the service sleeps after ~15 minutes without visitors and needs about a minute to wake up. Open the site a few minutes before a demo, or let a free monitor (e.g. UptimeRobot) call `/api/health` every 10 minutes.

### 3. Vercel front end (optional)
`vercel.json` serves the website from `public/` and **forwards `/api/*` to Render**, so the browser still talks to one address (cookies and sign-in keep working without any code change).
1. Edit `vercel.json`: replace `YOUR-RENDER-SERVICE.onrender.com` with your Render address.
2. In Render → *Environment* set `ALLOWED_ORIGINS=https://<your-project>.vercel.app` (needed by the CSRF origin check) and redeploy.
3. Vercel → **Add New → Project** → import the repository. Framework *Other*; leave build/install commands empty (the file already says so). Deploy.
4. If sign-in attempts of different people seem to block each other, set `TRUST_PROXY=2` on Render (the proxy chain is longer with Vercel in front).

### 4. Later: the university sub-domain
Nothing in the code is tied to a host name. Point the sub-domain (CNAME) at Render or Vercel in their *Custom Domains* settings, add the new address to `ALLOWED_ORIGINS` if you use Vercel, and keep `COOKIE_SECURE=auto`. For a real launch move off the free plans (no sleeping, more storage) and upgrade the Atlas cluster.

### Environment variables
| Variable | Meaning |
|---|---|
| `MONGODB_URI` | MongoDB / Atlas connection string (required) |
| `SESSION_SECRET` | 32+ random characters (required in production; Render generates it) |
| `NODE_ENV` | `production` on Render |
| `TRUST_PROXY` | number of proxies in front of Node: `1` on Render |
| `COOKIE_SECURE` | `auto` (secure cookie over HTTPS) |
| `SESSION_HOURS` | idle sign-out time, default 8 |
| `ALLOWED_ORIGINS` | Vercel address(es), only when Vercel forwards `/api` to Render |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | optional: first administrator, created only if none exists |

## Works offline and loads fast
Bootstrap 5.3.3, the icons and the DM Sans / Manrope fonts are served from `public/vendor/` (no CDN). The icon font is a 13 KB subset; after using a new icon rebuild it:
`pip install fonttools brotli` then `python tools/build-icon-subset.py` (see `public/vendor/README.md`). The server compresses text responses; password hashing (scrypt) and bulk imports run off the main thread.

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

## Accounts and who can do what
There are no built-in or sample accounts. The first administrator is created with `npm run create-admin`. Every account signs in with a **Gmail address and password**.

| How the account is created | Result |
|---|---|
| Student or Staff registers on the Hero page | `Pending` until an administrator approves it |
| Administrator adds a student on the **Students** page | Approved immediately; the student **must set their own password at first sign-in** |
| Administrator imports a **CSV / Excel** file (**Bulk Student Import**) | Every row goes into the student directory; every row **with a Gmail** also becomes an approved student account. No Password cell → a strong temporary password is generated and shown once (downloadable CSV) |
| Administrator adds a technician on the **Technicians** page | Approved immediately; the technician **must set their own password at first sign-in** |

### Passwords chosen by the administrator must be changed
A password that the administrator (the Head) typed, generated, imported or reset is only a **temporary password**. When that person signs in, the only screen they get is **“Set your own password”**
(temporary password, new password, confirm). Until it is changed the **server refuses every other request** (`403 password_change_required`), so the dashboard cannot be reached even by calling the API directly.
After the change all other sign-ins of that account end and the temporary password stops working. People who registered themselves chose their own password and are not asked. Endpoint: `POST /api/auth/change-password`.

The administrator can reset passwords (students and technicians), suspend/restore and **delete students and technicians**.
Deleting removes the account, its sign-ins, draft, notifications and profile picture; the requests they filed or finished stay in the records.
A technician with unfinished requests cannot be deleted until the work is reassigned.

**Bulk file columns:** `ID, First Name, Middle Name, Last Name, Department, Year` (required) and `Email, Password` (optional). Header spellings such as `Student ID`, `First name` or `Gmail` are understood.
Excel files must be `.xlsx` (first sheet); save older `.xls` files as `.xlsx`. Up to 1000 students per file. See `samples/student-directory.csv`.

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
  All pictures (profile, report, completion proof) are stored **in MongoDB** (collection `storedfiles`).
  **To save database space, a request's pictures are deleted automatically as soon as the reporter has sent feedback AND the administrator has verified the work and closed the request** (in either order).
  The request, its history and the feedback stay; the detail page says the photos were deleted.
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
  models/                       Mongoose models: User, Request, StoredFile (pictures), Notification, Feedback, Draft, DirectoryEntry, Reference, Counter
  routes/                       auth, users, requests, feedback, notifications, drafts, directory, reference
  middleware/                   auth (session → user, role guard), csrf, upload, rate limits, error handler
  services/                     files (photo validation + MongoDB storage), photos (delete pictures after feedback + close), notify (notification rules), passwords, sessions, bootstrapAdmin, requestShape
  utils/                        ApiError, ids (auto-increment), validators
  scripts/                      create-admin.js (first administrator)
public/                       the website (the ONLY folder the server shows to browsers)
  index.html, html/             entry page and HTML templates fetched at runtime
  css/, js/, assets/, vendor/   styles, ES-module code, logo/favicons, Bootstrap + fonts
    js/services/api.js            the only door from the pages to the server
test/                         automated tests (API rules + the real api.js against the real server)
docs/                         api-reference.md, mongodb-setup.md
samples/                      student-import CSV example (works as a template)
tools/                        build-icon-subset.py (rebuilds the small local icon font)
.env.example                  settings template (copy to .env)
render.yaml                   Render Blueprint (free web service)
vercel.json                   Vercel: serves public/ and forwards /api to Render
```
Frontend rule of thumb: **views** build HTML, **features** attach behavior, **core** connects them. To add a button action, add a key to
`public/js/core/actions.js`; to add a page, add a view, register it in `views/index.js` and add it to `config/role-menus.js`.

## Business rules (enforced on the server; the browser repeats them only for convenience)
- **Student ID:** `WU` followed by exactly 7 digits (e.g. `WU1234567`); lowercase input is upper-cased. Same rule for the directory CSV import.
- **Password:** 10–15 characters with upper and lowercase letters, a number and a symbol. Passwords set by the administrator are temporary and must be replaced at first sign-in.
- **Gmail:** registration requires a personal `@gmail.com` address and administrator approval. Technician accounts also use Gmail.
- **Passwords:** hashed with scrypt (older bcrypt hashes keep working and are upgraded at the next sign-in).
- **Photos:** JPG, PNG or WEBP only, checked by file content (SVG/GIF/fake extensions are refused), 5 MB each, up to 5 per request; profile picture 3 MB. Stored in MongoDB; a request's pictures are deleted after feedback + closing.
  The free Atlas cluster holds 512 MB, so this clean-up keeps it from filling up.
- **Drafts:** one unsent request per Student/Staff member (without photos), restored on **Submit Request** and listed on **My Requests**.
- **Visibility:** reporters see only their requests, technicians only assigned ones, Management sees all requests but never photos, administrators see everything.

## Security summary
HttpOnly + SameSite session cookie (sessions stored in MongoDB; suspending an account or resetting its password signs the person out at once) ·
bcrypt password hashes · CSRF protection (custom header + Origin check) · Helmet security headers with a strict Content-Security-Policy ·
login/registration rate limiting · NoSQL-injection protection (strict input typing + Mongoose `sanitizeFilter`) · pictures kept in the database
and served only to people allowed to see the request · no personal data or internal file names in API answers.
Render provides HTTPS; set `NODE_ENV=production`, a long `SESSION_SECRET` and `TRUST_PROXY=1` (the Blueprint does this). Administrator-chosen passwords are forced to be changed at first sign-in.

## Documentation
* **[docs/api-reference.md](docs/api-reference.md)** — every endpoint, JSON shape, permission, upload and notification rule.
* **[docs/mongodb-setup.md](docs/mongodb-setup.md)** — installing MongoDB or Atlas, the connection string, collections, indexes, backup, deployment.
## Version 1.1 (student-centred scope)
- **Roles:** Student (reports problems), **Student Services Officer** (one account; handles every request: assigns technicians, sets priority/status, closes or rejects), Technician, Administrator (account management only, plus a read-only **Completed Reports** page with a CSV backup) and Management (read-only reports). Staff registration is removed for now. The administrator creates the officer account on *Users & Reference Data*.
- **Video proof:** one short video (MP4, MOV or WEBM, up to 12 MB) with a report, and a photo and/or video as proof of finished work. Videos are deleted together with the photos after feedback + closing, or when a request is rejected or merged.
- **Same place, same problem:** while a student fills the form, open reports for the same category and place are shown; "I have the same problem" makes the student *follow* that report (they get every update). The officer sees look-alike reports and can merge a duplicate into the main one.
- **Problem beyond the technician:** "I cannot fix this problem" sends the request to *Under Review* and notifies the officer and the student at once; the officer reassigns or rejects it with a reason.
- **Sound:** every new notification plays one 1-second beep (after the first tap on the page, as browsers require).
- **Security:** idle sign-out after 10 minutes in the browser (with a 60-second warning), a server idle limit (`SESSION_IDLE_MINUTES`, default 20) and a maximum session length (`SESSION_HOURS`, default 8).
- **Sign-in page:** new design, and *Forgot password?* opens an email to the administrator (`SUPPORT_EMAIL` or the administrator's Gmail).
- **Phones:** 16px body text, 16px form fields (no zoom on iPhone), 44px touch targets.
- **Free hosting:** a sleeping Render service shows a friendly "Starting the server" notice and retries by itself. To keep it awake, set the GitHub repository variable `WUFIX_URL` (Settings → Secrets and variables → Actions → Variables); `.github/workflows/keep-alive.yml` then pings `/api/health` every 10 minutes. An external monitor such as UptimeRobot does the same.
