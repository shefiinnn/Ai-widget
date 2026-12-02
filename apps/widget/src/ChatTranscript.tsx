import { useEffect, useRef } from "react";
import { Headphones, Pencil, Trash2 } from "lucide-react";
import type { Turn, Product, Reply } from "@frequency/contracts";
import { ReadAloud } from "./voice";
import { ProductResults, type ProductActions } from "./ProductResults";
export type InFlight = {
  id: string;
  text: string;
  answer: string;
  products: Product[];
  error?: string;
  replaces?: string;
};
const labels: Record<Reply["mode"], string> = {
  catalogue: "Catalogue mode",
  simulator: "Test simulator",
  openrouter: "Frequency AI",
  groq: "Frequency AI",
};
function ReplyText({ text }: { text: string }) {
  return (
    <p>
      {text
        .split(/(\*\*[^*]+\*\*)/g)
        .map((part, index) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={index}>{part.slice(2, -2)}</strong>
          ) : (
            part
          ),
        )}
    </p>
  );
}
export function ChatTranscript({
  turns,
  live,
  ready,
  actionsDisabled,
  onSend,
  onEdit,
  onDelete,
  onAdd,
  onDetails,
}: {
  turns: Turn[];
  live?: InFlight;
  ready: boolean;
  actionsDisabled: boolean;
  onSend: (text: string, retry?: InFlight) => void;
  onEdit: (row: Turn) => void;
  onDelete: (id: string) => void;
} & ProductActions) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [live, turns]);
  return (
    <div className="messages">
      {!turns.length && !live && (
        <div className="welcome">
          <h2>Find your next pair</h2>
          <p>Ask about a product, compare options, or check your bag.</p>
        </div>
      )}
      {!turns.length && !live && (
        <button
          className="suggest"
          disabled={!ready || actionsDisabled}
          onClick={() => onSend("Show me headphones under ₹3,000")}
        >
          <Headphones size={16} /> Headphones under ₹3,000
        </button>
      )}
      {turns.map(
        (row) =>
          row.reply &&
          row.id !== live?.replaces && (
            <div className="exchange" key={row.id}>
              <p className="userBubble">{row.prompt}</p>
              <div className="exchangeActions">
                <button
                  type="button"
                  className="iconButton"
                  aria-label="Edit message"
                  title="Edit message"
                  disabled={actionsDisabled}
                  onClick={() => onEdit(row)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="iconButton"
                  aria-label="Delete exchange"
                  title="Delete exchange"
                  disabled={actionsDisabled}
                  onClick={() => onDelete(row.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="answer">
                {(row.reply.mode === "catalogue" ||
                  row.reply.mode === "simulator") && (
                  <small className="mode">{labels[row.reply.mode]}</small>
                )}
                <ReplyText text={row.reply.text} />
                <ProductResults
                  items={row.reply.products}
                  onAdd={onAdd}
                  onDetails={onDetails}
                />
                <ReadAloud
                  text={row.reply.text.replace(/\*\*([^*]+)\*\*/g, "$1")}
                />
              </div>
            </div>
          ),
      )}
      {live && (
        <div className="exchange">
          <p className="userBubble">{live.text}</p>
          <div className="answer">
            <ReplyText
              text={live.answer || live.error || "Finding your answer…"}
            />
            <ProductResults
              items={live.products}
              onAdd={onAdd}
              onDetails={onDetails}
            />
            {live.error && (
              <button
                className="link"
                disabled={actionsDisabled}
                onClick={() => onSend(live.text, live)}
              >
                Retry message
              </button>
            )}
          </div>
        </div>
      )}
      <div ref={end} />
    </div>
  );
}
