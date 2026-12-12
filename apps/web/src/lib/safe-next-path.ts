const BASE = "http://same-site.invalid";

function normalizePath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  // Parse the way a browser will: it drops tabs and newlines and reads "\" as "/", so "/\t/evil" means "//evil".
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE) return null;
  const path = url.pathname + url.search + url.hash;
  // Dot segments can expose a leading "//". Callers resolve this path again,
  // which would treat it as an external host even though the first URL was local.
  if (path.startsWith("//")) return null;
  return path;
}

/** Returns a normalized same-site path, validating the fallback by the same rules. */
export function safeNextPath(value: unknown, fallback = "/"): string {
  return normalizePath(value) ?? normalizePath(fallback) ?? "/";
}
