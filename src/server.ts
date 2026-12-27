
import "dotenv/config";

import express from "express";
import cors from "cors";
import os from "os";
import { rateLimit } from "express-rate-limit";

import catalogRouter from "./catalog/catalog";
import inventoryRouter from "./inventory/inventory";
import paymentRouter from "./payment/payment";
import flashsaleRouter from "./flashsale/flashsaleRoutes";

import evalRouter from "./routes/eval";
import cartRouter from "./routes/cart";
import productRouter from "./routes/product";
import ordersRouter from "./routes/orders";
import apiCheckoutRouter from "./routes/checkout";
import apiPaymentRouter from "./routes/payment";

import {
  connectRabbitMQ,
  retryPendingEvents
} from "./messaging/rabbitmq";

import { startEventConsumer } from "./messaging/consumer";

import { getStockReadModel } from "./readmodel/readmodel";
import { getNotifications } from "./notifications/notificationService";

import { testDatabase } from "./database/postprogress";
import { initializeDatabaseSchema } from "./database/schema";
import { connectRedis } from "./database/redis";

import {
  checkSystemAlerts,
  getSystemAlerts
} from "./monitoring/alerts";

const app = express();

let totalRequests = 0;
let serverErrors = 0;

app.use(cors());

app.use(
  express.json({
    verify: (req, res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody =
        buf.toString("utf8");
    }
  })
);

// Request monitoring
app.use((req, res, next) => {
  totalRequests++;

  res.on("finish", () => {
    if (res.statusCode >= 500) {
      serverErrors++;
    }
  });

  next();
});

// Global rate limiting
const flashSaleLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 1000,
  message: {
    error: "Too many requests. Please try again later."
  },
  standardHeaders: true,
  legacyHeaders: false
});

app.use(flashSaleLimiter);

// Inventory reservation rate limiting
const reservationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: {
    error: "Too many reservation requests. Please try again later."
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Health API
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "Blinkut Backend"
  });
});

// Metrics API
app.get("/metrics", (req, res) => {
  const memory = process.memoryUsage();

  res.json({
    service: "Blinkut Backend",
    status: "running",
    uptimeSeconds: Math.floor(process.uptime()),
    totalRequests,
    serverErrors,
    memoryUsageMB: {
      rss: Math.round(memory.rss / 1024 / 1024),
      heapUsed: Math.round(memory.heapUsed / 1024 / 1024),
      heapTotal: Math.round(memory.heapTotal / 1024 / 1024)
    },
    cpuCores: os.cpus().length,
    timestamp: new Date().toISOString()
  });
});

// AI Ops alerts API
app.get("/api/alerts", (req, res) => {
  checkSystemAlerts();

  res.json({
    count: getSystemAlerts().length,
    alerts: getSystemAlerts()
  });
});

// Stock read model API
app.get("/api/readmodel/:storeId/:productId", (req, res) => {
  const { storeId, productId } = req.params;

  const stock = getStockReadModel(storeId, productId);

  if (!stock) {
    return res.status(404).json({
      error: "Stock read model not found"
    });
  }

  return res.json(stock);
});

// Notifications API
app.get("/api/notifications", (req, res) => {
  const notifications = getNotifications();

  return res.json({
    count: notifications.length,
    notifications
  });
});

// Reservation limiter
app.use(
  "/api/inventory/reserve",
  reservationLimiter
);

// Existing service routes
app.use("/api/catalog", catalogRouter);
app.use("/api/inventory", inventoryRouter);
app.use("/api/flashsale", flashsaleRouter);

// Evaluation and catalog APIs
app.use("/api/eval", evalRouter);
app.use("/api", productRouter);

// Competition cart reservation API
app.use("/api/cart", cartRouter);

// Competition checkout and order APIs
app.use("/api/checkout", apiCheckoutRouter);
app.use("/api/orders", ordersRouter);

// Payment webhook API
app.use("/api/payments", apiPaymentRouter);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    // 1. Connect to PostgreSQL
    await testDatabase();

    // 2. Create required database tables and indexes
    await initializeDatabaseSchema();

    // 3. Connect Redis
    await connectRedis();

    // 4. Connect RabbitMQ
    await connectRabbitMQ();

    // 5. Retry pending outbox events
    await retryPendingEvents();

    // 6. Start event consumer
    await startEventConsumer();

    // 7. Start backend server
    app.listen(PORT, () => {
      console.log(`Blinkut Backend running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Backend startup failed:", error);
    process.exit(1);
  }
}

startServer();
