"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import Icon from "./Icon";
import { type VoiceLang, useSpeechSupported } from "./VoiceButton";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

/**
 * Small mic inside a form field: tap, say one thing, it fills the field.
 * Hidden where the browser has no speech recognition (typing and Wispr Flow still work).
 */
export default function FieldMic({
  lang,
  label,
  onResult,
}: {
  lang: VoiceLang;
  label: string;
  onResult: (spoken: string) => void;
}) {
  const supported = useSpeechSupported();
  const { t } = useT();
  const [listening, setListening] = useState(false);
  const recRef = useRef<Recognition | null>(null);

  useEffect(() => () => recRef.current?.stop(), []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (e) => {
      const said = Array.from(e.results).map((r) => r[0].transcript).join(" ").trim();
      if (said) onResult(said);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      aria-label={listening ? t("voice.stop") : label}
      title={listening ? t("voice.stop") : label}
      className={`absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg transition ${
        listening ? "animate-pulse bg-signal text-white" : "bg-paper-2 text-ink-2 hover:bg-ink hover:text-white"
      }`}
    >
      <Icon name="mic" className="h-5 w-5" strokeWidth={2.1} />
    </button>
  );
}
