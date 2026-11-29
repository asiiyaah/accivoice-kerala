"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import Icon from "./Icon";
import { type VoiceLang, useSpeechSupported } from "./VoiceButton";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

const SILENCE_MS = 2500;

/**
 * One mic for the whole contact form: the witness says name, number and email in one go.
 * Shows the words live; stops on tap or after a short pause, then hands the text over.
 */
export default function SayAllMic({ lang, onDone }: { lang: VoiceLang; onDone: (spoken: string) => void }) {
  const supported = useSpeechSupported();
  const { t } = useT();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const recRef = useRef<Recognition | null>(null);
  const finalRef = useRef("");
  const silence = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => {
    clearTimeout(silence.current);
    recRef.current?.stop();
  }, []);

  if (!supported) return null;

  function start() {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    finalRef.current = "";
    setHeard("");
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    const armSilence = () => {
      clearTimeout(silence.current);
      silence.current = setTimeout(() => rec.stop(), SILENCE_MS);
    };
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript + " ";
        else interim += r[0].transcript;
      }
      setHeard((finalRef.current + interim).trim());
      armSilence();
    };
    rec.onend = () => {
      clearTimeout(silence.current);
      setListening(false);
      const said = finalRef.current.trim();
      if (said) onDone(said);
    };
    rec.onerror = () => {
      clearTimeout(silence.current);
      setListening(false);
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
    armSilence();
  }

  return (
    <div>
      <button
        type="button"
        onClick={listening ? () => recRef.current?.stop() : start}
        aria-pressed={listening}
        className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition ${
          listening ? "border-signal bg-signal-soft" : "border-ink bg-ink text-white hover:opacity-95"
        }`}
      >
        <span
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${listening ? "animate-pulse bg-signal text-white" : "bg-white/15"}`}
        >
          <Icon name="mic" className="h-5 w-5" strokeWidth={2.2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block font-bold ${listening ? "text-signal-deep" : ""}`}>
            {listening ? t("details.listeningAll") : t("details.sayAll")}
          </span>
          <span className={`block text-xs leading-snug ${listening ? "text-ink-2" : "text-white/70"}`}>
            {listening ? heard || "…" : t("details.sayAllEg")}
          </span>
        </span>
      </button>
    </div>
  );
}
