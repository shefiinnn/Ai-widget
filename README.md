# Frequency

A React audio storefront with an embeddable shopping assistant. The application targets **1,000,000 unique inbound shopper messages per day**. Product search, native voice, a persistent bag and Razorpay test checkout share a NestJS API.

| Daily target | Average / second | Average / hour | 30 days | Proposed peak |
| ---: | ---: | ---: | ---: | ---: |
| 1,000,000 | 11.57 | 41,667 | 30 million | 116/sec |

**Measured peak run.** 208,800 of 208,800 offered turns completed across two API processes in the 30-minute simulator workload, with 0 request errors and 0 dropped arrivals. The database audit found 208,800 persisted replies.

[Watch the narrated demo (1:43)](docs/demo/frequency-demo.mp4) · [Capacity PDF](output/pdf/Frequency-capacity.pdf) · [Load notes](docs/scale-1m.md) · [Raw measurements](tests/load/results) · [Architecture](docs/architecture.md) · [Free services and credentials](docs/free-tier.md)

![Frequency merchant storefront with its audio collection, capacity targets and floating assistant](docs/demo/storefront.png)

The video uses the keyless catalogue guide, shows the two-minute single-replica benchmark, and finishes with a labelled browser checkout test using a simulated Razorpay response. The capacity report includes the sustained run.

## Run locally

Use Node 22.20+, pnpm 10.27, and PostgreSQL 18. Run commands at the repository root. Catalogue shopping, the browser voice controls and the load suite work without credentials.

~~~sh
pnpm install --frozen-lockfile
cp .env.example .env
docker compose up -d
pnpm db:setup
pnpm dev
~~~

In PowerShell use `Copy-Item .env.example .env`. On Windows with PostgreSQL installed, run `.\scripts\local-db.ps1` in place of Docker Compose. The helper initializes a local development cluster on loopback port 55432 and accepts a custom PostgreSQL bin directory. Wait for the database to accept connections before running schema setup.

Open the [React storefront](http://localhost:5173). The [widget](http://localhost:5174) runs on a separate origin. The [health endpoint](http://localhost:3001/v1/health) reports the configured provider and sandbox availability. Open **System capacity** to explore peak concurrency and the recorded benchmark.

## Review the shopping journey

1. Open **Ask Frequency** and ask “Show me headphones under ₹3,000.” Select **Read aloud**, or tap the microphone, speak, review the transcript and send it.
2. Type “Add Studio One to my bag.” Open **Bag**, update the quantity, and inspect another product in **Catalogue**.
3. With Razorpay test credentials configured, select **Razorpay test checkout**. The widget polls the pending order. Once capture is verified, the purchased bag clears if its contents have remained unchanged.
4. With live AI unavailable, the panel labels its replies **Catalogue mode**. Exact-name product commands, price filters and manual shopping continue to work.

## Merchant embed

Load the versioned script once. It waits for the page body when installed in the document head. Replace the local widget origin for deployment. Configure the allowed storefront and widget origins before building the applications.

~~~html
<script async src="http://localhost:5174/v1/loader.js" data-widget-id="frequency"></script>
~~~

The demo storefront installs this same script. It lazy-loads the iframe and delegates microphone permission. Secrets belong in the private root environment file.

## Workspace

| Directory | Responsibilities |
| --- | --- |
| apps/storefront | React collection, product detail dialog, embed installation and capacity view |
| apps/widget | Loader, chat, native speech, bag and test checkout window |
| apps/api | NestJS HTTP controller, message execution, AI tools, commerce and payment services |
| packages/ui | Shared product cards, brand, design tokens and self-hosted typography |
| packages/api-client | Typed requests, TanStack Query options and incremental response reader |
| packages/contracts | Product, bag, message and stream event types |
| packages/db | Drizzle schema, SQL migrations, connection pool and repeatable seed |
| tests | Browser journey, isolated HTTP integration fixtures and arrival-rate load generator |

## Verify

~~~sh
pnpm build
pnpm bench smoke
~~~

The build type-checks the API and both React apps and generates production bundles. Benchmarks start a dedicated simulator server, write synthetic data into the separate frequency_bench database, and save JSON results. Profiles include smoke, baseline, busy, peak, slow, and verify.

With the dev servers running, execute `pnpm test:e2e` using installed Chrome. Alternatively install Playwright Chromium and set BROWSER_CHANNEL to chromium. To test the missing-credentials checkout message on a keyless installation, set TEST_CHECKOUT_MISSING to 1.

The integration suite requires a dedicated test database. The Windows helper and Compose initializer create frequency_test. In a separate PowerShell terminal:

~~~powershell
$env:TEST_DATABASE_URL='postgresql://frequency:localdev@127.0.0.1:55432/frequency_test'
$env:DATABASE_URL=$env:TEST_DATABASE_URL
pnpm db:setup
pnpm build:api
pnpm test:integration
~~~

The test subprocess intercepts external model and payment HTTP calls. The suite exercises all six tools, incremental replies, cart replay, session ownership, signatures, webhook redelivery, and capture confirmation. With both React apps running, set `TEST_BROWSER_FIXTURE=1` to also exercise the speech transcript, checkout popup, signed test callback and bag refresh in Chrome. The credential guide covers the live sandbox checks. [Asset credits](docs/assets.md)
