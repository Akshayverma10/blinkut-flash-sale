
import { Router } from "express";
import crypto from "crypto";
import { pool } from "../database/postprogress";

const router = Router();

router.post("/webhook", async (req, res) => {
  const signature = req.header("X-Signature");

  if (!signature) {
    return res.status(401).json({ message: "Missing signature" });
  }

  const match = signature.match(/^t=(\d+),v1=([a-f0-9]+)$/);

  if (!match) {
    return res.status(401).json({ message: "Invalid signature format" });
  }

  const timestamp = match[1];
  const receivedSignature = match[2];
  const secret = process.env.PAYMENT_WEBHOOK_SECRET || "whsec_aiopen_r2_test";
  const rawBody = (req as any).rawBody;

  if (!rawBody) {
    return res.status(400).json({ message: "Raw request body unavailable" });
  }

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  const received = Buffer.from(receivedSignature, "hex");
  const expected = Buffer.from(expectedSignature, "hex");

  if (
    received.length !== expected.length ||
    !crypto.timingSafeEqual(received, expected)
  ) {
    return res.status(401).json({ message: "Invalid webhook signature" });
  }

  const { order_id, status } = req.body;

  if (!order_id || !["paid", "failed"].includes(status)) {
    return res.status(400).json({ message: "Invalid order_id or status" });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const orderResult = await client.query(
      `SELECT id, reservation_id, status
       FROM orders
       WHERE id = $1
       FOR UPDATE`,
      [order_id]
    );

    if (!orderResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found" });
    }

    const order = orderResult.rows[0];

    if (order.status === "CONFIRMED" || order.status === "FAILED") {
      if (
        (status === "paid" && order.status === "CONFIRMED") ||
        (status === "failed" && order.status === "FAILED")
      ) {
        await client.query("COMMIT");
        return res.json({
          message: "Payment webhook already processed",
          order_status: order.status,
          stock_released: false
        });
      }

      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Order already processed" });
    }

    if (order.status !== "PENDING") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Order is not pending" });
    }

    const reservationResult = await client.query(
      `SELECT reservation_id, store_id, product_id, qty, status
       FROM reservations
       WHERE reservation_id = $1
       FOR UPDATE`,
      [order.reservation_id]
    );

    if (!reservationResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Reservation not found" });
    }

    const reservation = reservationResult.rows[0];
    let stockReleased = false;

    if (status === "paid") {
      if (reservation.status !== "ACTIVE") {
        await client.query("ROLLBACK");
        return res.status(409).json({
          message: "Reservation is no longer active",
          reservation_status: reservation.status
        });
      }

      await client.query(
        `UPDATE reservations
         SET status = 'CONFIRMED'
         WHERE reservation_id = $1 AND status = 'ACTIVE'`,
        [order.reservation_id]
      );

      await client.query(
        `UPDATE orders SET status = 'CONFIRMED' WHERE id = $1`,
        [order_id]
      );
    } else {
      if (reservation.status === "ACTIVE") {
        await client.query(
          `UPDATE reservations
           SET status = 'CANCELLED'
           WHERE reservation_id = $1 AND status = 'ACTIVE'`,
          [order.reservation_id]
        );

        await client.query(
          `UPDATE products
           SET stock = stock + $1
           WHERE store_id = $2 AND id = $3`,
          [reservation.qty, reservation.store_id, reservation.product_id]
        );

        stockReleased = true;
      }

      await client.query(
        `UPDATE orders SET status = 'FAILED' WHERE id = $1`,
        [order_id]
      );
    }

    await client.query("COMMIT");

    return res.json({
      message: "Payment webhook processed",
      order_status: status === "paid" ? "CONFIRMED" : "FAILED",
      stock_released: stockReleased
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Payment webhook error:", error);

    return res.status(500).json({
      message: "Webhook processing failed"
    });
  } finally {
    client.release();
  }
});

export default router;
