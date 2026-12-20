import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Feedback, Notification, Request, StoredFile, User, PASSWORDS, client, fileForm, jpeg, makeUser, png, startServer, svg } from "./helpers.js";

let app, admin, officer, tech, mgmt, student, staff; // "staff" is a SECOND student (used to prove one student cannot see another's requests)

before(async () => {
  app = await startServer();
  await makeUser("Administrator", "admin@gmail.com", PASSWORDS.admin, { full_name: "Abebe Tadesse" });
  await makeUser("Student Services Officer", "officer@gmail.com", PASSWORDS.officer, { full_name: "Selam Mamo" });
  await makeUser("Technician", "tech@gmail.com", PASSWORDS.tech, { full_name: "Samuel Gemechu" });
  await makeUser("Technician", "tech2@gmail.com", PASSWORDS.tech, { full_name: "Lensa Tolera" });
  await makeUser("Management", "mgmt@gmail.com", PASSWORDS.mgmt, { full_name: "Hana Worku" });
  await makeUser("Student", "student@gmail.com", PASSWORDS.student, { full_name: "Mekdes Bekele", student_id: "WU1021001", department: "Computer Science", year_of_study: 3 });
  await makeUser("Student", "staff@gmail.com", PASSWORDS.staff, { full_name: "Tigist Alemu", student_id: "WU1021002", department: "Computer Science", year_of_study: 2 });
  const signIn = async (email, pw) => { const c = client(app.base); const r = await c.login(email, pw); assert.equal(r.status, 200, `${email}: ${JSON.stringify(r.body)}`); return c; };
  admin = await signIn("admin@gmail.com", PASSWORDS.admin);
  officer = await signIn("officer@gmail.com", PASSWORDS.officer);
  tech = await signIn("tech@gmail.com", PASSWORDS.tech);
  mgmt = await signIn("mgmt@gmail.com", PASSWORDS.mgmt);
  student = await signIn("student@gmail.com", PASSWORDS.student);
  staff = await signIn("staff@gmail.com", PASSWORDS.staff);
});
after(async () => app?.stop());

const codeOf = (r) => r.body?.error?.code;

describe("security basics", () => {
  it("serves the site but never server code or uploads", async () => {
    const home = await fetch(app.base + "/");
    assert.equal(home.status, 200);
    assert.match(await home.text(), /WUfix/);
    for (const p of ["/server/server.js", "/package.json", "/.env", "/storage/uploads", "/../package.json"]) {
      assert.equal((await fetch(app.base + p)).status, 404, p);
    }
  });
  it("sets security headers and never caches the API", async () => {
    const res = await fetch(app.base + "/api/health");
    assert.match(res.headers.get("content-security-policy"), /default-src 'self'/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("x-powered-by"), null);
  });
  it("refuses state changes without the CSRF header or from another origin", async () => {
    const c = client(app.base);
    assert.equal(codeOf(await c.post("/api/auth/login", { json: { email: "a@gmail.com", password: "x" }, csrf: false })), "csrf");
    const r = await c.post("/api/auth/login", { json: { email: "a@gmail.com", password: "x" }, headers: { Origin: "https://evil.example" } });
    assert.equal(r.status, 403);
    assert.equal(codeOf(r), "csrf");
  });
  it("requires sign-in for everything private", async () => {
    const c = client(app.base);
    for (const p of ["/api/auth/me", "/api/requests", "/api/notifications", "/api/users", "/api/reference", "/api/drafts"]) {
      const r = await c.get(p);
      assert.equal(r.status, 401, p);
      assert.equal(codeOf(r), "unauthenticated");
    }
  });
  it("rejects NoSQL operator injection in the login body", async () => {
    const r = await client(app.base).login({ $ne: "" }, { $ne: "" });
    assert.equal(r.status, 401);
    assert.equal(codeOf(r), "invalid_credentials");
  });
  it("sets an HttpOnly SameSite cookie and gives one generic login error", async () => {
    const res = await fetch(app.base + "/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "WUfix" },
      body: JSON.stringify({ email: "admin@gmail.com", password: PASSWORDS.admin }),
    });
    const cookie = res.headers.getSetCookie().join(";");
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    const c = client(app.base);
    const wrong = await c.login("admin@gmail.com", "Wrong@Pass123");
    const unknown = await c.login("nobody@gmail.com", "Wrong@Pass123");
    assert.deepEqual(wrong.body, unknown.body);
    assert.equal(wrong.status, 401);
    const me = await admin.get("/api/auth/me");
    assert.equal(me.body.user.email, "admin@gmail.com");
    assert.equal(JSON.stringify(me.body).includes("password"), false);
  });
});

describe("registration and approval", () => {
  const registration = (over = {}) => ({
    role: "Student", first_name: "Dawit", middle_name: "Girma", last_name: "Kassa", email: "dawit@gmail.com",
    password: "Dawit@2026#", student_id: "wu1021014", department: "Information Technology", year_of_study: "2", ...over,
  });
  it("validates registration input on the server", async () => {
    const c = client(app.base);
    const bad = [
      [{ email: "dawit@yahoo.com" }, 422], [{ password: "weak" }, 422], [{ student_id: "WU123" }, 422],
      [{ role: "Administrator" }, 422], [{ first_name: "D4wit" }, 422], [{ year_of_study: "9" }, 422], [{ department: "" }, 422],
    ];
    for (const [over, status] of bad) assert.equal((await c.post("/api/users/register", { json: registration(over) })).status, status, JSON.stringify(over));
    assert.equal(await User.countDocuments({ email: "dawit@gmail.com" }), 0);
  });
  it("registers as Pending, notifies administrators, blocks sign-in until approved", async () => {
    const c = client(app.base);
    const r = await c.post("/api/users/register", { json: registration() });
    assert.equal(r.status, 201);
    assert.equal(r.body.account_status, "Pending");
    assert.equal(r.body.student_id, "WU1021014");
    assert.equal(JSON.stringify(r.body).includes("hash"), false);
    assert.equal(await Notification.countDocuments({ type: "registration_pending" }), 1);
    const login = await c.login("dawit@gmail.com", "Dawit@2026#");
    assert.equal(codeOf(login), "account_pending");
    assert.equal(codeOf(await c.post("/api/users/register", { json: registration() })), "email_taken");
    assert.equal(codeOf(await c.post("/api/users/register", { json: registration({ email: "other@gmail.com" }) })), "student_id_taken");
  });
  it("only administrators list and review registrations; review happens once", async () => {
    assert.equal((await student.get("/api/users")).status, 403);
    assert.equal((await tech.get("/api/users?status=Pending")).status, 403);
    assert.equal((await admin.get("/api/users?status=Pending&count=1")).body.count, 1);
    assert.equal((await admin.get("/api/users?status=Bogus")).status, 422);
    assert.equal((await admin.get("/api/users?role=Bogus")).status, 422);
    const [pending] = (await admin.get("/api/users?status=Pending")).body;
    assert.equal((await admin.put(`/api/users/${pending.user_id}/review`, { json: { decision: "reject", reason: "  " } })).status, 422);
    const ok = await admin.put(`/api/users/${pending.user_id}/review`, { json: { decision: "approve" } });
    assert.equal(ok.body.account_status, "Approved");
    assert.equal(codeOf(await admin.put(`/api/users/${pending.user_id}/review`, { json: { decision: "approve" } })), "already_reviewed");
    assert.equal((await admin.get("/api/users?status=Pending&count=1")).body.count, 0);
    assert.equal((await client(app.base).login("dawit@gmail.com", "Dawit@2026#")).status, 200);
  });
  it("shows the rejection reason at sign-in", async () => {
    const c = client(app.base);
    const reg = await c.post("/api/users/register", { json: registration({ email: "rej@gmail.com", student_id: "WU1111111" }) });
    await admin.put(`/api/users/${reg.body.user_id}/review`, { json: { decision: "reject", reason: "ID not in directory" } });
    const r = await c.login("rej@gmail.com", "Dawit@2026#");
    assert.equal(codeOf(r), "account_rejected");
    assert.match(r.body.error.message, /ID not in directory/);
  });
  it("no longer accepts Staff registrations (students only for now)", async () => {
    const r = await client(app.base).post("/api/users/register", { json: { role: "Staff", first_name: "Hanna", middle_name: "T", last_name: "Bekele", email: "hanna@gmail.com", password: "Staff@2026#x", student_id: "WU9999999" } });
    assert.equal(r.status, 422);
  });
});

describe("technician management", () => {
  it("creates technicians (admin only), lists basics, resets password, suspends and ends sessions", async () => {
    assert.equal((await student.post("/api/users/technicians", { json: {} })).status, 403);
    assert.equal((await admin.post("/api/users/technicians", { json: { full_name: "Bad Mail", email: "x@yahoo.com", password: "Tech@2026#a" } })).status, 422);
    const made = await admin.post("/api/users/technicians", { json: { full_name: "Lensa Tolera Two", email: "lensa2@gmail.com", password: "Tech@2026#a" } });
    assert.equal(made.status, 201);
    assert.equal(made.body.role, "Technician");
    assert.equal(codeOf(await admin.post("/api/users/technicians", { json: { full_name: "Dup Dup", email: "lensa2@gmail.com", password: "Tech@2026#a" } })), "email_taken");

    const basic = await admin.get("/api/users?role=Technician&status=Approved&fields=basic");
    assert.deepEqual(Object.keys(basic.body[0]).sort(), ["email", "full_name", "user_id"]);

    const t2 = client(app.base);
    await t2.login("lensa2@gmail.com", "Tech@2026#a");
    assert.equal((await t2.get("/api/auth/me")).status, 200);
    const pw = await admin.put(`/api/users/${made.body.user_id}/password`, { json: { password: "New@Pass2026" } });
    assert.equal(pw.status, 200);
    assert.equal((await t2.get("/api/auth/me")).status, 401, "password reset ends the old sessions");
    assert.equal((await client(app.base).login("lensa2@gmail.com", "New@Pass2026")).status, 200);

    const t3 = client(app.base);
    await t3.login("lensa2@gmail.com", "New@Pass2026");
    assert.equal((await admin.put(`/api/users/${made.body.user_id}/status`, { json: { account_status: "Suspended" } })).body.account_status, "Suspended");
    assert.equal((await t3.get("/api/requests")).status, 401, "suspension takes effect immediately");
    assert.equal(codeOf(await client(app.base).login("lensa2@gmail.com", "New@Pass2026")), "account_suspended");
    await admin.put(`/api/users/${made.body.user_id}/status`, { json: { account_status: "Approved" } });
    assert.equal((await client(app.base).login("lensa2@gmail.com", "New@Pass2026")).status, 200);
  });
  it("never lets administrators be suspended or administrator/management passwords be reset this way", async () => {
    const adminRow = await User.findOne({ email: "admin@gmail.com" });
    assert.equal((await admin.put(`/api/users/${adminRow.user_id}/status`, { json: { account_status: "Suspended" } })).status, 403);
    assert.equal((await admin.put(`/api/users/${adminRow.user_id}/password`, { json: { password: "New@Pass2026" } })).status, 404);
    const mgmtRow = await User.findOne({ email: "mgmt@gmail.com" });
    assert.equal((await admin.put(`/api/users/${mgmtRow.user_id}/password`, { json: { password: "New@Pass2026" } })).status, 404, "management accounts are not reset here");
  });

});

describe("maintenance request life cycle", () => {
  let requestId, techId, tech2Id;
  const newRequest = (over = {}, files = [{ field: "images", buffer: png(), name: "leak.png", type: "image/png" }]) =>
    student.post("/api/requests", { form: fileForm({ category: "Plumbing", location: "Block A · Room 204", priority: "High", description: "Water leaking from the ceiling.", latitude: "9.0850", longitude: "36.5530", ...over }, files) });

  it("validates a new request and its photos", async () => {
    assert.equal((await newRequest({ description: "" })).status, 422);
    assert.equal((await newRequest({ priority: "Whenever" })).status, 422);
    assert.equal((await newRequest({ latitude: "200", longitude: "10" })).status, 422);
    assert.equal(codeOf(await newRequest({}, [{ field: "images", buffer: svg(), name: "x.png", type: "image/png" }])), "bad_file");
    assert.equal(codeOf(await newRequest({}, [{ field: "images", buffer: Buffer.from("not an image at all"), name: "x.jpg", type: "image/jpeg" }])), "bad_file");
    const six = Array.from({ length: 6 }, (_, i) => ({ field: "images", buffer: png(), name: `p${i}.png`, type: "image/png" }));
    assert.equal(codeOf(await newRequest({}, six)), "bad_file");
    const big = [{ field: "images", buffer: Buffer.concat([png(), Buffer.alloc(5 * 1024 * 1024)]), name: "big.png", type: "image/png" }];
    assert.equal(codeOf(await newRequest({}, big)), "bad_file");
    assert.equal(await Request.countDocuments(), 0, "a refused request leaves nothing behind");
    assert.equal(await StoredFile.countDocuments(), 0, "and no stray pictures");
    assert.equal((await tech.post("/api/requests", { form: fileForm({ category: "x", location: "y", priority: "Low", description: "z" }) })).status, 403);
  });

  it("submits a request with photos and notifies every administrator", async () => {
    await makeUser("Administrator", "admin2@gmail.com", "Admin@2026#b", { full_name: "Second Admin" });
    const r = await newRequest({}, [
      { field: "images", buffer: png(), name: "leak.png", type: "image/png" },
      { field: "images", buffer: jpeg(), name: "wall.jpg", type: "image/jpeg" },
    ]);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.request_reference, /^WUF-\d{4}-0001$/);
    assert.equal(r.body.image_count, 2);
    assert.equal(r.body.status, "Submitted");
    requestId = r.body.request_id;
    assert.equal(await Notification.countDocuments({ type: "request_submitted", request_id: requestId }), 2);
    const second = await newRequest({ description: "Second" }, []);
    assert.match(second.body.request_reference, /-0002$/);
  });

  it("applies visibility rules to lists, details and photos", async () => {
    const mine = await student.get("/api/requests");
    assert.equal(mine.body.length, 2);
    assert.equal(mine.body[0].images, undefined, "lists carry a count, not photos");
    assert.equal((await staff.get("/api/requests")).body.length, 0);
    assert.equal((await staff.get(`/api/requests/${requestId}`)).status, 404, "another reporter cannot open it");
    assert.equal((await tech.get(`/api/requests/${requestId}`)).status, 404, "an unassigned technician cannot open it");
    const detail = await student.get(`/api/requests/${requestId}`);
    assert.equal(detail.body.images.length, 2);
    assert.equal(detail.body.feedback_submitted, false);
    assert.equal(detail.body.history[0].status, "Submitted");
    const photo = await student.get(detail.body.images[0].url);
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get("content-type"), "image/png");
    assert.match(photo.headers.get("content-security-policy"), /sandbox/);
    assert.equal((await staff.get(detail.body.images[0].url)).status, 404);
    assert.equal((await client(app.base).get(detail.body.images[0].url)).status, 401);
    const mg = await mgmt.get(`/api/requests/${requestId}`);
    assert.equal(mg.status, 200);
    assert.equal(mg.body.images, undefined, "management never receives photos");
    assert.equal((await mgmt.get(detail.body.images[0].url)).status, 404);
    assert.equal((await officer.get(detail.body.images[0].url)).status, 200);
    assert.equal((await student.get(`/api/requests/${requestId}/files/..%2F..%2Fpackage.json`)).status, 404);
    assert.equal((await student.get("/api/requests/abc")).status, 404);
  });

  it("assigns, re-assigns and changes priority with the right notifications", async () => {
    techId = (await User.findOne({ email: "tech@gmail.com" })).user_id;
    tech2Id = (await User.findOne({ email: "tech2@gmail.com" })).user_id;
    assert.equal((await student.put(`/api/requests/${requestId}/assign`, { json: { technician_id: techId, priority: "High" } })).status, 403);
    assert.equal((await officer.put(`/api/requests/${requestId}/assign`, { json: { technician_id: 999, priority: "High" } })).status, 422);
    assert.equal((await officer.put(`/api/requests/${requestId}/assign`, { json: { technician_id: techId, priority: "Nope" } })).status, 422);
    const a = await officer.put(`/api/requests/${requestId}/assign`, { json: { technician_id: techId, priority: "Urgent" } });
    assert.equal(a.body.status, "Assigned");
    assert.equal(a.body.technician, "Samuel Gemechu");
    assert.equal(codeOf(await officer.put(`/api/requests/${requestId}/assign`, { json: { technician_id: techId, priority: "Urgent" } })), "unchanged");
    await officer.put(`/api/requests/${requestId}/assign`, { json: { technician_id: techId, priority: "Low" } });
    assert.equal(await Notification.countDocuments({ recipient_id: techId, type: "request_updated" }), 1);
    await officer.put(`/api/requests/${requestId}/assign`, { json: { technician_id: tech2Id, priority: "Low" } });
    assert.equal(await Notification.countDocuments({ recipient_id: techId, type: "request_unassigned" }), 1);
    assert.equal(await Notification.countDocuments({ recipient_id: tech2Id, type: "request_assigned" }), 1);
    await officer.put(`/api/requests/${requestId}/assign`, { json: { technician_id: techId, priority: "Low" } });
    const student_notes = (await student.get("/api/notifications")).body.filter((n) => n.type === "status_changed");
    assert.ok(student_notes.length >= 2);
    assert.ok(student_notes[0].message.includes("Samuel Gemechu"));
  });

  it("lets only the assigned technician report progress; resolving needs notes and a photo", async () => {
    const t2 = client(app.base);
    await t2.login("tech2@gmail.com", PASSWORDS.tech);
    assert.equal((await t2.post(`/api/requests/${requestId}/resolution`, { form: fileForm({ status: "In Progress" }) })).status, 404);
    assert.equal((await tech.post(`/api/requests/${requestId}/resolution`, { form: fileForm({ status: "Closed" }) })).status, 422);
    assert.equal((await tech.post(`/api/requests/${requestId}/resolution`, { form: fileForm({ status: "Resolved", resolution_notes: "Fixed" }) })).status, 422);
    assert.equal((await tech.post(`/api/requests/${requestId}/resolution`, { form: fileForm({ status: "Resolved", resolution_notes: "" }, [{ field: "resolution_proof", buffer: png(), name: "p.png", type: "image/png" }]) })).status, 422);
    const start = await tech.post(`/api/requests/${requestId}/resolution`, { form: fileForm({ status: "In Progress", resolution_notes: "" }) });
    assert.equal(start.body.status, "In Progress");
    assert.equal(await Notification.countDocuments({ type: "status_changed", message: /Work has started/ }), 1);
    const done = await tech.post(`/api/requests/${requestId}/resolution`, {
      form: fileForm({ status: "Resolved", resolution_notes: "Replaced the pipe." }, [{ field: "resolution_proof", buffer: jpeg(), name: "after.jpg", type: "image/jpeg" }]),
    });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.status, "Resolved");
    assert.equal(done.body.has_proof, true);
    assert.equal((await tech.get(`/api/requests/${requestId}`)).body.resolution_proof.name, "after.jpg");
    assert.equal(await Notification.countDocuments({ type: "request_resolved", request_id: requestId }), 3, "reporter + 2 administrators");
    assert.equal(codeOf(await tech.post(`/api/requests/${requestId}/resolution`, { form: fileForm({ status: "In Progress" }) })), "bad_state");
    assert.equal(codeOf(await officer.put(`/api/requests/${requestId}/assign`, { json: { technician_id: tech2Id, priority: "Low" } })), "bad_state");
    const proofUrl = (await student.get(`/api/requests/${requestId}`)).body.resolution_proof.url;
    assert.equal((await student.get(proofUrl)).headers.get("content-type"), "image/jpeg");
  });

  it("collects feedback once, only from the reporter, after the work is resolved", async () => {
    assert.equal((await staff.post("/api/feedback", { json: { request_id: requestId, rating: 5 } })).status, 404);
    assert.equal((await student.post("/api/feedback", { json: { request_id: requestId, rating: 9 } })).status, 422);
    assert.equal((await student.post("/api/feedback", { json: { request_id: requestId, rating: 5, comment: "Thanks" } })).status, 201);
    assert.equal(codeOf(await student.post("/api/feedback", { json: { request_id: requestId, rating: 4 } })), "duplicate");
    assert.equal((await student.get(`/api/requests/${requestId}`)).body.feedback_submitted, true);
    const open = (await student.get("/api/requests")).body.find((r) => r.request_id !== requestId);
    assert.equal(codeOf(await student.post("/api/feedback", { json: { request_id: open.request_id, rating: 5 } })), "bad_state");
  });

  it("closes a request (admin only) and notifies the reporter", async () => {
    assert.equal((await tech.put(`/api/requests/${requestId}/close`)).status, 403);
    const before = (await officer.get(`/api/requests/${requestId}`)).body;
    const photoUrls = [...before.images.map((i) => i.url), before.resolution_proof.url];
    assert.equal((await officer.get(photoUrls[0])).status, 200, "the pictures exist until the request is closed");
    const closed = await officer.put(`/api/requests/${requestId}/close`);
    assert.equal(closed.body.status, "Closed");
    assert.equal(codeOf(await officer.put(`/api/requests/${requestId}/close`)), "bad_state");
    assert.equal(await Notification.countDocuments({ type: "request_closed", request_id: requestId }), 1);
    const history = (await officer.get(`/api/requests/${requestId}`)).body.history.map((h) => h.status);
    assert.deepEqual(history, ["Submitted", "Assigned", "Assigned", "Assigned", "Assigned", "In Progress", "Resolved", "Closed"].slice(0, history.length));
    assert.equal(history.at(-1), "Closed");
  });

  it("deletes the pictures once the request is closed AND the reporter has sent feedback", async () => {
    const detail = (await officer.get(`/api/requests/${requestId}`)).body;
    assert.deepEqual(detail.images, [], "reporter photos are gone");
    assert.equal(detail.resolution_proof, undefined, "the completion photo is gone");
    assert.equal(detail.photos_removed, true);
    assert.equal(detail.history.at(-1).status, "Closed", "the request itself and its history are kept");
    assert.equal(await Feedback.countDocuments({ request_id: requestId }), 1, "the feedback is kept");
  });
});

describe("notifications, drafts, directory, reference, profile photo", () => {
  it("keeps notifications private to their owner", async () => {
    const mine = (await student.get("/api/notifications")).body;
    assert.ok(mine.length > 0 && mine.every((n) => n.recipient_id === mine[0].recipient_id));
    const unread = mine.find((n) => !n.is_read);
    assert.equal((await tech.put(`/api/notifications/${unread.notification_id}`)).status, 404, "someone else's notification");
    assert.equal((await student.put(`/api/notifications/${unread.notification_id}`)).body.is_read, true);
    await student.put("/api/notifications/read-all");
    assert.equal((await student.get("/api/notifications")).body.every((n) => n.is_read), true);
    assert.ok((await admin.get("/api/notifications")).body.some((n) => !n.is_read), "read-all only touched the caller");
  });
  it("keeps one draft per reporter with only known fields", async () => {
    assert.equal((await student.get("/api/drafts")).body, null);
    assert.equal((await tech.get("/api/drafts")).status, 403);
    const saved = await student.put("/api/drafts", { json: { category: "Electrical", location: "Block B", description: "Half written", image_count: 3, evil: "x", $set: { a: 1 } } });
    assert.equal(saved.body.category, "Electrical");
    assert.equal(saved.body.evil, undefined);
    await student.put("/api/drafts", { json: { category: "Cleaning", description: "Replaced" } });
    const got = (await student.get("/api/drafts")).body;
    assert.equal(got.category, "Cleaning");
    assert.equal(got.location, "");
    assert.equal((await student.del("/api/drafts")).status, 204);
    assert.equal((await student.get("/api/drafts")).body, null);
  });
  it("imports the student directory (admin only, validated, idempotent)", async () => {
    const rows = [{ ID: "wu1000001", "First Name": "Abel", "Middle Name": "G", "Last Name": "T", Department: "IT", Year: "2" }];
    assert.equal((await student.post("/api/directory", { json: { rows } })).status, 403);
    assert.equal((await admin.post("/api/directory", { json: { rows: [{ ...rows[0], ID: "WU12" }] } })).status, 422);
    assert.equal((await admin.post("/api/directory", { json: { rows: [{ ...rows[0], Year: "9" }] } })).status, 422);
    assert.equal((await admin.post("/api/directory", { json: { rows: [] } })).status, 422);
    assert.equal((await admin.post("/api/directory", { json: { rows } })).body.imported, 1);
    assert.equal((await admin.post("/api/directory", { json: { rows } })).body.imported, 1);
    const { DirectoryEntry } = await import("../server/models/index.js");
    assert.equal(await DirectoryEntry.countDocuments(), 1);
  });
  it("serves reference lists", async () => {
    const ref = (await student.get("/api/reference")).body;
    assert.ok(ref.departments.length && ref.categories.includes("Plumbing") && ref.locations.length);
  });
  it("stores profile photos privately and replaces the old file", async () => {
    const upload = (buffer, type = "image/png") => student.post("/api/users/photo", { form: fileForm({}, [{ field: "photo", buffer, name: "me.png", type }]) });
    assert.equal(codeOf(await upload(svg(), "image/svg+xml")), "bad_file");
    const first = await upload(png());
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.match(first.body.profile_picture, /^\/api\/users\/\d+\/photo\?v=\d+$/);
    const before = await StoredFile.countDocuments();
    const second = await upload(jpeg(), "image/jpeg");
    assert.equal(second.status, 200, JSON.stringify(second.body));
    assert.equal(await StoredFile.countDocuments(), before, "the old picture was deleted");
    assert.equal((await student.get(second.body.profile_picture)).headers.get("content-type"), "image/jpeg");
    assert.equal((await staff.get(second.body.profile_picture)).status, 404);
    assert.equal((await admin.get(second.body.profile_picture)).status, 200);
  });
});

describe("sign-out and throttling", () => {
  it("signs out and invalidates the session", async () => {
    const c = client(app.base);
    await c.login("staff@gmail.com", PASSWORDS.staff);
    assert.equal((await c.post("/api/auth/logout")).status, 204);
    assert.equal((await c.get("/api/auth/me")).status, 401);
  });
  it("throttles repeated wrong passwords for one account", async () => {
    const c = client(app.base);
    let last;
    for (let i = 0; i < 12; i++) last = await c.login("staff@gmail.com", "Wrong@Pass123");
    assert.equal(last.status, 429);
    assert.equal(codeOf(last), "rate_limited");
  });
});

describe("password given by the administrator must be changed first", () => {
  const TEMP = "Temp@2026#x", CHOSEN = "Mine@2026#y";
  let person, id;

  it("flags accounts created by the administrator and blocks everything except changing the password", async () => {
    const made = await admin.post("/api/users/technicians", { json: { full_name: "Forced Change", email: "forced@gmail.com", password: TEMP } });
    assert.equal(made.status, 201);
    id = made.body.user_id;
    assert.equal(made.body.must_change_password, true);

    person = client(app.base);
    const login = await person.login("forced@gmail.com", TEMP);
    assert.equal(login.status, 200);
    assert.equal(login.body.user.must_change_password, true);
    assert.equal(codeOf(await person.get("/api/requests")), "password_change_required");
    assert.equal(codeOf(await person.get("/api/notifications")), "password_change_required");
    assert.equal((await person.get("/api/auth/me")).status, 200, "the browser can still learn who is signed in");
  });

  it("checks the current password, the policy and that the new password is different", async () => {
    assert.equal(codeOf(await person.post("/api/auth/change-password", { json: { current_password: "Wrong@Pass123", new_password: CHOSEN } })), "wrong_password");
    assert.equal((await person.post("/api/auth/change-password", { json: { current_password: TEMP, new_password: "weak" } })).status, 422);
    assert.equal(codeOf(await person.post("/api/auth/change-password", { json: { current_password: TEMP, new_password: TEMP } })), "same_password");
    assert.equal(codeOf(await person.get("/api/requests")), "password_change_required", "still locked");
  });

  it("unlocks the account after a successful change and the temporary password stops working", async () => {
    const done = await person.post("/api/auth/change-password", { json: { current_password: TEMP, new_password: CHOSEN } });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.user.must_change_password, false);
    assert.equal((await person.get("/api/requests")).status, 200, "the same sign-in continues");
    assert.equal((await client(app.base).login("forced@gmail.com", TEMP)).status, 401);
    const again = await client(app.base).login("forced@gmail.com", CHOSEN);
    assert.equal(again.status, 200);
    assert.equal(again.body.user.must_change_password, false);
  });

  it("asks again after the administrator resets the password, but not for self-registered people", async () => {
    assert.equal((await admin.put(`/api/users/${id}/password`, { json: { password: TEMP } })).body.must_change_password, true);
    const c = client(app.base);
    assert.equal((await c.login("forced@gmail.com", TEMP)).body.user.must_change_password, true);
    assert.equal((await student.get("/api/auth/me")).body.user.must_change_password, false);
    assert.equal((await student.post("/api/auth/change-password", { json: { current_password: PASSWORDS.student, new_password: "Other@2026#z" } })).status, 200, "anybody may change their own password");
    assert.equal((await client(app.base).post("/api/auth/change-password", { json: { current_password: "a", new_password: "b" } })).status, 401);
  });
});
