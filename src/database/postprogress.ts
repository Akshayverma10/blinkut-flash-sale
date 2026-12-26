import { Pool } from "pg";

export const pool = new Pool({
  host: "localhost",
  port: 5432,
  user: "blinkut",
  password: "blinkut123",
  database: "blinkut",
});

export async function testDatabase() {
  try {
    const result = await pool.query("SELECT NOW()");
    console.log("PostgreSQL Connected:", result.rows[0]);
  } catch (error) {
    console.error("Database Connection Failed:", error);
  }
}