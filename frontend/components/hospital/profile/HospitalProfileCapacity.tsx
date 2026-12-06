"use client";

import { useState } from "react";
import type { Hospital } from "@/lib/admin";

export interface HospitalProfileValue {
  name: string;
  phone: string | null;
  email: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export interface HospitalCapacityValue {
  emergencyAvailable: number | null;
  icuAvailable: number | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Presentation only: persistence and authenticated hospital scoping come from the caller/API. */
export default function HospitalProfileCapacity({
  profile,
  capacity,
  onSaveProfile,
  onSaveCapacity,
}: {
  profile: Hospital;
  capacity: HospitalCapacityValue | null;
  onSaveProfile: (value: HospitalProfileValue) => Promise<void>;
  onSaveCapacity: (value: Pick<HospitalCapacityValue, "emergencyAvailable" | "icuAvailable">) => Promise<void>;
}) {
  const [profileValue, setProfileValue] = useState<HospitalProfileValue>({
    name: profile.name,
    phone: profile.phone,
    email: profile.email,
    address: profile.address,
    latitude: profile.latitude,
    longitude: profile.longitude,
  });
  const [emergency, setEmergency] = useState(capacity?.emergencyAvailable?.toString() ?? "");
  const [icu, setIcu] = useState(capacity?.icuAvailable?.toString() ?? "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [capacityBusy, setCapacityBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [capacityMessage, setCapacityMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [capacityError, setCapacityError] = useState<string | null>(null);
  const input = "mt-1.5 w-full rounded-xl border border-night-line bg-night px-3 py-2.5 text-sm text-white outline-none focus:border-white/60";

  const setProfileField = (key: keyof HospitalProfileValue, value: string) => {
    setProfileMessage(null);
    setProfileValue((current) => {
      switch (key) {
        case "name": return { ...current, name: value };
        case "phone": return { ...current, phone: value || null };
        case "email": return { ...current, email: value || null };
        case "address": return { ...current, address: value };
        case "latitude": return { ...current, latitude: value.trim() ? Number(value) : null };
        case "longitude": return { ...current, longitude: value.trim() ? Number(value) : null };
      }
    });
  };

  const latitudeInvalid = profileValue.latitude !== null && (!Number.isFinite(profileValue.latitude) || profileValue.latitude < -90 || profileValue.latitude > 90);
  const longitudeInvalid = profileValue.longitude !== null && (!Number.isFinite(profileValue.longitude) || profileValue.longitude < -180 || profileValue.longitude > 180);
  const coordinatesUnpaired = (profileValue.latitude === null) !== (profileValue.longitude === null);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileValue.name.trim() || latitudeInvalid || longitudeInvalid || coordinatesUnpaired || profileBusy) return;
    setProfileBusy(true);
    setProfileError(null);
    setProfileMessage(null);
    try {
      await onSaveProfile({ ...profileValue, name: profileValue.name.trim() });
      setProfileMessage("Profile saved");
    } catch (reason) {
      setProfileError(reason instanceof Error ? reason.message : "Could not save hospital profile");
    } finally {
      setProfileBusy(false);
    }
  }

  async function saveCapacity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const emergencyValue = emergency.trim() ? Number(emergency) : null;
    const icuValue = icu.trim() ? Number(icu) : null;
    if (
      capacityBusy ||
      (emergencyValue !== null && (!Number.isInteger(emergencyValue) || emergencyValue < 0)) ||
      (icuValue !== null && (!Number.isInteger(icuValue) || icuValue < 0))
    ) return;
    setCapacityBusy(true);
    setCapacityError(null);
    setCapacityMessage(null);
    try {
      await onSaveCapacity({ emergencyAvailable: emergencyValue, icuAvailable: icuValue });
      setCapacityMessage("Capacity saved");
    } catch (reason) {
      setCapacityError(reason instanceof Error ? reason.message : "Could not save capacity");
    } finally {
      setCapacityBusy(false);
    }
  }

  const emergencyInvalid = emergency.trim() !== "" && (!Number.isInteger(Number(emergency)) || Number(emergency) < 0);
  const icuInvalid = icu.trim() !== "" && (!Number.isInteger(Number(icu)) || Number(icu) < 0);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-night-line bg-night-2 p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="font-display text-lg font-bold">Hospital profile</h2>
          <p className="mt-1 text-xs text-white/45">Update contact and location details attached to this hospital profile.</p>
        </div>
        <form onSubmit={saveProfile} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-bold text-white/70">Hospital name
              <input required value={profileValue.name} onChange={(event) => setProfileField("name", event.target.value)} className={input} />
            </label>
            <label className="text-xs font-bold text-white/70">Phone
              <input type="tel" value={profileValue.phone ?? ""} onChange={(event) => setProfileField("phone", event.target.value)} className={input} />
            </label>
            <label className="text-xs font-bold text-white/70">Email
              <input type="email" value={profileValue.email ?? ""} onChange={(event) => setProfileField("email", event.target.value)} className={input} />
            </label>
            <label className="text-xs font-bold text-white/70">Address
              <input value={profileValue.address} onChange={(event) => setProfileField("address", event.target.value)} className={input} />
            </label>
            <label className="text-xs font-bold text-white/70">Latitude
              <input type="number" step="any" value={profileValue.latitude ?? ""} onChange={(event) => setProfileField("latitude", event.target.value)} className={input} aria-invalid={latitudeInvalid || coordinatesUnpaired} />
            </label>
            <label className="text-xs font-bold text-white/70">Longitude
              <input type="number" step="any" value={profileValue.longitude ?? ""} onChange={(event) => setProfileField("longitude", event.target.value)} className={input} aria-invalid={longitudeInvalid || coordinatesUnpaired} />
            </label>
          </div>
          {(latitudeInvalid || longitudeInvalid || coordinatesUnpaired) && <p role="alert" className="text-xs text-red-300">Enter valid latitude and longitude together.</p>}
          {profileError && <p role="alert" className="rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{profileError}</p>}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={profileBusy || !profileValue.name.trim() || latitudeInvalid || longitudeInvalid || coordinatesUnpaired} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-night disabled:opacity-40">
              {profileBusy ? "Saving…" : "Save profile"}
            </button>
            {profileMessage && <span role="status" className="text-sm text-emerald-300">{profileMessage}</span>}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-night-line bg-night-2 p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="font-display text-lg font-bold">Available capacity</h2>
          <p className="mt-1 text-xs leading-relaxed text-white/45">Manually reported availability only. These values do not represent a real-time bed-management integration.</p>
        </div>
        <form onSubmit={saveCapacity} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-bold text-white/70">Emergency capacity available
              <input type="number" min="0" step="1" inputMode="numeric" value={emergency} onChange={(event) => { setCapacityMessage(null); setEmergency(event.target.value); }} className={input} aria-invalid={emergencyInvalid} />
            </label>
            <label className="text-xs font-bold text-white/70">ICU capacity available
              <input type="number" min="0" step="1" inputMode="numeric" value={icu} onChange={(event) => { setCapacityMessage(null); setIcu(event.target.value); }} className={input} aria-invalid={icuInvalid} />
            </label>
          </div>
          {(emergencyInvalid || icuInvalid) && <p role="alert" className="text-xs text-red-300">Enter whole numbers zero or greater.</p>}
          {capacity?.updatedAt && (
            <p className="text-xs text-white/45">
              Last updated <time dateTime={capacity.updatedAt}>{capacity.updatedAt}</time>{capacity.updatedBy ? ` by ${capacity.updatedBy}` : ""}
            </p>
          )}
          {capacityError && <p role="alert" className="rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{capacityError}</p>}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={capacityBusy || emergencyInvalid || icuInvalid} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-night disabled:opacity-40">
              {capacityBusy ? "Saving…" : "Save capacity"}
            </button>
            {capacityMessage && <span role="status" className="text-sm text-emerald-300">{capacityMessage}</span>}
          </div>
        </form>
      </section>
    </div>
  );
}
