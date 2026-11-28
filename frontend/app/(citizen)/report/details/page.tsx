"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";
import LocationChip from "@/components/LocationChip";
import { createIncident, incidentCoords } from "@/lib/api";
import { isEmail, isPhone, useAuth } from "@/lib/auth";
import { useReport } from "@/lib/report-store";

const SAVED_KEY = "accivoice.contact.v1";

type Contact = { name: string; phone: string; email: string };

export default function ReporterDetails() {
  const router = useRouter();
  const { report, ready, update } = useReport();
  const { user } = useAuth("reporter");
  const [form, setForm] = useState<Contact>({ name: "", phone: "", email: "" });
  const [remember, setRemember] = useState(true);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const errors = {
    phone: form.phone.trim() && !isPhone(form.phone) ? "Enter a 10-digit mobile number" : null,
    email: form.email.trim() && !isEmail(form.email) ? "Enter a valid email address" : null,
  };
  const invalid = Boolean(errors.phone || errors.email);
  // A report must be placed on the map; never guess a position.
  const needsLocation = !incidentCoords({
    location: analysis.location,
    latitude: report.coords?.[0],
    longitude: report.coords?.[1],
  });

  async function submit(withContact: boolean) {
    if (busy || needsLocation) return;
    if (withContact) {
      setTouched(true);
      if (invalid) return;
    }
    setBusy(true);
    setError(null);
    const contact = withContact
      ? { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim().toLowerCase() }
      : null;
    try {
      const incident = await createIncident({
        ...analysis,
        transcript: report.transcript,
        latitude: report.coords?.[0] ?? null,
        longitude: report.coords?.[1] ?? null,
        reporter_name: contact?.name || null,
        reporter_phone: contact?.phone || null,
        reporter_email: contact?.email || null,
      });
      if (contact && remember) localStorage.setItem(SAVED_KEY, JSON.stringify(contact));
      if (!remember) localStorage.removeItem(SAVED_KEY);
      update({ incidentId: incident.id, contact });
      router.push("/report/submitted");
    } catch (e) {
      // Never pretend it was sent — keep the witness here with a clear retry.
      setError(e instanceof Error ? e.message : "Couldn't send the report");
      setBusy(false);
    }
  }

  const set = (k: keyof Contact) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/report/review", label: "Back" }} step={2} />

      <section className="mt-8 flex-1 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">Almost done.</h1>
        <p className="mt-1.5 text-ink-2">
          Where should we send tracking updates? <b className="text-ink">Optional</b> — you can submit without
          them.
        </p>

        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-sm">
          <Icon name="pin" className="h-4 w-4 shrink-0 text-signal" />
          <span className="flex-1 truncate font-semibold">{analysis.location}</span>
          <span className="text-xs font-bold uppercase tracking-wider text-ink-3">{analysis.priority}</span>
        </div>

        {needsLocation && (
          <div role="alert" className="mt-3 space-y-3 rounded-2xl border-2 border-hazard bg-hazard-soft p-4 text-sm">
            <p>
              <b>We can&apos;t pin &ldquo;{analysis.location}&rdquo; on the map.</b> Share your location so responders can
              find the accident — or go back and name a nearby junction or landmark.
            </p>
            <LocationChip />
          </div>
        )}

        <form
          className="mt-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(true);
          }}
          noValidate
        >
          <Field label="Name" hint="So responders know who reported it">
            <input value={form.name} onChange={set("name")} autoComplete="name" className={inputCls} placeholder="Your name" />
          </Field>
          <Field label="Mobile" hint="Responders may call you for directions" error={touched ? errors.phone : null}>
            <input
              value={form.phone}
              onChange={set("phone")}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              className={inputCls}
              placeholder="98xxxxxxxx"
              aria-invalid={Boolean(touched && errors.phone)}
            />
          </Field>
          <Field label="Email" hint="We'll send your tracking link here" error={touched ? errors.email : null}>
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
            Remember these details on this device
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-signal-soft p-3 text-sm font-medium text-signal-deep">
              {error} Your report was <b>not</b> sent — please try again. If someone is in danger, call 112.
            </p>
          )}

          <button
            type="submit"
            disabled={busy || needsLocation}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-go py-[18px] text-lg font-bold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)] transition active:translate-y-px disabled:opacity-60"
          >
            {busy ? "Sending report…" : (
              <>
                <Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Submit report
              </>
            )}
          </button>
        </form>

        <button
          type="button"
          onClick={() => submit(false)}
          disabled={busy || needsLocation}
          className="mt-3 w-full py-2.5 text-center text-sm font-semibold text-ink-2 underline-offset-4 hover:underline"
        >
          Skip — submit without contact details
        </button>
      </section>

      <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-3">
        Your details are only shared with responders for this incident.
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
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="text-sm font-bold">{label}</span>
        <span className="text-[11px] text-ink-3">optional</span>
      </span>
      <span className="mt-1.5 block">{children}</span>
      <span className={`mt-1 block text-xs ${error ? "font-semibold text-signal" : "text-ink-3"}`}>{error ?? hint}</span>
    </label>
  );
}
