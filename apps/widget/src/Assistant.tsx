import toast from "react-hot-toast";
import { notifyError } from "./notifications";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, MessageCircle, ShoppingBag, X } from "lucide-react";
import {
  ApiError,
  cartQuery,
  historyQuery,
  productQuery,
  request,
  streamTurn,
} from "@frequency/api-client";
import type { Cart, Product, Turn } from "@frequency/contracts";
import { ProductResults } from "./ProductResults";
import { Brand } from "@frequency/ui/Brand";
import { Bag } from "./Bag";
import { stopSpeech } from "./voice";
import { ChatTranscript, type InFlight } from "./ChatTranscript";
import { ChatComposer } from "./ChatComposer";
import { Sheet, SheetContent, SheetTitle } from "./Sheet";
const parentOrigin = new URLSearchParams(location.search).get("parent") || "";
const trustedParent =
  import.meta.env.VITE_STOREFRONT_ORIGIN || "http://localhost:5173";
const merchant =
  new URLSearchParams(location.search).get("merchant") || "frequency";
const embedded = parent !== window && parentOrigin === trustedParent;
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
    [editing, setEditing] = useState<Turn>(),
    [confirmClear, setConfirmClear] = useState(false),
    [live, setLive] = useState<InFlight>(),
    [expanded, setExpanded] = useState<Product | null>(null);
  const busy = useRef(false);
  const [sheetOpen, setSheetOpen] = useState(!embedded);
  const [mobileSheet, setMobileSheet] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scrollArea = panel.current;
    if (!scrollArea) return;
    const keepComposerInView = () => {
      if (
        window.innerWidth < 540 &&
        document.activeElement instanceof HTMLTextAreaElement
      )
        scrollArea.scrollTop = scrollArea.scrollHeight;
    };
    const observer = new ResizeObserver(keepComposerInView);
    observer.observe(scrollArea);
    window.addEventListener("focusin", keepComposerInView);
    return () => {
      observer.disconnect();
      window.removeEventListener("focusin", keepComposerInView);
    };
  }, [sheetOpen]);
  const removeChat = useMutation({
    mutationFn: (id?: string) =>
      request(
        "/messages" + (id ? "/" + encodeURIComponent(id) : ""),
        {
          method: "DELETE",
        },
        token,
      ),
    onSuccess: async (_, id) => {
      const key = historyQuery(token).queryKey;
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<Turn[]>(key, (rows) =>
        id ? rows?.filter((row) => row.id !== id) : [],
      );
      if (!id || editing?.id === id) {
        setEditing(undefined);
        setDraft("");
      }
      if (!id) {
        setLive(undefined);
        setConfirmClear(false);
      }
      stopSpeech();
      toast.success(id ? "Exchange deleted." : "Chat cleared.", { id: "chat" });
      await client.invalidateQueries({ queryKey: key });
    },
    onError: (error) => notifyError(error.message, "chat"),
  });
  const mutation = useMutation({
    mutationFn: ({ id, n }: { id: string; n: number }) =>
      request<Cart>(
        "/cart/" + encodeURIComponent(id),
        { method: "PUT", body: JSON.stringify({ quantity: n }) },
        token,
      ),
    onSuccess: (value) => {
      client.setQueryData(cartQuery(token).queryKey, value);
      toast.success("Bag updated.", { id: "bag" });
    },
    onError: (e) => notifyError(e.message, "bag"),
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
      toast.success("Bag updated.", { id: "bag" });
    } catch (e) {
      notifyError(
        e instanceof Error ? e.message : "Could not update your bag.",
        "bag",
      );
    }
  };
  const action = useRef(add);
  action.current = add;
  useEffect(() => {
    if (!embedded) return;
    const receive = (e: MessageEvent) => {
      if (e.origin !== trustedParent || e.source !== parent) return;
      if (e.data?.type === "frequency:show") {
        setMobileSheet(e.data.mobile === true);
        setSheetOpen(true);
        return;
      }
      if (e.data?.type === "frequency:layout") {
        setMobileSheet(e.data.mobile === true);
        return;
      }
      if (e.data?.type === "frequency:hide") {
        if (document.activeElement instanceof HTMLTextAreaElement)
          document.activeElement.blur();
        stopSpeech();
        window.dispatchEvent(new Event("frequency:hide"));
        setSheetOpen(false);
        return;
      }
      if (e.data?.type !== "frequency:open" || !token) return;
      const a = e.data.action;

      setSheetOpen(true);
      setExpanded(null);
      if (a.view === "add" && typeof a.productId === "string") {
        setView("bag");
        void action.current(a.productId);
      } else setView(a.view === "bag" ? "bag" : "chat");
    };
    window.addEventListener("message", receive);
    parent.postMessage({ type: "frequency:mounted" }, trustedParent);
    if (token) parent.postMessage({ type: "frequency:ready" }, trustedParent);
    return () => window.removeEventListener("message", receive);
  }, [token]);
  function close() {
    stopSpeech();
    if (embedded)
      parent.postMessage({ type: "frequency:close" }, trustedParent);
  }
  async function send(
    text: string,
    id: string = crypto.randomUUID(),
    replaces?: string,
  ) {
    text = text.trim();
    if (!text || !token || busy.current || removeChat.isPending || confirmClear)
      return;
    busy.current = true;
    setDraft("");
    setEditing(undefined);
    stopSpeech();

    setLive({ id, text, answer: "", products: [], replaces });
    try {
      await streamTurn(
        token,
        id,
        text,
        (event) => {
          if (event.type === "delta")
            setLive(
              (row) => row && { ...row, answer: row.answer + event.text },
            );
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
        },
        replaces,
      );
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
  const productActions = {
    onDetails: setExpanded,
    onAdd: (p: Product) => void add(p.id),
  };
  const count = bag.data?.items.reduce((sum, x) => sum + x.quantity, 0) || 0;
  const chatBusy = removeChat.isPending || (!!live && !live.error);
  return (
    <Sheet
      open={sheetOpen}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent
        side={mobileSheet ? "bottom" : "right"}
        aria-describedby={undefined}
        onAnimationEnd={(event) => {
          if (
            embedded &&
            event.target === event.currentTarget &&
            event.animationName === "sheet-exit"
          )
            parent.postMessage({ type: "frequency:closed" }, trustedParent);
        }}
      >
        <SheetTitle className="sr-only">
          Frequency shopping assistant
        </SheetTitle>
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
                }}
              >
                <Icon size={15} />
                {label.trim()}
              </button>
            ))}
          </nav>
          {view === "chat" && !expanded && (!!history.data?.length || live) && (
            <div className="chatTools">
              {confirmClear ? (
                <>
                  <span>Delete all messages?</span>
                  <button
                    className="link"
                    disabled={chatBusy}
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="link chatDanger"
                    disabled={chatBusy}
                    onClick={() => removeChat.mutate(undefined)}
                  >
                    Clear chat
                  </button>
                </>
              ) : (
                <button
                  className="link"
                  disabled={!token || chatBusy}
                  onClick={() => setConfirmClear(true)}
                >
                  Clear chat
                </button>
              )}
            </div>
          )}
          {sessionState.isError && (
            <p className="notice">
              Session unavailable.{" "}
              <button onClick={() => sessionState.refetch()} className="link">
                Reconnect
              </button>
            </p>
          )}
          <div className="panelScroll" ref={panel}>
            {expanded ? (
              <div className="expanded">
                <button className="link" onClick={() => setExpanded(null)}>
                  Back
                </button>
                <ProductResults items={[expanded]} {...productActions} />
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
                  <ProductResults
                    items={catalogue.data || []}
                    {...productActions}
                  />
                )}
              </div>
            ) : (
              <ChatTranscript
                turns={history.data || []}
                live={live}
                ready={!!token}
                actionsDisabled={!token || chatBusy || confirmClear}
                onSend={(text, retry) =>
                  void send(text, retry?.id, retry?.replaces)
                }
                onEdit={(row) => {
                  setEditing(row);
                  setDraft(row.prompt);
                }}
                onDelete={(id) => removeChat.mutate(id)}
                {...productActions}
              />
            )}
          </div>
          {view === "chat" && !expanded && (
            <ChatComposer
              draft={draft}
              disabled={!token || chatBusy || confirmClear}
              editing={!!editing}
              onCancelEdit={() => {
                setEditing(undefined);
                setDraft("");
              }}
              onChange={setDraft}
              onSend={(text) => void send(text, undefined, editing?.id)}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
