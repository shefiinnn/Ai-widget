import { request } from "@frequency/api-client";

type Checkout = {
  id: string;
  order_id: string;
  amount: number;
  key: string;
  currency: string;
};

export async function launchCheckout(
  token: string,
  onOrder: (id: string) => void,
) {
  const storefront =
    import.meta.env.VITE_STOREFRONT_ORIGIN || "http://localhost:5173";
  if (
    window.parent === window ||
    new URLSearchParams(location.search).get("parent") !== storefront
  )
    throw Error("Open the shopping bag from the storefront to check out.");

  const order = await request<Checkout>(
    "/checkout",
    { method: "POST", body: JSON.stringify({ attempt: crypto.randomUUID() }) },
    token,
  );
  onOrder(order.id);

  const result = await new Promise<{
    payment: string;
    signature: string;
  } | null>((resolve, reject) => {
    const attempt = crypto.randomUUID();
    const cleanup = () => {
      window.removeEventListener("message", receive);
      clearTimeout(timer);
    };
    const receive = (event: MessageEvent) => {
      if (
        event.source !== window.parent ||
        event.origin !== storefront ||
        event.data?.type !== "frequency:checkout-result" ||
        event.data.attempt !== attempt
      )
        return;
      cleanup();
      if (event.data.status === "dismissed") resolve(null);
      else if (
        event.data.status === "paid" &&
        typeof event.data.payment === "string" &&
        typeof event.data.signature === "string"
      )
        resolve({
          payment: event.data.payment,
          signature: event.data.signature,
        });
      else reject(Error("Checkout could not open. Please try again."));
    };
    const timer = setTimeout(
      () => {
        cleanup();
        window.parent.postMessage(
          { type: "frequency:checkout-timeout", attempt },
          storefront,
        );
        reject(
          Error(
            "The checkout timed out. Check your order status or try again.",
          ),
        );
      },
      15 * 60 * 1000,
    );
    window.addEventListener("message", receive);
    const { key, order_id, amount, currency } = order;
    window.parent.postMessage(
      {
        type: "frequency:checkout",
        attempt,
        order: { key, order_id, amount, currency },
      },
      storefront,
    );
  });
  if (!result) return "dismissed";
  await request(
    "/orders/" + order.id + "/verify",
    { method: "POST", body: JSON.stringify(result) },
    token,
  );
  return "submitted";
}
