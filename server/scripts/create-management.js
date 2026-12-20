/**
 * Creates a MANAGEMENT account (read-only reports), or resets that account's password. There is no screen for this yet.
 *   npm run create-management -- --name "Full Name" --email dean.office@gmail.com --password "Strong@Pass1"
 * Without arguments it asks for the details (the password is not echoed).
 */
import readline from "node:readline";
import { connectDb, disconnectDb } from "../config/db.js";
import { User } from "../models/index.js";
import { hashPassword } from "../services/passwords.js";
import { nextSeq } from "../utils/ids.js";
import { PASSWORD_MESSAGE, isGmail, isStrongPassword, isValidPersonName, normalizeEmail, normalizeName } from "../utils/validators.js";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

function ask(question, { hidden = false } = {}) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) rl._writeToOutput = (text) => { if (text.includes(question)) rl.output.write(question); };
  return new Promise((resolve) => rl.question(question, (answer) => { rl.close(); if (hidden) process.stdout.write("\n"); resolve(answer); }));
}

const name = normalizeName(arg("name") ?? (await ask("Full name: ")));
const email = normalizeEmail(arg("email") ?? (await ask("Gmail address: ")));
const password = arg("password") ?? (await ask("Password (10–15 characters): ", { hidden: true }));

if (!isValidPersonName(name)) { console.error("Enter the full name using letters only."); process.exit(1); }
if (!isGmail(email)) { console.error("Use a Gmail address ending in @gmail.com."); process.exit(1); }
if (!isStrongPassword(password)) { console.error(PASSWORD_MESSAGE); process.exit(1); }

await connectDb();
try {
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "Management") {
      console.error(`${email} already exists as a ${existing.role}. Use a different address.`);
      process.exitCode = 1;
    } else {
      existing.password_hash = await hashPassword(password);
      existing.account_status = "Approved";
      await existing.save();
      console.log(`Management account ${email} already existed: the password was updated.`);
    }
  } else {
    await User.create({
      user_id: await nextSeq("user"), full_name: name, email, role: "Management", account_status: "Approved",
      password_hash: await hashPassword(password),
    });
    console.log(`Management account ${email} created. You can sign in now.`);
  }
} finally {
  await disconnectDb();
}
