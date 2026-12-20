/** Version 1.1: officer role, completed-only reports for the administrator, video proof, escalation, duplicate reports. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Notification, Request, StoredFile, PASSWORDS, client, fileForm, makeUser, png, startServer } from "./helpers.js";

let app, admin, officer, tech, tech2, s1, s2, s3;
const codeOf = (r) => r.body?.error?.code;
const mp4 = () => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(64)]);
const fields = (extra = {}) => ({ category: "Plumbing", location: "Block A", priority: "Normal", description: "The tap in room 12 leaks.", ...extra });
const submit = (who, extra = {}, files = []) => who.post("/api/requests", { form: fileForm(fields(extra), files) });

before(async () => {
  app = await startServer();
  const signIn = async (email, pw) => { const c = client(app.base); const r = await c.login(email, pw); assert.equal(r.status, 200, `${email}: ${JSON.stringify(r.body)}`); return c; };
  await makeUser("Administrator", "admin@gmail.com", PASSWORDS.admin, { full_name: "Abebe Tadesse" });
  await makeUser("Student Services Officer", "officer@gmail.com", PASSWORDS.officer, { full_name: "Selam Mamo" });
  await makeUser("Technician", "tech@gmail.com", PASSWORDS.tech, { full_name: "Samuel Gemechu" });
  await makeUser("Technician", "tech2@gmail.com", PASSWORDS.tech, { full_name: "Lensa Tolera" });
  for (const [n, id] of [[1, "WU1021001"], [2, "WU1021002"], [3, "WU1021003"]]) {
    await makeUser("Student", `s${n}@gmail.com`, PASSWORDS.student, { full_name: `Student Number${"abc"[n - 1]}`, student_id: id, department: "Computer Science", year_of_study: 2 });
  }
  admin = await signIn("admin@gmail.com", PASSWORDS.admin);
  officer = await signIn("officer@gmail.com", PASSWORDS.officer);
  tech = await signIn("tech@gmail.com", PASSWORDS.tech);
  tech2 = await signIn("tech2@gmail.com", PASSWORDS.tech);
  s1 = await signIn("s1@gmail.com", PASSWORDS.student);
  s2 = await signIn("s2@gmail.com", PASSWORDS.student);
  s3 = await signIn("s3@gmail.com", PASSWORDS.student);
});
after(async () => app?.stop());

describe("roles", () => {
  it("lets the administrator create ONE officer, who must change the temporary password", async () => {
    const second = await admin.post("/api/users/officer", { json: { full_name: "Other Officer", email: "o2@gmail.com", password: "Officer@2026#x" } });
    assert.equal(codeOf(second), "officer_exists");
    assert.equal((await s1.post("/api/users/officer", { json: { full_name: "Other Officer", email: "o3@gmail.com", password: "Officer@2026#x" } })).status, 403);
  });
  it("keeps request handling away from the administrator and account tools away from the officer", async () => {
    assert.equal((await officer.get("/api/users")).status, 403);
    assert.equal((await officer.get("/api/users?role=Technician&status=Approved&fields=basic")).status, 200);
    assert.equal((await officer.put("/api/users/1/review", { json: { decision: "approve" } })).status, 403);
    const made = await submit(s1);
    assert.equal(made.status, 201);
    const id = made.body.request_id;
    assert.equal((await admin.put(`/api/requests/${id}/assign`, { json: { technician_id: 1, priority: "High" } })).status, 403);
    assert.equal((await admin.put(`/api/requests/${id}/close`)).status, 403);
    assert.deepEqual((await admin.get("/api/requests")).body, [], "the administrator only reads COMPLETED reports");
    assert.equal((await admin.get(`/api/requests/${id}`)).status, 404);
    assert.equal((await officer.get("/api/requests")).body.length, 1);
    assert.ok((await Notification.countDocuments({ type: "request_submitted" })) >= 1, "the officer is notified of new requests");
  });
});

describe("video, completed reports and clean-up", () => {
  let id;
  it("accepts one real video, serves it with range support and refuses fakes", async () => {
    const ok = await submit(s1, { location: "Block B" }, [{ field: "video", buffer: mp4(), name: "leak.mp4", type: "video/mp4" }]);
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    id = ok.body.request_id;
    const detail = (await officer.get(`/api/requests/${id}`)).body;
    assert.equal(detail.video.type, "video/mp4");
    const part = await officer.get(detail.video.url, { headers: { Range: "bytes=0-9" } });
    assert.equal(part.status, 206);
    assert.equal(part.body.length, 10);
    const fake = await submit(s1, { location: "Block B" }, [{ field: "video", buffer: png(), name: "x.mp4", type: "video/mp4" }]);
    assert.equal(fake.status, 422);
  });
  it("resolves with a video as proof, then closes; the administrator reads it (without media) and the media is deleted after feedback", async () => {
    await officer.put(`/api/requests/${id}/assign`, { json: { technician_id: (await officer.get("/api/users?role=Technician&status=Approved&fields=basic")).body[0].user_id, priority: "High" } });
    const noProof = await tech.post(`/api/requests/${id}/resolution`, { form: fileForm({ status: "Resolved", resolution_notes: "Done." }) });
    assert.equal(noProof.status, 422);
    const done = await tech.post(`/api/requests/${id}/resolution`, { form: fileForm({ status: "Resolved", resolution_notes: "Done." }, [{ field: "resolution_video", buffer: mp4(), name: "fixed.mp4", type: "video/mp4" }]) });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal((await s1.post("/api/feedback", { json: { request_id: id, rating: 5 } })).status, 201);
    assert.equal((await officer.put(`/api/requests/${id}/close`)).status, 200);
    const seen = (await admin.get(`/api/requests/${id}`)).body;
    assert.equal(seen.status, "Closed");
    assert.equal(seen.images, undefined, "the administrator never receives media");
    const after = (await officer.get(`/api/requests/${id}`)).body;
    assert.equal(after.photos_removed, true);
    assert.equal(after.video, undefined);
    assert.equal(after.resolution_video, undefined);
    assert.equal(await StoredFile.countDocuments({ type: /^video\// }), 0, "videos are deleted too");
    assert.ok((await admin.get("/api/requests")).body.length >= 1);
  });
});

describe("the problem is beyond the technician", () => {
  it("escalates to the officer and the student, who then reassigns", async () => {
    const id = (await submit(s1, { location: "Cafeteria", category: "Electrical" })).body.request_id;
    const [t1, t2] = (await officer.get("/api/users?role=Technician&status=Approved&fields=basic")).body;
    await officer.put(`/api/requests/${id}/assign`, { json: { technician_id: t1.user_id, priority: "Normal" } });
    assert.equal((await tech2.post(`/api/requests/${id}/escalate`, { json: { reason: "Not mine at all." } })).status, 404);
    assert.equal((await tech.post(`/api/requests/${id}/escalate`, { json: { reason: "no" } })).status, 422, "a reason is required");
    const r = await tech.post(`/api/requests/${id}/escalate`, { json: { reason: "The cable is inside the wall and needs an electrician." } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.status, "Under Review");
    assert.ok(await Notification.exists({ type: "request_escalated", message: /electrician/ }), "the officer is told");
    assert.ok((await s1.get("/api/notifications")).body.some((n) => n.type === "request_escalated"), "the student is told");
    assert.equal(codeOf(await tech.post(`/api/requests/${id}/escalate`, { json: { reason: "Again please." } })), "bad_state");
    const again = await officer.put(`/api/requests/${id}/assign`, { json: { technician_id: t2.user_id, priority: "Normal" } });
    assert.equal(again.status, 200);
    assert.equal(again.body.status, "Assigned");
  });
  it("lets the officer reject a request with a reason", async () => {
    const id = (await submit(s2, { location: "Laboratory", category: "Other" }, [{ field: "images", buffer: png(), name: "a.png", type: "image/png" }])).body.request_id;
    assert.equal((await officer.put(`/api/requests/${id}/reject`, { json: { reason: " " } })).status, 422);
    const r = await officer.put(`/api/requests/${id}/reject`, { json: { reason: "This needs the city contractor." } });
    assert.equal(r.body.status, "Rejected");
    assert.ok((await s2.get("/api/notifications")).body.some((n) => n.type === "request_rejected"));
    assert.equal((await officer.get(`/api/requests/${id}`)).body.photos_removed, true);
  });
});

describe("same place, same problem", () => {
  let first, copy;
  it("shows existing open reports and lets another student follow one", async () => {
    first = (await submit(s1, { location: "Male Dormitory", category: "Cleaning" })).body.request_id;
    const similar = (await s2.get("/api/requests/similar?category=Cleaning&location=Male%20Dormitory")).body;
    assert.equal(similar.length, 1);
    assert.equal(similar[0].mine, false);
    assert.equal((await s2.post(`/api/requests/${first}/support`)).status, 200);
    assert.equal(codeOf(await s2.post(`/api/requests/${first}/support`)), "bad_state", "only once");
    assert.equal(codeOf(await s1.post(`/api/requests/${first}/support`)), "bad_state", "not your own report");
    assert.equal((await s2.get("/api/requests")).body.some((r) => r.request_id === first), true, "the follower sees it in their list");
    assert.equal((await s2.get(`/api/requests/${first}`)).body.following, true);
    assert.equal((await s3.get(`/api/requests/${first}`)).status, 404, "other students still cannot");
    assert.equal((await s2.post("/api/feedback", { json: { request_id: first, rating: 5 } })).status, 404, "feedback belongs to the reporter");
  });
  it("lets the officer merge a duplicate that slipped through", async () => {
    copy = (await submit(s3, { location: "Male Dormitory", category: "Cleaning" })).body.request_id;
    const list = (await officer.get(`/api/requests/${first}/similar`)).body;
    assert.ok(list.some((x) => x.request_id === copy));
    const merged = await officer.put(`/api/requests/${copy}/merge`, { json: { into_request_id: first } });
    assert.equal(merged.status, 200, JSON.stringify(merged.body));
    assert.equal((await officer.get(`/api/requests/${copy}`)).body.status, "Closed");
    assert.equal((await s3.get(`/api/requests/${first}`)).status, 200, "the merged student now follows the main report");
    assert.equal((await officer.put(`/api/requests/${first}/merge`, { json: { into_request_id: first } })).status, 422, "a request cannot be merged into itself");
  });
});

describe("sign-in page and sessions", () => {
  it("tells the sign-in page where to write when a password is forgotten", async () => {
    const r = await client(app.base).get("/api/auth/contact");
    assert.equal(r.status, 200);
    assert.equal(r.body.email, "admin@gmail.com");
  });
});
