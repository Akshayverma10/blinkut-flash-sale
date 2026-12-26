
import express from "express";
import { randomUUID } from "crypto";
import { pool } from "../database/postprogress";
import { redisClient } from "../database/redis";
import { publishEvent } from "../messaging/rabbitmq";
import { getQueueStatus } from "../flashsale/queue";

const router = express.Router();

const RESERVATION_TTL = 30_000;

async function invalidateCatalogCache(storeId: string) {
  try {
    if (redisClient.isReady) {
      await redisClient.del(`catalog:${storeId}`);
      console.log(`Redis Catalog Cache Invalidated: ${storeId}`);
    }
  } catch (error) {
    console.error("Redis Cache Invalidation Error:", error);
  }
}

router.get("/:storeId/:productId", async (req, res) => {
  const { storeId, productId } = req.params;

  try {
    const result = await pool.query(
      `SELECT stock
       FROM products
       WHERE store_id = $1 AND id = $2`,
      [storeId, productId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Product not found"
      });
    }

    return res.json({
      storeId,
      productId,
      stock: result.rows[0].stock
    });
  } catch (error) {
    console.error("Inventory database error:", error);

    return res.status(500).json({
      error: "Failed to fetch stock"
    });
  }
});

async function expireReservation(reservationId: string) {
  const client = await pool.connect();

  let affectedStoreId: string | null = null;

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `UPDATE reservations
       SET status = 'EXPIRED'
       WHERE reservation_id = $1
         AND status = 'ACTIVE'
         AND expires_at <= NOW()
       RETURNING store_id, product_id, qty`,
      [reservationId]
    );

    if (result.rows.length > 0) {
      const reservation = result.rows[0];

      await client.query(
        `UPDATE products
         SET stock = stock + $1
         WHERE store_id = $2 AND id = $3`,
        [
          reservation.qty,
          reservation.store_id,
          reservation.product_id
        ]
      );

      affectedStoreId = reservation.store_id;

      console.log(`Reservation expired: ${reservationId}`);
    }

    await client.query("COMMIT");

    if (affectedStoreId) {
      await invalidateCatalogCache(affectedStoreId);
    }
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Reservation expiry error:", error);
  } finally {
    client.release();
  }
}

router.post("/reserve", async (req, res) => {
  const { storeId, productId, qty, queueToken } = req.body;

  const idempotencyKey = req.header("Idempotency-Key");

  if (!queueToken || typeof queueToken !== "string") {
    return res.status(403).json({
      error: "Flash sale queue admission is required",
      message: "Join the flash sale queue and provide your queueToken"
    });
  }

  // Redis queue status is asynchronous
  let queueCustomer;

  try {
    queueCustomer = await getQueueStatus(queueToken);
  } catch (error) {
    console.error("Queue validation error:", error);

    return res.status(503).json({
      error: "Flash sale queue service unavailable"
    });
  }

  if (!queueCustomer || queueCustomer.status !== "ADMITTED") {
    return res.status(403).json({
      error: "You are not admitted to the flash sale",
      status: queueCustomer?.status ?? "INVALID_TOKEN"
    });
  }

  if (!idempotencyKey) {
    return res.status(400).json({
      error: "Idempotency-Key header is required"
    });
  }

  if (
    !storeId ||
    !productId ||
    !Number.isInteger(qty) ||
    qty <= 0
  ) {
    return res.status(400).json({
      error: "Invalid storeId, productId or qty"
    });
  }

  const requestHash = `${storeId}:${productId}:${qty}`;
  const reservationId = randomUUID();

  const client = await pool.connect();

  let responseData: {
    message: string;
    reservationId: string;
    storeId: string;
    productId: string;
    reserved: number;
    remaining: number;
  } | null = null;

  try {
    await client.query("BEGIN");

    await client.query(
      `DELETE FROM reservations
       WHERE idempotency_key = $1
         AND idempotency_expires_at <= NOW()`,
      [idempotencyKey]
    );

    const existing = await client.query(
      `SELECT request_hash, response
       FROM reservations
       WHERE idempotency_key = $1`,
      [idempotencyKey]
    );

    if (existing.rows.length > 0) {
      const record = existing.rows[0];

      await client.query("COMMIT");

      if (record.request_hash !== requestHash) {
        return res.status(409).json({
          error: "Idempotency key reused with different request"
        });
      }

      if (record.response) {
        return res.json(record.response);
      }

      return res.status(409).json({
        error: "Request is still processing"
      });
    }

    const stockResult = await client.query(
      `UPDATE products
       SET stock = stock - $1
       WHERE store_id = $2
         AND id = $3
         AND stock >= $1
       RETURNING stock`,
      [qty, storeId, productId]
    );

    if (stockResult.rows.length === 0) {
      const productCheck = await client.query(
        `SELECT stock
         FROM products
         WHERE store_id = $1 AND id = $2`,
        [storeId, productId]
      );

      await client.query("ROLLBACK");

      if (productCheck.rows.length === 0) {
        return res.status(404).json({
          error: "Product not found"
        });
      }

      return res.status(409).json({
        error: "Insufficient stock",
        available: productCheck.rows[0].stock
      });
    }

    const remainingStock = stockResult.rows[0].stock;

    responseData = {
      message: "Stock reserved for 30 seconds",
      reservationId,
      storeId,
      productId,
      reserved: qty,
      remaining: remainingStock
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
        storeId,
        productId,
        qty,
        idempotencyKey,
        requestHash,
        JSON.stringify(responseData)
      ]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Inventory reservation error:", error);

    return res.status(500).json({
      error: "Failed to reserve stock"
    });
  } finally {
    client.release();
  }

  await invalidateCatalogCache(storeId);

  try {
    console.log("Trying to publish STOCK_RESERVED...");

    await publishEvent("STOCK_RESERVED", {
      reservationId,
      storeId,
      productId,
      qty,
      remainingStock: responseData!.remaining
    });

    console.log("STOCK_RESERVED event published successfully");
  } catch (error) {
    console.error("Failed to publish reservation event:", error);

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const result = await client.query(
        `UPDATE reservations
         SET status = 'CANCELLED'
         WHERE reservation_id = $1
           AND status = 'ACTIVE'
         RETURNING store_id, product_id, qty`,
        [reservationId]
      );

      if (result.rows.length > 0) {
        const reservation = result.rows[0];

        await client.query(
          `UPDATE products
           SET stock = stock + $1
           WHERE store_id = $2 AND id = $3`,
          [
            reservation.qty,
            reservation.store_id,
            reservation.product_id
          ]
        );
      }

      await client.query("COMMIT");

      await invalidateCatalogCache(storeId);
    } catch (rollbackError) {
      await client.query("ROLLBACK");
      console.error("Reservation compensation failed:", rollbackError);
    } finally {
      client.release();
    }

    return res.status(503).json({
      error: "Reservation event publishing failed"
    });
  }

  setTimeout(() => {
    void expireReservation(reservationId);
  }, RESERVATION_TTL);

  return res.json(responseData);
});

export default router;
