import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { Assistant } from "./Assistant";
import "./style.css";
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <Assistant />
    <Toaster
      position="bottom-center"
      containerStyle={{ bottom: 76 }}
      toastOptions={{
        duration: 2800,
        className: "widgetToast",
        error: {
          duration: 4500,
        },
      }}
    />
  </QueryClientProvider>,
);
