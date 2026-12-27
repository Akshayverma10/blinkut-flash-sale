
import express from "express";
import { randomUUID } from "crypto";
import { pool } from "../database/postprogress";

const router = express.Router();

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

// POST /api/checkout
router.post("/", async (req, res) => {
  const reservationId =
    req.body.reservation_id || req.body.reservationId;

  const idempotencyKey = req.header("Idempotency-Key");

  if (!reservationId || !idempotencyKey) {
    return res.status(400).json({
      error: "reservation_id and Idempotency-Key are required"
    });
  }

  try {
    await initializeOrdersTable();

    // Return existing order for repeated idempotent request
    const existingOrder = await pool.query(
      `SELECT id, reservation_id, status
       FROM orders
       WHERE idempotency_key = $1`,
      [idempotencyKey]
    );

    if (existingOrder.rows.length > 0) {
      const order = existingOrder.rows[0];

      if (order.reservation_id !== reservationId) {
        return res.status(409).json({
          error: "Idempotency-Key already used for another reservation"
        });
      }

      return res.status(200).json({
        id: order.id,
        order_id: order.id,
        status: order.status
      });
    }

    // Verify reservation exists, is active and has not expired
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

    const result = await pool.query(
      `INSERT INTO orders (
         id,
         reservation_id,
         idempotency_key,
         status
       )
       VALUES ($1, $2, $3, 'PENDING')
       RETURNING id, reservation_id, status`,
      [orderId, reservationId, idempotencyKey]
    );

    return res.status(201).json({
      id: result.rows[0].id,
      order_id: result.rows[0].id,
      status: result.rows[0].status
    });
  } catch (error) {
    console.error("Checkout API Error:", error);

    return res.status(500).json({
      error: "Checkout failed"
    });
  }
});

export default router;
