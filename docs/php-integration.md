# WUfix — PHP backend integration guide

The front end never talks to PHP directly from views. Everything goes through **`js/services/api.js`**.
Today it calls `js/services/mock-db.js` (an in-memory fake server). To go live:

1. Set `USE_MOCK_DATA = false` in `js/services/api.js` (and check `API_BASE`).
2. Build the endpoints below. Delete `js/services/mock-db.js`, `js/services/mock-crypto.js`, `js/data/*`.
3. Set `SHOW_DEMO_CREDENTIALS = false` in `js/config/constants.js`.
4. Serve over **HTTPS** (camera + GPS need it, and so do secure cookies).

`mock-db.js` is the executable specification: every rule the PHP side must enforce is written there.

## Conventions
* JSON in, JSON out. Dates are ISO-8601 (`2026-12-08T09:30:00Z`).
* Identity comes from the **PHP session cookie** (`session_regenerate_id(true)` on login, `HttpOnly`, `Secure`, `SameSite=Lax`).
  Never trust a user id sent by the browser.
* If you add `<meta name="csrf-token" content="…">` to `index.html`, `api.js` sends it as `X-CSRF-Token` on every call. Verify it.
* **Errors:** HTTP 4xx/5xx with `{"error":{"code":"…","message":"Text safe to show people"}}`.
  The UI shows `message` and reacts to these `code`s: `unauthenticated` (401 → back to sign-in), `invalid_credentials`,
  `account_pending`, `account_rejected`, `account_suspended`, `already_reviewed`, `not_found`, `unchanged`, `email_taken`.
* **Files are always sent with `POST` + `multipart/form-data`** (PHP does not fill `$_POST`/`$_FILES` for multipart `PUT`).
* Passwords: `password_hash($pw, PASSWORD_DEFAULT)` / `password_verify()`. Never return `password_hash` to the browser.

## Endpoints
| Method & URL | Body | Returns | Rules |
|---|---|---|---|
| `POST auth.php?action=login` | `{email,password}` | `{user}` | One generic 401 `invalid_credentials` for unknown e-mail **and** wrong password. After a correct password: 403 `account_pending` / `account_rejected` (message includes the reason) / `account_suspended`. Throttle attempts per IP + e-mail. |
| `GET auth.php?action=me` | – | `{user}` or 401 | Used on page load to re-open a session. |
| `POST auth.php?action=logout` | – | 204 | Destroy the session. |
| `POST users.php?action=register` | `{role,first_name,middle_name,last_name,email,password,student_id?,department?,year_of_study?}` | user | Public. `role` must be Student or Staff. Gmail only, strong password (10–15 chars, upper+lower+digit+symbol), unique e-mail and student id (`WU` + 7 digits). Status `Pending`. **Notify every Administrator** (`registration_pending`). |
| `GET users.php[?status=&role=]` | – | `[user]` | **Administrator only.** `status=Pending&count=1` → `{count}`. `role=Technician&status=Approved&fields=basic` → `[{user_id,full_name,email}]`. |
| `PUT users.php?id=&action=review` | `{decision:"approve"\|"reject",reason?}` | user | Admin only. Only `Pending` accounts: otherwise 409 `already_reviewed`. Reject needs a reason (≤250). Reviewed accounts never appear in `status=Pending` again. |
| `POST users.php?action=create_technician` | `{full_name,email,password}` | user | Admin only. Creates an `Approved` `Technician`. Same Gmail/password/unique rules. |
| `PUT users.php?id=&action=set_password` | `{password}` | user | Admin only, Technician accounts only. |
| `PUT users.php?id=&action=set_status` | `{account_status:"Approved"\|"Suspended"}` | user | Admin only. Not for administrators or yourself. Suspending must also end that user's sessions. |
| `POST users.php?action=photo` | multipart `photo` | user | Own profile photo, JPG/PNG/WEBP ≤ 3 MB. |
| `GET requests.php` | – | `[request]` | **Filtered by role:** reporter → own; technician → `technician_id = me`; admin/management → all. List items carry `image_count`, **not** the photos. |
| `GET requests.php?id=` | – | request or 404 | Same visibility rule (404 when not allowed). Includes `images[]`, `history[]`, `resolution_proof`, `feedback_submitted`. **Management never receives `images`.** |
| `POST requests.php` | multipart: `category,location,priority,description,latitude?,longitude?` + `images[]` | request | Student/Staff only. Reporter = session user. ≤ 5 images, ≤ 5 MB each. **Notify every Administrator** (`request_submitted`). |
| `PUT requests.php?id=&action=assign` | `{technician_id,priority}` | request | Admin only. Technician must be an `Approved` Technician. Refuse finished requests (409) and no-op saves (409 `unchanged`). If the technician changed: status → `Assigned`, add history. **Notifications:** new technician `request_assigned`; previous technician `request_unassigned` (no `request_id`); reporter `status_changed`. Priority-only change → technician `request_updated`. |
| `POST requests.php?id=&action=resolution` | multipart: `status` (`In Progress`\|`Resolved`), `resolution_notes`, `resolution_proof` | request | Only the **assigned** technician. `Resolved` requires notes **and** a photo. **Notifications:** reporter `request_resolved` (or `status_changed` for In Progress); administrators `request_resolved`. |
| `PUT requests.php?id=&action=close` | – | request | Admin only. **Notify reporter** (`request_closed`). |
| `POST feedback.php` | `{request_id,rating,comment}` | `{ok:true}` | Reporter of a Resolved/Closed request, once per request. |
| `GET notifications.php` | – | `[notification]` | **Only the session user's own**, newest first. |
| `PUT notifications.php?id=` | – | notification | Own only. Sets `is_read`. |
| `PUT notifications.php?action=read_all` | – | `{ok:true}` | Own only. |
| `GET/PUT/DELETE drafts.php` | draft JSON | draft / 204 | One draft per reporter (session user). |
| `POST directory.php` | `{rows}` | `{imported}` | Admin only. |
| `GET reference.php` | – | `{departments,categories,locations}` | |

### JSON shapes the UI reads
```jsonc
// user
{ "user_id":3, "full_name":"Samuel Gemechu", "email":"samuel@gmail.com", "role":"Technician",
  "account_status":"Approved", "profile_picture":null, "student_id":null, "department":null, "year_of_study":null,
  "first_name":null, "middle_name":null, "last_name":null, "created_at":"…" }
// request (detail)
{ "request_id":105, "request_reference":"WUF-2026-0105", "reporter_id":1, "reporter":"Mekdes Bekele",
  "category":"Electrical", "location":"Block B", "latitude":null, "longitude":null, "description":"…",
  "priority":"High", "status":"Assigned", "technician_id":3, "technician":"Samuel Gemechu",
  "image_count":2, "images":[{"name":"p1.jpg","type":"image/jpeg","size":123,"url":"/uploads/…"}],
  "resolution_notes":null, "resolution_proof":{"name":"…","url":"…"}, "feedback_submitted":false,
  "created_at":"…", "updated_at":"…", "history":[{"status":"Assigned","note":"…","actor":"Abebe Tadesse","at":"…"}] }
// notification
{ "notification_id":9, "recipient_id":3, "request_id":105, "type":"request_assigned",
  "message":"You have been assigned request WUF-2026-0105: …", "is_read":false, "created_at":"…" }
```
Notification `type` values: `request_submitted`, `request_assigned`, `request_unassigned`, `request_updated`,
`status_changed`, `request_resolved`, `request_closed`, `registration_pending`.
Message wording is in `mock-db.js`; copy it so both versions read the same.

## Photos (important for security)
* Reporter photos and completion proof must **not** be in a public web folder. Store outside the web root and serve through a PHP
  script that checks the same visibility rule as `GET requests.php?id=` (reporter owner, assigned technician, administrator).
  Put that script's URL in `images[].url`.
* Validate by **content** (`finfo_file` / `getimagesize`), not the file name or browser MIME type. Accept only JPEG, PNG, WEBP (never SVG).
  Re-encode or strip EXIF/GPS if privacy matters. Generate random file names.

## Suggested tables
```sql
users(user_id PK, role ENUM('Student','Staff','Administrator','Technician','Management'), full_name, first_name, middle_name, last_name,
      email UNIQUE, password_hash, account_status ENUM('Pending','Approved','Rejected','Suspended'), rejection_reason, student_id UNIQUE NULL,
      department, year_of_study, profile_picture, created_by NULL, reviewed_by NULL, reviewed_at NULL, created_at)
requests(request_id PK, request_reference UNIQUE, reporter_id FK, technician_id FK NULL, category, location, latitude, longitude, description,
         priority, status, resolution_notes, resolution_proof_path, created_at, updated_at)
request_images(image_id PK, request_id FK, path, original_name, mime, size)
request_history(id PK, request_id FK, status, note, actor_id FK, created_at)
notifications(notification_id PK, recipient_id FK, request_id FK NULL, type, message, is_read TINYINT DEFAULT 0, created_at,
              INDEX(recipient_id, is_read, created_at))
feedback(id PK, request_id FK, user_id FK, rating, comment, submitted_at, UNIQUE(request_id,user_id))
drafts(user_id PK, payload JSON, saved_at)
```
Create notifications inside the same DB transaction as the event that causes them.
