# Blinkut Flash Sale 🚀

## High-Concurrency Flash Sale and Inventory Management System

Blinkut is a flash-sale commerce prototype designed to handle sudden traffic spikes, protect inventory from overselling, and maintain reliable checkout and payment processing.

The system uses queue-based traffic admission, atomic inventory reservations, idempotent checkout, payment webhook handling, and asynchronous event processing.

## Problem Statement

Traditional flash-sale systems can experience:

- Sudden traffic spikes and server overload
- Overselling due to concurrent stock requests
- Duplicate orders caused by repeated checkout requests
- Inventory inconsistencies during payment failures
- Slow responses under heavy load
- Poor user experience when products sell out quickly

Blinkut addresses these challenges through controlled admission, inventory protection, and transactional order processing.

## Key Features

- Flash-sale waiting room and queue admission
- Redis-backed queue coordination
- PostgreSQL inventory management
- Atomic stock reservation
- Reservation expiration and stock recovery
- Idempotent checkout
- Payment success and failure webhook handling
- Duplicate webhook protection
- RabbitMQ asynchronous event processing
- Catalog and read-model support
- Order tracking API
- React-based frontend
- Automated load and functional test scripts

## System Architecture

Customer → React Frontend → Express API → Flash Sale Queue → Redis

Inventory API → PostgreSQL → Reservation Management

Checkout API → Order Management → Payment Webhook

Inventory Events → RabbitMQ → Event Consumer → Read Model and Notifications

## Technology Stack

### Backend
- Node.js
- TypeScript
- Express.js

### Database and Infrastructure
- PostgreSQL
- Redis
- RabbitMQ

### Frontend
- React
- Vite
- JavaScript
- CSS

## Project Structure

```text
Blinkut-Flash-Sale/
│
├── Frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── style.css
│   ├── package.json
│   └── load-test.cjs
│
├── src/
│   ├── catalog/
│   ├── checkout/
│   ├── database/
│   ├── flashsale/
│   ├── inventory/
│   ├── messaging/
│   ├── monitoring/
│   ├── notifications/
│   ├── payment/
│   ├── readmodel/
│   ├── routes/
│   └── server.ts
│
├── test/
├── tests/
├── load-test.cjs
├── test-checkout-idempotency.cjs
├── test-payment-success.cjs
├── test-payment-failure.cjs
├── package.json
├── package-lock.json
└── README.md
```

## Installation

Requirements:
- Node.js and npm
- PostgreSQL
- Redis
- RabbitMQ

Clone the repository:

```bash
git clone https://github.com/Akshayverma10/blinkut-flash-sale.git
cd blinkut-flash-sale
npm install
```

Configure the required database and service connection settings using a local environment configuration.

Start the backend:

```bash
npm start
```

Start the frontend in another terminal:

```bash
cd Frontend
npm install
npm run dev
```

Open the Vite development URL, normally:

http://localhost:5173/

## Testing

Run the automated test scripts from the project root:

```bash
node load-test.cjs
node test-checkout-idempotency.cjs
node test-payment-success.cjs
node test-payment-failure.cjs
```

The flash-sale queue may need to be reset between independent test runs.

## Recorded Test Results

The recorded local 100-user load test reported:

- Total queue join attempts: 100
- Successful queue joins: 100
- Admitted users: 5
- Waiting users: 95
- Reservation requests: 5
- Successful reservations: 5
- Unexpected errors: 0
- Remaining stock: 95 from initial stock of 100
- Overselling: Not detected
- Stock consistency: PASS
- Queue join throughput: Approximately 1.6k
## Performance & Reliability Testing

### Functional Tests
- Checkout idempotency: PASS
- Payment success webhook: PASS
- Payment failure and stock restoration: PASS
- Order status tracking: PASS
- 30 concurrent reservation requests: PASS
- Successful reservations: 10
- Sold-out responses: 20
- Unexpected errors: 0
- Overselling: NOT DETECTED

### Deployed Health Endpoint Load Test

| Offered RPS | Actual RPS | Average Latency | p99 Latency |
|---|---:|---:|---:|
| 500 | 414.5 | 254.56 ms | 1758 ms |
| 1000 | 558.5 | 409.57 ms | 4125 ms |
| 3000 | 352.1 | 1283.68 ms | 6486 ms |

These were short-duration health endpoint tests on a free-tier deployment. They do not establish sustained 3000 RPS transactional checkout capacity.

Further performance optimization and full transactional load testing are required for production-scale flash sales.

