## Performance & Reliability Testing

Blinkut Flash Sale Backend was tested for inventory consistency, checkout reliability, and API performance.

### Functional Tests
- Checkout idempotency: PASS
- Payment success webhook: PASS
- Payment failure and stock restoration: PASS
- Order status tracking: PASS
- Inventory overselling prevention: PASS
- 30 concurrent reservation requests: 10 successful reservations, 20 sold-out responses
- Overselling detected: 0
- Unexpected API errors: 0

### Load Test Results

A staged HTTP load test was conducted against the deployed health endpoint.

| Offered Load | Actual Throughput | Average Latency | p99 Latency | Errors |
|---|---:|---:|---:|---:|
| 500 RPS | 414.5 RPS | 254.56 ms | 1758 ms | 0 |
| 1000 RPS | 558.5 RPS | 409.57 ms | 4125 ms | 1 |
| 3000 RPS | 352.1 RPS | 1283.68 ms | 6486 ms | 5 |

These results represent short-duration health endpoint tests on a free-tier deployment and do not establish sustained 3000 RPS transactional checkout capacity.

Further performance optimization and full transactional load testing are required for production-scale flash sales.
