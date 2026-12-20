# WUfix — Node.js API reference

The pages never call the server directly: everything goes through **`public/js/services/api.js`**, which calls the REST endpoints below
(Express routes in `server/routes/`). The business rules are enforced on the server; the browser repeats some of them only for convenience.
`test/frontend-contract.test.js` runs the real `api.js` against the real server, so this contract is checked automatically (`npm test`).

## Conventions
* JSON in, JSON out. Dates are ISO-8601 UTC (`2026-12-08T09:30:00.000Z`). Files travel as `multipart/form-data`.
* **Identity** comes only from the server session: an `HttpOnly`, `SameSite=Lax` cookie named `wufix.sid` (`Secure` over HTTPS). The session id is renewed on every sign-in.
  Sessions live in the MongoDB `sessions` collection. The account is re-read on every request, so suspending someone locks them out immediately.
* **CSRF:** every `POST`/`PUT`/`DELETE` must send the header `X-Requested-With: WUfix` (`api.js` does it) and, if the browser sends `Origin`, it must be this site. Otherwise `403 csrf`.
* **Errors:** HTTP 4xx/5xx with `{"error":{"code":"…","message":"Text safe to show people"}}`. The UI reacts to these codes:
  `unauthenticated` (401 → back to sign-in), `invalid_credentials`, `account_pending`, `account_rejected`, `account_suspended`, `already_reviewed`,
  `not_found`, `unchanged`, `email_taken`, `student_id_taken`, `duplicate`, `bad_state`, `bad_file`, `conflict`, `rate_limited` (429), `csrf`, `forbidden`.
* Ids (`user_id`, `request_id`, `notification_id`) are small whole numbers from auto-increment counters (collection `counters`).
* Every API answer is sent with `Cache-Control: no-store`.

## Endpoints (all under `/api`)
| Method & URL | Body | Returns | Rules |
|---|---|---|---|
| `POST /auth/login` | `{email,password}` | `{user}` | One generic 401 `invalid_credentials` for unknown e-mail **and** wrong password. After a correct password: 403 `account_pending` / `account_rejected` (message includes the reason) / `account_suspended`. Failed attempts are throttled per address + e-mail (429). |
| `GET /auth/me` | – | `{user}` or 401 | Re-opens a session on page load. |
| `POST /auth/change-password` | `{current_password,new_password}` | `{user}` | Signed in. Required first when `user.must_change_password` is true (password chosen by an administrator): until then every other call answers 403 `password_change_required`. Errors: 403 `wrong_password`, 422 `same_password` / password policy. Ends the person's other sessions. |
| `POST /auth/logout` | – | 204 | Destroys the session. |
| `POST /users/register` | `{role,first_name,middle_name,last_name,email,password,student_id?,department?,year_of_study?}` | user (201) | Public. Role Student or Staff only. Gmail, strong password, unique e-mail and student id. Status `Pending`. Notifies every Administrator. |
| `GET /users[?status=&role=]` | – | `[user]` | **Administrator only.** `status=Pending&count=1` → `{count}`. `role=Technician&status=Approved&fields=basic` → `[{user_id,full_name,email}]`. Unknown status/role → 422. |
| `PUT /users/:id/review` | `{decision:"approve"\|"reject",reason?}` | user | Admin only. Atomic: only a `Pending` account, only once (409 `already_reviewed`). Reject needs a reason (≤ 250). |
| `POST /users/technicians` | `{full_name,email,password}` | user (201) | Admin only. Creates an `Approved` Technician. |
| `POST /users/students` | `{first_name,middle_name,last_name,email,student_id,department,year_of_study,password}` | user (201) | **Administrator only.** Creates an `Approved` student (same fields as an approved registration). Gmail, student ID, year 1–6 and password policy are enforced; duplicate Gmail → `email_taken`, duplicate ID → `student_id_taken`. |
| `PUT /users/:id/password` | `{password}` | user | Admin only; **Technician and Student** accounts. Ends that person's sessions. |
| `DELETE /users/:id` | – | 204 | **Administrator only; Student or Technician accounts only** (others → 404). A technician with unfinished requests → 409 `has_active_work`. Removes the account, sessions, draft, notifications and profile picture; requests stay. |
| `PUT /users/:id/status` | `{account_status:"Approved"\|"Suspended"}` | user | Admin only. Not for administrators or yourself. Suspending ends that person's sessions at once. |
| `POST /users/photo` | multipart `photo` | user | Own profile picture, JPG/PNG/WEBP ≤ 3 MB. The previous file is deleted. |
| `GET /users/:id/photo` | – | image | The owner or an administrator. |
| `GET /requests` | – | `[request]` | **Filtered by role:** reporter → own; technician → assigned; administrator/management → all. Items carry `image_count`, not photos. |
| `GET /requests/:id` | – | request or 404 | Same visibility (404 when not allowed). Adds `images[]`, `history[]`, `resolution_proof`, `feedback_submitted`. **Management never receives photos.** |
| `GET /requests/:id/files/:file` | – | image | Same visibility as the request; Management is refused. Sent with `nosniff` and a sandbox CSP. |
| `POST /requests` | multipart: `category,location,priority,description,latitude?,longitude?` + `images` (≤ 5) | request (201) | Student/Staff only; reporter = session user. Photos checked by content, ≤ 5 MB each. Notifies every Administrator. |
| `PUT /requests/:id/assign` | `{technician_id,priority}` | request | Admin only. Technician must be an Approved Technician. Finished requests → 409 `bad_state`; no change → 409 `unchanged`. New technician → status `Assigned`. |
| `POST /requests/:id/resolution` | multipart: `status` (`In Progress`\|`Resolved`), `resolution_notes`, `resolution_proof` | request | Only the **assigned** technician. `Resolved` needs notes **and** a photo. |
| `PUT /requests/:id/close` | – | request | Admin only. |
| `POST /feedback` | `{request_id,rating(1-5),comment}` | `{ok:true}` (201) | The reporter of a Resolved/Closed request, once (409 `duplicate`). |
| `GET /notifications` | – | `[notification]` | Only the caller's own, newest first (latest 200). |
| `PUT /notifications/read-all` | – | `{ok:true}` | Own only. |
| `PUT /notifications/:id` | – | notification | Own only (404 otherwise). |
| `GET /drafts` · `PUT /drafts` · `DELETE /drafts` | draft fields | draft / `null` / 204 | Student/Staff; one draft each. Unknown fields are dropped. |
| `POST /directory/parse` | multipart `file` (.xlsx, ≤ 5 MB) | `{rows,columns,missing}` | Admin only. Reads the first sheet with the standard column names (aliases accepted). Refuses `.xls`, non-workbooks and zip bombs (`bad_file`). |
| `POST /directory` | `{rows:[{ID,"First Name","Middle Name","Last Name",Department,Year,Email?,Password?}]}` | `{imported,created,directory_only,skipped[],credentials[]}` | Admin only; ≤ 1000 rows; the whole file is validated first (422 with `Row N: …`). Every row is saved in the directory (re-importing updates it). A row **with `Email`** also creates an Approved student; existing Gmail/ID are skipped with a reason, never overwritten. Without `Password` a strong one is generated and returned **once** in `credentials`. |
| `GET /reference` | – | `{departments,categories,locations}` | Any signed-in user. Stored in the `references` collection. |
| `GET /health` | – | `{ok,database}` | Public; 503 when MongoDB is unreachable (use for uptime checks). |

### Passwords
New passwords are hashed with **scrypt** (`scrypt$N$r$p$salt$hash`, N=32768) on the thread pool. Hashes from earlier versions (bcrypt) still verify and are upgraded at the person's next successful sign-in.
Generated temporary passwords (bulk import) start with a lighter setting (N=4096; they are ~70 bits of randomness) and are upgraded to the full setting at first sign-in.

### JSON shapes the UI reads
```jsonc
// user
{ "user_id":3, "full_name":"Samuel Gemechu", "email":"samuel@gmail.com", "role":"Technician", "account_status":"Approved",
  "profile_picture":"/api/users/3/photo?v=1765000000000", "student_id":null, "department":null, "year_of_study":null,
  "first_name":null, "middle_name":null, "last_name":null, "rejection_reason":null, "created_at":"…" }
// request (detail)
{ "request_id":105, "request_reference":"WUF-2026-0105", "reporter_id":1, "reporter":"Mekdes Bekele", "category":"Electrical",
  "location":"Block B", "latitude":null, "longitude":null, "description":"…", "priority":"High", "status":"Assigned",
  "technician_id":3, "technician":"Samuel Gemechu", "image_count":2, "has_proof":false, "resolution_notes":null,
  "images":[{"name":"p1.jpg","type":"image/jpeg","size":123,"url":"/api/requests/105/files/<random>.jpg"}],
  "resolution_proof":{"name":"…","type":"…","size":0,"url":"…"}, "feedback_submitted":false,
  "history":[{"status":"Assigned","note":"…","actor":"Abebe Tadesse","at":"…"}], "created_at":"…", "updated_at":"…" }
// notification
{ "notification_id":9, "recipient_id":3, "request_id":105, "type":"request_assigned", "message":"…", "is_read":false, "created_at":"…" }
```
Notification `type` values: `request_submitted`, `request_assigned`, `request_unassigned`, `request_updated`, `status_changed`, `request_resolved`, `request_closed`, `registration_pending`.

## Who is notified (rules live in `server/services/notify.js` and the route files)
| Event | Who is notified |
|---|---|
| New registration | Administrators |
| Request submitted | Administrators |
| Technician assigned / re-assigned / priority changed | Technician (previous technician on re-assignment), reporter |
| Technician starts work (In Progress) | Reporter |
| Technician marks Resolved | Reporter, administrators |
| Administrator closes the request | Reporter |

A failure while creating notifications is logged and never makes the main action fail.

## Photos
* Stored **in MongoDB** (collection `storedfiles`) under random UUID names; the owning document keeps the display name, type and size. Deleted when the request is Closed and the reporter has sent feedback.
* Type is decided by the file's **content** (JPEG/PNG/WEBP signatures). SVG, GIF, renamed files and empty files are refused with `bad_file`.
* Photos are served only by the routes above, after the same permission check as the request itself.
* A request that fails to save leaves no files behind; replaced profile pictures and completion photos are deleted.
* Optional hardening: strip EXIF/GPS data by re-encoding uploads (for example with the `sharp` package) if photo privacy matters.

## Concurrency
`review`, `assign`, `resolution` and `close` update with a condition on the state they read (status / technician). If another person changed the request in the meantime the
answer is `409 conflict` ("changed by someone else, reload"). MongoDB transactions are **not** used, so a standalone MongoDB works (transactions need a replica set).
## Version 1.1 additions
| Endpoint | Who | Purpose |
|---|---|---|
| `GET /auth/contact` | public | `{ email }` shown as "contact the administrator" |
| `POST /users/officer` | Administrator | creates THE Student Services Officer (409 `officer_exists` when one exists) |
| `GET /requests/similar?category=&location=` | Student | open reports of the same problem at the same place |
| `POST /requests/:id/support` | Student | follow an existing report ("same problem") |
| `GET /requests/:id/similar` | Officer | look-alike open reports |
| `PUT /requests/:id/merge {into_request_id}` | Officer | closes a duplicate; its students follow the main report |
| `PUT /requests/:id/reject {reason}` | Officer | rejects a request; the student reads the reason |
| `POST /requests/:id/escalate {reason}` | Assigned technician | status "Under Review"; officer and student notified |
Assign, close and priority changes are now **Officer** actions. `GET /requests`: student = own + followed, officer/management = all, administrator = completed only (never media). Uploads accept `video` (report) and `resolution_video` (proof) next to the photos; media is served with HTTP Range support.
