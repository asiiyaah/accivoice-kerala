/**
 * Admin: hospitals, hospital users and police officers.
 * Live mode uses /api/admin (admin JWT). Mock mode keeps hospitals in localStorage;
 * mock assignment of new reports uses these hospitals too, so the demo stays coherent.
 */
import { authApi } from "./auth";
import { USE_MOCK } from "./config";
import { districtFor, districtName } from "./districts";
import { FACILITIES, HOSPITAL_DETAILS } from "./geo";
import { request } from "./http";
import { readSessions } from "./session";

export interface Hospital {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  active: boolean;
  /** Kerala district code (from the location when not chosen). */
  district?: string | null;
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
 * Live mode: raised when the server is older than the police-account endpoints
 * (GET/POST /api/admin/police-users, PATCH /api/admin/police-users/{id}), so the UI
 * can say so plainly instead of showing a raw error.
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

export const HOSPITALS_KEY = "accivoice.mock.hospitals.v4";

function loadHospitals(): Hospital[] {
  try {
    const raw = localStorage.getItem(HOSPITALS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* reseed */
  }
  const now = new Date().toISOString();
  const activeList: Hospital[] = FACILITIES.filter((f) => f.type === "hospital").map((f, i) => {
    const district = districtFor(f.latitude, f.longitude);
    const meta = HOSPITAL_DETAILS[f.name];
    return {
      id: i + 1,
      name: f.name,
      phone: meta?.phone ?? null,
      email: meta?.email ?? null,
      address: meta?.address ?? (district ? `${districtName(district)}, Kerala` : "Kerala"),
      latitude: f.latitude,
      longitude: f.longitude,
      active: true,
      district,
      created_at: now,
      updated_at: now,
    };
  });
  const seeded: Hospital[] = [
    ...activeList,
    {
      id: activeList.length + 1,
      name: "Kannur District Hospital",
      phone: "+91 497 273 1234",
      email: "desk@kannurdh.demo.in",
      address: "Burnassery, Kannur",
      latitude: 11.8689,
      longitude: 75.3555,
      active: false,
      district: "KNR",
      created_at: now,
      updated_at: now,
    },
  ];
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
  district?: string | null;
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

// ---- Scope and audit (mock mirrors backend/app/routes/admin.py) -----------------------

/** A district admin account (state admin creates them). */
export interface DistrictAdmin {
  id: string;
  name: string;
  email: string;
  district: string;
  isActive: boolean;
}

export interface AuditEntry {
  id: number;
  created_at: string;
  actor_email: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  district: string | null;
  changes: Record<string, unknown>;
}

/** The signed-in admin's district (district admin), or null for the state admin. */
export function mockScope(): string | null {
  return readSessions().admin?.user.district ?? null;
}

const AUDIT_KEY = "accivoice.mock.audit.v1";

function mockAudit(action: string, target_type: string, target_id: string | number, district: string | null | undefined, changes: Record<string, unknown> = {}) {
  const me = readSessions().admin?.user;
  const list: AuditEntry[] = JSON.parse(localStorage.getItem(AUDIT_KEY) ?? "[]");
  list.unshift({
    id: (list[0]?.id ?? 0) + 1,
    created_at: new Date().toISOString(),
    actor_email: me?.email ?? "unknown",
    actor_role: me?.district ? "DISTRICT_ADMIN" : "ADMIN",
    action,
    target_type,
    target_id: String(target_id),
    district: district ?? null,
    changes,
  });
  localStorage.setItem(AUDIT_KEY, JSON.stringify(list.slice(0, 500)));
}

/** {"field": {from, to}} for changed fields (secrets only as "changed"). */
function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[k] === after[k]) continue;
    out[k] = k === "password" ? "changed" : { from: before[k] ?? null, to: after[k] ?? null };
  }
  return out;
}

function inScope(h: Hospital | undefined): h is Hospital {
  const scope = mockScope();
  return Boolean(h) && (!scope || h!.district === scope);
}

function userAction(prefix: string, patch: { password?: string; isActive?: boolean }) {
  const keys = Object.keys(patch);
  if (keys.length === 1 && patch.isActive !== undefined) return `${prefix}.${patch.isActive ? "activated" : "deactivated"}`;
  if (keys.length === 1 && patch.password !== undefined) return `${prefix}.password_reset`;
  return `${prefix}.updated`;
}

function patchChanges(user: { isActive: boolean; district?: string }, patch: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (k === "password") out.password = "changed";
    else if (k === "isActive") out.is_active = { from: user.isActive, to: v };
    else out[k] = { from: (user as Record<string, unknown>)[k] ?? null, to: v };
  }
  return out;
}

const toDistrictAdmin = (u: BackendUser): DistrictAdmin => ({
  id: String(u.id),
  name: u.name,
  email: u.email,
  district: u.district ?? "",
  isActive: u.is_active,
});

// ---- API ------------------------------------------------------------------------------

export const adminApi = {
  /** Hospitals the admin may manage (district admins: own district only, enforced by the backend). */
  async listHospitals(district?: string | null): Promise<Hospital[]> {
    if (!USE_MOCK) return request<Hospital[]>(`/api/admin/hospitals${district ? `?district=${district}` : ""}`);
    await delay(150);
    const scope = mockScope() ?? district;
    return loadHospitals()
      .filter((h) => !scope || h.district === scope)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async getHospital(id: number): Promise<Hospital> {
    if (!USE_MOCK) return request<Hospital>(`/api/admin/hospitals/${id}`);
    await delay(100);
    const h = loadHospitals().find((x) => x.id === id);
    if (!inScope(h)) throw new Error("Hospital not found");
    return h;
  },

  async createHospital(input: HospitalInput): Promise<Hospital> {
    const body = clean(input);
    if (!USE_MOCK) return request<Hospital>("/api/admin/hospitals", { method: "POST", body: JSON.stringify(body) });
    await delay(250);
    const list = loadHospitals();
    checkName(list, input.name);
    const scope = mockScope();
    if (scope && body.district && body.district !== scope)
      throw new Error("District admins can only add hospitals in their own district");
    const district = scope ?? body.district ?? districtFor(body.latitude, body.longitude);
    const now = new Date().toISOString();
    const h: Hospital = { ...(body as HospitalInput), district, id: Math.max(0, ...list.map((x) => x.id)) + 1, created_at: now, updated_at: now };
    saveHospitals([...list, h]);
    mockAudit("hospital.created", "hospital", h.id, h.district, diff({}, { name: h.name, district: h.district, active: h.active }));
    return h;
  },

  async updateHospital(id: number, patch: Partial<HospitalInput>): Promise<Hospital> {
    const body = clean(patch);
    if (!USE_MOCK) return request<Hospital>(`/api/admin/hospitals/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    await delay(200);
    const list = loadHospitals();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0 || !inScope(list[i])) throw new Error("Hospital not found");
    const scope = mockScope();
    if (scope && body.district !== undefined && body.district !== scope)
      throw new Error("District admins cannot move hospitals to another district");
    if (body.name) checkName(list, body.name, id);
    const before = { ...list[i] };
    list[i] = { ...list[i], ...body, updated_at: new Date().toISOString() };
    saveHospitals(list);
    const keys = ["name", "phone", "email", "address", "latitude", "longitude", "active", "district"] as const;
    const changes = diff(
      Object.fromEntries(keys.map((k) => [k, before[k]])),
      Object.fromEntries(keys.map((k) => [k, list[i][k]])),
    );
    if (Object.keys(changes).length) {
      const action = Object.keys(changes).join() === "active" ? (list[i].active ? "hospital.activated" : "hospital.deactivated") : "hospital.updated";
      mockAudit(action, "hospital", id, list[i].district, changes);
    }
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
    mockAudit("hospital_user.created", "user", u.id, hospital.district, { email: { from: null, to: u.email } });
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
    const h = loadHospitals().find((x) => x.id === user.hospitalId);
    mockAudit(userAction("hospital_user", patch), "user", user.id, h?.district, patchChanges(user, patch));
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
    if (mockScope()) throw new Error("Admin role required");
    const u = await authApi.createStaff({ role: "police", ...body });
    mockAudit("police_user.created", "user", u.id, null, { email: { from: null, to: body.email } });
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
    if (mockScope()) throw new Error("Admin role required");
    const u = await authApi.updateStaff(user.id, patch);
    mockAudit(userAction("police_user", patch), "user", user.id, null, patchChanges(user, patch));
    return { ...user, name: u.name, email: u.email, isActive: u.isActive !== false };
  },

  // ---- District admins (state admin only) ------------------------------------------

  async listDistrictAdmins(district?: string | null): Promise<DistrictAdmin[]> {
    if (!USE_MOCK)
      return (await request<BackendUser[]>(`/api/admin/district-admins${district ? `?district=${district}` : ""}`)).map(toDistrictAdmin);
    return (await authApi.listUsers("admin"))
      .filter((u) => u.district && (!district || u.district === district))
      .map((u) => ({ id: u.id, name: u.name, email: u.email, district: u.district!, isActive: u.isActive !== false }))
      .sort((a, b) => a.district.localeCompare(b.district) || a.name.localeCompare(b.name));
  },

  async createDistrictAdmin(input: { name: string; email: string; password: string; district: string }): Promise<DistrictAdmin> {
    if (input.password.length < STAFF_MIN_PASSWORD)
      throw new Error(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    const body = { name: input.name.trim(), email: input.email.trim().toLowerCase(), password: input.password, district: input.district };
    if (!USE_MOCK)
      return toDistrictAdmin(await request<BackendUser>("/api/admin/district-admins", { method: "POST", body: JSON.stringify(body) }));
    if (mockScope()) throw new Error("Admin role required");
    const u = await authApi.createStaff({ role: "admin", ...body });
    mockAudit("district_admin.created", "user", u.id, input.district, {
      email: { from: null, to: body.email },
      district: { from: null, to: input.district },
    });
    return { id: u.id, name: u.name, email: u.email, district: input.district, isActive: true };
  },

  async updateDistrictAdmin(
    user: DistrictAdmin,
    patch: { name?: string; password?: string; isActive?: boolean; district?: string },
  ): Promise<DistrictAdmin> {
    if (patch.password !== undefined && patch.password.length < STAFF_MIN_PASSWORD)
      throw new Error(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    if (!USE_MOCK) {
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.password !== undefined) body.password = patch.password;
      if (patch.isActive !== undefined) body.is_active = patch.isActive;
      if (patch.district !== undefined) body.district = patch.district;
      return toDistrictAdmin(
        await request<BackendUser>(`/api/admin/district-admins/${encodeURIComponent(user.id)}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        }),
      );
    }
    const u = await authApi.updateStaff(user.id, patch);
    mockAudit(userAction("district_admin", patch), "user", user.id, u.district ?? user.district, patchChanges(user, patch));
    return { ...user, name: u.name, isActive: u.isActive !== false, district: u.district ?? user.district };
  },

  // ---- Audit log --------------------------------------------------------------------

  /** Newest first. District admins only ever get their own district's entries. */
  async auditLog(district?: string | null, limit = 200): Promise<AuditEntry[]> {
    if (!USE_MOCK) {
      const q = new URLSearchParams({ limit: String(limit), ...(district ? { district } : {}) });
      return request<AuditEntry[]>(`/api/admin/audit-log?${q}`);
    }
    await delay(100);
    const scope = mockScope() ?? district;
    const list: AuditEntry[] = JSON.parse(localStorage.getItem(AUDIT_KEY) ?? "[]");
    return list.filter((e) => !scope || e.district === scope).slice(0, limit);
  },
};
