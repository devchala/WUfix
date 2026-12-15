/**
 * Optional first-administrator setup from environment variables (ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD).
 * Free Render plans have no shell, so `npm run create-admin` cannot be run there. It only acts when NO administrator exists yet.
 * After the first sign-in you can delete ADMIN_PASSWORD from the environment.
 */
import { env } from "../config/env.js";
import { User } from "../models/index.js";
import { nextSeq } from "../utils/ids.js";
import { PASSWORD_MESSAGE, isGmail, isStrongPassword, isValidPersonName, normalizeEmail, normalizeName } from "../utils/validators.js";
import { hashPassword } from "./passwords.js";

export async function ensureBootstrapAdmin() {
  if (!env.adminEmail && !env.adminPassword) return;
  if (await User.exists({ role: "Administrator" })) return;

  const name = normalizeName(env.adminName);
  const email = normalizeEmail(env.adminEmail);
  if (!isValidPersonName(name) || !isGmail(email) || !isStrongPassword(env.adminPassword)) {
    console.warn(`[admin] ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD are not valid, so no administrator was created. Name: letters only · Gmail: @gmail.com · ${PASSWORD_MESSAGE}`);
    return;
  }
  if (await User.exists({ email })) {
    console.warn(`[admin] ${email} already exists with another role, so no administrator was created.`);
    return;
  }
  await User.create({
    user_id: await nextSeq("user"), full_name: name, email, role: "Administrator", account_status: "Approved",
    password_hash: await hashPassword(env.adminPassword),
  });
  console.log(`[admin] First administrator ${email} created.`);
}
