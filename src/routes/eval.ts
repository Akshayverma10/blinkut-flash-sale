import express, { Request, Response } from "express";
import { randomUUID } from "crypto";
import { pool } from "../database/postprogress";
import { redisClient } from "../database/redis";

const router = express.Router();

interface EvalUser {
  id: string;
}

interface EvalSetupBody {
  store_id: string;
  product_id: string;
  stock: number;
  users?: number | (string | EvalUser)[];
}

router.post(
  "/setup",
  async (req: Request<{}, {}, EvalSetupBody>, res: Response) => {
    // Allow evaluation setup in development/test environments.
    // Production requires explicit ENABLE_EVAL_SETUP=true.
    const isProduction = process.env.NODE_ENV === "production";
    const evalEnabled = process.env.ENABLE_EVAL_SETUP === "true";

    if (isProduction && !evalEnabled) {
      return res.status(403).json({
        error: "Evaluation setup is disabled"
      });
    }

    const { store_id, product_id, stock, users } = req.body;

    if (
      !store_id ||
      !product_id ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      return res.status(400).json({
        error:
          "Valid store_id, product_id and non-negative integer stock are required"
      });
    }

    if (
      typeof users === "number" &&
      (!Number.isInteger(users) || users < 0)
    ) {
      return res.status(400).json({
        error: "users must be a non-negative integer"
      });
    }

    if (
      Array.isArray(users) &&
      users.some(
        (user) =>
          typeof user !== "string" &&
          (!user || typeof user.id !== "string")
      )
    ) {
      return res.status(400).json({
        error: "Each user must be a string ID or an object with an ID"
      });
    }

    try {
      await pool.query(
        `INSERT INTO products (id, name, price, store_id, stock)
         VALUES ($1, $1, 0, $2, $3)
         ON CONFLICT (id)
         DO UPDATE SET
           store_id = EXCLUDED.store_id,
           stock = EXCLUDED.stock`,
        [product_id, store_id, stock]
      );

      const userCount: number = Array.isArray(users)
        ? users.length
        : typeof users === "number"
          ? users
          : 0;

      const generatedUsers = Array.from(
        { length: userCount },
        (_, index) => {
          const suppliedUser = Array.isArray(users)
            ? users[index]
            : undefined;

          let userId: string;

          if (typeof suppliedUser === "string") {
            userId = suppliedUser;
          } else if (
            suppliedUser &&
            typeof suppliedUser === "object"
          ) {
            userId = suppliedUser.id;
          } else {
            userId = `eval-user-${index + 1}`;
          }

          return {
            id: userId,
            token: `eval_${randomUUID()}`
          };
        }
      );

      if (redisClient.isReady) {
        await redisClient.del(`catalog:${store_id}`);
        await redisClient.del(`catalog:${store_id}:products`);
      }

      return res.json({
        message: "Evaluation setup completed",
        store_id,
        product_id,
        stock,
        users: generatedUsers
      });
    } catch (error) {
      console.error("Evaluation Setup Error:", error);

      return res.status(500).json({
        error: "Evaluation setup failed"
      });
    }
  }
);

export default router;