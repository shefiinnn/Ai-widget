// Loaded only by the isolated integration-test subprocess. No external request is allowed.
import { randomUUID } from "node:crypto";
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
const orders = new Map();
globalThis.fetch = async (input, options = {}) => {
  const url = new URL(String(input));
  if (url.host === "openrouter.ai") {
    if (url.pathname.endsWith("/models"))
      return json({
        data: [
          {
            id: "google/gemma-4-31b-it:free",
            pricing: { prompt: "0", completion: "0" },
            supported_parameters: ["tools"],
          },
        ],
      });
    const body = JSON.parse(options.body);
    if (
      !body.model.endsWith(":free") ||
      body.provider.max_price.prompt !== 0 ||
      body.provider.max_price.completion !== 0
    )
      throw Error("Invalid pricing guard");
    const prompt = body.messages
      .filter((m) => m.role === "user")
      .at(-1)?.content;
    if (prompt === "quota")
      return json({ error: "quota" }, 429, { "Retry-After": "2" });
    if (body.stream) {
      if (prompt === "add then fail")
        return json({ error: "unavailable" }, 503);
      const chunks =
        prompt === "search"
          ? [
              "<tool",
              "_call>\n<function=search_products>\n",
              "<parameter=query>headphones</parameter></function></tool",
              "_call>\nYour shopping request is complete.",
            ]
          : ["Your shopping request is complete."];
      return new Response(
        chunks
          .map(
            (content) =>
              "data: " +
              JSON.stringify({ choices: [{ delta: { content } }] }) +
              "\n\n",
          )
          .join("") + "data: [DONE]\n\n",
        { headers: { "Content-Type": "text/event-stream" } },
      );
    }
    const choices = {
      details: ["get_product_details", { productId: "studio" }],
      add: ["add_to_cart", { productId: "studio", quantity: 1 }],
      "add then fail": ["add_to_cart", { productId: "studio", quantity: 1 }],
      quantity: ["set_cart_quantity", { productId: "studio", quantity: 3 }],
      remove: ["remove_from_cart", { productId: "studio" }],
      bag: ["get_cart", {}],
    };
    const [name, args] = choices[prompt] || [
      "search_products",
      { query: "headphones", maxPricePaise: 300000 },
    ];
    return json({
      choices: [
        {
          message: {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                type: "function",
                id: "call-test",
                function: { name, arguments: JSON.stringify(args) },
              },
            ],
          },
        },
      ],
    });
  }
  if (url.host === "api.razorpay.com") {
    const path = url.pathname;
    if (path === "/v1/orders" && options.method === "POST") {
      const body = JSON.parse(options.body),
        id = "order_" + randomUUID();
      orders.set(id, body);
      return json({ id });
    }
    if (path.startsWith("/v1/payments/")) {
      const id = path.slice("/v1/payments/".length),
        order_id = id.replace("pay_", "order_");
      return json({
        id,
        order_id,
        status: "captured",
        amount: orders.get(order_id)?.amount,
        currency: "INR",
      });
    }
    if (path.endsWith("/payments")) return json({ items: [] });
  }
  throw Error("Unexpected test transport request");
};
