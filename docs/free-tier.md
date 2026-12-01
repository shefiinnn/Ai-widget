# Free services and key setup

## Optional OpenRouter provider

Create a free account, open Keys, and create a key. Enter the secret in the root .env file and restart the API. This workflow uses a zero-purchase account. Keep keys out of chat, source control and frontend variables. [OpenRouter keys](https://openrouter.ai/settings/keys)

~~~dotenv
AI_PROVIDER=openrouter
OPENROUTER_API_KEY=your-local-key
OPENROUTER_MODEL=google/gemma-4-31b-it:free
~~~

On 1 December 2026 the public catalogue listed this model with tool support and zero input and output prices. Before inference the adapter verifies the explicit :free suffix, model availability, tool capability and prices. It caches successful verification for five minutes and sets zero prompt, completion and request price ceilings. To change models, choose another explicitly free tool-capable model and restart. [Model catalogue](https://openrouter.ai/api/v1/models) · [Price ceilings](https://openrouter.ai/docs/guides/routing/provider-selection)

OpenRouter documents 20 requests/minute and 50 requests/day for the tier with less than $10 purchased. The application's limits match the zero-purchase tier. One tool-assisted turn can consume two requests, giving a maximum of 25 two-call turns per day under that allowance. Shared PostgreSQL counters reserve the request budget across API replicas. The backend can receive an earlier upstream limit and observes the provider's cooldown. [OpenRouter usage limits](https://openrouter.ai/docs/api/reference/limits)

Run `pnpm check:providers` to verify the selected model and read the account's reported free allowance. This makes no generation or payment request and never prints credentials. Then send “Show me headphones under ₹3,000,” followed by “Add Studio One to my bag.” Check for a Frequency AI reply and a single unit added to the bag. Health reports configuration. A completed AI-labelled reply verifies an actual provider response.

## Default provider · Groq Free Plan

Use AI_PROVIDER=groq, GROQ_API_KEY and GROQ_MODEL=qwen/qwen3.8-27b on a Free Plan organization. On 1 December 2026 Groq listed 30 RPM, 1,000 RPD, 8,000 TPM and 200,000 TPD for this tool-capable model. Confirm your organization's limits. The adapter reserves a conservative token estimate and can reach its local budget earlier. Provider selection is explicit. [Rate limits](https://console.groq.com/docs/rate-limits) · [Tool support](https://console.groq.com/docs/tool-use/overview)

## Failure behavior

| Condition | Shopper experience |
| --- | --- |
| Missing credentials, free model unavailable, quota exhausted or upstream timeout | Clearly labelled catalogue mode, budget filters, exact product commands, and manual shopping |
| Provider fails after a tool executes | Factual tool result. A repeated client message retrieves the same turn and persisted cart operation. |
| Unsupported microphone, denied permission, or browser recognition network failure | Status feedback and an editable text composer |
| Speech synthesis unavailable | Full text response |
| Missing Razorpay test keys | Checkout configuration message and a saved bag |
| Delayed payment callback | Local order polling and server-side payment lookup, plus signed webhook support |

Speech input uses SpeechRecognition or webkitSpeechRecognition. Output uses speechSynthesis. Some browsers run their own recognition service remotely. The app sends the submitted transcript to its backend. Try a manual voice test on the real embedded page, grant microphone permission, and review the transcript before sending. Use HTTPS for deployment and permit microphone delegation in the storefront's permissions policy. [Speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

## Razorpay Test Mode

1. Sign in to the Razorpay dashboard and choose Test Mode. Under Account & Settings → API Keys, generate a test key pair.
2. Put the ID beginning with rzp_test_ in RAZORPAY_KEY_ID and its secret in RAZORPAY_KEY_SECRET. Restart the API. A live key ID causes startup to fail.
3. Add a product and select Razorpay test checkout. Use a documented sandbox payment method. Verify the confirmed order in the widget, then try a separate cancelled checkout.
4. To exercise webhooks, register a reachable HTTPS endpoint ending in /v1/webhooks/razorpay for payment.captured. Set RAZORPAY_WEBHOOK_SECRET to the matching signing secret. Local development also supports server-side capture lookup.

[Generate test keys](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/) · [Checkout and sandbox methods](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) · [Webhook validation](https://razorpay.com/docs/webhooks/validate-test/)
