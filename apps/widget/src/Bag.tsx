import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import {
  apiOrigin,
  money,
  request,
  cartQuery,
} from "../../../packages/api-client";
import type { Cart } from "../../../packages/contracts";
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
  const [error, setError] = useState(""),
    [opening, setOpening] = useState(false);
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
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 5000 : false),
    retry: 1,
  });
  const client = useQueryClient();
  useEffect(() => {
    if (status.data?.status === "paid")
      void client.invalidateQueries({ queryKey: cartQuery(token).queryKey });
  }, [client, status.data?.status, token]);
  return (
    <div className="bagPanel">
      <p className="overline">Shopping bag</p>
      <h2>Your bag</h2>
      {order && (
        <p className="notice" role="status">
          {status.isError
            ? "Order status unavailable."
            : status.data?.status === "paid"
              ? "Test payment confirmed."
              : "Awaiting test payment confirmation."}{" "}
          <button className="link" onClick={() => status.refetch()}>
            Refresh
          </button>
        </p>
      )}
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
              <img src={apiOrigin + product.image} alt="" />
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
                className="remove"
                disabled={disabled}
                onClick={() => change(product.id, 0)}
              >
                Remove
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
            onClick={() => {
              setError("");
              setOpening(true);
              launchCheckout(
                token,
                (id) => {
                  setOpening(false);
                  setOrder(id);
                  try {
                    sessionStorage.setItem("frequency:order:" + token, id);
                  } catch {}
                },
                (e) => {
                  setOpening(false);
                  setError(e);
                },
              );
            }}
          >
            Razorpay test checkout
          </button>
        </>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
