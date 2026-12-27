# Blinkut Flash Sale — System Architecture

## Overview

Blinkut is designed to manage flash-sale traffic using a queue-based admission system and a database-backed inventory reservation mechanism.

The architecture separates traffic management, inventory operations, checkout, payment processing, and asynchronous event handling.

## Architecture Diagram

```mermaid
flowchart TD
    U[Customer]
    FE[React Frontend]
    API[Express API]
    Q[Flash Sale Queue]
    R[(Redis)]
    I[Inventory Service]
    PG[(PostgreSQL)]
    C[Checkout Service]
    P[Payment Webhook]
    MQ[RabbitMQ]
    EC[Event Consumer]
    RM[Read Model]
    N[Notification Service]

    U --> FE
    FE --> API
    API --> Q
    Q <--> R
    API --> I
    I --> PG
    API --> C
    C --> PG
    API --> P
    P --> PG
    I --> MQ
    MQ --> EC
    EC --> RM
    EC --> N
```

## Component Responsibilities

### Frontend
Provides product browsing, queue joining, reservation, checkout, and order tracking.

### Express API
Acts as the central entry point for application requests and routes requests to the relevant backend modules.

### Flash Sale Queue
Controls admission during traffic spikes. A limited number of users are admitted while the remaining users wait.

### Redis
Stores queue coordination and fast-access queue state.

### Inventory Service
Handles stock reservation, stock validation, reservation status, and expiration.

### PostgreSQL
Stores persistent inventory and order-related records.

### Checkout Service
Validates reservations and creates orders using idempotency keys to prevent duplicate orders.

### Payment Webhook
Verifies webhook signatures and processes payment success or failure.

### RabbitMQ
Provides asynchronous event transport between inventory operations and downstream consumers.

### Read Model
Supports catalog and downstream data views.

### Monitoring
Includes basic runtime memory-threshold alerting.

## Reservation Flow

1. Customer joins the flash-sale queue.
2. Queue service assigns an admission status.
3. Admitted customers receive a queue token.
4. Customer requests stock reservation.
5. Inventory service checks stock availability.
6. PostgreSQL performs a conditional stock decrement.
7. Reservation is created with a limited validity period.
8. Reservation event is published.
9. Customer proceeds to checkout.

## Checkout Flow

1. Customer submits reservation ID and idempotency key.
2. Checkout verifies reservation status.
3. Checkout verifies that reservation has not expired.
4. An order is created with PENDING status.
5. Repeated requests with the same idempotency key return the existing order.

## Payment Flow

Successful payment:
- Reservation is confirmed.
- Order status becomes CONFIRMED.
- Stock remains deducted.

Failed payment:
- Reservation is cancelled if still active.
- Reserved stock is restored.
- Order status becomes FAILED.

Repeated webhook events are handled idempotently to prevent duplicate state changes and stock release.

## Design Trade-offs

The current implementation is a competition prototype. Its outbox and processed-event helpers include JSON-file persistence, which does not provide the same crash consistency or concurrency guarantees as a transactional PostgreSQL outbox.

Production deployment would require additional authentication, recovery, observability, and durability mechanisms.

## Conclusion

Blinkut demonstrates a modular flash-sale architecture focused on controlled admission, inventory consistency, idempotent checkout, and payment lifecycle management.