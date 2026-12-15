/**
 * Password hashing.
 *
 * New passwords use scrypt (built into Node, memory-hard, recommended by OWASP) and run on libuv's thread pool, so hashing never
 * blocks the server while other people are using it — unlike the pure-JavaScript bcrypt it replaces, which kept the single
 * JavaScript thread busy for ~0.3 s per sign-in. Hashes made by earlier versions ("$2a$/$2b$…", bcrypt) still verify and are
 * upgraded to scrypt automatically the next time that person signs in, so nobody has to reset anything.
 *
 * Stored format:  scrypt$N$r$p$<salt base64>$<hash base64>   (the parameters travel with the hash so they can be raised later)
 */
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);
const PARAMS = { N: 2 ** 15, r: 8, p: 1 };
// Machine-generated passwords are ~70 bits of randomness, which no attacker can guess however fast the hash is, so bulk imports
// use a lighter setting (10x faster). The first time that person signs in the hash is upgraded to PARAMS automatically.
const LIGHT_PARAMS = { N: 2 ** 12, r: 8, p: 1 };
const KEY_LENGTH = 32;
const maxmem = (n, r) => 128 * n * r * 2; // scrypt needs ~128·N·r bytes; leave headroom

const derive = (password, salt, { N, r, p }) =>
  scrypt(String(password ?? ""), salt, KEY_LENGTH, { N, r, p, maxmem: maxmem(N, r) });

export async function hashPassword(password, { generated = false } = {}) {
  const params = generated ? LIGHT_PARAMS : PARAMS;
  const salt = crypto.randomBytes(16);
  const key = await derive(password, salt, params);
  return `scrypt$${params.N}$${params.r}$${params.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  if (stored.startsWith("scrypt$")) {
    const [, N, r, p, salt, hash] = stored.split("$");
    const expected = Buffer.from(hash, "base64");
    const actual = await derive(password, Buffer.from(salt, "base64"), { N: Number(N), r: Number(r), p: Number(p) });
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }
  return bcrypt.compare(String(password ?? "").slice(0, 200), stored); // hashes created before scrypt was introduced
}

/** True for hashes that should be re-created with the current algorithm/parameters after a successful sign-in. */
export const needsRehash = (stored) => typeof stored === "string" && !stored.startsWith(`scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$`);

// Used when the e-mail is unknown, so "no such account" and "wrong password" take about the same time.
const DUMMY_HASH = await hashPassword("not-a-real-password");
export const verifyAgainstDummy = (password) => verifyPassword(password, DUMMY_HASH);

/** Runs `worker` over `items` with at most `limit` running at once (keeps bulk hashing from starving other requests). */
export async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}

/** A random 12-character password that satisfies the policy (upper + lower case, number, symbol; no look-alike characters). */
export function generatePassword(length = 12) {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "@#$%&*!?"];
  const all = sets.join("");
  const pick = (chars) => chars[crypto.randomInt(chars.length)];
  const chars = sets.map(pick);
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) { // Fisher–Yates shuffle so the guaranteed characters are not always first
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
