
import express from "express";
import { orders } from "../checkout/orderStore";

const router = express.Router();

// Payment webhook
router.post("/webhook", (req, res) => {
  const { orderId, paymentStatus } = req.body;

  if (!orderId || !paymentStatus) {
    return res.status(400).json({
      error: "orderId and paymentStatus are required"
    });
  }

  const order = orders.get(orderId);

  if (!order) {
    return res.status(404).json({
      error: "Order not found"
    });
  }

  if (order.status !== "PENDING") {
    return res.status(409).json({
      error: "Order already processed",
      status: order.status
    });
  }

  if (paymentStatus === "SUCCESS") {
    order.status = "CONFIRMED";
  } else if (paymentStatus === "FAILED") {
    order.status = "FAILED";
  } else {
    return res.status(400).json({
      error: "Invalid paymentStatus. Use SUCCESS or FAILED"
    });
  }

  orders.set(orderId, order);

  return res.json({
    message: "Payment processed",
    orderId,
    status: order.status
  });
});

export default router;
