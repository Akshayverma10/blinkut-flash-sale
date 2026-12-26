
import express from "express";
import { randomUUID } from "crypto";
import { orders } from "./orderStore";

const router = express.Router();

// Idempotency tracking
const idempotencyKeys = new Map<string, string>();

// Create checkout order
router.post("/", (req, res) => {
  const { reservationId } = req.body;
  const idempotencyKey = req.header("Idempotency-Key");

  if (!reservationId) {
    return res.status(400).json({
      error: "reservationId is required"
    });
  }

  if (!idempotencyKey) {
    return res.status(400).json({
      error: "Idempotency-Key header is required"
    });
  }

  // Return existing order for duplicate request
  const existingOrderId = idempotencyKeys.get(idempotencyKey);

  if (existingOrderId) {
    return res.json({
      message: "Existing order returned",
      order: orders.get(existingOrderId)
    });
  }

  const orderId = randomUUID();

  const order = {
    id: orderId,
    reservationId,
    status: "PENDING",
    createdAt: new Date().toISOString()
  };

  orders.set(orderId, order);
  idempotencyKeys.set(idempotencyKey, orderId);

  return res.status(201).json({
    message: "Order created successfully",
    order
  });
});

// Get order details
router.get("/:orderId", (req, res) => {
  const order = orders.get(req.params.orderId);

  if (!order) {
    return res.status(404).json({
      error: "Order not found"
    });
  }

  return res.json(order);
});

export default router;
