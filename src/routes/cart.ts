import express, { Request, Response } from "express";
import { randomUUID } from "crypto";
import { pool } from "../database/postprogress";
import { publishEvent } from "../messaging/rabbitmq";
import { redisClient } from "../database/redis";

const router = express.Router();

router.post(
  "/reserve",
  async (req: Request, res: Response) => {
    const { store_id, product_id, qty } = req.body;

    if (
      !store_id ||
      !product_id ||
      !Number.isInteger(qty) ||
      qty <= 0
    ) {
      return res.status(400).json({
        error: "Valid store_id, product_id and positive qty are required"
      });
    }

    const reservationId = randomUUID();
    const idempotencyKey = `eval-${reservationId}`;
    const requestHash = `${store_id}:${product_id}:${qty}`;

    const client = await pool.connect();

    let remainingStock: number;

    try {
      await client.query("BEGIN");

      const stockResult = await client.query(
        `UPDATE products
         SET stock = stock - $1
         WHERE store_id = $2
           AND id = $3
           AND stock >= $1
         RETURNING stock`,
        [qty, store_id, product_id]
      );

      if (stockResult.rows.length === 0) {
        const check = await client.query(
          `SELECT stock
           FROM products
           WHERE store_id = $1 AND id = $2`,
          [store_id, product_id]
        );

        await client.query("ROLLBACK");

        if (check.rows.length === 0) {
          return res.status(404).json({
            error: "Product not found"
          });
        }

        return res.status(409).json({
          error: "Insufficient stock",
          available: check.rows[0].stock
        });
      }

      remainingStock = stockResult.rows[0].stock;

      const responseData = {
        reservation_id: reservationId
      };

      await client.query(
        `INSERT INTO reservations (
          reservation_id,
          store_id,
          product_id,
          qty,
          status,
          idempotency_key,
          request_hash,
          response,
          expires_at,
          idempotency_expires_at
        )
        VALUES (
          $1, $2, $3, $4, 'ACTIVE',
          $5, $6, $7,
          NOW() + INTERVAL '30 seconds',
          NOW() + INTERVAL '5 minutes'
        )`,
        [
          reservationId,
          store_id,
          product_id,
          qty,
          idempotencyKey,
          requestHash,
          JSON.stringify(responseData)
        ]
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("Evaluator reservation error:", error);

      return res.status(500).json({
        error: "Failed to reserve stock"
      });
    } finally {
      client.release();
    }

    try {
      if (redisClient.isReady) {
        await redisClient.del(`catalog:${store_id}`);
        await redisClient.del(`catalog:${store_id}:products`);
      }

      await publishEvent("STOCK_RESERVED", {
        reservationId,
        storeId: store_id,
        productId: product_id,
        qty,
        remainingStock
      });
    } catch (error) {
      console.error("Evaluator reservation event error:", error);
    }

    setTimeout(async () => {
      const expiryClient = await pool.connect();

      try {
        await expiryClient.query("BEGIN");

        const expired = await expiryClient.query(
          `UPDATE reservations
           SET status = 'EXPIRED'
           WHERE reservation_id = $1
             AND status = 'ACTIVE'
             AND expires_at <= NOW()
           RETURNING store_id, product_id, qty`,
          [reservationId]
        );

        if (expired.rows.length > 0) {
          const row = expired.rows[0];

          await expiryClient.query(
            `UPDATE products
             SET stock = stock + $1
             WHERE store_id = $2 AND id = $3`,
            [row.qty, row.store_id, row.product_id]
          );
        }

        await expiryClient.query("COMMIT");
      } catch (error) {
        await expiryClient.query("ROLLBACK");
        console.error("Evaluator reservation expiry error:", error);
      } finally {
        expiryClient.release();
      }
    }, 30_000);

    return res.status(200).json({
      reservation_id: reservationId
    });
  }
);

export default router;