
import { Router } from "express";
import { pool } from "../database/postprogress";

const router = Router();

// Legacy payment status endpoint
router.post("/status", async (req, res) => {
  try {
    const { orderId, paymentStatus } = req.body;

    if (!orderId || !["SUCCESS", "FAILED"].includes(paymentStatus)) {
      return res.status(400).json({
        error: "Invalid orderId or paymentStatus"
      });
    }

    const result = await pool.query(
      `UPDATE orders
       SET status = $1
       WHERE id = $2
       RETURNING id, status`,
      [
        paymentStatus === "SUCCESS" ? "CONFIRMED" : "FAILED",
        orderId
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Order not found"
      });
    }

    return res.json({
      message: "Payment status updated",
      order: result.rows[0]
    });
  } catch (error) {
    console.error("Payment status error:", error);

    return res.status(500).json({
      error: "Payment status update failed"
    });
  }
});

export default router;
