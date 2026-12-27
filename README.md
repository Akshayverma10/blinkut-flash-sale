# Blinkut Flash Sale 🚀

## High-Concurrency Flash Sale and Inventory Management System

Blinkut is a flash-sale commerce prototype designed to handle sudden traffic spikes, protect inventory from overselling, and maintain reliable checkout and payment processing.

The system uses queue-based traffic admission, atomic inventory reservations, idempotent checkout, payment webhook handling, and asynchronous event processing.

## Live Deployment

### Live Frontend
https://blinkut-frontend.onrender.com

### Deployed Backend API
https://blinkut-flash-sale-s83w.onrender.com

### Backend Health Check
https://blinkut-flash-sale-s83w.onrender.com/health

### Backend Metrics
https://blinkut-flash-sale-s83w.onrender.com/metrics

### Flash Sale Stats
https://blinkut-flash-sale-s83w.onrender.com/api/flashsale/stats

The React frontend is connected to the deployed Express backend. Product catalog, queue admission, inventory reservation, checkout, and order tracking operations are handled through backend APIs.

**Deployment Note:** The backend is deployed on Render Free tier and may take some time to respond after inactivity.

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
