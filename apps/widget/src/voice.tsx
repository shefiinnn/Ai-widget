import { useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import { notifyError } from "./notifications";
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult:
    | ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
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
export function useVoiceInput(onText: (text: string) => void) {
  const recognition = useRef<Recognition | null>(null);
  const [phase, setPhase] = useState<
    "idle" | "starting" | "recording" | "finishing"
  >("idle");

  useEffect(() => {
    function cancel() {
      const active = recognition.current;
      if (!active) return;
      recognition.current = null;
      active.abort();
    }
    function hide() {
      cancel();
      setPhase("idle");
    }
    window.addEventListener("frequency:hide", hide);
    return () => {
      window.removeEventListener("frequency:hide", hide);
      cancel();
    };
  }, []);

  function toggle() {
    const active = recognition.current;
    if (active) {
      if (phase === "recording") {
        setPhase("finishing");
        active.stop();
      } else if (phase === "starting") {
        recognition.current = null;
        active.abort();
        setPhase("idle");
      }
      return;
    }

    const browser = window as VoiceWindow;
    const Recognition =
      browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Recognition) {
      notifyError("Voice input is unavailable in this browser.", "microphone");
      return;
    }

    stopSpeech();
    const session = new Recognition();
    recognition.current = session;
    session.lang = navigator.language || "en-IN";
    session.interimResults = false;
    function finish() {
      if (recognition.current !== session) return;
      recognition.current = null;
      setPhase("idle");
    }
    session.onstart = () => {
      if (recognition.current === session) setPhase("recording");
    };
    session.onresult = ({ results }) => {
      if (recognition.current !== session) return;
      const text = Array.from(results, (result) => result[0].transcript)
        .join(" ")
        .trim();
      if (text) onText(text);
    };
    session.onend = finish;
    session.onerror = ({ error }) => {
      if (recognition.current !== session) return;
      finish();
      if (error === "aborted") return;
      const message =
        error === "not-allowed"
          ? "Microphone access was denied. You can type instead."
          : error === "no-speech"
            ? "No speech detected. Try again."
            : "Voice input stopped. Try again or type your message.";
      notifyError(message, "microphone");
    };
    setPhase("starting");
    try {
      session.start();
    } catch {
      finish();
      notifyError(
        "Microphone unavailable. You can type instead.",
        "microphone",
      );
    }
  }

  return { phase, toggle };
}
