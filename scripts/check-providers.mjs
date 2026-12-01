import "dotenv/config";
const provider = process.env.AI_PROVIDER || "openrouter";
const timeout = () => AbortSignal.timeout(10000);
async function read(url, token) {
  const response = await fetch(url, {
    headers: token ? { Authorization: "Bearer " + token } : {},
    signal: timeout(),
  });
  if (!response.ok) throw Error("Provider returned HTTP " + response.status);
  return response.json();
}
async function check() {
  if (provider === "openrouter") {
    const id = process.env.OPENROUTER_MODEL || "google/gemma-4-31b-it:free";
    const { data } = await read("https://openrouter.ai/api/v1/models");
    const model = data.find((item) => item.id === id);
    if (
      !id.endsWith(":free") ||
      !model?.supported_parameters.includes("tools") ||
      Number(model.pricing.prompt) !== 0 ||
      Number(model.pricing.completion) !== 0 ||
      Object.values(model.pricing).some((p) => p != null && Number(p) !== 0)
    )
      throw Error("Configured model failed the free-tool-capability check.");
    console.log(
      "OpenRouter model verified: " +
        id +
        "; zero input/output price and tools available.",
    );
    if (process.env.OPENROUTER_API_KEY) {
      const { data: key } = await read(
        "https://openrouter.ai/api/v1/key",
        process.env.OPENROUTER_API_KEY,
      );
      const allowance = key.free_model_daily_requests;
      console.log(
        "Key accepted." +
          (allowance
            ? " Daily free requests remaining: " +
              allowance.remaining +
              " / " +
              allowance.limit +
              "."
            : " Check current limits in the dashboard."),
      );
    } else
      console.log(
        "OpenRouter key is absent. Catalogue mode is available. Create a free key at https://openrouter.ai/settings/keys.",
      );
  } else if (provider === "groq")
    console.log(
      "Groq configuration: " +
        (process.env.GROQ_API_KEY
          ? "key present; exercise a live tool call to verify."
          : "key absent; catalogue mode available."),
    );
  else console.log("Local provider mode: " + provider);
  const id = process.env.RAZORPAY_KEY_ID;
  if (id && !id.startsWith("rzp_test_"))
    throw Error("Only Razorpay test credentials are accepted.");
  console.log(
    id && process.env.RAZORPAY_KEY_SECRET
      ? "Razorpay test key pair configured. Complete a sandbox purchase to verify."
      : "Razorpay test keys are absent. See docs/free-tier.md.",
  );
}
check().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
