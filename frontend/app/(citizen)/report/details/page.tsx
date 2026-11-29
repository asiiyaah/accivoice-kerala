"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import FieldMic from "@/components/FieldMic";
import Icon from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";
import LocationChip from "@/components/LocationChip";
import { createIncident, incidentCoords } from "@/lib/api";
import { isEmail, isPhone, useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useReport } from "@/lib/report-store";
import { spokenEmail, spokenName, spokenPhone } from "@/lib/speech";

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
        reporter_name: contact.name,
        reporter_phone: contact.phone,
        reporter_email: contact.email,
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

  const set = (k: keyof Contact) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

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

        <p className="mt-5 flex items-start gap-2 text-sm text-ink-2">
          <Icon name="mic" className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
          {t("details.voiceHint")}
        </p>
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          noValidate
        >
          <Field label={t("details.name")} hint={t("details.nameHint")} error={touched ? errors.name : null}>
            <span className="relative block">
              <input value={form.name} onChange={set("name")} autoComplete="name" className={inputCls} placeholder={t("details.namePh")} />
              <FieldMic
                lang={lang === "ml" ? "ml-IN" : "en-IN"}
                label={t("details.sayName")}
                onResult={(said) => setForm((f) => ({ ...f, name: spokenName(said) }))}
              />
            </span>
          </Field>
          <Field label={t("details.mobile")} hint={t("details.mobileHint")} error={touched ? errors.phone : null}>
            <span className="relative block">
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
            <FieldMic lang="en-IN" label={t("details.sayPhone")} onResult={(said) => setForm((f) => ({ ...f, phone: spokenPhone(said) }))} />
            </span>
          </Field>
          <Field label={t("details.email")} hint={t("details.emailHint")} error={touched ? errors.email : null}>
            <span className="relative block">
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
            <FieldMic lang="en-IN" label={t("details.sayEmail")} onResult={(said) => setForm((f) => ({ ...f, email: spokenEmail(said) }))} />
            </span>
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
  "w-full rounded-xl border-2 border-line bg-card py-3.5 pl-4 pr-14 text-lg outline-none transition placeholder:text-ink-3/60 focus:border-ink aria-[invalid=true]:border-signal";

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
