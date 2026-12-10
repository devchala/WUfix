/**
 * DEMO ONLY password hashing for the in-memory mock database.
 * The real PHP backend must use password_hash() / password_verify(); the browser never hashes real passwords.
 */
const toHex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

export function newSalt() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/** Fallback for plain-http pages, where crypto.subtle is unavailable (mock mode only). */
function fallbackHash(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `f${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}`;
}

export async function hashPassword(password, salt) {
  const text = `${salt}:${password}`;
  if (!globalThis.crypto?.subtle) return fallbackHash(text);
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}
