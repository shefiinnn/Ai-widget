import { widgetOrigin } from "../../../packages/api-client";
type Action = { view: "chat" | "bag" | "add"; productId?: string };
declare global {
  interface Window {
    FrequencyWidget?: { open: (action: Action) => void; close: () => void };
  }
}
export function install() {
  if (document.getElementById("frequency-loader")) return;
  const s = document.createElement("script");
  s.id = "frequency-loader";
  s.src = widgetOrigin + "/v1/loader.js";
  s.async = true;
  s.dataset.widgetId = "frequency";
  document.body.append(s);
}
export function openWidget(action: Action) {
  if (window.FrequencyWidget) window.FrequencyWidget.open(action);
  else {
    window.addEventListener(
      "frequency:installed",
      () => window.FrequencyWidget?.open(action),
      { once: true },
    );
    install();
  }
}
