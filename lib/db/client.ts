import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

import * as schema from "./schema";

export type StudyDatabase = BetterSQLite3Database<typeof schema>;

export type DatabaseHandle = {
  db: StudyDatabase;
  sqlite: Database.Database;
  path: string;
  close: () => void;
};

const globalDatabase = globalThis as typeof globalThis & {
  __bigdataStudyDatabase?: DatabaseHandle;
};

function resolveDatabasePath(databasePath?: string) {
  const configuredPath =
    databasePath ??
    process.env.DATABASE_PATH ??
    join(process.cwd(), "data", "exam.sqlite");

  if (configuredPath === ":memory:") {
    return configuredPath;
  }

  return isAbsolute(configuredPath)
    ? configuredPath
    : resolve(process.cwd(), configuredPath);
}

function resolveMigrationsFolder(migrationsFolder?: string) {
  if (migrationsFolder) {
    return resolve(migrationsFolder);
  }

  if (process.env.DRIZZLE_MIGRATIONS_PATH) {
    return resolve(process.env.DRIZZLE_MIGRATIONS_PATH);
  }

  const candidates = [
    join(process.cwd(), "drizzle"),
    join(process.cwd(), "..", "drizzle"),
  ];

  const folder = candidates.find((candidate) =>
    existsSync(join(candidate, "meta", "_journal.json")),
  );

  if (!folder) {
    throw new Error(
      "Drizzle migration files were not found. Set DRIZZLE_MIGRATIONS_PATH or include the drizzle directory in the runtime image.",
    );
  }

  return folder;
}

export function createDatabase(options?: {
  databasePath?: string;
  migrationsFolder?: string;
}): DatabaseHandle {
  const databasePath = resolveDatabasePath(options?.databasePath);

  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const sqlite = new Database(databasePath);

  try {
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("busy_timeout = 5000");
    sqlite.pragma("synchronous = NORMAL");

    const db = drizzle(sqlite, { schema });
    migrate(db, {
      migrationsFolder: resolveMigrationsFolder(options?.migrationsFolder),
    });

    return {
      db,
      sqlite,
      path: databasePath,
      close: () => sqlite.close(),
    };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}

export function getDatabase() {
  if (!globalDatabase.__bigdataStudyDatabase) {
    globalDatabase.__bigdataStudyDatabase = createDatabase();
  }

  return globalDatabase.__bigdataStudyDatabase;
}

export function closeDatabase() {
  globalDatabase.__bigdataStudyDatabase?.close();
  delete globalDatabase.__bigdataStudyDatabase;
}
