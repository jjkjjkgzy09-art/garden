import { AsyncLocalStorage } from "node:async_hooks";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const cache = globalThis as unknown as { dbPool?: pg.Pool; dbLocal?: Promise<PGlite> };
const txClient = new AsyncLocalStorage<pg.PoolClient>();

function building(): boolean {
  return process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
}

function assertDatabase(): void {
  if (databaseUrl !== "") return;
  if (process.env.NODE_ENV === "production" && !building()) {
    throw new Error("DATABASE_URL is not set: production requires Postgres and will not fall back to a local database");
  }
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  assertDatabase();
  if (databaseUrl !== "") {
    const client = txClient.getStore();
    if (client) return (await client.query(text, params)).rows as T[];
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

export async function exec(text: string, params: unknown[] = []): Promise<number> {
  assertDatabase();
  if (databaseUrl !== "") {
    const client = txClient.getStore();
    const result = client
      ? await client.query(text, params)
      : await (cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 })).query(text, params);
    return result.rowCount ?? 0;
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  const result = await (await cache.dbLocal).query(text, params);
  return result.affectedRows ?? result.rows.length;
}

export async function withTransaction<T>(fn: () => Promise<T>): Promise<T> {
  assertDatabase();
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    const client = await cache.dbPool.connect();
    try {
      await client.query("begin");
      const value = await txClient.run(client, fn);
      await client.query("commit");
      return value;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
  await sql("begin");
  try {
    const value = await fn();
    await sql("commit");
    return value;
  } catch (error) {
    await sql("rollback").catch(() => undefined);
    throw error;
  }
}

async function startLocal(): Promise<PGlite> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is not set: production requires Postgres and will not fall back to a local database");
  }
  const db = new PGlite(".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name));
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
