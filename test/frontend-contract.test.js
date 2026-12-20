/**
 * Runs the REAL browser-side module (public/js/services/api.js) against the real server, so a mismatch between
 * what the pages call and what the server offers (URLs, field names, shapes, error codes) fails here.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PASSWORDS, makeUser, png, startServer } from "./helpers.js";

let app, api, ApiError;
let jar = "";
const realFetch = globalThis.fetch;

before(async () => {
  app = await startServer();
  // The browser would resolve "/api/…" against the page's address and keep cookies; do the same here.
  globalThis.fetch = async (url, init = {}) => {
    const headers = new Headers(init.headers);
    if (jar) headers.set("Cookie", jar);
    const res = await realFetch(new URL(url, app.base), { ...init, headers });
    for (const line of res.headers.getSetCookie()) {
      jar = /Max-Age=0|1970/i.test(line) ? "" : line.split(";")[0];
    }
    return res;
  };
  ({ api } = await import("../public/js/services/api.js"));
  ({ ApiError } = await import("../public/js/services/api-error.js"));
  await makeUser("Administrator", "admin@gmail.com", PASSWORDS.admin, { full_name: "Abebe Tadesse" });
  await makeUser("Student Services Officer", "officer@gmail.com", PASSWORDS.officer, { full_name: "Selam Mamo" });
  await makeUser("Management", "mgmt@gmail.com", PASSWORDS.mgmt, { full_name: "Hana Worku" });
});
after(async () => { globalThis.fetch = realFetch; await app?.stop(); });

const as = async (email, password) => { await api.logout(); return api.login(email, password); };
const picture = () => new File([png()], "photo.png", { type: "image/png" });

describe("the pages' API layer works against the Node server", () => {
  let studentId, techId, requestId;

  it("signs in, restores the session and signs out", async () => {
    assert.equal(await api.me(), null, "no cookie → null (not an exception)");
    await assert.rejects(api.login("admin@gmail.com", "Wrong@Pass123"), (e) => e instanceof ApiError && e.code === "invalid_credentials" && e.status === 401);
    const user = await api.login("admin@gmail.com", PASSWORDS.admin);
    assert.equal(user.role, "Administrator");
    assert.equal((await api.me()).user_id, user.user_id);
    await api.logout();
    assert.equal(await api.me(), null);
  });

  it("registration → review → technician creation use the field names the server expects", async () => {
    await api.registerUser({ role: "Student", first_name: "Mekdes", middle_name: "T", last_name: "Bekele", email: "mekdes@gmail.com", password: "Student@2026", student_id: "WU1021001", department: "Computer Science", year_of_study: "3" });
    await api.login("admin@gmail.com", PASSWORDS.admin);
    assert.equal((await api.countPendingRegistrations()).count, 1);
    const [pending] = await api.listUsers({ status: "Pending" });
    studentId = pending.user_id;
    assert.equal((await api.reviewRegistration(studentId, "approve")).account_status, "Approved");
    const tech = await api.createTechnician({ full_name: "Samuel Gemechu", email: "samuel@gmail.com", password: "Tech@2026#" });
    techId = tech.user_id;
    assert.deepEqual((await api.listTechnicians()).map((t) => t.full_name), ["Samuel Gemechu"]);
    assert.equal((await api.listUsers({ role: "Technician" })).length, 1);
    await api.resetPassword(techId, "Tech@2027#x");
    await api.setAccountStatus(techId, "Suspended");
    await assert.rejects(api.login("samuel@gmail.com", "Tech@2027#x"), (e) => e.code === "account_suspended");
    await api.setAccountStatus(techId, "Approved");
  });

  it("drafts and reference data", async () => {
    await as("mekdes@gmail.com", "Student@2026");
    assert.equal(await api.getDraft(), null);
    await api.saveDraft({ category: "Electrical", location: "Block A", priority: "High", description: "Draft", latitude: "", longitude: "", image_count: 1 });
    assert.equal((await api.getDraft()).category, "Electrical");
    assert.ok((await api.getReferenceData()).categories.length > 0);
  });

  it("submits a request with photos, then the whole workflow", async () => {
    const created = await api.submitRequest(
      { category: "Plumbing", location: "Block B", latitude: "", longitude: "", priority: "Urgent", description: "Leak" },
      [picture(), picture()],
    );
    requestId = created.request_id;
    assert.equal(created.image_count, 2);
    await api.deleteDraft();
    assert.equal(await api.getDraft(), null);
    const detail = await api.getRequest(requestId);
    assert.equal(detail.images.length, 2);
    assert.match(detail.images[0].url, /^\/api\/requests\/\d+\/files\//);
    assert.equal(await api.getRequest(99999), null, "unknown request → null, as the page expects");

    await as("officer@gmail.com", PASSWORDS.officer);
    assert.ok((await api.listNotifications()).some((n) => n.type === "request_submitted"));
    await api.assignRequest(requestId, { technician_id: techId, priority: "Urgent" });
    await api.logout();

    await api.login("samuel@gmail.com", "Tech@2027#x");
    assert.equal((await api.listRequests()).length, 1);
    await assert.rejects(api.updateRequestResolution(requestId, { status: "Resolved", resolution_notes: "ok" }, null), (e) => e.status === 422);
    await api.updateRequestResolution(requestId, { status: "In Progress", resolution_notes: "" }, null);
    await api.updateRequestResolution(requestId, { status: "Resolved", resolution_notes: "Pipe replaced." }, picture());

    await as("mekdes@gmail.com", "Student@2026");
    const notes = await api.listNotifications();
    assert.ok(notes.some((n) => n.type === "request_resolved"));
    await api.markNotificationRead(notes[0].notification_id);
    await api.markAllNotificationsRead();
    assert.ok((await api.listNotifications()).every((n) => n.is_read));
    await api.addFeedback({ request_id: requestId, rating: "5", comment: "Great" }); // the form sends strings
    assert.equal((await api.getRequest(requestId)).feedback_submitted, true);
    await assert.rejects(api.addFeedback({ request_id: requestId, rating: "5", comment: "" }), (e) => e.code === "duplicate");

    await as("officer@gmail.com", PASSWORDS.officer);
    assert.equal((await api.closeRequest(requestId)).status, "Closed");
  });

  it("profile photo, directory import and management read access", async () => {
    await as("mekdes@gmail.com", "Student@2026");
    const updated = await api.updateProfilePhoto(picture());
    assert.ok(updated.profile_picture.startsWith("/api/users/"));
    await as("admin@gmail.com", PASSWORDS.admin);
    const imported = await api.importDirectory([{ ID: "WU1000001", "First Name": "A", "Middle Name": "B", "Last Name": "C", Department: "IT", Year: "2", _issues: [], _line: 2 }]);
    assert.equal(imported.imported, 1);
    await as("mgmt@gmail.com", PASSWORDS.mgmt);
    assert.equal((await api.listRequests()).length, 1);
    await assert.rejects(api.listUsers(), (e) => e.status === 403);
  });

  it("adds, imports (CSV rows and Excel), resets and deletes students through the pages' API layer", async () => {
    await as("admin@gmail.com", PASSWORDS.admin);
    const added = await api.createStudent({ first_name: "Abel", middle_name: "Girma", last_name: "Tadesse", email: "abel.added@gmail.com", student_id: "WU5000001", department: "Law", year_of_study: "2", password: "Abel@Pass2026" });
    assert.equal(added.account_status, "Approved");

    const bytes = await (await import("node:fs/promises")).readFile(new URL("./fixtures/students.xlsx", import.meta.url));
    const parsed = await api.parseDirectoryFile(new File([bytes], "students.xlsx"));
    assert.deepEqual(parsed.missing, []);
    assert.equal(parsed.rows.length, 5);

    const summary = await api.importDirectory(parsed.rows.filter((r) => r.Year && r.ID && r["Last Name"]).map((r) => ({ ...r, ID: r.ID.toUpperCase() })));
    assert.equal(summary.created, 3, "the three Excel rows with a Gmail became accounts");
    assert.equal(summary.directory_only, 1);
    assert.equal(summary.credentials.length, 3);
    assert.ok(summary.credentials.every((c) => c.password.length >= 10));

    const [first] = summary.credentials;
    await api.logout();
    assert.equal((await api.login(first.email, first.password)).role, "Student", "an imported student signs in with the generated password");

    await as("admin@gmail.com", PASSWORDS.admin);
    const students = await api.listUsers({ role: "Student" });
    assert.equal(students.length, 5); // the student from the registration test + the one added + three imported
    await api.resetPassword(added.user_id, "Reset@Pass26");
    await api.deleteUser(added.user_id);
    assert.equal((await api.listUsers({ role: "Student" })).length, 4);
    await assert.rejects(api.deleteUser(added.user_id), (e) => e.status === 404);
  });

  it("turns network failures and expired sessions into ApiError", async () => {
    await api.logout();
    await assert.rejects(api.listRequests(), (e) => e.code === "unauthenticated" && e.status === 401);
    const saved = globalThis.fetch;
    globalThis.fetch = async () => { throw new TypeError("offline"); };
    await assert.rejects(api.listRequests(), (e) => e.code === "network");
    globalThis.fetch = saved;
  });
});
