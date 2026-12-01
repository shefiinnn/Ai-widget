import { useEffect, useRef } from "react";
import { AudioLines, Headphones } from "lucide-react";
import type { Turn, Product, Reply } from "@frequency/contracts";
import { ReadAloud } from "./voice";
import { ProductResults, type ProductActions } from "./ProductResults";
export type InFlight = {
  id: string;
  text: string;
  answer: string;
  products: Product[];
  error?: string;
};
const labels: Record<Reply["mode"], string> = {
  catalogue: "Catalogue mode",
  simulator: "Test simulator",
  openrouter: "Frequency AI",
  groq: "Frequency AI",
};
export function ChatTranscript({
  turns,
  live,
  ready,
  onSend,
  onAdd,
  onDetails,
}: {
  turns: Turn[];
  live?: InFlight;
  ready: boolean;
  onSend: (text: string, id?: string) => void;
} & ProductActions) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [live, turns]);
  return (
    <div className="messages">
      <div className="welcome">
        <div className="welcomeIcon">
          <AudioLines size={24} />
        </div>
        <p className="overline">Listening assistant</p>
        <h2>What sounds good?</h2>
        <p>
          Find the right audio gear, compare products, or ask about your bag.
        </p>
      </div>
      {!turns.length && !live && (
        <button
          className="suggest"
          disabled={!ready}
          onClick={() => onSend("Show me headphones under ₹3,000")}
        >
          <Headphones size={16} /> Headphones under ₹3,000
        </button>
      )}
      {turns.map(
        (row) =>
          row.reply && (
            <div className="exchange" key={row.id}>
              <p className="userBubble">{row.prompt}</p>
              <div className="answer">
                <small className="mode">{labels[row.reply.mode]}</small>
                <p>{row.reply.text}</p>
                <ProductResults
                  items={row.reply.products}
                  onAdd={onAdd}
                  onDetails={onDetails}
                />
                <ReadAloud text={row.reply.text} />
              </div>
            </div>
          ),
      )}
      {live && (
        <div className="exchange">
          <p className="userBubble">{live.text}</p>
          <div className="answer">
            <p>{live.answer || live.error || "Finding your answer…"}</p>
            <ProductResults
              items={live.products}
              onAdd={onAdd}
              onDetails={onDetails}
            />
            {live.error && (
              <button
                className="link"
                onClick={() => onSend(live.text, live.id)}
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
