import { randomUUID } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";

import { getDatabase, type StudyDatabase } from "./client";
import { attempts, users, type UserRow } from "./schema";

export type UserDto = {
  id: string;
  username: string;
  createdAt: string;
  updatedAt: string;
};

export class UserConflictError extends Error {
  constructor(username: string) {
    super(`이미 사용 중인 사용자 이름입니다: ${username}`);
    this.name = "UserConflictError";
  }
}

function databaseOrDefault(database?: StudyDatabase) {
  return database ?? getDatabase().db;
}

function normalizedUsername(username: string) {
  return username.trim().normalize("NFKC");
}

function toUserDto(user: UserRow): UserDto {
  return {
    id: user.id,
    username: user.username,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown) {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code.startsWith("SQLITE_CONSTRAINT")
  );
}

export function normalizeUsernameKey(username: string) {
  return normalizedUsername(username).toLowerCase();
}

export function hasUsers(database?: StudyDatabase) {
  const db = databaseOrDefault(database);
  return Boolean(db.select({ id: users.id }).from(users).limit(1).get());
}

export function createUser(
  input: { username: string; passwordHash: string },
  database?: StudyDatabase,
) {
  const db = databaseOrDefault(database);
  const username = normalizedUsername(input.username);
  const usernameKey = normalizeUsernameKey(username);

  if (!username || !input.passwordHash) {
    throw new Error("사용자 이름과 비밀번호 해시는 비어 있을 수 없습니다.");
  }

  const now = new Date();
  const id = randomUUID();

  try {
    db.transaction((tx) => {
      const isFirstUser = !tx
        .select({ id: users.id })
        .from(users)
        .limit(1)
        .get();

      tx.insert(users)
        .values({
          id,
          username,
          usernameKey,
          passwordHash: input.passwordHash,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      if (!isFirstUser) {
        return;
      }

      tx.delete(attempts)
        .where(
          and(
            isNull(attempts.userId),
            eq(attempts.status, "in_progress"),
          ),
        )
        .run();
      tx.update(attempts)
        .set({ userId: id })
        .where(
          and(isNull(attempts.userId), eq(attempts.status, "submitted")),
        )
        .run();
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new UserConflictError(username);
    }
    throw error;
  }

  const user = db.select().from(users).where(eq(users.id, id)).get();

  if (!user) {
    throw new Error("생성한 사용자를 찾을 수 없습니다.");
  }

  return toUserDto(user);
}

export function findUserByUsername(
  username: string,
  database?: StudyDatabase,
) {
  const db = databaseOrDefault(database);
  return (
    db
      .select()
      .from(users)
      .where(eq(users.usernameKey, normalizeUsernameKey(username)))
      .get() ?? null
  );
}
