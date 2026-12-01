# System architecture

Frequency packages a single registered demo merchant, its audio catalogue, and a separately hosted assistant. Storefront and widget can deploy as independent static bundles. The backend owns all money, tools and durable state.

~~~mermaid
flowchart LR
  S[Merchant React storefront] --> L[Versioned embed loader]
  L --> W[Widget iframe]
  S -->|Catalogue| A[NestJS API]
  W -->|Session token and NDJSON stream| A
  W -->|Merchant checkout overlay| C[Razorpay overlay on merchant page]
  C --> A
  A --> D[(PostgreSQL + Drizzle)]
  A --> M[Free OpenRouter or Groq]
  C --> R[Razorpay Test Mode]
  R -->|Signed capture| A
~~~

## Message lifecycle

1. The loader checks iframe source and origin for messages. The widget checks its configured parent origin. A cryptographically random bearer token identifies the visitor. PostgreSQL stores its SHA-256 digest. Each private cart, order and conversation query checks session ownership.
2. The API validates the input, applies a shared visitor limit, and inserts a turn with a unique session/client-message ID. A completed replay returns the stored reply. A simultaneous duplicate receives HTTP 409. A turn interrupted by server failure can be reclaimed with the same ID after two minutes.
3. The selected adapter offers six JSON-schema tools for product search, details, cart contents, add, absolute quantity, and removal. Zod validates arguments. The backend supplies ownership, price and product identity from the catalogue. Model context uses three recent completed turns.
4. The API emits product cards and cart updates as tools complete. The optional follow-up model request streams reply text. A tool-assisted turn uses at most two external requests. History stores prompt and final response in a single row. DB transactions end before external network calls.
5. The widget consumes newline-delimited JSON over fetch. TanStack Query reconciles the canonical history and cart. Reloading the panel recovers completed messages. Browser speech recognition inserts editable text. Browser synthesis reads an assistant reply on request.

## Cart and checkout correctness

UI and AI use the same cart service. Each mutating tool records a logical action key in the same transaction as its cart update. Per-session PostgreSQL advisory locks serialize concurrent updates. Absolute quantities are limited to 20 units per product. A revision counter changes with the bag.

Checkout reserves an immutable order snapshot and amount in paise under that lock. A pending checkout for the same revision can be reused. The API creates the remote order in Test Mode, outside the transaction. The storefront loader opens Razorpay Standard Checkout over the merchant page. The iframe and loader exchange public order details and the signed result through origin- and source-checked messages. The visitor token stays in the iframe, which sends the result to the API. Capture verification checks remote order, amount, currency and payment state. A signed raw-body webhook or a server lookup can finish the order. The database locks the order before marking it paid. Duplicate capture events are harmless. A bag changed since checkout is preserved.

## Scale-out and operation

Serve images, loader and frontend assets from static hosting or a CDN. Route /v1 to interchangeable API replicas behind a streaming-capable reverse proxy. Disable response buffering for /v1/messages, allow sufficient idle time, and test first-event latency after deployment. The development API binds to loopback. HOST and PORT configure the listener. Configure HTTPS, origins and build-time Vite service URLs for the target installation.

This implementation uses PostgreSQL for quota windows, deduplication and cart serialization. That keeps the free local setup to one data service. Each API process allows 20 PostgreSQL pool connections. Budget database capacity across all replicas and preserve headroom for migrations and monitoring. Benchmark before increasing pool size. A shared cache or a separate quota store becomes justified if measurements show database contention.

The catalogue uses a bounded query over 26 seeded products. Larger catalogues need paginated, indexed product search. The hosted production plan also needs a chosen retention policy, backups with restore tests, session expiry, multi-merchant provisioning if required, provider availability targets, and an ingress policy suited to the merchant. Browser CORS and a public widget ID are integration settings; private data access relies on visitor tokens. This project ships a single-merchant deployment.

## Operational measurements

The benchmark records completed turns, missing arrivals, response errors, first-event and completion p95s, peak concurrent work and p95 cart reads. The simulator-only diagnostics endpoint reports API CPU time, RSS, database pool size and pool waiters for instrumented runs. Keep credentials, visitor tokens, raw prompts and microphone audio out of logs.
