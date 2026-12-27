
import { pool } from "./postprogress";

export async function initializeDatabaseSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price NUMERIC(10, 2) NOT NULL DEFAULT 0,
      store_id TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0)
    );

    CREATE INDEX IF NOT EXISTS idx_products_store
      ON products(store_id);

    CREATE TABLE IF NOT EXISTS reservations (
      reservation_id UUID PRIMARY KEY,
      store_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      qty INTEGER NOT NULL CHECK (qty > 0),
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      idempotency_key TEXT NOT NULL UNIQUE,
      request_hash TEXT NOT NULL,
      response JSONB,
      expires_at TIMESTAMP NOT NULL,
      idempotency_expires_at TIMESTAMP NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reservations_expiry
      ON reservations(status, expires_at);

    CREATE TABLE IF NOT EXISTS orders (
      id UUID PRIMARY KEY,
      reservation_id UUID NOT NULL UNIQUE,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_orders_reservation
      ON orders(reservation_id);
  `);

  console.log("Blinkut database schema initialized");
}
