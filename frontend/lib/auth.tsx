"use client";

/**
 * Authentication.
 * - Live mode (NEXT_PUBLIC_USE_MOCK=false): the backend's /api/auth routes issue a JWT,
 *   stored per role and attached to API calls by lib/http.
 * - Mock mode: SIMULATED demo accounts in this browser's localStorage (plain-text
 *   passwords — never reuse a real one).
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { HOSPITALS_KEY } from "./admin";
import { USE_MOCK } from "./config";
import { request } from "./http";
import { supabaseAuth } from "./supabase-auth";
import {
  type Role,
  type Session,
  type Sessions,
  type User,
  SESSION_KEY,
  SESSIONS_CHANGED,
  readSessions,
  writeSession,
} from "./session";

export type { Role, User } from "./session";

/** true when sign-in is simulated (mock mode). */
export const USE_MOCK_AUTH = USE_MOCK;

/** Backend password rule (RegisterRequest / ClaimRequest). */
export const MIN_PASSWORD = 8;

/** Staff passwords (police, hospital, admins) — same rule as admin-issued ones. */
export const STAFF_PASSWORD_MIN = 12;

/**
 * Live: staff must replace an admin-issued password until their Supabase identity is
 * marked password_set (set when they choose their own). Reporters choose theirs at sign-up.
 * Note: user metadata is editable by its owner, so this is a strong nudge, not a hard
 * control — enforcing it server-side needs a backend flag.
 */
function withPasswordFlag(user: User, metadata: Record<string, unknown> | null): User {
  if (user.role === "reporter") return user;
  return metadata?.password_set === true ? user : { ...user, mustChangePassword: true };
}

export const ROLE_LABEL: Record<Role, string> = {
  reporter: "reporter",
  police: "police",
  hospital: "hospital",
  admin: "admin",
};

/** Where each role lands after signing in. */
export const ROLE_HOME: Record<Role, string> = {
  reporter: "/reporter",
  police: "/control",
  hospital: "/hospital",
  admin: "/admin",
};

// ---- Live backend ---------------------------------------------------------------------

interface BackendUser {
  id: number;
  name: string;
  email: string;
  role: "REPORTER" | "POLICE" | "HOSPITAL" | "ADMIN" | "DISTRICT_ADMIN";
  /** DISTRICT_ADMIN: the district they manage. */
  district?: string | null;
  hospital_id?: number | null;
  hospital_name?: string | null;
  is_active?: boolean;
  auth_user_id?: string | null;
}
const toUser = (u: BackendUser): User => ({
  id: String(u.id),
  // State and district admins share the admin area; `district` limits a district admin.
  role: (u.role === "DISTRICT_ADMIN" ? "admin" : u.role.toLowerCase()) as Role,
  ...(u.role === "DISTRICT_ADMIN" && u.district ? { district: u.district } : {}),
  name: u.name,
  email: u.email,
  hospitalId: u.hospital_id != null ? String(u.hospital_id) : undefined,
  hospitalName: u.hospital_name ?? undefined,
  isActive: u.is_active,
});

const toSession = (user: BackendUser): Session => ({ user: toUser(user) });

async function bootstrapReporter(name: string): Promise<Session> {
  const user = await request<BackendUser>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  return toSession(user);
}

// ---- Mock accounts (SIMULATED) ---------------------------------------------------------

interface StoredUser extends User {
  password: string;
  /** Staff created with a temporary password must choose their own at first sign-in. */
  mustChangePassword?: boolean;
}

const USERS_KEY = "accivoice.mock.users.v5";
export const DEMO_PASSWORD = "demo1234";

const SEED: StoredUser[] = [
  { id: "u-police", role: "police", name: "Control Room Officer", email: "police@demo.in", password: DEMO_PASSWORD },
  {
    id: "u-hospital",
    role: "hospital",
    name: "Emergency Desk",
    email: "hospital@demo.in",
    password: DEMO_PASSWORD,
    hospitalId: "1",
    hospitalName: "City Hospital",
  },
  {
    id: "u-hospital-2",
    role: "hospital",
    name: "Casualty Duty Officer",
    email: "general.hospital@demo.in",
    password: DEMO_PASSWORD,
    hospitalId: "2",
    hospitalName: "General Hospital",
  },
  {
    id: "u-hospital-3",
    role: "hospital",
    name: "Trauma Triage Desk",
    email: "mch.kochi@demo.in",
    password: DEMO_PASSWORD,
    hospitalId: "3",
    hospitalName: "Medical College Hospital",
  },
  {
    id: "u-hospital-4",
    role: "hospital",
    name: "Aluva Casualty Desk",
    email: "aluva.dh@demo.in",
    password: DEMO_PASSWORD,
    hospitalId: "4",
    hospitalName: "District Hospital",
  },
  {
    id: "u-hospital-5",
    role: "hospital",
    name: "Thrissur Trauma Coordinator",
    email: "thrissur.mch@demo.in",
    password: DEMO_PASSWORD,
    hospitalId: "5",
    hospitalName: "Thrissur Medical College Hospital",
  },
  {
    id: "u-hospital-6",
    role: "hospital",
    name: "Kozhikode Emergency Desk",
    email: "kozhikode.mch@demo.in",
    password: DEMO_PASSWORD,
    hospitalId: "6",
    hospitalName: "Kozhikode Medical College Hospital",
  },
  {
    id: "u-hospital-7",
    role: "hospital",
    name: "TVM Casualty Coordinator",
    email: "tvm.mch@demo.in",
    password: DEMO_PASSWORD,
    hospitalId: "7",
    hospitalName: "Thiruvananthapuram Medical College",
  },
  {
    id: "u-hospital-8",
    role: "hospital",
    name: "Kollam Emergency Desk",
    email: "kollam.dh@demo.in",
    password: DEMO_PASSWORD,
    hospitalId: "8",
    hospitalName: "Kollam District Hospital",
  },
  { id: "u-admin", role: "admin", name: "System Admin", email: "admin@demo.in", password: DEMO_PASSWORD },
  // District admin for Ernakulam (mock): manages only Ernakulam hospitals and staff.
  {
    id: "u-admin-ekm",
    role: "admin",
    name: "Ernakulam District Admin",
    email: "ekm.admin@demo.in",
    password: DEMO_PASSWORD,
    district: "EKM",
  },
];

/** Demo sign-ins shown on login pages — mock mode only (live accounts are seeded/managed). */
export const DEMO_ACCOUNTS: Partial<Record<Role, string>> = USE_MOCK
  ? { police: "police@demo.in", hospital: "hospital@demo.in", admin: "admin@demo.in" }
  : {};

function loadUsers(): StoredUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* reseed */
  }
  localStorage.setItem(USERS_KEY, JSON.stringify(SEED));
  return SEED;
}
/** Mock: is this hospital deactivated in the admin's hospital list? */
function mockHospitalInactive(name?: string): boolean {
  if (!name) return false;
  try {
    const list: { name: string; active: boolean }[] = JSON.parse(localStorage.getItem(HOSPITALS_KEY) ?? "[]");
    return list.some((h) => h.name === name && !h.active);
  } catch {
    return false;
  }
}

const saveUsers = (users: StoredUser[]) => localStorage.setItem(USERS_KEY, JSON.stringify(users));
const strip = ({ password: _p, ...u }: StoredUser): User => u;
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const normEmail = (e: string) => e.trim().toLowerCase();

// ---- API used by the UI ----------------------------------------------------------------

function checkRole(user: User, role?: Role) {
  if (role && user.role !== role)
    throw new Error(`This is a ${ROLE_LABEL[user.role]} account. Use the ${ROLE_LABEL[user.role]} sign-in instead.`);
}

export const authApi = {
  /** Sign in. `role` restricts which account type this page accepts (omit on the shared /login). */
  async login(email: string, password: string, role?: Role): Promise<Session> {
    if (!USE_MOCK) {
      const identity = await supabaseAuth.signIn(normEmail(email), password);
      let backendUser: BackendUser;
      try {
        backendUser = await request<BackendUser>("/api/auth/me");
      } catch (err) {
        if (!(err instanceof Error) || !err.message.includes("Application profile has not been created")) throw err;
        // Bootstrap is safe for any signed-in identity: the backend always assigns REPORTER,
        // and refuses to link an existing staff/legacy profile by email alone.
        const name = identity.user.user_metadata?.name || identity.user.email?.split("@")[0] || "Reporter";
        try {
          backendUser = await request<BackendUser>("/api/auth/register", {
            method: "POST",
            body: JSON.stringify({ name }),
          });
        } catch (bootstrapError) {
          throw bootstrapError;
        }
      }
      const s = toSession(backendUser);
      s.user = withPasswordFlag(s.user, identity.user.user_metadata ?? null);
      checkRole(s.user, role);
      return s;
    }
    await delay(400);
    const u = loadUsers().find((x) => x.email === normEmail(email));
    if (!u || u.password !== password) throw new Error("Invalid email or password");
    // Same rule as the backend: deactivated users, or users of a deactivated hospital, can't sign in.
    if (u.isActive === false || (u.role === "hospital" && mockHospitalInactive(u.hospitalName)))
      throw new Error("This account is inactive");
    checkRole(u, role);
    return { user: strip(u) };
  },

  async register(input: { name: string; email: string; password: string }): Promise<Session> {
    if (input.password.length < MIN_PASSWORD) throw new Error(`Password must be at least ${MIN_PASSWORD} characters.`);
    if (!USE_MOCK) {
      const identity = await supabaseAuth.signUp(normEmail(input.email), input.password, input.name.trim());
      if (!identity) throw new Error("Account created. Confirm your email, then sign in to finish setup.");
      return bootstrapReporter(input.name.trim() || identity.user.email?.split("@")[0] || "Reporter");
    }
    await delay(400);
    const users = loadUsers();
    const email = normEmail(input.email);
    if (users.some((u) => u.email === email)) throw new Error("An account with this email already exists");
    const user: StoredUser = {
      id: `u-${Date.now().toString(36)}`,
      role: "reporter",
      name: input.name.trim() || email.split("@")[0],
      email,
      password: input.password,
    };
    saveUsers([...users, user]);
    return { user: strip(user) };
  },

  /**
   * Link a guest report to a reporter account using the emailed claim token.
   * The emailed link supplies the email; Supabase Auth owns account creation.
   */
  async claim(input: { claimToken: string; name?: string; password?: string }): Promise<Session> {
    if (USE_MOCK) throw new Error("Claim links only work with the live backend.");
    if (!(await supabaseAuth.getSession())) {
      if (!input.password) throw new Error("Sign in with the reporter account for this email before claiming the report.");
      const details = await request<{ email: string; name: string }>("/api/auth/claim/details", {
        method: "POST",
        body: JSON.stringify({ claim_token: input.claimToken }),
      }, { attachSession: false });
      const identity = await supabaseAuth.signUp(
        normEmail(details.email), input.password, input.name?.trim() || details.name,
      );
      if (!identity) throw new Error("Account created. Confirm your email, then reopen the claim link to finish.");
      await bootstrapReporter(input.name?.trim() || details.name || "Reporter");
    }
    const user = await request<BackendUser>("/api/auth/claim", {
      method: "POST",
      body: JSON.stringify({ claim_token: input.claimToken }),
    });
    return toSession(user);
  },

  /**
   * Start a password reset. Always resolves the same way whether or not the email
   * has an account, so the page can't be used to discover who is registered.
   * Mock mode returns a simulated link instead of sending email.
   */
  async requestPasswordReset(email: string): Promise<{ simulatedLink?: string }> {
    const clean = normEmail(email);
    if (!USE_MOCK) {
      try {
        await supabaseAuth.requestPasswordReset(clean, `${window.location.origin}/reset-password`);
      } catch (err) {
        // Rate limits are worth showing; "user not found"-style errors are not.
        if (err instanceof Error && /rate|too many|seconds/i.test(err.message)) throw err;
      }
      return {};
    }
    await delay(400);
    const exists = loadUsers().some((u) => u.email === clean);
    return exists ? { simulatedLink: `/reset-password?demo=${encodeURIComponent(clean)}` } : {};
  },

  /** Finish a reset (live: recovery session from the emailed link; mock: demo email). */
  async completePasswordReset(newPassword: string, demoEmail?: string): Promise<void> {
    if (newPassword.length < MIN_PASSWORD) throw new Error(`Password must be at least ${MIN_PASSWORD} characters.`);
    if (!USE_MOCK) {
      await supabaseAuth.updatePassword(newPassword, { password_set: true });
      await supabaseAuth.signOut().catch(() => {});
      return;
    }
    await delay(300);
    const users = loadUsers();
    const i = users.findIndex((u) => u.email === normEmail(demoEmail ?? ""));
    if (i < 0) throw new Error("This reset link is invalid or has expired.");
    users[i] = { ...users[i], password: newPassword, mustChangePassword: false };
    saveUsers(users);
  },

  /** The signed-in user replaces their own (temporary) password. */
  async changeOwnPassword(user: User, newPassword: string): Promise<void> {
    if (newPassword.length < STAFF_PASSWORD_MIN) throw new Error(`Password must be at least ${STAFF_PASSWORD_MIN} characters.`);
    if (!USE_MOCK) {
      await supabaseAuth.updatePassword(newPassword, { password_set: true });
      return;
    }
    await delay(300);
    const users = loadUsers();
    const i = users.findIndex((u) => u.id === user.id);
    if (i < 0) throw new Error("Account not found");
    if (users[i].password === newPassword) throw new Error("Choose a password different from the temporary one.");
    users[i] = { ...users[i], password: newPassword, mustChangePassword: false };
    saveUsers(users);
  },

  /** Admin (mock mode): create a staff account. Live admin uses the admin API. */
  async createStaff(input: Omit<StoredUser, "id">): Promise<User> {
    await delay(300);
    const users = loadUsers();
    const email = normEmail(input.email);
    if (users.some((u) => u.email === email)) throw new Error("An account with this email already exists");
    // Created with a temporary password chosen by the admin: must be changed at first sign-in.
    const user: StoredUser = { ...input, email, id: `u-${Date.now().toString(36)}`, mustChangePassword: true };
    saveUsers([...users, user]);
    return strip(user);
  },

  /** Admin (mock mode): edit a staff account. */
  async updateStaff(
    id: string,
    patch: { name?: string; email?: string; password?: string; isActive?: boolean; district?: string },
  ): Promise<User> {
    await delay(250);
    const users = loadUsers();
    const i = users.findIndex((u) => u.id === id);
    if (i < 0) throw new Error("Hospital user not found");
    if (patch.email && users.some((u, j) => j !== i && u.email === normEmail(patch.email!)))
      throw new Error("An account with this email already exists");
    users[i] = {
      ...users[i],
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.email !== undefined ? { email: normEmail(patch.email) } : {}),
      // An admin-set password is temporary again.
      ...(patch.password !== undefined ? { password: patch.password, mustChangePassword: true } : {}),
      ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      ...(patch.district !== undefined ? { district: patch.district } : {}),
    };
    saveUsers(users);
    return strip(users[i]);
  },

  async listUsers(role?: Role): Promise<User[]> {
    await delay(150);
    return loadUsers()
      .filter((u) => !role || u.role === role)
      .map(strip);
  },
};

// ---- React context --------------------------------------------------------------------

const AuthContext = createContext<{
  sessions: Sessions;
  ready: boolean;
  setSessions: React.Dispatch<React.SetStateAction<Sessions>>;
} | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<Sessions>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const syncMock = () => setSessions(readSessions());
    const refreshLiveProfile = async () => {
      const identity = await supabaseAuth.getSession();
      if (!active) return;
      if (!identity) {
        setSessions({});
        setReady(true);
        return;
      }
      try {
        const profile = await request<BackendUser>("/api/auth/me");
        const user = withPasswordFlag(toUser(profile), await supabaseAuth.getUserMetadata());
        // Key by the app role (DISTRICT_ADMIN uses the admin area).
        if (active) setSessions({ [user.role]: { user } });
      } catch {
        if (active) setSessions({});
      }
      if (active) setReady(true);
    };
    const sync = () => USE_MOCK ? syncMock() : window.setTimeout(() => void refreshLiveProfile(), 0);
    sync();
    if (USE_MOCK) setReady(true);
    const onSessions = () => syncMock();
    window.addEventListener("storage", onSessions);
    window.addEventListener(SESSIONS_CHANGED, onSessions);
    const unsubscribe = USE_MOCK ? () => undefined : supabaseAuth.onChange(sync);
    return () => {
      active = false;
      window.removeEventListener("storage", onSessions);
      window.removeEventListener(SESSIONS_CHANGED, onSessions);
      unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={{ sessions, ready, setSessions }}>{children}</AuthContext.Provider>;
}

/** Session for one role, e.g. useAuth("hospital"). */
export function useAuth(role: Role) {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  const { sessions, ready } = ctx;
  const { setSessions } = ctx;

  /** Signs in and stores the session under the account's actual role. */
  const login = useCallback(async (email: string, password: string, only?: Role) => {
    const s = await authApi.login(email, password, only);
    if (USE_MOCK) writeSession(s.user.role, s);
    else setSessions({ [s.user.role]: s });
    return s.user;
  }, []);
  const register = useCallback(async (input: { name: string; email: string; password: string }) => {
    const s = await authApi.register(input);
    if (USE_MOCK) writeSession("reporter", s);
    else setSessions({ reporter: s });
    return s.user;
  }, []);
  const claim = useCallback(async (input: { claimToken: string; name?: string; password?: string }) => {
    const s = await authApi.claim(input);
    if (USE_MOCK) writeSession("reporter", s);
    else setSessions({ reporter: s });
    return s.user;
  }, []);
  const logout = useCallback(() => {
    if (USE_MOCK) writeSession(role, null);
    else void supabaseAuth.signOut().finally(() => setSessions({}));
  }, [role]);

  /** Clear the first-sign-in flag after the user chose their own password. */
  const passwordChanged = useCallback(() => {
    const current = sessions[role];
    if (!current) return;
    const next = { ...current, user: { ...current.user, mustChangePassword: false } };
    if (USE_MOCK) writeSession(role, next);
    else setSessions({ [role]: next });
  }, [role, sessions, setSessions]);

  return { user: sessions[role]?.user ?? null, ready, login, register, claim, logout, passwordChanged };
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
/** Phone number as the backend accepts it: optional +, then 7–20 digits (Indian or international). */
export const isPhone = (v: string) => /^\+?[0-9][0-9\s().-]{5,29}$/.test(v.trim()) && (() => {
  const digits = v.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 20;
})();
