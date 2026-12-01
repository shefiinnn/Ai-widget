import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  AudioLines,
  Headphones,
  LayoutGrid,
  MessageCircle,
  ShoppingBag,
  X,
} from "lucide-react";
import {
  ApiError,
  cartQuery,
  historyQuery,
  productQuery,
  request,
  streamTurn,
} from "../../../packages/api-client";
import type { Cart, Product, Reply } from "../../../packages/contracts";
import { ProductCard } from "../../../packages/ui/ProductCard";
import { Brand } from "../../../packages/ui/Brand";
import { Bag } from "./Bag";
import { ReadAloud, VoiceInput, stopSpeech } from "./voice";
const parentOrigin = new URLSearchParams(location.search).get("parent") || "";
const trustedParent =
  import.meta.env.VITE_STOREFRONT_ORIGIN || "http://localhost:5173";
const merchant =
  new URLSearchParams(location.search).get("merchant") || "frequency";
async function session() {
  let cached = "";
  try {
    cached = sessionStorage.getItem("frequency:v1:" + merchant) || "";
  } catch {}
  if (cached) {
    try {
      await request("/cart", {}, cached);
      return cached;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
    }
  }
  const { token } = await request<{ token: string }>("/sessions", {
    method: "POST",
    body: JSON.stringify({ merchant }),
  });
  try {
    sessionStorage.setItem("frequency:v1:" + merchant, token);
  } catch {}
  return token;
}
type InFlight = {
  id: string;
  text: string;
  answer: string;
  products: Product[];
  error?: string;
};
export function Assistant() {
  const sessionState = useQuery({
    queryKey: ["session", merchant],
    queryFn: session,
    staleTime: Infinity,
  });
  const token = sessionState.data || "",
    client = useQueryClient(),
    bag = useQuery(cartQuery(token)),
    history = useQuery(historyQuery(token)),
    catalogue = useQuery(productQuery);
  const [view, setView] = useState<"chat" | "catalogue" | "bag">("chat"),
    [draft, setDraft] = useState(""),
    [notice, setNotice] = useState(""),
    [live, setLive] = useState<InFlight>(),
    [expanded, setExpanded] = useState<Product | null>(null);
  const busy = useRef(false),
    end = useRef<HTMLDivElement>(null);
  const mutation = useMutation({
    mutationFn: ({ id, n }: { id: string; n: number }) =>
      request<Cart>(
        "/cart/" + encodeURIComponent(id),
        { method: "PUT", body: JSON.stringify({ quantity: n }) },
        token,
      ),
    onSuccess: (value) => {
      client.setQueryData(cartQuery(token).queryKey, value);
      setNotice("Bag updated.");
    },
    onError: (e) => setNotice(e.message),
  });
  const add = async (id: string) => {
    if (!token) return;
    try {
      const updated = await request<Cart>(
        "/cart/" + encodeURIComponent(id),
        {
          method: "POST",
          body: JSON.stringify({ quantity: 1, action: crypto.randomUUID() }),
        },
        token,
      );
      client.setQueryData(cartQuery(token).queryKey, updated);
      setNotice("Bag updated.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not update your bag.");
    }
  };
  const action = useRef(add);
  action.current = add;
  useEffect(() => {
    if (!token || parentOrigin !== trustedParent || parent === window) return;
    const receive = (e: MessageEvent) => {
      if (e.origin !== trustedParent || e.source !== parent) return;
      if (e.data?.type === "frequency:hide") {
        stopSpeech();
        window.dispatchEvent(new Event("frequency:hide"));
        return;
      }
      if (e.data?.type !== "frequency:open") return;
      const a = e.data.action;
      setNotice("");
      setExpanded(null);
      if (a.view === "add" && typeof a.productId === "string") {
        setView("bag");
        void action.current(a.productId);
      } else setView(a.view === "bag" ? "bag" : "chat");
    };
    window.addEventListener("message", receive);
    parent.postMessage({ type: "frequency:ready" }, trustedParent);
    return () => window.removeEventListener("message", receive);
  }, [token]);
  function close() {
    stopSpeech();
    if (parent !== window && parentOrigin === trustedParent)
      parent.postMessage({ type: "frequency:close" }, trustedParent);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (view === "chat") end.current?.scrollIntoView({ block: "nearest" });
  }, [live, history.data, view]);
  async function send(text: string, id: string = crypto.randomUUID()) {
    text = text.trim();
    if (!text || !token || busy.current) return;
    busy.current = true;
    setDraft("");
    setNotice("");
    setLive({ id, text, answer: "", products: [] });
    try {
      await streamTurn(token, id, text, (event) => {
        if (event.type === "delta")
          setLive((row) => row && { ...row, answer: row.answer + event.text });
        if (event.type === "products")
          setLive((row) => row && { ...row, products: event.products });
        if (event.type === "cart")
          void client.invalidateQueries({
            queryKey: cartQuery(token).queryKey,
          });
        if (event.type === "done")
          setLive(
            (row) =>
              row && {
                ...row,
                answer: event.reply.text,
                products: event.reply.products,
              },
          );
      });
      await history.refetch();
      setLive(undefined);
    } catch (e) {
      setLive(
        (row) =>
          row && {
            ...row,
            error: e instanceof Error ? e.message : "Message interrupted.",
          },
      );
    } finally {
      busy.current = false;
    }
  }
  function cards(items: Product[]) {
    return items.map((p) => (
      <ProductCard
        key={p.id}
        product={p}
        small
        onDetails={setExpanded}
        onAdd={(p) => void add(p.id)}
      />
    ));
  }
  function answer(reply: Reply) {
    return (
      <>
        <small className="mode">
          {reply.mode === "catalogue"
            ? "Catalogue mode"
            : reply.mode === "simulator"
              ? "Test simulator"
              : "Frequency AI"}
        </small>
        <p>{reply.text}</p>
        {cards(reply.products)}
        <ReadAloud text={reply.text} />
      </>
    );
  }
  const count = bag.data?.items.reduce((sum, x) => sum + x.quantity, 0) || 0;
  return (
    <div className="assistant">
      <header className="panelHead">
        <Brand />
        <button aria-label="Close assistant" onClick={close}>
          <X size={20} />
        </button>
      </header>
      <nav className="panelTabs">
        {(
          [
            ["chat", MessageCircle, "Chat"],
            ["catalogue", LayoutGrid, "Catalogue"],
            ["bag", ShoppingBag, "Bag " + (count || "")],
          ] as const
        ).map(([v, Icon, label]) => (
          <button
            key={v}
            aria-pressed={view === v}
            onClick={() => {
              setView(v);
              setExpanded(null);
              setNotice("");
            }}
          >
            <Icon size={15} />
            {label.trim()}
          </button>
        ))}
      </nav>
      {sessionState.isError && (
        <p className="notice">
          Session unavailable.{" "}
          <button onClick={() => sessionState.refetch()} className="link">
            Reconnect
          </button>
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <div className="panelScroll">
        {expanded ? (
          <div className="expanded">
            <button className="link" onClick={() => setExpanded(null)}>
              Back
            </button>
            {cards([expanded])}
            <p>{expanded.description}</p>
          </div>
        ) : view === "bag" ? (
          <Bag
            bag={bag.data}
            token={token}
            disabled={mutation.isPending}
            change={(id, n) => mutation.mutate({ id, n })}
            browse={() => setView("catalogue")}
          />
        ) : view === "catalogue" ? (
          <div className="bagPanel">
            <p className="overline">Product catalogue</p>
            <h2>Browse audio</h2>
            {catalogue.isError ? (
              <button className="link" onClick={() => catalogue.refetch()}>
                Reload catalogue
              </button>
            ) : (
              cards(catalogue.data || [])
            )}
          </div>
        ) : (
          <div className="messages">
            <div className="welcome">
              <div className="welcomeIcon">
                <AudioLines size={24} />
              </div>
              <p className="overline">Listening assistant</p>
              <h2>What sounds good?</h2>
              <p>
                Find the right audio gear, compare products, or ask about your
                bag.
              </p>
            </div>
            {!history.data?.length && !live && (
              <button
                className="suggest"
                disabled={!token}
                onClick={() => send("Show me headphones under ₹3,000")}
              >
                <Headphones size={16} /> Headphones under ₹3,000
              </button>
            )}
            {(history.data || [])
              .filter((row) => row.reply)
              .map((row) => (
                <div className="exchange" key={row.id}>
                  <p className="userBubble">{row.prompt}</p>
                  <div className="answer">{answer(row.reply!)}</div>
                </div>
              ))}
            {live && (
              <div className="exchange">
                <p className="userBubble">{live.text}</p>
                <div className="answer">
                  <p>{live.answer || live.error || "Finding your answer…"}</p>
                  {cards(live.products)}
                  {live.error && (
                    <button
                      className="link"
                      onClick={() => send(live.text, live.id)}
                    >
                      Retry message
                    </button>
                  )}
                </div>
              </div>
            )}
            <div ref={end} />
          </div>
        )}
      </div>
      {view === "chat" && !expanded && (
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <VoiceInput onText={setDraft} onNotice={setNotice} />
          <input
            aria-label="Message"
            maxLength={700}
            placeholder="Ask Frequency…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            className="send"
            aria-label="Send message"
            disabled={!draft.trim() || !token || (!!live && !live.error)}
          >
            <ArrowUp size={17} />
          </button>
        </form>
      )}
    </div>
  );
}
