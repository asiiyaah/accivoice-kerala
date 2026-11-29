"use client";

import { useState } from "react";
import DistrictSelect from "@/components/admin/DistrictSelect";
import { isEmail, useAuth } from "@/lib/auth";
import { districtFor, districtName } from "@/lib/districts";
import type { Hospital, HospitalInput } from "@/lib/admin";

const EMPTY: HospitalInput = { name: "", phone: null, email: null, address: "", latitude: null, longitude: null, active: true, district: null };

/** Create / edit a hospital. Coordinates are what make automatic assignment possible. */
export default function HospitalForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: Hospital;
  submitLabel: string;
  onSubmit: (input: HospitalInput) => Promise<void>;
}) {
  const [f, setF] = useState({
    name: initial?.name ?? EMPTY.name,
    phone: initial?.phone ?? "",
    email: initial?.email ?? "",
    address: initial?.address ?? "",
    latitude: initial?.latitude != null ? String(initial.latitude) : "",
    longitude: initial?.longitude != null ? String(initial.longitude) : "",
    active: initial?.active ?? true,
    district: initial?.district ?? "",
  });
  const { user } = useAuth("admin");
  const ownDistrict = user?.district; // district admins are locked to their district
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const lat = num(f.latitude);
  const lng = num(f.longitude);
  const errors = {
    name: !f.name.trim() ? "Hospital name is required" : null,
    email: f.email.trim() && !isEmail(f.email) ? "Enter a valid email" : null,
    latitude: lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90) ? "Between -90 and 90" : null,
    longitude: lng !== null && (Number.isNaN(lng) || lng < -180 || lng > 180) ? "Between -180 and 180" : null,
    pair: (lat === null) !== (lng === null) ? "Enter both latitude and longitude" : null,
  };
  const invalid = Object.values(errors).some(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (invalid || busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await onSubmit({
        name: f.name,
        phone: f.phone.trim() || null,
        email: f.email.trim() || null,
        address: f.address,
        latitude: lat,
        longitude: lng,
        active: f.active,
        // State admin: chosen district, or derived from the location by the server.
        district: ownDistrict ?? (f.district || null),
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the hospital");
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setSaved(false);
    setF((x) => ({ ...x, [k]: e.target.value }));
  };
  const input = "w-full rounded-xl border border-night-line bg-night px-3.5 py-2.5 text-sm outline-none focus:border-white/60";

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Hospital name" error={errors.name}>
          <input value={f.name} onChange={set("name")} className={input} placeholder="Sunrise Hospital, Kakkanad" />
        </Field>
        <Field label="Address">
          <input value={f.address} onChange={set("address")} className={input} placeholder="Seaport–Airport Rd, Kakkanad" />
        </Field>
        <Field label="Phone" hint="Optional">
          <input value={f.phone} onChange={set("phone")} type="tel" className={input} placeholder="+91 484 …" />
        </Field>
        <Field label="Notification email" hint="Assignment alerts are sent here" error={errors.email}>
          <input value={f.email} onChange={set("email")} type="email" className={input} placeholder="emergency@hospital.in" />
        </Field>
        <Field label="Latitude" error={errors.latitude ?? errors.pair}>
          <input value={f.latitude} onChange={set("latitude")} inputMode="decimal" className={input} placeholder="10.0152" />
        </Field>
        <Field label="Longitude" error={errors.longitude} hint="Needed for automatic nearest-hospital assignment">
          <input value={f.longitude} onChange={set("longitude")} inputMode="decimal" className={input} placeholder="76.3578" />
        </Field>
      </div>

      <div className="grid gap-2 md:grid-cols-2 md:items-end">
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-white/70">District</span>
          {ownDistrict ? (
            <input value={`${districtName(ownDistrict)} (your district)`} disabled className={input + " opacity-70"} />
          ) : (
            <DistrictSelect
              value={f.district}
              onChange={(code) => {
                setSaved(false);
                setF((x) => ({ ...x, district: code }));
              }}
              allLabel="Automatic — from the location"
              className="w-full"
            />
          )}
        </label>
        <p className="text-[11px] text-white/35 md:pb-3">
          {ownDistrict
            ? "You can only add and manage hospitals in your district."
            : !f.district && lat !== null && lng !== null && !errors.latitude && !errors.longitude
              ? `From the location: ${districtName(districtFor(lat, lng))}.`
              : "Decides which district admin manages it. Never affects which hospital an emergency goes to."}
        </p>
      </div>

      <label className="flex items-center gap-3 rounded-xl border border-night-line p-3 text-sm">
        <input
          type="checkbox"
          checked={f.active}
          onChange={(e) => {
            setSaved(false);
            setF((x) => ({ ...x, active: e.target.checked }));
          }}
          className="h-4 w-4 accent-white"
        />
        <span>
          <b>Active</b> — receives new incidents and its staff can sign in
        </span>
      </label>

      {error && <p role="alert" className="rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy || invalid} className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-night disabled:opacity-40">
          {busy ? "Saving…" : submitLabel}
        </button>
        {saved && <span className="text-sm text-emerald-300" aria-live="polite">Saved</span>}
      </div>
    </form>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-white/70">{label}</span>
      {children}
      {(error || hint) && <span className={`mt-1 block text-[11px] ${error ? "font-semibold text-red-300" : "text-white/35"}`}>{error ?? hint}</span>}
    </label>
  );
}
