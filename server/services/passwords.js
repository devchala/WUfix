import bcrypt from "bcryptjs";

const COST = 12;
export const hashPassword = (password) => bcrypt.hash(password, COST);
export const verifyPassword = (password, hash) => bcrypt.compare(String(password ?? ""), hash);

// Used when the e-mail is unknown, so "no such account" and "wrong password" take the same time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", COST);
export const verifyAgainstDummy = (password) => bcrypt.compare(String(password ?? ""), DUMMY_HASH);
