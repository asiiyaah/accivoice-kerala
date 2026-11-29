/**
 * Admin: hospitals, hospital users and police officers.
 * Live mode uses /api/admin (admin JWT). Mock mode keeps hospitals in localStorage;
 * mock assignment of new reports uses these hospitals too, so the demo stays coherent.
 */
import { authApi } from "./auth";
import { USE_MOCK } from "./config";
import { FACILITIES } from "./geo";
import { request } from "./http";

export interface Hospital {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  active: boolean;
  created_at?: string;
  updated_at?: string;
}

export type HospitalInput = Omit<Hospital, "id" | "created_at" | "updated_at">;

export interface HospitalUser {
  id: string;
  name: string;
  email: string;
  hospitalId: number;
  isActive: boolean;
}

/** A police officer account (signs in to the control room). */
export interface PoliceUser {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
}

/**
 * Live mode: the backend doesn't have police-account endpoints yet. Raised when the
 * route is missing so the UI can say so plainly instead of showing a raw error.
 * Proposed API: GET/POST /api/admin/police-users, PATCH /api/admin/police-users/{id}.
 */
export class PoliceAdminUnavailableError extends Error {
  constructor() {
    super("Police accounts can't be managed on the server yet.");
    this.name = "PoliceAdminUnavailableError";
  }
}

/** FastAPI's generic answers for a route that doesn't exist. */
const routeMissing = (e: unknown) => e instanceof Error && /^(Not Found|Method Not Allowed)$/.test(e.message);

async function policeRequest<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await request<T>(path, init);
  } catch (e) {
    throw routeMissing(e) ? new PoliceAdminUnavailableError() : e;
  }
}

const toPoliceUser = (u: BackendUser): PoliceUser => ({ id: String(u.id), name: u.name, email: u.email, isActive: u.is_active });

/** Backend rule for hospital staff passwords (HospitalUserCreate/Update). */
export const STAFF_MIN_PASSWORD = 12;

// ---- Mock store ---------------------------------------------------------------------

const HOSPITALS_KEY = "accivoice.mock.hospitals.v1";

function loadHospitals(): Hospital[] {
  try {
    const raw = localStorage.getItem(HOSPITALS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* reseed */
  }
  const now = new Date().toISOString();
  const seeded: Hospital[] = FACILITIES.filter((f) => f.type === "hospital").map((f, i) => ({
    id: i + 1,
    name: f.name,
    phone: null,
    email: null,
    address: "Kochi",
    latitude: f.latitude,
    longitude: f.longitude,
    active: true,
    created_at: now,
    updated_at: now,
  }));
  localStorage.setItem(HOSPITALS_KEY, JSON.stringify(seeded));
  return seeded;
}

const saveHospitals = (h: Hospital[]) => localStorage.setItem(HOSPITALS_KEY, JSON.stringify(h));
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Mock: active hospitals with coordinates, for automatic assignment of new reports. */
export function mockActiveHospitals(): Hospital[] {
  if (typeof window === "undefined") return [];
  return loadHospitals().filter((h) => h.active && h.latitude != null && h.longitude != null);
}

function checkName(list: Hospital[], name: string, exceptId?: number) {
  if (list.some((h) => h.id !== exceptId && h.name.toLowerCase() === name.trim().toLowerCase()))
    throw new Error("A hospital with this name already exists");
}

interface BackendUser {
  id: number;
  name: string;
  email: string;
  role: string;
  hospital_id: number | null;
  is_active: boolean;
}
const toHospitalUser = (u: BackendUser): HospitalUser => ({
  id: String(u.id),
  name: u.name,
  email: u.email,
  hospitalId: u.hospital_id ?? 0,
  isActive: u.is_active,
});

/** Turn empty strings into nulls the backend expects. */
function clean(input: Partial<HospitalInput>): Partial<HospitalInput> {
  const out: Partial<HospitalInput> = { ...input };
  for (const k of ["phone", "email"] as const) if (k in out && !out[k]) out[k] = null;
  if (out.name !== undefined) out.name = out.name.trim();
  if (out.address !== undefined) out.address = out.address.trim();
  return out;
}

// ---- API ------------------------------------------------------------------------------

export const adminApi = {
  async listHospitals(): Promise<Hospital[]> {
    if (!USE_MOCK) return request<Hospital[]>("/api/admin/hospitals");
    await delay(150);
    return [...loadHospitals()].sort((a, b) => a.name.localeCompare(b.name));
  },

  async getHospital(id: number): Promise<Hospital> {
    if (!USE_MOCK) return request<Hospital>(`/api/admin/hospitals/${id}`);
    await delay(100);
    const h = loadHospitals().find((x) => x.id === id);
    if (!h) throw new Error("Hospital not found");
    return h;
  },

  async createHospital(input: HospitalInput): Promise<Hospital> {
    const body = clean(input);
    if (!USE_MOCK) return request<Hospital>("/api/admin/hospitals", { method: "POST", body: JSON.stringify(body) });
    await delay(250);
    const list = loadHospitals();
    checkName(list, input.name);
    const now = new Date().toISOString();
    const h: Hospital = { ...(body as HospitalInput), id: Math.max(0, ...list.map((x) => x.id)) + 1, created_at: now, updated_at: now };
    saveHospitals([...list, h]);
    return h;
  },

  async updateHospital(id: number, patch: Partial<HospitalInput>): Promise<Hospital> {
    const body = clean(patch);
    if (!USE_MOCK) return request<Hospital>(`/api/admin/hospitals/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    await delay(200);
    const list = loadHospitals();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) throw new Error("Hospital not found");
    if (body.name) checkName(list, body.name, id);
    list[i] = { ...list[i], ...body, updated_at: new Date().toISOString() };
    saveHospitals(list);
    return list[i];
  },

  /** Users for one hospital. */
  async listHospitalUsers(hospital: Hospital): Promise<HospitalUser[]> {
    if (!USE_MOCK) {
      const users = await request<BackendUser[]>(`/api/admin/hospitals/${hospital.id}/users`);
      return users.map(toHospitalUser);
    }
    return (await authApi.listUsers("hospital"))
      .filter((u) => u.hospitalName === hospital.name)
      .map((u) => ({ id: u.id, name: u.name, email: u.email, hospitalId: hospital.id, isActive: u.isActive !== false }));
  },

  async createHospitalUser(hospital: Hospital, input: { name: string; email: string; password: string }): Promise<HospitalUser> {
    if (input.password.length < STAFF_MIN_PASSWORD)
      throw new Error(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    if (!USE_MOCK) {
      const u = toHospitalUser(
        await request<BackendUser>(`/api/admin/hospitals/${hospital.id}/users`, {
          method: "POST",
          body: JSON.stringify({ name: input.name.trim(), email: input.email.trim().toLowerCase(), password: input.password }),
        }),
      );
      return u;
    }
    if (!hospital.active) throw new Error("Cannot create users for an inactive hospital");
    const u = await authApi.createStaff({
      role: "hospital",
      name: input.name.trim(),
      email: input.email,
      password: input.password,
      hospitalId: String(hospital.id),
      hospitalName: hospital.name,
    });
    return { id: u.id, name: u.name, email: u.email, hospitalId: hospital.id, isActive: true };
  },

  async updateHospitalUser(
    user: HospitalUser,
    patch: { name?: string; email?: string; password?: string; isActive?: boolean },
  ): Promise<HospitalUser> {
    if (patch.password !== undefined && patch.password.length < STAFF_MIN_PASSWORD)
      throw new Error(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    if (!USE_MOCK) {
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.email !== undefined) body.email = patch.email;
      if (patch.password !== undefined) body.password = patch.password;
      if (patch.isActive !== undefined) body.is_active = patch.isActive;
      const u = toHospitalUser(
        await request<BackendUser>(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: "PATCH", body: JSON.stringify(body) }),
      );
      return u;
    }
    const u = await authApi.updateStaff(user.id, patch);
    return { ...user, name: u.name, email: u.email, isActive: u.isActive !== false };
  },

  // ---- Police officers ----------------------------------------------------------------

  async listPoliceUsers(): Promise<PoliceUser[]> {
    if (!USE_MOCK) return (await policeRequest<BackendUser[]>("/api/admin/police-users")).map(toPoliceUser);
    return (await authApi.listUsers("police"))
      .map((u) => ({ id: u.id, name: u.name, email: u.email, isActive: u.isActive !== false }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async createPoliceUser(input: { name: string; email: string; password: string }): Promise<PoliceUser> {
    if (input.password.length < STAFF_MIN_PASSWORD)
      throw new Error(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    const body = { name: input.name.trim(), email: input.email.trim().toLowerCase(), password: input.password };
    if (!USE_MOCK)
      return toPoliceUser(await policeRequest<BackendUser>("/api/admin/police-users", { method: "POST", body: JSON.stringify(body) }));
    const u = await authApi.createStaff({ role: "police", ...body });
    return { id: u.id, name: u.name, email: u.email, isActive: true };
  },

  async updatePoliceUser(
    user: PoliceUser,
    patch: { name?: string; email?: string; password?: string; isActive?: boolean },
  ): Promise<PoliceUser> {
    if (patch.password !== undefined && patch.password.length < STAFF_MIN_PASSWORD)
      throw new Error(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    if (!USE_MOCK) {
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.email !== undefined) body.email = patch.email;
      if (patch.password !== undefined) body.password = patch.password;
      if (patch.isActive !== undefined) body.is_active = patch.isActive;
      return toPoliceUser(
        await policeRequest<BackendUser>(`/api/admin/police-users/${encodeURIComponent(user.id)}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        }),
      );
    }
    const u = await authApi.updateStaff(user.id, patch);
    return { ...user, name: u.name, email: u.email, isActive: u.isActive !== false };
  },
};
