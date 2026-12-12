/** Test helpers: boots the real app against a throw-away MongoDB database and gives a tiny cookie-keeping HTTP client. */
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/wufix_test";
process.env.UPLOAD_DIR = "./storage/test-uploads";

import fs from "node:fs/promises";
import mongoose from "mongoose";
import { createApp } from "../server/app.js";
import { connectDb, disconnectDb } from "../server/config/db.js";
import { env } from "../server/config/env.js";
import { Counter, Notification, Request, User, ensureReferenceData } from "../server/models/index.js";
import { hashPassword } from "../server/services/passwords.js";
import { gradientPng } from "../server/seed/png.js";

export const png = () => gradientPng(32, 32, [10, 80, 200], [200, 80, 10]);
export const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
export const svg = () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

export async function startServer() {
  await connectDb();
  for (const c of await mongoose.connection.db.collections()) await c.deleteMany({});
  await ensureReferenceData();
  await fs.rm(env.uploadDir, { recursive: true, force: true });
  const server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    async stop() {
      await new Promise((r) => server.close(r));
      await disconnectDb();
      await fs.rm(env.uploadDir, { recursive: true, force: true });
    },
  };
}

/** Browser-like client: keeps cookies, always sends the CSRF header unless told otherwise. */
export function client(base) {
  let cookie = "";
  async function call(method, path, { json, form, headers = {}, csrf = true } = {}) {
    const init = { method, headers: { Accept: "application/json", ...headers } };
    if (csrf) init.headers["X-Requested-With"] = "WUfix";
    if (cookie) init.headers.Cookie = cookie;
    if (json !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(json); }
    if (form) init.body = form;
    const res = await fetch(base + path, init);
    const set = res.headers.getSetCookie?.() ?? [];
    for (const line of set) {
      const [pair] = line.split(";");
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(line)) cookie = ""; else cookie = pair;
    }
    const type = res.headers.get("content-type") || "";
    const body = type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, body, headers: res.headers };
  }
  return {
    get: (p, o) => call("GET", p, o), post: (p, o) => call("POST", p, o),
    put: (p, o) => call("PUT", p, o), del: (p, o) => call("DELETE", p, o),
    login: (email, password) => call("POST", "/api/auth/login", { json: { email, password } }),
  };
}

export const fileForm = (fields, files = []) => {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  files.forEach(({ field, buffer, name, type }) => form.append(field, new Blob([buffer], { type }), name));
  return form;
};

export const PASSWORDS = { admin: "Admin@2026#", tech: "Tech@2026#", mgmt: "Manager@2026", student: "Student@2026", staff: "Staff@2026#" };

/** Creates approved accounts straight in the database (the fast path for tests that are not about registration). */
export async function makeUser(role, email, password, extra = {}) {
  const { nextSeq } = await import("../server/utils/ids.js");
  return User.create({
    user_id: await nextSeq("user"), full_name: extra.full_name || `${role} Person`, email, role, account_status: "Approved",
    password_hash: await hashPassword(password), ...extra,
  });
}
export { Counter, Notification, Request, User };
