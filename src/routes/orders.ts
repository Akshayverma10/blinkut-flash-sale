
import express from "express";
import { pool } from "../database/postprogress";

const router = express.Router();

router.get("/:orderId", async (req, res) => {
  try {
    const { orderId } = req.params;

    const result = await pool.query(
      `SELECT id, reservation_id, status, created_at
       FROM orders
       WHERE id = $1`,
      [orderId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Order not found"
      });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error("Get Order Error:", error);

    return res.status(500).json({
      error: "Failed to fetch order"
    });
  }
});

export default router;
