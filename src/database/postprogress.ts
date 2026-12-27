
import { Pool } from "pg";

import "dotenv/config";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing from .env");
}

export const pool = new Pool({
  connectionString: databaseUrl,
});

export async function testDatabase() {
  try {
    const result = await pool.query("SELECT NOW()");
    console.log("PostgreSQL Connected:", result.rows[0]);
  } catch (error) {
    console.error("Database Connection Failed:", error);
    throw error;
  }
}
