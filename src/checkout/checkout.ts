
import express from "express";
import { randomUUID } from "crypto";
import { pool } from "../database/postprogress";

const router = express.Router();

// Automatically create persistent orders table
async function initializeOrdersTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id UUID PRIMARY KEY,
      reservation_id UUID NOT NULL UNIQUE,
      idempotency_key VARCHAR(100) NOT NULL UNIQUE,
      status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
}

// Create Checkout Order
router.post("/", async (req, res) => {
  const reservationId =
    req.body.reservation_id || req.body.reservationId;

  const idempotencyKey = req.header("Idempotency-Key");

  if (!reservationId) {
    return res.status(400).json({
      error: "reservation_id is required"
    });
  }

  if (!idempotencyKey) {
    return res.status(400).json({
      error: "Idempotency-Key header is required"
    });
  }

  try {
    await initializeOrdersTable();

    // Check existing order for idempotency
    const existingOrder = await pool.query(
      `SELECT id, reservation_id, status, created_at
       FROM orders
       WHERE idempotency_key = $1`,
      [idempotencyKey]
    );

    if (existingOrder.rows.length > 0) {
      const order = existingOrder.rows[0];

      if (order.reservation_id !== reservationId) {
        return res.status(409).json({
          error: "Idempotency key reused for a different reservation"
        });
      }

      return res.json({
        message: "Existing order returned",
        id: order.id,
        status: order.status,
        order
      });
    }

    // Verify reservation is active and not expired
    const reservation = await pool.query(
      `SELECT reservation_id
       FROM reservations
       WHERE reservation_id = $1
       AND status = 'ACTIVE'
       AND expires_at > NOW()`,
      [reservationId]
    );

    if (reservation.rows.length === 0) {
      return res.status(409).json({
        error: "Reservation is invalid or expired"
      });
    }

    const orderId = randomUUID();

    // Save order in PostgreSQL
    const result = await pool.query(
      `INSERT INTO orders
       (id, reservation_id, idempotency_key, status)
       VALUES ($1, $2, $3, 'PENDING')
       RETURNING id, reservation_id, status, created_at`,
      [orderId, reservationId, idempotencyKey]
    );

    const order = result.rows[0];

    return res.status(201).json({
      message: "Order created successfully",
      id: order.id,
      status: order.status,
      order
    });

  } catch (error) {
    console.error("Checkout Error:", error);

    return res.status(500).json({
      error: "Checkout failed"
    });
  }
});

// Get Order Details
router.get("/:orderId", async (req, res) => {
  try {
    await initializeOrdersTable();

    const result = await pool.query(
      `SELECT id, reservation_id, status, created_at
       FROM orders
       WHERE id = $1`,
      [req.params.orderId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Order not found"
      });
    }

    return res.json(result.rows[0]);

  } catch (error) {
    console.error("Order Fetch Error:", error);

    return res.status(500).json({
      error: "Failed to fetch order"
    });
  }
});

export default router;
