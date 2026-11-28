"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BackLink from "@/components/BackLink";
import VoiceButton, { type VoiceLang } from "@/components/VoiceButton";
import { analyze } from "@/lib/api";
import { useReport } from "@/lib/report-store";

export default function Listening() {
  const router = useRouter();
  const { report, ready, update } = useReport();
  const [text, setText] = useState("");
  const [lang, setLang] = useState<VoiceLang>("ml-IN");
  const [micOn, setMicOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const baseRef = useRef(""); // text present before the current mic session

  // Restore a transcript if the witness comes back from the review screen.
  useEffect(() => {
    if (ready && report.transcript) setText(report.transcript);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the text box focused so Wispr Flow dictation lands in it.
  useEffect(() => textRef.current?.focus(), []);

  const onListeningChange = useCallback((on: boolean) => {
    setMicOn(on);
    if (on) baseRef.current = textRef.current?.value.trim() ?? "";
  }, []);

  const onTranscript = useCallback((spoken: string) => {
    setText(baseRef.current ? `${baseRef.current} ${spoken}` : spoken);
  }, []);

  async function submit() {
    const transcript = text.trim();
    if (!transcript || busy) return;
    setBusy(true);
    setError(null);
    try {
      const analysis = await analyze(transcript);
      update({ transcript, analysis, incidentId: null });
      router.push("/report/review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  const listening = micOn || text.length > 0;

  return (
    <main className="flex flex-1 flex-col">
      <div className="flex items-center justify-between">
        <BackLink href="/report" />
        <LangToggle lang={lang} onChange={setLang} disabled={micOn} />
      </div>

      <section className="mt-4 flex flex-1 flex-col gap-4">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            {listening && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />}
            <span className={`relative inline-flex h-3 w-3 rounded-full ${listening ? "bg-red-600" : "bg-slate-300"}`} />
          </span>
          <h1 className="text-2xl font-extrabold">{micOn ? "Listening…" : "Speak now"}</h1>
        </div>
        <p className="-mt-2 text-sm text-slate-600">
          Use Wispr Flow or tap the mic, and describe what happened. Your words appear below.
        </p>

        <label htmlFor="transcript" className="sr-only">Your description</label>
        <textarea
          id="transcript"
          ref={textRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="“Kakkanad junctioninte aduthu oru accident undayi…”"
          className="min-h-48 flex-1 resize-none rounded-2xl border-2 border-slate-200 bg-white p-4 text-lg leading-relaxed shadow-inner outline-none focus:border-red-400"
        />

        <div className="flex justify-center py-2">
          <VoiceButton lang={lang} onTranscript={onTranscript} onListeningChange={onListeningChange} />
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
      </section>

      <div className="mt-4 flex gap-3">
        {text && (
          <button
            type="button"
            onClick={() => setText("")}
            disabled={busy}
            className="rounded-2xl border border-slate-300 bg-white px-5 py-5 font-semibold text-slate-700"
          >
            Clear
          </button>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={!text.trim() || busy}
          className="flex-1 rounded-2xl bg-red-600 py-5 text-xl font-bold text-white shadow-lg transition active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none"
        >
          {busy ? "Understanding…" : "Done speaking →"}
        </button>
      </div>
    </main>
  );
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
  const opts: { value: VoiceLang; label: string }[] = [
    { value: "ml-IN", label: "മലയാളം" },
    { value: "en-IN", label: "English" },
  ];
  return (
    <div role="radiogroup" aria-label="Speech language" className="flex rounded-full bg-slate-200 p-1 text-sm">
      {opts.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={lang === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-3 py-1 font-semibold ${lang === o.value ? "bg-white shadow" : "text-slate-600"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
