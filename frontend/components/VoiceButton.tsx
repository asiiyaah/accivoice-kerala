"use client";

import { useT } from "@/lib/i18n";
/**
 * Basic mic button using the browser Web Speech API.
 * This uses the browser's optional Web Speech API. Wispr Flow, when installed,
 * is a separate dictation app that types into the focused report field; this
 * component does not detect, invoke, or depend on Wispr Flow.
 *
 * Contract (keep stable if replacing): onTranscript(text) is called with the
 * full recognised text so far; onListeningChange reports start/stop.
 */
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

export type VoiceLang = "ml-IN" | "en-IN";

interface Props {
  onTranscript: (text: string) => void;
  onListeningChange?: (listening: boolean) => void;
  lang?: VoiceLang;
  size?: "lg" | "md";
  label?: string;
  tone?: "light" | "dark";
}

// Minimal typings — the Web Speech API isn't in TypeScript's DOM lib.
interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}
type RecognitionCtor = new () => Recognition;

function getRecognition(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Whether this browser has built-in speech recognition (Chrome, Edge, Safari; not Firefox). */
export function useSpeechSupported(): boolean {
  const [ok, setOk] = useState(true);
  useEffect(() => setOk(getRecognition() !== null), []);
  return ok;
}

export default function VoiceButton({
  onTranscript,
  onListeningChange,
  lang = "en-IN",
  size = "lg",
  label,
  tone = "light",
}: Props) {
  const [supported, setSupported] = useState(true);
  const { t } = useT();
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const finalRef = useRef("");

  useEffect(() => {
    setSupported(getRecognition() !== null);
    return () => recRef.current?.stop();
  }, []);

  useEffect(() => onListeningChange?.(listening), [listening, onListeningChange]);

  function start() {
    const Ctor = getRecognition();
    if (!Ctor) return;
    setError(null);
    finalRef.current = "";
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript + " ";
        else interim += r[0].transcript;
      }
      onTranscript((finalRef.current + interim).trim());
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") setError(t("voice.denied"));
      else if (e.error !== "no-speech" && e.error !== "aborted") setError(t("voice.retry"));
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  }

  function stop() {
    recRef.current?.stop();
    setListening(false);
  }

  const lg = size === "lg";
  const dark = tone === "dark";

  // Never hide the mic silently: show it greyed out and explain on tap.
  if (!supported)
    return (
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={() => setError(t("voice.unsupported"))}
          aria-label={t("voice.unsupported")}
          title={t("voice.unsupported")}
          className={`relative grid ${lg ? "h-24 w-24" : "h-14 w-14"} place-items-center rounded-full border-2 border-dashed ${
            dark ? "border-white/25 text-white/35" : "border-ink/25 text-ink-3"
          }`}
        >
          <MicIcon className={`relative ${lg ? "h-10 w-10" : "h-6 w-6"}`} />
          <span className={`absolute h-0.5 ${lg ? "w-14" : "w-8"} rotate-45 rounded-full ${dark ? "bg-white/40" : "bg-ink/40"}`} aria-hidden />
        </button>
        {lg && <span className={`max-w-56 text-center text-sm font-semibold ${dark ? "text-white/60" : "text-ink-2"}`}>{t("voice.unsupported")}</span>}
        {!lg && error && <span className="sr-only" role="status">{error}</span>}
      </div>
    );

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={listening ? stop : start}
        aria-pressed={listening}
        aria-label={listening ? t("voice.stop") : label ?? t("voice.start")}
        className={`relative grid ${lg ? "h-24 w-24" : "h-14 w-14"} place-items-center rounded-full transition active:scale-95 ${
          listening
            ? "bg-signal text-white shadow-[0_0_0_6px_rgb(226_50_31/0.25)]"
            : dark
              ? "bg-white text-night"
              : "bg-ink text-white"
        }`}
      >
        {listening && (
          <>
            <span className="absolute inset-0 animate-ring rounded-full bg-signal" aria-hidden />
            <span className="absolute inset-0 animate-ring rounded-full bg-signal [animation-delay:-1.2s]" aria-hidden />
          </>
        )}
        {listening ? (
          <span className={`relative ${lg ? "h-7 w-7" : "h-4 w-4"} rounded-[5px] bg-white`} />
        ) : (
          <MicIcon className={`relative ${lg ? "h-10 w-10" : "h-6 w-6"}`} />
        )}
      </button>
      {lg && (
        <span className={`text-sm font-semibold ${dark ? "text-white/60" : "text-ink-2"}`}>
          {listening ? t("voice.listening") : label ?? t("voice.tap")}
        </span>
      )}
      {error && <span className="text-sm font-semibold text-signal">{error}</span>}
    </div>
  );
}

export function MicIcon({ className = "" }: { className?: string }) {
  return <Icon name="mic" className={className} strokeWidth={2.1} />;
}
