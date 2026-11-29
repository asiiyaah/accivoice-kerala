/**
 * Mock-mode role sessions. Live Supabase sessions are owned by the Supabase client.
 */

export type Role = "reporter" | "police" | "hospital" | "admin";

export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
  phone?: string;
  /** Hospital users: the hospital they operate. */
  hospitalId?: string;
  hospitalName?: string;
  /** false = deactivated by an admin. */
  isActive?: boolean;
  /** Admins: the district they manage (district admin). Absent = state admin (all districts). */
  district?: string;
  /** Staff still on an admin-issued temporary password: must choose their own first. */
  mustChangePassword?: boolean;
}

export interface Session {
  user: User;
  /** Only used by mock-mode API fixtures. */
  token?: string;
}

export type Sessions = Partial<Record<Role, Session>>;

export const SESSION_KEY = "accivoice.sessions.v3";
export const SESSIONS_CHANGED = "accivoice:sessions-changed";

export function readSessions(): Sessions {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function writeSession(role: Role, session: Session | null) {
  const next = { ...readSessions() };
  if (session) next[role] = session;
  else delete next[role];
  localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  // Same-tab listeners (the storage event only fires in other tabs).
  window.dispatchEvent(new Event(SESSIONS_CHANGED));
}

// The app area this tab is in decides whose token API calls carry. Each tab has its
// own JS runtime, so a police tab and a hospital tab never mix tokens.
let activeRole: Role = "reporter";

export function setActiveRole(role: Role) {
  activeRole = role;
}

export function getActiveRole(): Role {
  return activeRole;
}

export function getToken(role: Role = activeRole): string | undefined {
  if (process.env.NEXT_PUBLIC_USE_MOCK === "false") {
    // The live token is managed by Supabase Auth; never mirror it into role sessions.
    return undefined;
  }
  return readSessions()[role]?.token;
}
