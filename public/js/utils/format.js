/** Date helpers. Timestamps travel as ISO-8601 strings (what the Node.js/MongoDB server returns). */

const toDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "Dec 4, 2026 · 09:20". Falls back to the raw text when it is not a date. */
export function formatDateTime(value) {
  const date = toDate(value);
  if (!date) return String(value ?? "");
  const day = date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const time = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} · ${time}`;
}

export function formatDate(value) {
  const date = toDate(value);
  return date ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : String(value ?? "");
}

/** "Just now", "5 min ago", "3 h ago", "Yesterday", otherwise the date. */
export function timeAgo(value, now = Date.now()) {
  const date = toDate(value);
  if (!date) return String(value ?? "");
  const seconds = Math.max(0, Math.round((now - date.getTime()) / 1000));
  if (seconds < 45) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return formatDate(date);
}
