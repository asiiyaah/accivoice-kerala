import { API_URL, USE_MOCK } from "./config";
import { getActiveRole, getToken, writeSession } from "./session";
import { supabaseAuth } from "./supabase-auth";

/**
 * Fetch JSON from the backend. Attaches the active role's JWT when present.
 * A 401 on an authenticated call signs that role out (expired/invalid token),
 * which sends the user back to their login page.
 */
export async function request<T>(
  path: string,
  init?: RequestInit,
  options: { attachSession?: boolean } = {},
): Promise<T> {
  const role = getActiveRole();
  const token = options.attachSession === false
    ? null
    : USE_MOCK
      ? getToken(role) ?? null
      : await supabaseAuth.getAccessToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 401 && token) {
    if (USE_MOCK) writeSession(role, null);
    else await supabaseAuth.signOut();
    throw new Error("Your session has expired. Please sign in again.");
  }
  if (!res.ok) {
    const message = await errorMessage(res);
    // An admin deactivated this account (or its hospital): end the session too.
    if (res.status === 403 && token && /inactive/i.test(message)) {
      if (USE_MOCK) writeSession(role, null);
      else await supabaseAuth.signOut();
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** FastAPI errors look like {detail: string} or {detail: [{msg, loc}]}. */
export async function errorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") return body.detail;
    if (Array.isArray(body?.detail))
      return body.detail
        .map((d: { msg?: string; loc?: unknown[] }) => `${d.loc?.slice(-1)[0] ?? "field"}: ${d.msg}`)
        .join("; ");
  } catch {
    /* not JSON */
  }
  return `Request failed (${res.status} ${res.statusText})`;
}
