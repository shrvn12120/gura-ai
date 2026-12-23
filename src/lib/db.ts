import { Pool } from "pg";

declare global {
  var __pgPool: Pool | undefined;
}

const connectionString =
  process.env.NODE_ENV === "development"
    ? process.env.PG_LOCAL
    : process.env.PG_DATABASE_URL;

if (!connectionString) {
  throw new Error("Missing database connection string");
}

const pool =
  globalThis.__pgPool ??
  new Pool({
    connectionString,
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl:
      process.env.NODE_ENV === "development"
        ? false
        : { rejectUnauthorized: false },
  });

globalThis.__pgPool = pool;

export const db = pool;