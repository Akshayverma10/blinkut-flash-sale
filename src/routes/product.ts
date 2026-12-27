
import { Router } from "express";
import { pool } from "../database/postprogress";
import { redisClient } from "../database/redis";

const router = Router();

router.get("/stores/:storeId/products", async (req, res) => {
  try {
    const { storeId } = req.params;
    const cacheKey = `catalog:${storeId}:products`;

    const cached = await redisClient.get(cacheKey);

    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const result = await pool.query(
      `SELECT
         store_id,
         id AS product_id,
         name,
         price,
         stock
       FROM products
       WHERE store_id = $1
       ORDER BY id`,
      [storeId]
    );

    const products = result.rows;

    await redisClient.set(cacheKey, JSON.stringify(products), {
      EX: 5,
    });

    return res.status(200).json(products);
  } catch (error) {
    console.error("Catalog error:", error);

    return res.status(500).json({
      message: "Unable to fetch products",
    });
  }
});

export default router;
