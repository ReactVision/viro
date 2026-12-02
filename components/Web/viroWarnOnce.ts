// Imported by shared (native) components too, so it must not import the web renderer.
const warned = new Set<string>();

/** console.warn with the "[Viro web]" prefix, once per key. */
export function warnOnce(key: string, message: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[Viro web] ${message}`);
}

/** Forgets what has been warned about, for a host that clears its warnings when it replaces the scene. */
export function resetWebWarnings(): void {
  warned.clear();
}

const NON_FINITE = /"\\u0000([^"]*)\\u0000"/g;

/** A value for a warning, at most `max` characters; NaN and Infinity stay readable. */
export function excerpt(value: unknown, max = 80): string {
  let text: string;
  try {
    text =
      JSON.stringify(value, (_k, v) => (typeof v === "number" && !Number.isFinite(v) ? `\u0000${v}\u0000` : v))?.replace(
        NON_FINITE,
        "$1",
      ) ?? String(value);
  } catch {
    text = String(value);
  }
  return text.length > max ? `${text.slice(0, max)}...` : text;
}
