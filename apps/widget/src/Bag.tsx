import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { notifyError } from "./notifications";
import {
  productImageOrigin,
  money,
  request,
  cartQuery,
} from "@frequency/api-client";
import type { Cart } from "@frequency/contracts";
import { launchCheckout } from "./checkout";
export function Bag({
  bag,
  token,
  change,
  disabled,
  browse,
}: {
  bag?: Cart;
  token: string;
  change: (id: string, n: number) => void;
  disabled: boolean;
  browse: () => void;
}) {
  const [opening, setOpening] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [order, setOrder] = useState(() => {
    try {
      return sessionStorage.getItem("frequency:order:" + token) || "";
    } catch {
      return "";
    }
  });
  const status = useQuery({
    queryKey: ["order", order, token],
    enabled: !!order,
    queryFn: () => request<{ status: string }>("/orders/" + order, {}, token),
    refetchInterval: (q) =>
      !dismissed && (!q.state.data || q.state.data.status === "pending")
        ? 5000
        : false,
    retry: 1,
  });
  const client = useQueryClient();
  useEffect(() => {
    if (status.data?.status === "paid")
      void client.invalidateQueries({ queryKey: cartQuery(token).queryKey });
  }, [client, status.data?.status, token]);
  return (
    <div className="bagPanel">
      <h2>Your bag</h2>
      {!bag ? (
        <p>Loading bag…</p>
      ) : bag.items.length === 0 ? (
        <div className="empty">
          <ShoppingBag size={30} />
          <h3>Your bag is empty</h3>
          <button className="link" onClick={browse}>
            Browse the collection
          </button>
        </div>
      ) : (
        <>
          {bag.items.map(({ product, quantity }) => (
            <div className="bagRow" key={product.id}>
              <img src={productImageOrigin + product.image} alt="" />
              <div>
                <strong>{product.name}</strong>
                <p>{money(product.price)}</p>
                <div className="stepper">
                  <button
                    disabled={disabled}
                    aria-label={"Decrease " + product.name}
                    onClick={() => change(product.id, quantity - 1)}
                  >
                    <Minus size={13} />
                  </button>
                  <span>{quantity}</span>
                  <button
                    disabled={disabled || quantity >= 20}
                    aria-label={"Increase " + product.name}
                    onClick={() => change(product.id, quantity + 1)}
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="iconButton remove"
                aria-label={`Remove ${product.name} from bag`}
                disabled={disabled}
                onClick={() => change(product.id, 0)}
              >
                <Trash2 size={17} aria-hidden="true" />
              </button>
            </div>
          ))}
          <div className="total">
            <span>Total</span>
            <strong>{money(bag.total)}</strong>
          </div>
          <button
            className="pill w-full"
            disabled={opening || disabled}
            onClick={async () => {
              setDismissed(false);
              setOpening(true);
              try {
                const result = await launchCheckout(token, (id) => {
                  setOrder(id);
                  try {
                    sessionStorage.setItem("frequency:order:" + token, id);
                  } catch {}
                });
                if (result === "submitted") {
                  await client.invalidateQueries({ queryKey: ["order"] });
                } else setDismissed(true);
              } catch (error) {
                notifyError(
                  error instanceof Error
                    ? error.message
                    : "Checkout could not open.",
                  "checkout",
                );
              } finally {
                setOpening(false);
              }
            }}
          >
            {opening ? "Checkout in progress…" : "Checkout"}
          </button>
        </>
      )}
    </div>
  );
}
