# Load and scaling notes

On **1 December 2026 at 3:28 PM IST**, Frequency sent **116 HTTP message requests within one second**. All 116 completed after the streams drained, with zero request errors or dropped arrivals. PostgreSQL contained 116 unique turns and 116 saved replies for the test sessions. [Raw one-second benchmark log](../tests/load/results/one-second.json)

| Measurement | Result |
| --- | ---: |
| Requests sent within the first second | 116 |
| Requests with a first streamed event within that second | 115 |
| Full replies completed within that second | 0 |
| Full replies completed after the streams drained | 116 |
| Request errors / dropped arrivals | 0 / 0 |
| p95 first streamed event | 680 ms |
| p95 full reply | 5,694 ms |
| Total elapsed time, including stream drain | 6.09 s |

The generator sent traffic to two NestJS replicas through the workstation's private IPv4 address. Both replicas used the same PostgreSQL database. The test exercised the real message endpoint, including session checks, catalogue and cart operations, streamed replies, and persistence. The model simulator added a five-second delay. The 116 figure is the tested one-second arrival rate. Maximum throughput, 24-hour endurance and live Groq capacity require separate measurements.

## Scaling target

One million unique inbound messages per day averages **11.57 requests/sec**, about **41,667 per hour** and **30 million per 30 days**. The tested burst of **116 arrivals/sec** is approximately ten times the daily average. If that peak persists and replies take five seconds on average, plan for roughly **580 simultaneous streams**.

Serve widget assets from a CDN and distribute HTTP streams across stateless API replicas. Keep PostgreSQL connection limits within a shared budget, and bound AI work by the provider's request quota and timeouts. Catalogue and cart operations remain available when the AI free tier reaches its limit. [Architecture](architecture.md) · [Free-tier behavior](free-tier.md)

## Reproduce

After completing the repository's database setup, run:

```powershell
pnpm build:api
pnpm bench one-second
```

The command writes `tests/load/results/one-second.json`. It binds to loopback by default. Set `$env:BENCH_HOST` to the workstation's private IPv4 address to repeat the route used for the recorded run.
