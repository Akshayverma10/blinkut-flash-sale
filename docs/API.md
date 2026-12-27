# Blinkut Flash Sale — API Documentation

Base URL:

```text
http://localhost:3000
```

## Flash Sale Queue

### Join Queue

POST `/api/flashsale/join`

Request:

```json
{
  "customerId": "customer-001"
}
```

Response includes:
- Customer ID
- Queue status
- Queue token
- Queue position

Possible queue statuses:
- ADMITTED
- WAITING

### Queue Statistics

GET `/api/flashsale/stats`

Returns current queue statistics.

### Reset Queue

POST `/api/flashsale/reset`

Used for controlled local testing and demo reset.

This endpoint should not be exposed without authorization in a production environment.

## Inventory

### Reserve Inventory

POST `/api/inventory/reserve`

Headers:

```text
Idempotency-Key: unique-reservation-key
Content-Type: application/json
```

Request:

```json
{
  "storeId": "S001",
  "productId": "P001",
  "qty": 1,
  "queueToken": "queue-token"
}
```

Expected behavior:
- Creates a reservation when stock is available.
- Rejects requests when stock is insufficient.
- Validates the admitted queue token.
- Applies rate limiting when required.

### Check Stock

GET `/api/inventory/:storeId/:productId`

Example:

```text
GET /api/inventory/S001/P001
```

## Catalog

GET `/api/catalog/stores/:storeId/products`

Example:

```text
GET /api/catalog/stores/S001/products
```

Returns the catalog products associated with a store.

## Checkout

POST `/api/checkout`

Headers:

```text
Idempotency-Key: checkout-request-key
Content-Type: application/json
```

Request:

```json
{
  "reservation_id": "reservation-uuid"
}
```

The API validates the reservation and creates a pending order.

Repeated requests with the same idempotency key return the existing order instead of creating another.

## Payment Webhook

POST `/api/payments/webhook`

Header format used by the local test flow:

```text
X-Signature: t=<unix-timestamp>,v1=<hex-hmac>
```

The webhook validates the signature and processes payment state changes.

## Order Tracking

GET `/api/orders/:id`

Example:

```text
GET /api/orders/order-uuid
```

Returns order information and status.

## Evaluation API

The project includes an evaluation route at:

`src/routes/eval.ts`

The exact evaluator-specific request headers, tokens, and response fields should be confirmed against the implementation and competition specification before final submission.