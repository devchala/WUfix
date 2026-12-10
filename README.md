# WUfix — Campus Maintenance and Service Request Management System

Frontend prototype for Wallaga University: vanilla HTML, CSS and ES-module JavaScript with Bootstrap 5.3
and Bootstrap Icons (served locally from `vendor/`). Data is mocked in memory and the API layer is ready for PHP endpoints.

## Run it
The app loads HTML templates with `fetch`, so it must be served over HTTP (opening `index.html` directly will not work).

```bash
python -m http.server 8080      # then open http://localhost:8080
```
or use the VS Code "Live Server" extension / the included Chrome launch configuration (`.vscode/launch.json`).

## Works offline
Bootstrap 5.3.3, Bootstrap Icons 1.11.3 and the DM Sans / Manrope fonts are served from the local `vendor/` folder, so the app needs no internet connection to load (only your own web server). See `vendor/README.md` for versions and licenses.

## Branding: Wallaga University logo
The university emblem appears together with the **WUfix** wordmark (a "brand lockup") on the Hero page menu, the Hero badge, the Hero footer, the sign-in and
registration screens, the signed-in sidebar, the loading screen, the browser tab (favicon) and the phone home-screen icon.

| File (in `assets/img/`) | Used for |
|---|---|
| `wallaga-university-logo-128.png` | everywhere in the interface (transparent circular cut-out, works on light and dark backgrounds) |
| `wallaga-university-logo.png` | full-size master (222 px) for documents or larger placements |
| `favicon-32.png`, `favicon-64.png`, `apple-touch-icon.png` | browser tab and home-screen icons |

To change the logo, replace these files (keep the names). The lockup styles are in `css/base.css` (`.brand-lockup`); each place sets its own size with `--logo-size`.
The source logo is small (225 px), so avoid showing it larger than about 110 px; use a vector (SVG) or a larger original if you need big placements.

## Hero page: menu highlight and footer
* **Menu highlight:** while scrolling the Hero page, the top menu highlights the section being read (*How it works*, *Requirements*, *Who it's for*, *FAQ*). Logic: `js/features/public/landing-nav.js`.
  Nothing is highlighted on the hero itself or once the footer is reached. To add a menu item, add a link with `data-scroll="<section id>"` in `html/landing.html`; the highlight picks it up automatically.
* **Footer:** the only footer in WUfix is on the Hero page. The sign-in/register screens and every dashboard and workspace page of every role have none.
  The footer HTML is at the bottom of **`html/landing.html`** (the `<footer class="lp-footer">` block, with a comment saying where to edit); its styles are in `css/landing.css`.

| Footer item | Value | Where it comes from |
|---|---|---|
| Official website | https://wollegauniversity.edu.et | the university's website |
| Email | info@wollegauniversity.edu.et | the university's website (header) |
| Phone | +251 576 61 79 81 | the university's website (header) |
| Facebook | the university's Corporate Communications page | link on the university's website |
| LinkedIn | https://www.linkedin.com/company/wollega-university/ | a partner listing (**please confirm it opens the right page**) |
| Address | P.O. Box 395, Nekemte, Oromia Region, Ethiopia | public university registries |

## Demo sign-in (Gmail + password)
Every role signs in with a Gmail and a password. The demo accounts are listed under the sign-in form (click one to fill the form):

| Role | Gmail | Password |
|---|---|---|
| Student | mekdes@gmail.com | `Student@2026` |
| Staff | tigist@gmail.com | `Staff@2026#` |
| Administrator | abebe@gmail.com | `Admin@2026#` |
| Technician | samuel@gmail.com | `Tech@2026#` |
| Management | hana@gmail.com | `Manager@2026` |
| *Pending student (to try approval)* | dawit@gmail.com | `Dawit@2026#` |

Demo data lives in memory: **reloading the page resets it** (registrations, new technicians, requests). Navigate inside the app instead of refreshing.
Remove the demo list for production: `SHOW_DEMO_CREDENTIALS = false` in `js/config/constants.js`.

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
index.html            entry page (loads css/*, js/main.js)
html/                 HTML templates fetched at runtime
  landing.html          hero / information page (menu, sections and the only footer)
  auth.html             sign-in + registration templates
  app-shell.html        signed-in layout (sidebar, top bar; no footer)
css/
  base.css              design tokens, typography
  layout.css            sidebar, top bar, page layout
  components.css        cards, tables, badges, forms, timeline, drafts…
  auth.css              sign-in / register screens
  landing.css           hero page, its menu highlight and footer
js/
  main.js               entry point
  core/                 router, events, actions, templates, shell, session state
  config/               constants and per-role navigation menus
  services/             api.js (the only door to the server), mock-db.js (fake PHP server), auth.js
  data/                 demo data + demo accounts (delete for production)
  utils/                dom helpers, toast/modal, validators
  components/           small HTML builders (avatar, badges, tables)
  views/                one file per workspace page (return HTML)
  features/             behavior grouped by feature (public, requests, admin, …)
    public/landing-nav.js   Hero page menu highlight
assets/img/             Wallaga University logo, favicons
vendor/                 Bootstrap, Bootstrap Icons and fonts (served locally)
samples/                sample student-directory CSV
docs/php-integration.md endpoint contract, JSON shapes, notification rules, suggested SQL
```
Rule of thumb: **views** build HTML, **features** attach behavior, **core** connects them.
To add a button action, add a key to `js/core/actions.js`; to add a page, add a view, register it in
`views/index.js` and add it to `config/role-menus.js`.

## Business rules
- **Student ID:** `WU` followed by exactly 7 digits (e.g. `WU1234567`); lowercase input is upper-cased. The same rule applies to the directory CSV import. Pattern lives in `js/utils/validators.js`.
- **Password:** 10–15 characters with upper and lowercase letters, a number and a symbol (`maxlength` is also enforced on the inputs).
- **Gmail:** registration requires a personal `@gmail.com` address and administrator approval. Technician accounts also use Gmail.
- **Photos:** JPG, PNG or WEBP only (SVG is refused because it can carry scripts), 5 MB each, up to 5 per request.
- **Drafts:** when a Student/Staff member leaves the request form with unsaved details (Cancel, sidebar link, sign out, browser back) WUfix asks *Save as draft / Don't save / Keep editing*. One draft is kept per user; it is restored on **Submit Request** and listed on **My Requests**. Photos are not stored in drafts.

## Connecting the PHP backend
Set `USE_MOCK_DATA = false` in `js/services/api.js`. The complete endpoint list, request/response shapes, permission rules,
upload rules and notification rules are in **[docs/php-integration.md](docs/php-integration.md)**. Highlights: identity comes from the PHP session,
never from the browser; files go by `POST multipart`; notifications are created on the server; the server must authenticate,
authorize, validate and scan every request and upload (the frontend checks are only for usability).
