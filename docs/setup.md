# Setup and reviewer guide

Frequency runs as three local services in one pnpm workspace. The React storefront automatically embeds the separately hosted React widget. The NestJS API serves the catalogue, chat and checkout and stores durable state in PostgreSQL.

## Run from a fresh checkout

Install Node.js 22.20 or later, pnpm 10.27.0, and Docker with Compose. PostgreSQL 18 runs in Compose. Use the repository root for every command.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
docker compose up -d
```

On PowerShell replace the copy command with `Copy-Item .env.example .env`. If you already have a local PostgreSQL installation on Windows, `./scripts/local-db.ps1` can initialize a development cluster instead of Compose. Use one database startup method and wait for it to accept connections on `127.0.0.1:55432`.

```sh
pnpm db:setup
pnpm dev
```

| Local URL                         | Expected result                                                   |
| --------------------------------- | ----------------------------------------------------------------- |
| `http://localhost:5173`           | Storefront with the **Ask Frequency** launcher                    |
| `http://localhost:5174`           | Standalone widget development origin                              |
| `http://localhost:3001/v1/health` | Health JSON showing provider selection and checkout configuration |

## Walk through the features

1. Open **Ask Frequency** on the storefront and send “Show me headphones under ₹3,000.” Open a product result, then add an item and change its quantity in **Bag**. Reload and confirm the bag is restored.
2. Try the microphone, review the editable transcript and send it. Try **Read aloud** on a reply. Browser speech and microphone permissions determine availability. Typing remains available.
3. With a Groq Free Plan key, set `AI_PROVIDER=groq`, `GROQ_API_KEY`, and `GROQ_MODEL` in the root `.env`. Restart the API and check for an AI-labelled response to a shopping request. `pnpm check:providers` checks provider configuration without sending an inference request. Without an available model, try the same journey in **Catalogue mode**. See the [provider limits and credential guide](free-tier.md).
4. For checkout, put a Razorpay Test Mode ID beginning with `rzp_test_` and its matching secret in `.env` as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Restart the API. Add a product and complete a sandbox payment in the overlay with a [documented test payment method](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/). A verified capture clears the purchased bag when its revision still matches. For webhook setup, see the [credential guide](free-tier.md).

## Embed on a merchant page

```html
<script
  async
  src="http://localhost:5174/v1/loader.js"
  data-widget-id="frequency"
></script>
```

The demo React storefront uses this loader. For hosting, publish each frontend bundle, configure the storefront, widget and API origins before building, and serve the loader from the widget's HTTPS origin. The API uses runtime origin settings. The browser bundles use the `VITE_` origin settings from `.env.example`. Keep API secrets in the backend environment. See [architecture and deployment](architecture.md).

## Vercel reviewer demo

Import the same GitHub repository into three Vercel projects. Enable access to source files outside each root so that builds can resolve the pnpm workspace packages. Use the stable HTTPS domains assigned to the projects in these settings.

| Vercel root directory | Environment variables                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/storefront`     | `VITE_API_ORIGIN`, `VITE_WIDGET_ORIGIN`, `VITE_STOREFRONT_ORIGIN`                                                                        |
| `apps/widget`         | `VITE_API_ORIGIN`, `VITE_STOREFRONT_ORIGIN`                                                                                              |
| `apps/api`            | `DATABASE_URL`, `STOREFRONT_ORIGIN`, `WIDGET_ORIGIN`, and optionally the Groq Free Plan and Razorpay Test Mode variables described above |

Create a separate hosted PostgreSQL database for the demo. From the repository root, run `pnpm db:setup` with a direct connection to that database, then configure the API with its pooled URL and a small per-instance `DB_POOL_MAX`. Deploy the three projects with their final origins in place. For the reviewer, share the storefront URL and verify that the launcher, catalogue photos, streamed chat and bag work there. If test checkout is configured, verify it on the same storefront.

## Verify

- `pnpm build` type-checks and builds the applications.
- `pnpm test:e2e` checks the browser journey with the dev services running and Chrome installed. Use `BROWSER_CHANNEL=chromium` for installed Playwright Chromium.
- `pnpm test:integration` exercises tool calls, session ownership and signed checkout callbacks against a dedicated test database with model and payment fixture transports. See the [integration commands](../README.md#verify).
- `pnpm build:api` followed by `pnpm bench one-second` reproduces the network benchmark against a separate database. See the [benchmark scope and results](scale-1m.md).
