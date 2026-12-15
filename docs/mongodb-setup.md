# WUfix — MongoDB integration guide

WUfix stores everything in one MongoDB database (default name `wufix`) through **Mongoose**. You only have to (1) have a MongoDB server, (2) put its address in `.env`, (3) start the app.
Collections and indexes are created automatically on first start.

## 1. Get a MongoDB server (choose one)
**A. Local (Windows / macOS / Linux)** — install *MongoDB Community Server* 6, 7 or 8 from mongodb.com/try/download/community (on Windows tick "Install as a Service"), then check:
```bash
mongosh --eval "db.runCommand({ping:1})"      # prints { ok: 1 }
```
Connection string: `mongodb://127.0.0.1:27017/wufix`

**B. MongoDB Atlas (free cloud cluster)**
1. Create an account at cloud.mongodb.com → *Build a database* → free **M0** cluster (pick a region close to Ethiopia, e.g. Europe/Frankfurt).
2. *Database Access* → add a database user (username + strong password; note them).
3. *Network Access* → add the IP address of the machine that runs WUfix (or `0.0.0.0/0` while testing only — remove it later).
4. *Connect → Drivers* → copy the string and put the database name in it:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/wufix?retryWrites=true&w=majority`
   (URL-encode special characters in the password, e.g. `@` → `%40`.)

**C. Docker**: `docker run -d --name wufix-mongo -p 27017:27017 -v wufix-data:/data/db mongo:7`

## 2. Configure and start
```bash
npm install
cp .env.example .env            # Windows: copy .env.example .env
```
Edit `.env`:
```
MONGODB_URI=mongodb://127.0.0.1:27017/wufix          # or your Atlas string
SESSION_SECRET=<long random text, 32+ characters>     # node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Then run `npm run create-admin` (your administrator) and `npm start` → http://localhost:3000.
If the database cannot be reached the server prints the reason and stops; `GET /api/health` reports `503` when the connection is lost.

## 3. What is stored (collections)
| Collection | Model file | Content | Notable indexes |
|---|---|---|---|
| `users` | `models/User.js` | all accounts (self-registered, added by the administrator, or bulk-imported); `password_hash` (scrypt), `account_status`, student fields, profile photo reference | unique `user_id`, unique `email`, unique `student_id` (only when present), (`role`,`user_id`), (`account_status`,`role`) |
| `requests` | `models/Request.js` | requests with embedded `images[]`, `resolution_proof`, `history[]` | unique `request_id`, unique `request_reference`, (`reporter_id`,`updated_at`), (`technician_id`,`updated_at`), `status`, `updated_at` |
| `notifications` | `models/Notification.js` | one document per recipient | unique `notification_id`, (`recipient_id`,`is_read`,`created_at`) |
| `feedbacks` | `models/Feedback.js` | rating + comment | unique (`request_id`,`user_id`) — one feedback per person |
| `drafts` | `models/Draft.js` | one unsent request per reporter | unique `user_id` |
| `directoryentries` | `models/DirectoryEntry.js` | student directory filled by the bulk import | unique `student_id` |
| `references` | `models/Reference.js` | form lists: `departments`, `categories`, `locations` | unique `key` |
| `counters` | `models/Counter.js` | auto-increment numbers (`user`, `request`, `notification`, `request-ref-<year>`) | `_id` |
| `sessions` | created by `connect-mongo` | sign-in sessions, expire automatically | TTL on `expires` |

Pictures **are** in MongoDB (collection `storedfiles`, one document per picture); `users` and `requests` hold only the random file names. Back up the database and you have everything. A request's pictures are deleted after feedback + closing.

## 4. Everyday tasks
* **Edit the form lists** (departments, categories, locations) — no code change:
  ```js
  mongosh wufix
  db.references.updateOne({ key: "departments" }, { $set: { values: ["Computer Science", "Nursing", "Law"] } })
  ```
  Defaults come from `server/config/constants.js`; a list that already exists is never overwritten at start-up.
* **First administrator on a server:** `npm run create-admin -- --name "Full Name" --email you@gmail.com --password "Strong@Pass1"` (or run it without arguments and type the details).
  Running it again for the same e-mail resets that administrator's password.
* **Backup / restore:** `mongodump --uri="<MONGODB_URI>" --out backup/` and `mongorestore --uri="<MONGODB_URI>" backup/` (Atlas has automatic backups on paid tiers).

## 5. Going live checklist
1. `NODE_ENV=production`, a random `SESSION_SECRET` (32+ characters; the app refuses to start otherwise).
2. Serve over **HTTPS** (nginx / Caddy / hosting platform) and set `TRUST_PROXY=1` (number of proxies). The camera and GPS features also need HTTPS. Keep `COOKIE_SECURE=auto`.
3. MongoDB: enable authentication, bind to localhost or a private network, never expose port 27017 to the internet, use a database user with only the `wufix` database role `readWrite`.
4. Create the administrator with `npm run create-admin`; there are no sample accounts to remove.
5. Nothing else needs a persistent disk: pictures are in the database. See the README → *Deployment* for Render + Atlas.
6. Run with a process manager (`pm2 start server/server.js --name wufix`, or systemd / Docker) so it restarts after a crash or reboot.
7. One Node process is assumed for rate limiting (counters are in memory); with several processes put a shared limiter store in front or limit at the proxy.
