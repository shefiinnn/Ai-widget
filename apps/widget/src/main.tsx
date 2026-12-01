import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Assistant } from "./Assistant";
import { CheckoutPage } from "./checkout";
import "./style.css";
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    {new URLSearchParams(location.search).has("checkout") ? (
      <CheckoutPage />
    ) : (
      <Assistant />
    )}
  </QueryClientProvider>,
);
