"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";
import VoiceButton, { type VoiceLang, useSpeechSupported } from "@/components/VoiceButton";
import Waveform from "@/components/Waveform";
import { SignInRequiredError, analyze } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { isFresh, locateNow } from "@/lib/locate";
import { useReport } from "@/lib/report-store";

export default function Listening() {
  const router = useRouter();
  const { t, lang: uiLang } = useT();

  const { report, ready, update } = useReport();
  const [text, setText] = useState("");
  const [lang, setLang] = useState<VoiceLang>("ml-IN");
  // Speech recognition follows the interface language (still switchable here).
  useEffect(() => setLang(uiLang === "ml" ? "ml-IN" : "en-IN"), [uiLang]);
  const [micOn, setMicOn] = useState(false);
  const [typing, setTyping] = useState(false); // text arriving (e.g. from Wispr Flow)
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [wisprHint, setWisprHint] = useState(true);
  const micSupported = useSpeechSupported();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const baseRef = useRef(""); // text present before the current mic session
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Restore a transcript if the witness comes back from the review screen.
  useEffect(() => {
    if (ready && report.transcript) setText(report.transcript);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the text box focused so Wispr Flow dictation lands in it.
  useEffect(() => textRef.current?.focus(), []);

  // Ask for the accident position now (one browser prompt, never blocks speaking) unless a
  // recent one is already known. GPS is far more exact than a place name.
  useEffect(() => {
    if (ready && !isFresh(report.coordsAt)) locateNow((l) => update(l));
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!micOn) return;
    setSeconds(0);
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [micOn]);

  const pulse = useCallback(() => {
    setTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(false), 1200);
  }, []);

  const onListeningChange = useCallback((on: boolean) => {
    setMicOn(on);
    if (on) baseRef.current = textRef.current?.value.trim() ?? "";
  }, []);

  const onTranscript = useCallback(
    (spoken: string) => {
      setText(baseRef.current ? `${baseRef.current} ${spoken}` : spoken);
      pulse();
    },
    [pulse],
  );

  async function submit() {
    const transcript = text.trim();
    if (!transcript || busy) return;
    setBusy(true);
    setError(null);
    setNeedsSignIn(false);
    // Keep their words if they have to leave this screen (e.g. to sign in).
    update({ transcript });
    try {
      const analysis = await analyze(transcript);
      update({ transcript, analysis, incidentId: null });
      router.push("/report/review");
    } catch (e) {
      setNeedsSignIn(e instanceof SignInRequiredError);
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  const active = micOn || typing;
  const showWisprHint = wisprHint && !text.trim() && !micOn;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <main className="relative flex flex-1 flex-col">
      {showWisprHint && (
        <div
          role="status"
          // Keep focus in the text box: Wispr Flow types into whatever is focused.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-16 z-30 mx-auto w-full max-w-sm animate-rise overflow-hidden rounded-2xl border border-hazard/60 bg-ink text-white shadow-[0_18px_40px_-12px_rgb(23_20_15/0.55)]"
        >
          <div className="hazard h-1.5" aria-hidden />
          <div className="flex gap-3 p-4">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-hazard text-night">
              <Icon name="mic" className="h-5 w-5" strokeWidth={2.3} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-bold leading-tight text-white">{t("listen.wisprTitle")}</p>
              <p className="mt-1 text-sm leading-snug text-white/75">{t("listen.wisprHow")}</p>
              <div className="mt-2.5 flex items-center justify-between gap-3">
                <p className="text-xs text-white/50">{micSupported ? t("listen.wisprNo") : t("listen.wisprNoMic")}</p>
                <button
                  type="button"
                  onClick={() => {
                    setWisprHint(false);
                    textRef.current?.focus();
                  }}
                  className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-night"
                >
                  {t("listen.wisprOk")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-1 flex-col">
        <ReportHeader
          back={{ href: "/report" }}
          step={0}
          hideLang
          right={<LangToggle lang={lang} onChange={setLang} disabled={micOn} />}
        />

        <section className="mt-8 flex flex-1 flex-col">
          <div className="flex items-center justify-between">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]">
              <span className={`h-2 w-2 rounded-full ${active ? "animate-pulse bg-signal" : "bg-ink/25"}`} />
              <span className={active ? "text-ink" : "text-ink-3"}>
                {busy ? t("listen.understanding") : active ? t("listen.listening") : t("listen.ready")}
              </span>
            </p>
            <p className="font-mono text-xs text-ink-3">
              {micOn ? clock : words === 1 ? t("listen.word") : t("listen.words", { n: words })}
            </p>
          </div>

          <h1 className="mt-3 font-display text-[32px] font-bold leading-[1.05] tracking-tight">
            {text ? t("listen.keepGoing") : t("listen.what")}
          </h1>

          <div className="mt-5">
            <Waveform active={active && !busy} />
          </div>

          <label htmlFor="transcript" className="sr-only">Your description</label>
          <textarea
            id="transcript"
            ref={textRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              pulse();
            }}
            placeholder={t("listen.placeholder")}
            className="mt-5 min-h-44 flex-1 resize-none bg-transparent font-display text-[22px] leading-snug text-ink caret-signal outline-none placeholder:text-ink-3/50"
          />

          {!micSupported && !showWisprHint && (
            <p className="mt-2 flex items-start gap-2 rounded-xl border border-line bg-card px-3 py-2.5 text-xs leading-relaxed text-ink-2">
              <Icon name="mic" className="mt-px h-3.5 w-3.5 shrink-0 text-signal" />
              <span>{t("voice.unsupported")}</span>
            </p>
          )}

          {error && (
            <div role="alert" className="mt-3 rounded-xl bg-signal-soft p-3 text-sm font-medium text-signal-deep">
              <p>{needsSignIn ? t("listen.signInNeeded") : error}</p>
              {needsSignIn && (
                <>
                  <p className="mt-1 opacity-80">{t("listen.kept")}</p>
                  <div className="mt-2.5 flex gap-2">
                    <Link
                      href="/login?next=/report/listening"
                      className="rounded-lg bg-ink px-3 py-2 text-xs font-bold text-white"
                    >
                      {t("common.signIn")}
                    </Link>
                    <Link href="/create-account" className="rounded-lg border border-ink/30 px-3 py-2 text-xs font-bold text-ink">
                      {t("listen.createAccount")}
                    </Link>
                    <a href="tel:112" className="ml-auto rounded-lg bg-signal px-3 py-2 text-xs font-bold text-white">
                      {t("common.call112")}
                    </a>
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        <div className="mt-6 flex items-center gap-4">
          <VoiceButton
            size="md"
            lang={lang}
            onTranscript={onTranscript}
            onListeningChange={onListeningChange}
          />
          <button
            type="button"
            onClick={submit}
            disabled={!text.trim() || busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-signal py-[18px] text-lg font-bold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.22)] transition active:translate-y-px disabled:bg-paper-2 disabled:text-ink-3 disabled:shadow-none"
          >
            {busy ? (
              <>
                <Spinner /> {t("listen.understandingDots")}
              </>
            ) : (
              <>
                {t("listen.done")} <Icon name="arrow" className="h-5 w-5" />
              </>
            )}
          </button>
        </div>
        {text && !busy && (
          <button
            type="button"
            onClick={() => {
              setText("");
              textRef.current?.focus();
            }}
            className="mt-3 self-center text-xs font-semibold text-ink-3 underline-offset-4 hover:underline"
          >
            {t("listen.clear")}
          </button>
        )}
      </div>
    </main>
  );
}

function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />;
}

function LangToggle({
  lang,
  onChange,
  disabled,
}: {
  lang: VoiceLang;
  onChange: (l: VoiceLang) => void;
  disabled?: boolean;
}) {
  const { t } = useT();
  const opts: { value: VoiceLang; label: string }[] = [
    { value: "ml-IN", label: "മലയാളം" },
    { value: "en-IN", label: "English" },
  ];
  return (
    <div role="radiogroup" aria-label={t("listen.speechLang")} className="flex rounded-full bg-card p-1 text-xs ring-1 ring-line">
      {opts.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={lang === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-3 py-1.5 font-bold transition ${
            lang === o.value ? "bg-ink text-white" : "text-ink-3"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
