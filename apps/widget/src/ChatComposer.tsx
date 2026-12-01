import { ArrowUp } from "lucide-react";
import { VoiceInput } from "./voice";

type Props = {
  draft: string;
  disabled: boolean;
  onChange: (text: string) => void;
  onNotice: (text: string) => void;
  onSend: (text: string) => void;
};
export function ChatComposer({
  draft,
  disabled,
  onChange,
  onNotice,
  onSend,
}: Props) {
  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(draft);
      }}
    >
      <VoiceInput onText={onChange} onNotice={onNotice} />
      <input
        aria-label="Message"
        maxLength={700}
        placeholder="Ask Frequency…"
        value={draft}
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        className="send"
        aria-label="Send message"
        disabled={disabled || !draft.trim()}
      >
        <ArrowUp size={17} />
      </button>
    </form>
  );
}
