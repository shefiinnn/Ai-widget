import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult:
    | ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  abort: () => void;
};
type VoiceWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
export function stopSpeech() {
  window.speechSynthesis?.cancel();
}
export function ReadAloud({ text }: { text: string }) {
  const [reading, setReading] = useState(false);
  useEffect(() => {
    return stopSpeech;
  }, []);
  if (!window.speechSynthesis) return null;
  return (
    <button
      className="readAloud"
      onClick={() => {
        stopSpeech();
        if (reading) {
          setReading(false);
          return;
        }
        const speech = new SpeechSynthesisUtterance(text);
        speech.onend = speech.onerror = () => setReading(false);
        setReading(true);
        window.speechSynthesis.speak(speech);
      }}
    >
      {reading ? <Square size={13} /> : <Volume2 size={14} />}{" "}
      {reading ? "Stop" : "Read aloud"}
    </button>
  );
}
export function VoiceInput({
  onText,
  onNotice,
}: {
  onText: (s: string) => void;
  onNotice: (s: string) => void;
}) {
  const rec = useRef<Recognition | null>(null),
    [listening, setListening] = useState(false);
  useEffect(() => {
    const stop = () => {
      rec.current?.abort();
      stopSpeech();
    };
    window.addEventListener("frequency:hide", stop);
    return () => {
      window.removeEventListener("frequency:hide", stop);
      stop();
    };
  }, []);
  function toggle() {
    if (listening) {
      rec.current?.abort();
      return;
    }
    const w = window as VoiceWindow,
      Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      onNotice(
        "Voice input is unavailable in this browser. Type your message below.",
      );
      return;
    }
    stopSpeech();
    const r = new Ctor();
    rec.current = r;
    r.lang = navigator.language || "en-IN";
    r.interimResults = false;
    r.onresult = (e) =>
      onText(Array.from(e.results, (x) => x[0].transcript).join(" "));
    r.onend = () => setListening(false);
    r.onerror = (e) => {
      setListening(false);
      onNotice(
        e.error === "not-allowed"
          ? "Microphone access was denied. You can type instead."
          : "Voice input stopped. Try again or type your message.",
      );
    };
    try {
      r.start();
      onNotice("");
      setListening(true);
    } catch {
      onNotice("Microphone unavailable. You can type instead.");
    }
  }
  return (
    <button
      type="button"
      className="iconButton"
      aria-label={listening ? "Stop listening" : "Use voice input"}
      onClick={toggle}
    >
      {listening ? <Square size={16} /> : <Mic size={16} />}
    </button>
  );
}
