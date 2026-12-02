import { queryOptions } from "@tanstack/react-query";
import type { Product, Cart, Turn, StreamEvent } from "@frequency/contracts";
export const apiOrigin =
  import.meta.env.VITE_API_ORIGIN || "http://localhost:3001";
export const widgetOrigin =
  import.meta.env.VITE_WIDGET_ORIGIN || "http://localhost:5174";
export const productImageOrigin =
  import.meta.env.VITE_STOREFRONT_ORIGIN || apiOrigin;
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const response = await fetch(apiOrigin + "/v1" + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      data.message || "Request failed. Please try again.",
    );
  }
  return response.json();
}
export const productQuery = queryOptions({
  queryKey: ["products"],
  queryFn: () => request<Product[]>("/products"),
  staleTime: 60000,
});
export const cartQuery = (token: string) =>
  queryOptions({
    queryKey: ["cart", token],
    queryFn: () => request<Cart>("/cart", {}, token),
    enabled: !!token,
  });
export const historyQuery = (token: string) =>
  queryOptions({
    queryKey: ["messages", token],
    queryFn: () => request<Turn[]>("/messages", {}, token),
    enabled: !!token,
  });
export async function streamTurn(
  token: string,
  clientMessageId: string,
  text: string,
  onEvent: (e: StreamEvent) => void,
  replaces?: string,
) {
  const response = await fetch(apiOrigin + "/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ clientMessageId, text, replaces }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok || !response.body) throw Error("Message could not be sent.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "",
    done = false;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      buffer += next.value;
      let stop;
      while ((stop = buffer.indexOf("\n")) >= 0) {
        const event: StreamEvent = JSON.parse(buffer.slice(0, stop));
        buffer = buffer.slice(stop + 1);
        if (event.type === "error") throw Error(event.text);
        onEvent(event);
        if (event.type === "done") done = true;
      }
    }
  } finally {
    reader.releaseLock();
  }
  if (!done)
    throw Error("Connection interrupted. Retry to recover this message.");
}
export const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
