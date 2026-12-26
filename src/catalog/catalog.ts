
import express from "express";
import { pool } from "../database/postprogress";
import { redisClient } from "../database/redis";

const router = express.Router();

const CACHE_TTL = 60;

// Catalog Service Health
router.get("/health", (req, res) => {
  res.json({
    service: "Blinkut Catalog Service",
    status: "healthy"
  });
});

// Get products for a store using Redis cache and PostgreSQL
router.get("/stores/:storeId/products", async (req, res) => {
  const { storeId } = req.params;

  const cacheKey = `catalog:${storeId}`;

  // Try Redis cache first
  try {
    if (redisClient.isReady) {
      const cachedData = await redisClient.get(cacheKey);

      if (cachedData) {
        console.log("Redis Cache HIT:", cacheKey);

        res.setHeader("X-Cache", "HIT");

        return res.json(JSON.parse(cachedData));
      }
    }
  } catch (error) {
    console.error("Redis Cache Read Error:", error);
  }

  // Cache MISS: Fetch products from PostgreSQL
  try {
    console.log("Redis Cache MISS:", cacheKey);

    const result = await pool.query(
      `SELECT id, name, price, store_id, stock
       FROM products
       WHERE store_id = $1`,
      [storeId]
    );

    const storeProducts = result.rows.map((product) => ({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      storeId: product.store_id,
      stock: product.stock
    }));

    const responseData = {
      storeId,
      products: storeProducts
    };

    // Save response in Redis for 60 seconds
    try {
      if (redisClient.isReady) {
        await redisClient.setEx(
          cacheKey,
          CACHE_TTL,
          JSON.stringify(responseData)
        );

        console.log("Redis Cache SAVED:", cacheKey);
      }
    } catch (error) {
      console.error("Redis Cache Write Error:", error);
    }

    res.setHeader("X-Cache", "MISS");

    return res.json(responseData);
  } catch (error) {
    console.error("PostgreSQL Catalog Error:", error);

    return res.status(500).json({
      error: "Failed to fetch products from database"
    });
  }
});

export default router;
