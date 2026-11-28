import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

const { Pool } = pg;

export type Database = NodePgDatabase<typeof schema>;

let pool: pg.Pool | null = null;
let instance: Database | null = null;

/**
 * Lazily opens the Postgres pool so importing the app (or running unit tests)
 * never requires a live database.
 */
export function getDb(): Database {
  if (instance) return instance;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not configured. Set it in server/.env before using the database.'
    );
  }

  pool = new Pool({ connectionString, max: 10 });
  instance = drizzle(pool, { schema });
  return instance;
}

export async function closeDb(): Promise<void> {
  if (!pool) return;

  const currentPool = pool;
  pool = null;
  instance = null;
  await currentPool.end();
}
