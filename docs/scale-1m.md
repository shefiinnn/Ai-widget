# One million messages per day

**Measured on 1 December 2026.** The final two-process run completed **208,800 of 208,800 scheduled turns** at a target of 116 arrivals/second over 30 minutes. Including the final drain, it completed **115.66 turns/second**, or 10.0 times the required daily average. The test used a delayed local model, real NestJS request handlers, and PostgreSQL. Free AI quota is sized separately. [Standalone PDF](../output/pdf/Frequency-capacity.pdf)

## Traffic model

| Quantity | Calculation | Value |
| --- | --- | ---: |
| Unique inbound messages per day | Design target | 1,000,000 |
| Average rate | 1,000,000 ÷ 86,400 | 11.57/sec |
| Average hourly count | 1,000,000 ÷ 24 | 41,667 |
| Monthly volume | 1,000,000 × 30 | 30 million |
| Busy-hour scenario | 20% of the day ÷ 3,600 seconds | 55.56/sec |
| Peak scenario | Roughly 10 times the average | 116/sec |

A turn counts once under a unique session/client-message key. The database stores inbound text and the final response in one row. Tool calls, response chunks and replayed requests have separate meanings. The 20% busy-hour concentration and 10× burst are sizing assumptions. A five-second mean response at peak implies approximately 580 streams in flight. At fifteen seconds, the estimate grows to 1,740.

## Results

| Run | Target/sec | Scheduled window (s) | Offered | Completed | Errors | Dropped | p95 turn (ms) | p95 cart read (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | 12 | 900 | 10,800 | 10,800 | 0 | 0 | 5,062 | 17 |
| Single API check | 116 | 120 | 13,920 | 13,920 | 0 | 0 | 6,229 | 564 |
| Slow model | 116 | 60 | 6,960 | 6,960 | 0 | 0 | 16,171 | 432 |
| Two-API sustained peak | 116 | 1800 | 208,800 | 208,800 | 0 | 0 | 5,969 | 357 |
| Initial calibration | 116 | 1800 | 208,800 | 151,930 | 5,079 | 51,791 | 8,183 | 1,426 |

A completion requires a terminal simulator reply after persistence. Errors include unsuccessful HTTP attempts, interrupted streams or missing terminal events. Dropped arrivals were never dispatched because scheduling lag exceeded one second. First-event latency measures the first parsed application event. It can represent product cards; measuring live-model first-token latency needs a separately instrumented live request.

### Sustained peak acceptance checks

| Preselected check | Measured value | Outcome |
| --- | ---: | --- |
| Application turn errors below 1% | 0.000% | Met |
| Zero dropped arrivals | 0 | Met |
| p95 cart reads below 500 ms | 357 ms | Met |
| Unique accepted session/message keys | 208,800 unique / 208,800 accepted | Met |

The final test reached 1,276 concurrent requests including the synthetic model wait. The p95 first-event latency was 764 ms. Cart probes recorded 0 HTTP failures. Across both API processes, sampled peak RSS was 591 MiB, total CPU consumption was 1448 CPU-seconds, sampled peak pool connections were 20, and the highest sampled aggregate pool wait queue was 756. These process metrics exclude PostgreSQL and the generator.

### What changed after the first run

The initial single-process run at commit 2a0ef4c completed 151,930 turns, encountered 5,079 errors and missed 51,791 arrivals while application builds and browser work shared the machine. Maximum generator lag reached 333,938 ms. Its original scheduler slept once for every overdue arrival. After a timer stall this could compound the backlog. The revised generator dispatches all due arrivals on each clock tick and reports skipped work.

The corrected two-minute single-process test completed 13,920 turns. Its p95 cart read was 564 ms and its database pool recorded 217 waiting clients at the busiest sample. The sustained repeat distributed work directly across two NestJS processes and allocated ten database connections per process. Sessions were issued by one replica and reused across both. The shared PostgreSQL database enforced ownership, quotas and write deduplication. The final test used benchmark source 1538199. Generator, API process count and competing workloads differed between runs, so the improvement cannot be attributed entirely to horizontal scaling.

## Reproduce

Use Node 22.20, pnpm 10.27, PostgreSQL 18.3 and the root setup instructions. The recorded machine had Intel(R) Core(TM) i5-8250U CPU @ 1.60GHz, 8 logical CPUs and 16 GiB RAM on Windows. API, generator and PostgreSQL shared that machine. Development activity, including a short demo recording, overlapped portions of testing.

~~~sh
pnpm install --frozen-lockfile
pnpm build:api
pnpm bench baseline
pnpm bench verify
pnpm bench slow
pnpm bench peak
~~~

Use an existing database ending in **_bench**. The wrapper migrates and seeds it, starts loopback-only simulator APIs and shuts them down after the run. The peak profile uses two replicas by default. BENCH_REPLICAS overrides the count from one to four while preserving the total pool budget. BENCH_DATABASE_URL and BENCH_PORT select an isolated database and the first listening port. The optional busy profile runs the 56/sec scenario for an hour. The published measurements cover the runs in the table.

The workload uses 64 visitor sessions, 90% catalogue searches and 10% absolute cart-quantity tool operations. Every twentieth completed message also triggers a cart read. Repeatedly setting the same quantity can leave a cart line unchanged. The workload therefore exercises tool routing and idempotency but is not a high-cardinality inventory or payment benchmark. The slow-provider scenario delays each response by fifteen seconds. The other measured runs use five seconds. No load traffic reaches an AI provider or payment gateway.

## Persistence and capacity boundaries

The post-run audit of the final cohort found 208,800 accepted rows, 208,800 saved replies and 208,800 simulator replies. It checked uniqueness independently of the HTTP generator. Across the benchmark database, total turn-table and index size divided by live rows was about 885 bytes per turn at the audit snapshot. At the same payload distribution 30 million monthly turns would occupy roughly 26.6 GB for that relation and its indexes. Budget additional space for WAL, backups, carts, sessions, fragmentation and real conversation lengths.

The application can drain streams without holding a database connection during inference. Static assets can use a CDN, and stateless API replicas can sit behind a streaming-compatible load balancer. This test used direct local round-robin dispatch. Validate proxy buffering, TLS, network distribution, database failover, retention and backups on the intended deployment. Long-running performance and a full 24-hour million-turn endurance run remain separate validations.

OpenRouter's zero-purchase allowance is 50 free requests/day under the documented tier. A two-call shopping turn would consume two of those requests. One million two-call AI turns would require two million provider requests per day. Catalogue mode handles provider exhaustion. Live generative AI coverage at the daily design target is outside the evidence from this test. [Free-tier limits and fallback](free-tier.md)

[Raw generator JSON and database audit](../tests/load/results)
