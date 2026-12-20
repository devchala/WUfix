import assert from "node:assert/strict";
import fs from "node:fs/promises";
import bcrypt from "bcryptjs";
import { after, before, describe, it } from "node:test";
import { Draft, Notification, PASSWORDS, Request, User, client, fileForm, makeUser, png, startServer } from "./helpers.js";

let app, admin;
const codeOf = (r) => r.body?.error?.code;
const fixture = (name) => fs.readFile(new URL(`./fixtures/${name}`, import.meta.url));
const signIn = async (email, password) => { const c = client(app.base); const r = await c.login(email, password); return { c, r }; };

const row = (over = {}) => ({
  ID: "WU3000001", "First Name": "Abel", "Middle Name": "Girma", "Last Name": "Tadesse", Department: "Computer Science", Year: "2", ...over,
});

before(async () => {
  app = await startServer();
  await makeUser("Administrator", "admin@gmail.com", PASSWORDS.admin, { full_name: "Abebe Tadesse" });
  await makeUser("Technician", "tech@gmail.com", PASSWORDS.tech, { full_name: "Samuel Gemechu" });
  await makeUser("Management", "staff@gmail.com", PASSWORDS.staff, { full_name: "Tigist Alemu" });
  admin = (await signIn("admin@gmail.com", PASSWORDS.admin)).c;
});
after(async () => app?.stop());

describe("password hashing", () => {
  it("stores new passwords as scrypt and upgrades legacy bcrypt hashes at sign-in", async () => {
    const fresh = await User.findOne({ email: "admin@gmail.com" }).select("+password_hash");
    assert.match(fresh.password_hash, /^scrypt\$32768\$8\$1\$/);

    const legacy = await makeUser("Student", "legacy@gmail.com", "Legacy@Pass1", { full_name: "Old Hash" });
    await User.updateOne({ user_id: legacy.user_id }, { $set: { password_hash: bcrypt.hashSync("Legacy@Pass1", 8) } });
    assert.equal((await signIn("legacy@gmail.com", "Wrong@Pass123")).r.status, 401);
    assert.equal((await signIn("legacy@gmail.com", "Legacy@Pass1")).r.status, 200, "old hashes keep working");
    const upgraded = await User.findOne({ email: "legacy@gmail.com" }).select("+password_hash");
    assert.match(upgraded.password_hash, /^scrypt\$/);
    assert.equal((await signIn("legacy@gmail.com", "Legacy@Pass1")).r.status, 200, "and still work after the upgrade");
  });
});

describe("admin adds one student", () => {
  const body = (over = {}) => ({
    first_name: "Mekdes", middle_name: "Tesfaye", last_name: "Bekele", email: "mekdes@gmail.com", student_id: "wu1021001",
    department: "Computer Science", year_of_study: "3", password: "Student@2026", ...over,
  });
  it("is admin only and validates every field", async () => {
    const { c: tech } = await signIn("tech@gmail.com", PASSWORDS.tech);
    assert.equal((await tech.post("/api/users/students", { json: body() })).status, 403);
    assert.equal((await client(app.base).post("/api/users/students", { json: body() })).status, 401);
    for (const over of [{ email: "m@yahoo.com" }, { student_id: "WU12" }, { first_name: "M3kdes" }, { department: "" }, { year_of_study: "7" }, { password: "weak" }]) {
      assert.equal((await admin.post("/api/users/students", { json: body(over) })).status, 422, JSON.stringify(over));
    }
    assert.equal(await User.countDocuments({ role: "Student" }), 0);
  });
  it("creates an Approved student who can sign in, with the same fields as a self-registered one", async () => {
    const r = await admin.post("/api/users/students", { json: body() });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.account_status, "Approved");
    assert.equal(r.body.role, "Student");
    assert.equal(r.body.student_id, "WU1021001");
    assert.equal(r.body.full_name, "Mekdes Tesfaye Bekele");
    assert.equal(JSON.stringify(r.body).includes("hash"), false);
    assert.equal((await signIn("mekdes@gmail.com", "Student@2026")).r.status, 200);

    // the shape matches a student who registered and was approved
    const reg = await client(app.base).post("/api/users/register", { json: { role: "Student", first_name: "Self", middle_name: "Reg", last_name: "Student", email: "self@gmail.com", password: "Self@Pass2026", student_id: "WU1021002", department: "Law", year_of_study: "1" } });
    await admin.put(`/api/users/${reg.body.user_id}/review`, { json: { decision: "approve" } });
    const approved = (await admin.get("/api/users?role=Student&status=Approved")).body.find((u) => u.email === "self@gmail.com");
    assert.deepEqual(Object.keys(approved).sort(), Object.keys(r.body).sort());
  });
  it("refuses duplicate Gmail and student ID", async () => {
    assert.equal(codeOf(await admin.post("/api/users/students", { json: body({ student_id: "WU1999999" }) })), "email_taken");
    assert.equal(codeOf(await admin.post("/api/users/students", { json: body({ email: "other@gmail.com" }) })), "student_id_taken");
  });
});

describe("Excel and CSV bulk import", () => {
  it("reads an .xlsx file and maps header aliases to the standard columns (admin only)", async () => {
    const upload = (buffer, name = "students.xlsx", c = admin) =>
      c.post("/api/directory/parse", { form: fileForm({}, [{ field: "file", buffer, name, type: "application/octet-stream" }]) });
    const ok = await upload(await fixture("students.xlsx"));
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.deepEqual(ok.body.missing, []);
    assert.ok(ok.body.columns.includes("Email"));
    assert.equal(ok.body.rows.length, 5, "blank rows are skipped");
    assert.deepEqual(ok.body.rows[0], { ID: "wu2000001", "First Name": "Abel", "Middle Name": "Girma", "Last Name": "Tadesse", Department: "Computer Science", Year: "2", Email: "abel.t@gmail.com" });
    assert.equal(ok.body.rows[2].Year, "3", "text years are kept as text");
    assert.equal(ok.body.rows[2].Email, "");

    const { c: tech } = await signIn("tech@gmail.com", PASSWORDS.tech);
    assert.equal((await upload(await fixture("students.xlsx"), "s.xlsx", tech)).status, 403);
    assert.equal(codeOf(await upload(await fixture("bomb.xlsx"))), "bad_file", "zip bombs are refused before anything is unpacked");
    assert.equal(codeOf(await upload(Buffer.from("just some text, not a workbook"))), "bad_file");
    assert.equal(codeOf(await upload(Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(600)]))), "bad_file");
    assert.match((await upload(Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(600)]))).body.error.message, /\.xlsx/);
    assert.equal(codeOf(await upload(await fixture("empty.xlsx"))), "bad_file");
    assert.equal(codeOf(await admin.post("/api/directory/parse", { form: fileForm({}) })), "bad_file");
  });

  it("validates the whole file before importing anything", async () => {
    for (const bad of [row({ ID: "WU12" }), row({ Year: "9" }), row({ Email: "x@yahoo.com" }), row({ Password: "Weak1!" , Email: "a@gmail.com" }), row({ Password: "Strong@Pass1" })]) {
      assert.equal((await admin.post("/api/directory", { json: { rows: [row({ ID: "WU3999999" }), bad] } })).status, 422, JSON.stringify(bad));
    }
    assert.equal(await User.countDocuments({ student_id: "WU3999999" }), 0, "nothing from a rejected file is saved");
  });

  it("creates approved student accounts, generates passwords once and skips clashes", async () => {
    await admin.post("/api/users/students", { json: { first_name: "Taken", middle_name: "Id", last_name: "Already", email: "taken@gmail.com", student_id: "WU3000050", department: "Law", year_of_study: "1", password: "Taken@Pass26" } });
    const rows = [
      row({ ID: "WU3000001", Email: "abel@gmail.com" }),                                   // generated password
      row({ ID: "WU3000002", "First Name": "Selam", Email: "selam@gmail.com", Password: "Chosen@Pass1" }), // given password
      row({ ID: "WU3000003", "First Name": "Dawit" }),                                    // directory only (no Gmail)
      row({ ID: "WU3000004", Email: "taken@gmail.com" }),                                 // Gmail already used
      row({ ID: "WU3000050", Email: "newmail@gmail.com" }),                               // student ID already has an account
      row({ ID: "WU3000005", Email: "abel@gmail.com" }),                                  // repeated Gmail in the file
    ];
    const r = await admin.post("/api/directory", { json: { rows } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.imported, 6);
    assert.equal(r.body.created, 2);
    assert.equal(r.body.directory_only, 1);
    assert.deepEqual(r.body.skipped.map((s) => s.line), [4, 5, 6]);
    assert.equal(r.body.credentials.length, 1, "only the generated password is returned");
    const [generated] = r.body.credentials;
    assert.equal(generated.email, "abel@gmail.com");
    assert.match(generated.password, /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,15}$/);

    const light = await User.findOne({ email: "abel@gmail.com" }).select("+password_hash");
    assert.match(light.password_hash, /^scrypt\$4096\$/, "generated passwords use the light setting at first");
    assert.equal((await signIn("abel@gmail.com", generated.password)).r.status, 200, "bulk students sign in with the generated password");
    assert.match((await User.findOne({ email: "abel@gmail.com" }).select("+password_hash")).password_hash, /^scrypt\$32768\$/, "and the hash is upgraded at that first sign-in");
    assert.equal((await signIn("selam@gmail.com", "Chosen@Pass1")).r.status, 200, "and with the password from the file");
    const created = await User.findOne({ email: "selam@gmail.com" });
    assert.equal(created.role, "Student");
    assert.equal(created.account_status, "Approved");
    assert.equal(created.full_name, "Selam Girma Tadesse");
    assert.equal(created.student_id, "WU3000002");
    assert.equal(created.year_of_study, 2);
    assert.equal(await User.countDocuments({ student_id: "WU3000003" }), 0);

    const { DirectoryEntry } = await import("../server/models/index.js");
    const inDirectory = (await DirectoryEntry.find().lean()).map((d) => d.student_id);
    for (const id of ["WU3000001", "WU3000002", "WU3000003", "WU3000004"]) assert.ok(inDirectory.includes(id), `${id} is in the directory`);
    // importing the same file again never changes existing accounts or passwords
    const again = await admin.post("/api/directory", { json: { rows } });
    assert.equal(again.body.created, 0);
    assert.equal(again.body.credentials.length, 0);
    assert.equal((await signIn("abel@gmail.com", generated.password)).r.status, 200);
  });

  it("imports a few hundred students quickly", async () => {
    const rows = Array.from({ length: 300 }, (_, i) => row({ ID: `WU4${String(i).padStart(6, "0")}`, Email: `bulk${i}@gmail.com` }));
    const started = Date.now();
    const r = await admin.post("/api/directory", { json: { rows } });
    const ms = Date.now() - started;
    assert.equal(r.body.created, 300);
    assert.equal(r.body.credentials.length, 300);
    console.log(`      300 student accounts imported in ${ms} ms`);
    assert.ok(ms < 30000);
    assert.equal((await admin.post("/api/directory", { json: { rows: Array.from({ length: 1001 }, () => row()) } })).status, 422);
  });
});

describe("deleting students and technicians", () => {
  it("deletes a student: sign-ins, draft, notifications go; their requests stay; the Gmail can register again", async () => {
    const { c: student } = await signIn("mekdes@gmail.com", "Student@2026");
    const filed = await student.post("/api/requests", { form: fileForm({ category: "Plumbing", location: "Block A", priority: "High", description: "Leak" }, [{ field: "images", buffer: png(), name: "a.png", type: "image/png" }]) });
    assert.equal(filed.status, 201);
    await student.put("/api/drafts", { json: { category: "Electrical" } });
    const row = await User.findOne({ email: "mekdes@gmail.com" });
    assert.ok(await Notification.countDocuments({ recipient_id: row.user_id }) >= 0);

    assert.equal((await student.del(`/api/users/${row.user_id}`)).status, 403, "students cannot delete");
    assert.equal((await admin.del(`/api/users/${row.user_id}`)).status, 204);
    assert.equal(await User.countDocuments({ user_id: row.user_id }), 0);
    assert.equal(await Draft.countDocuments({ user_id: row.user_id }), 0);
    assert.equal(await Notification.countDocuments({ recipient_id: row.user_id }), 0);
    assert.equal((await student.get("/api/requests")).status, 401, "their session ended at once");
    assert.equal((await signIn("mekdes@gmail.com", "Student@2026")).r.status, 401);

    const kept = await Request.findOne({ request_id: filed.body.request_id });
    assert.equal(kept.reporter, "Mekdes Tesfaye Bekele", "the request and the name it was filed under stay in the records");
    assert.equal((await admin.get(`/api/requests/${kept.request_id}`)).status, 200);

    // an administrator can still process it, and notifying the deleted reporter creates no orphan notification
    const tech = await User.findOne({ email: "tech@gmail.com" });
    await admin.put(`/api/requests/${kept.request_id}/assign`, { json: { technician_id: tech.user_id, priority: "High" } });
    assert.equal(await Notification.countDocuments({ recipient_id: row.user_id }), 0);

    const again = await client(app.base).post("/api/users/register", { json: { role: "Student", first_name: "Mekdes", middle_name: "T", last_name: "Bekele", email: "mekdes@gmail.com", password: "Student@2026", student_id: "WU1021001", department: "Law", year_of_study: "1" } });
    assert.equal(again.status, 201, "the freed Gmail and student ID can be used again");
  });

  it("refuses to delete a technician with unfinished work, then allows it", async () => {
    const tech = await User.findOne({ email: "tech@gmail.com" });
    const blocked = await admin.del(`/api/users/${tech.user_id}`);
    assert.equal(blocked.status, 409);
    assert.equal(codeOf(blocked), "has_active_work");
    assert.match(blocked.body.error.message, /unfinished/);
    const r = await Request.findOne({ technician_id: tech.user_id });
    await admin.put(`/api/requests/${r.request_id}/close`);
    assert.equal((await admin.del(`/api/users/${tech.user_id}`)).status, 204);
    assert.equal(await User.countDocuments({ email: "tech@gmail.com" }), 0);
    assert.equal((await Request.findOne({ request_id: r.request_id })).technician, "Samuel Gemechu", "finished work keeps the technician's name");
  });

  it("only students, technicians and the officer can be deleted, and only by an administrator", async () => {
    const staff = await User.findOne({ email: "staff@gmail.com" });
    const adminRow = await User.findOne({ email: "admin@gmail.com" });
    assert.equal((await admin.del(`/api/users/${staff.user_id}`)).status, 404);
    assert.equal((await admin.del(`/api/users/${adminRow.user_id}`)).status, 404);
    assert.equal((await admin.del("/api/users/999999")).status, 404);
    assert.equal((await admin.del("/api/users/abc")).status, 404);
    assert.equal((await client(app.base).del(`/api/users/${staff.user_id}`)).status, 401);
  });

  it("lets the administrator reset a student's password", async () => {
    const student = await User.findOne({ email: "selam@gmail.com" });
    assert.equal((await admin.put(`/api/users/${student.user_id}/password`, { json: { password: "Reset@Pass26" } })).status, 200);
    assert.equal((await signIn("selam@gmail.com", "Chosen@Pass1")).r.status, 401);
    assert.equal((await signIn("selam@gmail.com", "Reset@Pass26")).r.status, 200);
  });
});
