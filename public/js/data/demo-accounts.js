/**
 * DEMO ONLY — sign-in details shown under the login form. They match the accounts created by `npm run seed` (server/seed/demoData.js).
 * Every role signs in with a Gmail and a password. Before going live: set SHOW_DEMO_CREDENTIALS = false
 * in config/constants.js (and delete this file), and create your real administrator with `npm run create-admin`.
 * All passwords follow the real policy: 10–15 characters, upper + lower case, a number and a symbol.
 */
export const demoAccounts = [
  { role: "Student",       icon: "mortarboard",      name: "Mekdes Bekele",  email: "mekdes@gmail.com", password: "Student@2026" },
  { role: "Staff",         icon: "person-workspace", name: "Tigist Alemu",   email: "tigist@gmail.com", password: "Staff@2026#" },
  { role: "Administrator", icon: "shield-lock",      name: "Abebe Tadesse",  email: "abebe@gmail.com",  password: "Admin@2026#" },
  { role: "Technician",    icon: "tools",            name: "Samuel Gemechu", email: "samuel@gmail.com", password: "Tech@2026#" },
  { role: "Management",    icon: "graph-up",         name: "Hana Worku",     email: "hana@gmail.com",   password: "Manager@2026" },
];

/** A registration that starts as "Pending" so the approval flow can be tried. */
export const pendingDemoAccount = { role: "Student", name: "Dawit Kassa", email: "dawit@gmail.com", password: "Dawit@2026#" };
