import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

const databasePath = process.env.DATABASE_PATH?.trim();
const migrationsPath = resolve(
  process.env.DRIZZLE_MIGRATIONS_PATH?.trim() || "/app/drizzle",
);

if (!databasePath) {
  throw new Error("DATABASE_PATH must point to the persistent SQLite file.");
}

if (databasePath === ":memory:") {
  throw new Error("The container requires a persistent SQLite file, not :memory:.");
}

const migrationJournal = join(migrationsPath, "meta", "_journal.json");

if (!existsSync(migrationJournal)) {
  throw new Error(
    `Drizzle migration journal was not found at ${migrationJournal}. Refusing to start without a prepared database schema.`,
  );
}

mkdirSync(dirname(databasePath), { recursive: true });

const sqlite = new Database(databasePath, { timeout: 5_000 });

try {
  sqlite.pragma("foreign_keys = ON");

  const journalMode = sqlite.pragma("journal_mode = WAL", { simple: true });
  if (journalMode !== "wal") {
    throw new Error(`Unable to enable SQLite WAL mode (received: ${journalMode}).`);
  }

  sqlite.pragma("synchronous = NORMAL");
  sqlite.pragma("busy_timeout = 5000");

  migrate(drizzle(sqlite), { migrationsFolder: migrationsPath });

  const integrity = sqlite.pragma("integrity_check", { simple: true });
  if (integrity !== "ok") {
    throw new Error(`SQLite integrity check failed: ${integrity}`);
  }

  console.log(`SQLite is ready at ${databasePath}.`);
} finally {
  sqlite.close();
}
