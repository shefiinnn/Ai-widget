import { useEffect, useState } from "react";
import { request, money } from "../../../packages/api-client";
import { Brand } from "../../../packages/ui/Brand";
type Checkout = {
  id: string;
  order_id: string;
  amount: number;
  key: string;
  currency: string;
};
type Context = { order: Checkout; token: string };
type GatewayResult = {
  razorpay_payment_id: string;
  razorpay_signature: string;
};
type RazorpayConstructor = new (options: Record<string, unknown>) => {
  open: () => void;
};
export function launchCheckout(
  token: string,
  onOrder: (id: string) => void,
  onError: (s: string) => void,
) {
  const popup = window.open(
    location.origin + "/?checkout=1",
    "_blank",
    "popup,width=510,height=710",
  );
  if (!popup) {
    onError("Allow the checkout window, then try again.");
    return;
  }
  let context: Context | undefined,
    ready = false;
  const deliver = () => {
    if (ready && context)
      popup.postMessage(
        { type: "frequency:checkout", context },
        location.origin,
      );
  };
  const receive = (e: MessageEvent) => {
    if (e.origin !== location.origin || e.source !== popup) return;
    if (e.data?.type === "frequency:payment-ready") {
      ready = true;
      deliver();
    }
    if (e.data?.type === "frequency:received") cleanup();
  };
  const cleanup = () => {
    window.removeEventListener("message", receive);
    clearTimeout(timer);
  };
  const timer = setTimeout(cleanup, 30000);
  window.addEventListener("message", receive);
  request<Checkout>(
    "/checkout",
    { method: "POST", body: JSON.stringify({ attempt: crypto.randomUUID() }) },
    token,
  )
    .then((order) => {
      context = { order, token };
      onOrder(order.id);
      deliver();
    })
    .catch((e) => {
      cleanup();
      popup.close();
      onError(e.message);
    });
}
export function CheckoutPage() {
  const [context, setContext] = useState<Context>(),
    [status, setStatus] = useState("Connecting to your shopping bag…"),
    [ready, setReady] = useState(false);
  useEffect(() => {
    const receive = (e: MessageEvent) => {
      if (
        e.origin !== location.origin ||
        e.source !== window.opener ||
        e.data?.type !== "frequency:checkout"
      )
        return;
      setContext(e.data.context);
      setStatus("Complete this purchase using Razorpay Test Mode.");
      window.opener.postMessage(
        { type: "frequency:received" },
        location.origin,
      );
    };
    window.addEventListener("message", receive);
    window.opener?.postMessage(
      { type: "frequency:payment-ready" },
      location.origin,
    );
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => setReady(true);
    script.onerror = () =>
      setStatus("Razorpay checkout could not load. Reopen checkout to retry.");
    document.head.append(script);
    return () => window.removeEventListener("message", receive);
  }, []);
  function pay() {
    if (!context) return;
    const { order, token } = context;
    const Razorpay = (window as unknown as { Razorpay: RazorpayConstructor })
      .Razorpay;
    new Razorpay({
      key: order.key,
      order_id: order.order_id,
      amount: order.amount,
      currency: order.currency,
      name: "Frequency",
      description: "Test purchase",
      modal: {
        ondismiss: () => setStatus("Checkout dismissed. Your bag is saved."),
      },
      handler: async (result: GatewayResult) => {
        try {
          const r = await request<{ status: string }>(
            "/orders/" + order.id + "/verify",
            {
              method: "POST",
              body: JSON.stringify({
                payment: result.razorpay_payment_id,
                signature: result.razorpay_signature,
              }),
            },
            token,
          );
          setStatus(
            r.status === "paid"
              ? "Test payment confirmed. Return to your shopping bag."
              : "Payment pending confirmation. Return to your shopping bag.",
          );
          setContext(undefined);
        } catch {
          setStatus("Checking payment status. Return to your shopping bag.");
        }
      },
    }).open();
  }
  return (
    <main className="checkoutPage">
      <Brand />
      <p className="overline">Test checkout</p>
      <h1>Order review</h1>
      <p>{status}</p>
      {context && (
        <button className="pill" disabled={!ready} onClick={pay}>
          Pay {money(context.order.amount)} in Test Mode
        </button>
      )}
    </main>
  );
}
