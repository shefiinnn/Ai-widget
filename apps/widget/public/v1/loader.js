(() => {
  const script = document.currentScript;
  if (!script || window.FrequencyWidget) return;
  function install() {
    if (window.FrequencyWidget) return;
    const origin = new URL(script.src).origin;
    const launcher = document.createElement("button");
    launcher.type = "button";
    launcher.setAttribute("aria-label", "Open shopping assistant");
    launcher.textContent = "Ask Frequency";
    launcher.style.cssText =
      "position:fixed;bottom:20px;right:22px;z-index:2147483000;background:#182e43;color:#fff;border:1px solid #48647b;box-shadow:0 7px 24px #12283a33;border-radius:30px;padding:14px 21px;font:600 14px system-ui;cursor:pointer";
    document.body.append(launcher);
    const backdrop = document.createElement("div");
    backdrop.hidden = true;
    backdrop.setAttribute("aria-hidden", "true");
    backdrop.style.cssText =
      "position:fixed;inset:0;z-index:2147483000;background:#fff;touch-action:none";
    document.body.append(backdrop);
    let frame,
      ready = false,
      pending,
      returnFocus;
    let gatewayScript, activeCheckout;
    const viewport = window.visualViewport;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let sheetAnimation;

    function slideSheet(closing, after) {
      const current = getComputedStyle(frame).transform;
      const interrupted = !!sheetAnimation;
      sheetAnimation?.cancel();
      if (innerWidth >= 540 || reducedMotion.matches || !frame.animate) {
        after?.();
        return;
      }
      const animation = frame.animate(
        [
          {
            transform: closing || interrupted ? current : "translateY(100%)",
          },
          { transform: closing ? "translateY(100%)" : "translateY(0)" },
        ],
        {
          duration: closing ? 220 : 300,
          easing: closing
            ? "cubic-bezier(.4,0,1,1)"
            : "cubic-bezier(.2,.8,.2,1)",
          fill: "forwards",
        },
      );
      sheetAnimation = animation;
      animation.onfinish = () => {
        if (sheetAnimation !== animation) return;
        sheetAnimation = undefined;
        after?.();
        animation.cancel();
      };
    }

    function loadGateway() {
      if (!gatewayScript) {
        gatewayScript = new Promise((resolve, reject) => {
          const sdk = document.createElement("script");
          sdk.src = "https://checkout.razorpay.com/v1/checkout.js";
          sdk.onload = () => resolve(window.Razorpay);
          sdk.onerror = () => {
            sdk.remove();
            gatewayScript = undefined;
            reject(new Error("Checkout script unavailable"));
          };
          document.head.append(sdk);
        });
      }
      return gatewayScript;
    }

    async function openCheckout(attempt, order) {
      const reply = (status, extra) =>
        frame.contentWindow.postMessage(
          { type: "frequency:checkout-result", attempt, status, ...extra },
          origin,
        );
      if (
        activeCheckout ||
        !order?.key?.startsWith("rzp_test_") ||
        !order.order_id?.startsWith("order_") ||
        order.currency !== "INR" ||
        !Number.isSafeInteger(order.amount) ||
        order.amount <= 0
      ) {
        reply("error");
        return;
      }
      const finish = (status, extra) => {
        if (activeCheckout?.attempt !== attempt) return;
        activeCheckout = undefined;
        frame.style.visibility = "";
        fit();
        frame.focus();
        reply(status, extra);
      };
      activeCheckout = { attempt, finish };
      try {
        const Razorpay = await loadGateway();
        if (activeCheckout?.attempt !== attempt) return;
        const payment = new Razorpay({
          key: order.key,
          order_id: order.order_id,
          amount: order.amount,
          currency: order.currency,
          name: "Frequency",
          description: "Test purchase",
          modal: { ondismiss: () => finish("dismissed") },
          handler: (result) =>
            finish("paid", {
              payment: result.razorpay_payment_id,
              signature: result.razorpay_signature,
            }),
        });
        activeCheckout.payment = payment;
        frame.style.visibility = "hidden";
        backdrop.hidden = true;
        payment.open();
      } catch {
        finish("error");
      }
    }
    function fit() {
      if (!frame) return;
      const mobile = window.innerWidth < 540;
      backdrop.hidden =
        !mobile ||
        frame.style.display === "none" ||
        frame.style.visibility === "hidden";
      // The keyboard resizes the host's visual viewport, not the iframe's.
      Object.assign(frame.style, {
        top: mobile ? (viewport?.offsetTop ?? 0) + "px" : "auto",
        left: mobile ? (viewport?.offsetLeft ?? 0) + "px" : "auto",
        bottom: mobile ? "auto" : "20px",
        right: mobile ? "auto" : "22px",
        width: mobile ? (viewport ? viewport.width + "px" : "100%") : "410px",
        height: mobile
          ? viewport
            ? viewport.height + "px"
            : "100dvh"
          : "min(690px, calc(100dvh - 40px))",
        borderWidth: mobile ? "0" : "1px",
        borderRadius: mobile ? "0" : "20px",
      });
    }
    let fitFrame = 0;
    function scheduleFit() {
      if (!frame || frame.style.display === "none" || fitFrame) return;
      fitFrame = requestAnimationFrame(() => {
        fitFrame = 0;
        fit();
      });
    }
    function close() {
      if (!frame || frame.style.display === "none" || frame.inert) return;
      frame.inert = true;
      pending = null;
      frame.contentWindow.postMessage({ type: "frequency:hide" }, origin);
      slideSheet(true, () => {
        frame.style.display = "none";
        backdrop.hidden = true;
        launcher.hidden = false;
        (returnFocus || launcher).focus({ preventScroll: true });
      });
    }
    function open(action = { view: "chat" }) {
      const opening = !frame || frame.style.display === "none" || frame.inert;
      if (!frame || frame.style.display === "none")
        returnFocus = document.activeElement;
      pending = action;
      if (!frame) {
        frame = document.createElement("iframe");
        frame.title = "Frequency shopping assistant";
        frame.allow = "microphone";
        frame.src =
          origin +
          "/?merchant=" +
          encodeURIComponent(script.dataset.widgetId || "frequency") +
          "&parent=" +
          encodeURIComponent(location.origin);
        frame.style.cssText =
          "display:none;position:fixed;z-index:2147483001;border:1px solid #acbac0;box-shadow:0 14px 65px #132c4155;background:white";
        document.body.append(frame);
      }
      frame.style.display = "block";
      frame.inert = false;
      fit();
      launcher.hidden = true;
      if (opening) slideSheet(false);
      frame.focus({ preventScroll: true });
      if (ready) {
        frame.contentWindow.postMessage(
          { type: "frequency:open", action: pending },
          origin,
        );
        pending = null;
      }
    }
    addEventListener("resize", scheduleFit);
    viewport?.addEventListener("resize", scheduleFit);
    viewport?.addEventListener("scroll", scheduleFit);
    addEventListener("message", (e) => {
      if (e.origin !== origin || e.source !== frame?.contentWindow) return;
      if (e.data?.type === "frequency:ready") {
        ready = true;
        if (pending) {
          frame.contentWindow.postMessage(
            { type: "frequency:open", action: pending },
            origin,
          );
          pending = null;
        }
      }
      if (e.data?.type === "frequency:close") close();
      if (
        e.data?.type === "frequency:checkout" &&
        typeof e.data.attempt === "string"
      )
        void openCheckout(e.data.attempt, e.data.order);
      if (
        e.data?.type === "frequency:checkout-timeout" &&
        activeCheckout?.attempt === e.data.attempt
      ) {
        const { payment, finish } = activeCheckout;
        finish("dismissed");
        payment?.close?.();
      }
    });
    launcher.onclick = () => open();
    window.FrequencyWidget = { open, close };
    dispatchEvent(new Event("frequency:installed"));
  }
  if (document.body) install();
  else document.addEventListener("DOMContentLoaded", install, { once: true });
})();
