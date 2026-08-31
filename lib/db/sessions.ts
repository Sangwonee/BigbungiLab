import { and, eq, gt, lte } from "drizzle-orm";

import { getDatabase, type StudyDatabase } from "./client";
import { sessions, users } from "./schema";

export type SessionDto = {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
};

export type SessionUserDto = {
  id: string;
  username: string;
};

function databaseOrDefault(database?: StudyDatabase) {
  return database ?? getDatabase().db;
}

export function createSession(
  input: { tokenHash: string; userId: string; expiresAt: Date },
  database?: StudyDatabase,
): SessionDto {
  const db = databaseOrDefault(database);
  const createdAt = new Date();

  db.insert(sessions)
    .values({
      tokenHash: input.tokenHash,
      userId: input.userId,
      expiresAt: input.expiresAt,
      createdAt,
    })
    .run();

  return {
    tokenHash: input.tokenHash,
    userId: input.userId,
    expiresAt: input.expiresAt.toISOString(),
    createdAt: createdAt.toISOString(),
  };
}

export function findUserBySessionTokenHash(
  tokenHash: string,
  database?: StudyDatabase,
): SessionUserDto | null {
  const db = databaseOrDefault(database);
  return (
    db
      .select({ id: users.id, username: users.username })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .get() ?? null
  );
}

export function revokeSession(
  tokenHash: string,
  database?: StudyDatabase,
) {
  const db = databaseOrDefault(database);
  return db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run()
    .changes > 0;
}

export function deleteExpiredSessions(database?: StudyDatabase) {
  const db = databaseOrDefault(database);
  return db
    .delete(sessions)
    .where(lte(sessions.expiresAt, new Date()))
    .run().changes;
}
