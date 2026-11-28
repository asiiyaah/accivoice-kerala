"use client";

/**
 * Basic mic button using the browser Web Speech API.
 * Primary voice input is Wispr Flow, which types into whatever text field is
 * focused — this button is a fallback for devices without Wispr Flow.
 *
 * Contract (keep stable if replacing): onTranscript(text) is called with the
 * full recognised text so far; onListeningChange reports start/stop.
 */
import { useEffect, useRef, useState } from "react";

export type VoiceLang = "ml-IN" | "en-IN";

interface Props {
  onTranscript: (text: string) => void;
  onListeningChange?: (listening: boolean) => void;
  lang?: VoiceLang;
  size?: "lg" | "md";
  label?: string;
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

export default function VoiceButton({
  onTranscript,
  onListeningChange,
  lang = "en-IN",
  size = "lg",
  label,
}: Props) {
  const [supported, setSupported] = useState(true);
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
      if (e.error === "not-allowed") setError("Microphone permission denied");
      else if (e.error !== "no-speech" && e.error !== "aborted") setError("Couldn't hear that — try again");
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

  if (!supported) return null;

  const dim = size === "lg" ? "h-24 w-24" : "h-16 w-16";
  const icon = size === "lg" ? "h-10 w-10" : "h-7 w-7";

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={listening ? stop : start}
        aria-pressed={listening}
        aria-label={listening ? "Stop listening" : label ?? "Start speaking"}
        className={`relative grid ${dim} place-items-center rounded-full text-white shadow-lg transition active:scale-95 ${
          listening ? "bg-red-600" : "bg-slate-900"
        }`}
      >
        {listening && (
          <span className="absolute inset-0 animate-pulse-ring rounded-full bg-red-500" aria-hidden />
        )}
        {listening ? (
          <span className={`relative ${size === "lg" ? "h-8 w-8" : "h-5 w-5"} rounded-md bg-white`} />
        ) : (
          <MicIcon className={`relative ${icon}`} />
        )}
      </button>
      <span className="text-sm font-medium text-slate-600">
        {listening ? "Listening… tap to stop" : label ?? "Tap to speak"}
      </span>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}

export function MicIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <path d="M12 17v5" />
    </svg>
  );
}
