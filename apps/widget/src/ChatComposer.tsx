import { ArrowUp, Mic, Square } from "lucide-react";
import { useVoiceInput } from "./voice";

type Props = {
  draft: string;
  disabled: boolean;
  onChange: (text: string) => void;
  onSend: (text: string) => void;
};
export function ChatComposer({ draft, disabled, onChange, onSend }: Props) {
  const { phase, toggle } = useVoiceInput((text) =>
    onChange([draft.trimEnd(), text].filter(Boolean).join(" ").slice(0, 700)),
  );
  const active = phase !== "idle";
  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (!active && !disabled && draft.trim()) onSend(draft);
      }}
    >
      <button
        type="button"
        className="iconButton composerMic"
        aria-label={active ? "Stop listening" : "Use voice input"}
        aria-pressed={active}
        disabled={phase === "finishing"}
        onClick={toggle}
      >
        {active ? <Square size={15} /> : <Mic size={16} />}
      </button>
      <div className="composerField">
        <textarea
          aria-label="Message"
          maxLength={700}
          rows={1}
          placeholder="Ask Frequency…"
          hidden={active}
          value={draft}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key !== "Enter" ||
              event.shiftKey ||
              event.nativeEvent.isComposing
            )
              return;
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
        />
        {active && (
          <div className="composerRecording" role="status">
            {phase === "recording" && (
              <span className="recordingWave" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
            )}
            {phase === "recording"
              ? "Listening…"
              : phase === "starting"
                ? "Starting microphone…"
                : "Finishing transcript…"}
          </div>
        )}
      </div>
      <button
        className="send"
        aria-label="Send message"
        disabled={disabled || active || !draft.trim()}
      >
        <ArrowUp size={17} />
      </button>
    </form>
  );
}
