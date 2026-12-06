"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import SayAllMic from "@/components/SayAllMic";
import ReportHeader from "@/components/ReportHeader";
import LocationChip from "@/components/LocationChip";
import { createIncident, incidentCoords } from "@/lib/api";
import { isEmail, isPhone, useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useReport } from "@/lib/report-store";
import { type ContactParts, looksLikeFullContact, parseContact } from "@/lib/speech";

const SAVED_KEY = "accivoice.contact.v1";

type Contact = { name: string; phone: string; email: string };

export default function ReporterDetails() {
  const { t, lang } = useT();
  const router = useRouter();
  const { report, ready, update } = useReport();
  const { user } = useAuth("reporter");
  const [form, setForm] = useState<Contact>({ name: "", phone: "", email: "" });
  const [remember, setRemember] = useState(true);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [spoken, setSpoken] = useState<string | null>(null);
  const [vehicleDetails, setVehicleDetails] = useState(
    report.vehicleDetails?.length
      ? report.vehicleDetails
      : (report.analysis?.vehicles ?? []).map((vehicle_type) => ({ vehicle_type, registration_plate: "", description: "" })),
  );

  useEffect(() => {
    if (!report.vehicleDetails?.length && report.analysis?.vehicles.length) {
      setVehicleDetails(report.analysis.vehicles.map((vehicle_type) => ({ vehicle_type, registration_plate: "", description: "" })));
    }
  }, [report.analysis, report.vehicleDetails?.length]);

  useEffect(() => {
    if (ready && !report.analysis) router.replace("/report/listening");
  }, [ready, report.analysis, router]);

  // Prefill: signed-in account → this report → saved on this device.
  useEffect(() => {
    if (!ready) return;
    let saved: Partial<Contact> = {};
    try {
      saved = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "{}");
    } catch {
      /* ignore */
    }
    setForm({
      name: user?.name ?? report.contact?.name ?? saved.name ?? "",
      phone: user?.phone ?? report.contact?.phone ?? saved.phone ?? "",
      email: user?.email ?? report.contact?.email ?? saved.email ?? "",
    });
  }, [ready, user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready || !report.analysis) return null;
  const analysis = report.analysis;

  // The backend needs all three to file the report and send the tracking link.
  const errors = {
    name: !form.name.trim() ? t("details.errName") : null,
    phone: !form.phone.trim() ? t("details.errPhone") : !isPhone(form.phone) ? t("details.errPhoneBad") : null,
    email: !form.email.trim() ? t("details.errEmail") : !isEmail(form.email) ? t("details.errEmailBad") : null,
  };
  const invalid = Boolean(errors.name || errors.phone || errors.email);
  // Without a map position the report still goes through — responders just can't
  // auto-assign the nearest hospital. Never guess a position.
  const unpinned = !incidentCoords({
    location: analysis.location,
    latitude: report.coords?.[0],
    longitude: report.coords?.[1],
  });

  async function submit() {
    if (busy) return;
    setTouched(true);
    if (invalid) return;
    setBusy(true);
    setError(null);
    const contact = { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim().toLowerCase() };
    try {
      const incident = await createIncident({
        ...analysis,
        transcript: report.transcript,
        latitude: report.coords?.[0] ?? null,
        longitude: report.coords?.[1] ?? null,
        location_source: report.coords ? "GPS" : null,
        location_accuracy_m: report.coords ? (report.coordsAccuracy ?? null) : null,
        reporter_name: contact.name,
        reporter_phone: contact.phone,
        reporter_email: contact.email,
        vehicle_details: vehicleDetails.filter((v) => v.registration_plate?.trim() || v.description?.trim()),
      });
      if (remember) localStorage.setItem(SAVED_KEY, JSON.stringify(contact));
      if (!remember) localStorage.removeItem(SAVED_KEY);
      update({ incidentId: incident.id, contact });
      router.push("/report/submitted");
    } catch (e) {
      // Never pretend it was sent — keep the witness here with a clear retry.
      setError(e instanceof Error ? e.message : "Couldn't send the report");
      setBusy(false);
    }
  }

  // Wispr Flow types a whole sentence into whichever field is focused: if a field suddenly
  // receives "name + number/email", split it across the form.
  const set = (k: keyof Contact) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value.length - form[k].length > 8 && looksLikeFullContact(value)) applySpoken(value);
    else setForm((f) => ({ ...f, [k]: value }));
  };

  // One utterance → whichever of name / mobile / email it clearly contained.
  function applySpoken(said: string) {
    const parts: ContactParts = parseContact(said);
    setForm((f) => ({ ...f, ...parts }));
    const label = { name: t("details.name"), phone: t("details.mobile"), email: t("details.email") };
    const after = { ...form, ...parts };
    const filled = (["name", "phone", "email"] as const).filter((k) => parts[k]).map((k) => label[k]);
    const missing = (["name", "phone", "email"] as const).filter((k) => !after[k].trim()).map((k) => label[k]);
    setSpoken(
      !filled.length
        ? t("details.nothing")
        : [t("details.filled", { fields: filled.join(", ") }), missing.length ? t("details.missing", { fields: missing.join(", ") }) : ""]
            .filter(Boolean)
            .join(" "),
    );
  }


  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/report/review", label: t("common.back") }} step={2} />

      <section className="mt-8 flex-1 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">{t("details.title")}</h1>
        <p className="mt-1.5 text-ink-2">
          {t("details.sub")}
        </p>

        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-sm">
          <Icon name="pin" className="h-4 w-4 shrink-0 text-signal" />
          <span className="flex-1 truncate font-semibold">{analysis.location}</span>
          <span className="text-xs font-bold uppercase tracking-wider text-ink-3">{analysis.priority}</span>
        </div>

        {unpinned && (
          <div className="mt-3 space-y-3 rounded-2xl border border-hazard bg-hazard-soft p-4 text-sm">
            <p>
              <b>{t("details.unpinnedQ", { place: analysis.location ?? "" })}</b> {t("details.unpinnedA")}
            </p>
            <LocationChip />
          </div>
        )}

        {analysis.vehicles.length > 0 && (
          <section className="mt-5 space-y-3 rounded-2xl border border-line bg-card p-4">
            <div>
              <h2 className="font-bold">{t("details.vehicleTitle")} <span className="font-normal text-ink-3">({t("details.optional")})</span></h2>
              <p className="mt-1 text-xs text-ink-3">{t("details.vehicleHint")}</p>
            </div>
            {analysis.vehicles.map((vehicle, index) => (
              <div key={`${vehicle}-${index}`} className="space-y-2 rounded-xl bg-page p-3">
                <p className="text-sm font-semibold capitalize">{vehicle}</p>
                <input
                  value={vehicleDetails[index]?.registration_plate ?? ""}
                  onChange={(e) => {
                    const next = vehicleDetails.map((item, i) => i === index ? { ...item, vehicle_type: vehicle, registration_plate: e.target.value } : item);
                    setVehicleDetails(next);
                    update({ vehicleDetails: next });
                  }}
                  className={inputCls}
                  maxLength={16}
                  placeholder={t("details.vehiclePlate")}
                  aria-label={`${vehicle} registration plate`}
                />
                <input
                  value={vehicleDetails[index]?.description ?? ""}
                  onChange={(e) => {
                    const next = vehicleDetails.map((item, i) => i === index ? { ...item, vehicle_type: vehicle, description: e.target.value } : item);
                    setVehicleDetails(next);
                    update({ vehicleDetails: next });
                  }}
                  className={inputCls}
                  maxLength={160}
                  placeholder={t("details.vehicleDescription")}
                  aria-label={`${vehicle} description`}
                />
              </div>
            ))}
          </section>
        )}

        <div className="mt-5">
          <SayAllMic lang={lang === "ml" ? "ml-IN" : "en-IN"} onDone={applySpoken} />
          {spoken && (
            <p role="status" className="mt-2 rounded-xl bg-go-soft px-3 py-2 text-sm font-medium text-go">
              {spoken}
            </p>
          )}
          <p className="mt-2 flex items-start gap-2 text-xs text-ink-3">
            <Icon name="mic" className="mt-px h-3.5 w-3.5 shrink-0 text-signal" />
            {t("details.voiceHint")}
          </p>
        </div>
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          noValidate
        >
          <Field label={t("details.name")} hint={t("details.nameHint")} error={touched ? errors.name : null}>
            <input value={form.name} onChange={set("name")} autoComplete="name" className={inputCls} placeholder={t("details.namePh")} />
          </Field>
          <Field label={t("details.mobile")} hint={t("details.mobileHint")} error={touched ? errors.phone : null}>
            <input
              value={form.phone}
              onChange={set("phone")}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              className={inputCls}
              placeholder="98xxxxxxxx or +44…"
              aria-invalid={Boolean(touched && errors.phone)}
            />
          </Field>
          <Field label={t("details.email")} hint={t("details.emailHint")} error={touched ? errors.email : null}>
            <input
              value={form.email}
              onChange={set("email")}
              type="email"
              inputMode="email"
              autoComplete="email"
              className={inputCls}
              placeholder="you@example.com"
              aria-invalid={Boolean(touched && errors.email)}
            />
          </Field>

          <label className="flex items-center gap-2.5 pt-1 text-sm text-ink-2">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-ink)]"
            />
            {t("details.remember")}
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-signal-soft p-3 text-sm font-medium text-signal-deep">
              {error} {t("details.notSent")}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-go py-[18px] text-lg font-bold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)] transition active:translate-y-px disabled:opacity-60"
          >
            {busy ? t("details.sending") : (
              <>
                <Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> {t("details.submit")}
              </>
            )}
          </button>
        </form>

      </section>

      <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-3">
        {t("details.privacy")}
      </p>
    </main>
  );
}

const inputCls =
  "w-full rounded-xl border-2 border-line bg-card px-4 py-3.5 text-lg outline-none transition placeholder:text-ink-3/60 focus:border-ink aria-[invalid=true]:border-signal";

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  const { t } = useT();
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="text-sm font-bold">{label}</span>
        <span className="text-[11px] text-ink-3">{t("details.required")}</span>
      </span>
      <span className="mt-1.5 block">{children}</span>
      <span className={`mt-1 block text-xs ${error ? "font-semibold text-signal" : "text-ink-3"}`}>{error ?? hint}</span>
    </label>
  );
}
