
import express from "express";
import {
  joinQueue,
  getQueueStatus,
  completeQueueSession,
  getQueueStats,
  resetQueue
} from "./queue";

const router = express.Router();

router.post("/join", async (req, res) => {
  try {
    const { customerId } = req.body;

    if (!customerId || typeof customerId !== "string") {
      return res.status(400).json({
        error: "Valid customerId is required"
      });
    }

    const customer = await joinQueue(customerId);

    return res.status(201).json({
      message:
        customer.status === "ADMITTED"
          ? "You are admitted to the flash sale"
          : "You are in the waiting queue",
      ...customer
    });
  } catch (error) {
    console.error("Queue join error:", error);

    return res.status(500).json({
      error: "Failed to join flash sale queue"
    });
  }
});

router.get("/status/:queueToken", async (req, res) => {
  try {
    const status = await getQueueStatus(req.params.queueToken);

    if (!status) {
      return res.status(404).json({
        error: "Queue token not found"
      });
    }

    return res.json(status);
  } catch (error) {
    console.error("Queue status error:", error);

    return res.status(500).json({
      error: "Failed to fetch queue status"
    });
  }
});

router.post("/complete/:queueToken", async (req, res) => {
  try {
    const completed = await completeQueueSession(req.params.queueToken);

    if (!completed) {
      return res.status(404).json({
        error: "Active queue session not found"
      });
    }

    return res.json({
      message: "Queue session completed successfully"
    });
  } catch (error) {
    console.error("Queue completion error:", error);

    return res.status(500).json({
      error: "Failed to complete queue session"
    });
  }
});

router.get("/stats", async (req, res) => {
  try {
    return res.json(await getQueueStats());
  } catch (error) {
    console.error("Queue stats error:", error);

    return res.status(500).json({
      error: "Failed to fetch queue stats"
    });
  }
});

// Demo-only reset. Must be explicitly enabled in environment.
router.post("/reset", async (_req, res) => {
  if (process.env.ENABLE_QUEUE_RESET !== "true") {
    return res.status(403).json({
      error: "Queue reset is disabled"
    });
  }

  try {
    await resetQueue();

    return res.json({
      message: "Flash sale queue reset successfully",
      ...(await getQueueStats())
    });
  } catch (error) {
    console.error("Queue reset error:", error);

    return res.status(500).json({
      error: "Failed to reset queue"
    });
  }
});

export default router;
