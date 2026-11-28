"use client";

/**
 * Demo authentication — SIMULATED.
 * The backend has no auth endpoints yet, so accounts live in this browser's
 * localStorage. Passwords are stored in plain text: never reuse a real password.
 * Swap the functions in `authApi` for real calls when the backend adds auth.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { USE_MOCK } from "./api";

export type Role = "reporter" | "police" | "hospital" | "admin";

export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
  phone?: string;
  /** For hospital users: the hospital they operate. */
  hospitalId?: string;
  hospitalName?: string;
}

interface StoredUser extends User {
  password: string;
}

// Separate stores for mock vs live data so the demo hospital matches that dataset.
const USERS_KEY = `accivoice.mock.users.v2.${USE_MOCK ? "mock" : "live"}`;
const SESSION_KEY = "accivoice.sessions.v2";

export const DEMO_PASSWORD = "demo123";

/** Seeded staff accounts so each role can be demoed immediately. */
const SEED: StoredUser[] = [
  { id: "u-police", role: "police", name: "Control Room Officer", email: "police@demo.in", password: DEMO_PASSWORD },
  {
    id: "u-hospital",
    role: "hospital",
    name: "Emergency Desk",
    email: "hospital@demo.in",
    password: DEMO_PASSWORD,
    // Must match a hospital name in the active facility data (mock list or backend list).
    hospitalId: USE_MOCK ? "H001" : "HOSP-006",
    hospitalName: USE_MOCK ? "City Hospital" : "Sunrise Hospital, Kakkanad",
  },
  { id: "u-admin", role: "admin", name: "System Admin", email: "admin@demo.in", password: DEMO_PASSWORD },
];

export const DEMO_ACCOUNTS: Record<Exclude<Role, "reporter">, string> = {
  police: "police@demo.in",
  hospital: "hospital@demo.in",
  admin: "admin@demo.in",
};

const normEmail = (e: string) => e.trim().toLowerCase();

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

function saveUsers(users: StoredUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

const strip = ({ password: _p, ...u }: StoredUser): User => u;
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const authApi = {
  async login(email: string, password: string, role: Role): Promise<User> {
    await delay(400);
    const u = loadUsers().find((x) => x.email === normEmail(email));
    if (!u || u.password !== password) throw new Error("Email or password is incorrect.");
    if (u.role !== role) throw new Error(`This account can't sign in here. It's a ${u.role} account.`);
    return strip(u);
  },

  async register(input: { name: string; email: string; password: string; phone?: string }): Promise<User> {
    await delay(400);
    const users = loadUsers();
    const email = normEmail(input.email);
    if (users.some((u) => u.email === email)) throw new Error("An account with this email already exists. Log in instead.");
    if (input.password.length < 6) throw new Error("Password must be at least 6 characters.");
    const user: StoredUser = {
      id: `u-${Date.now().toString(36)}`,
      role: "reporter",
      name: input.name.trim() || email.split("@")[0],
      email,
      phone: input.phone?.trim() || undefined,
      password: input.password,
    };
    saveUsers([...users, user]);
    return strip(user);
  },

  /** Admin: create a hospital operator account. */
  async createStaff(input: Omit<StoredUser, "id">): Promise<User> {
    await delay(300);
    const users = loadUsers();
    const email = normEmail(input.email);
    if (users.some((u) => u.email === email)) throw new Error("An account with this email already exists.");
    const user: StoredUser = { ...input, email, id: `u-${Date.now().toString(36)}` };
    saveUsers([...users, user]);
    return strip(user);
  },

  async listUsers(role?: Role): Promise<User[]> {
    await delay(150);
    return loadUsers()
      .filter((u) => !role || u.role === role)
      .map(strip);
  },
};

// ---- Session context ----------------------------------------------------------------
// One session per role, so a single browser can run the whole demo side by side
// (witness, police, hospital, admin in different tabs) without signing each other out.

type Sessions = Partial<Record<Role, User>>;

interface AuthValue {
  /** The signed-in user for the role passed to useAuth(role), if any. */
  user: User | null;
  ready: boolean;
  login: (email: string, password: string, role: Role) => Promise<User>;
  register: (input: { name: string; email: string; password: string; phone?: string }) => Promise<User>;
  logout: () => void;
}

interface AuthState {
  sessions: Sessions;
  ready: boolean;
  setSession: (role: Role, u: User | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

function readSessions(): Sessions {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<Sessions>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSessions(readSessions());
    setReady(true);
    // Keep tabs in sync (e.g. logging out in one tab).
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_KEY) setSessions(readSessions());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setSession = useCallback((role: Role, u: User | null) => {
    const next = { ...readSessions() };
    if (u) next[role] = u;
    else delete next[role];
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    setSessions(next);
  }, []);

  return <AuthContext.Provider value={{ sessions, ready, setSession }}>{children}</AuthContext.Provider>;
}

/** Session for one role (e.g. useAuth("hospital")). */
export function useAuth(role: Role): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  const { sessions, ready, setSession } = ctx;

  const login = useCallback(
    async (email: string, password: string, r: Role) => {
      const u = await authApi.login(email, password, r);
      setSession(r, u);
      return u;
    },
    [setSession],
  );
  const register = useCallback(
    async (input: { name: string; email: string; password: string; phone?: string }) => {
      const u = await authApi.register(input);
      setSession("reporter", u);
      return u;
    },
    [setSession],
  );
  const logout = useCallback(() => setSession(role, null), [role, setSession]);

  return { user: sessions[role] ?? null, ready, login, register, logout };
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
/** Indian mobile: optional +91 / 0, then 10 digits starting 6–9. */
export const isPhone = (v: string) => /^(?:\+?91[\s-]?|0)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, ""));
