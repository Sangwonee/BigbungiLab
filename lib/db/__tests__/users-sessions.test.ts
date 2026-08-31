import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDatabase, type DatabaseHandle } from "../client";
import {
  createSession,
  deleteExpiredSessions,
  findUserBySessionTokenHash,
  revokeSession,
} from "../sessions";
import { attemptAnswers, attempts, sessions } from "../schema";
import {
  UserConflictError,
  createUser,
  findUserByUsername,
  hasUsers,
  normalizeUsernameKey,
} from "../users";

const migrationsFolder = resolve(process.cwd(), "drizzle");

describe("users and sessions", () => {
  let temporaryDirectory: string;
  let handle: DatabaseHandle;

  beforeEach(() => {
    temporaryDirectory = mkdtempSync(join(tmpdir(), "bigdata-study-users-"));
    handle = createDatabase({
      databasePath: join(temporaryDirectory, "exam.sqlite"),
      migrationsFolder,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    handle.close();
    rmSync(temporaryDirectory, { recursive: true, force: true });
  });

  it("normalizes username keys and enforces their uniqueness", () => {
    expect(hasUsers(handle.db)).toBe(false);
    expect(normalizeUsernameKey("  ＡLICE  ")).toBe("alice");

    const created = createUser(
      { username: "  Ａlice  ", passwordHash: "password-hash" },
      handle.db,
    );

    expect(created.username).toBe("Alice");
    expect(hasUsers(handle.db)).toBe(true);
    expect(findUserByUsername("ａｌＩＣＥ", handle.db)).toEqual(
      expect.objectContaining({
        id: created.id,
        username: "Alice",
        usernameKey: "alice",
        passwordHash: "password-hash",
      }),
    );
    expect(() =>
      createUser(
        { username: " ALICE ", passwordHash: "another-hash" },
        handle.db,
      ),
    ).toThrow(UserConflictError);
  });

  it("upgrades a populated 0000 database without losing legacy attempts", () => {
    const legacyMigrations = join(temporaryDirectory, "legacy-drizzle");
    const legacyMeta = join(legacyMigrations, "meta");
    const legacyDatabasePath = join(temporaryDirectory, "legacy.sqlite");
    mkdirSync(legacyMeta, { recursive: true });
    copyFileSync(
      join(migrationsFolder, "0000_local_study.sql"),
      join(legacyMigrations, "0000_local_study.sql"),
    );
    writeFileSync(
      join(legacyMeta, "_journal.json"),
      JSON.stringify({
        version: "7",
        dialect: "sqlite",
        entries: [
          {
            idx: 0,
            version: "6",
            when: 1788105600000,
            tag: "0000_local_study",
            breakpoints: true,
          },
        ],
      }),
    );

    let legacyHandle = createDatabase({
      databasePath: legacyDatabasePath,
      migrationsFolder: legacyMigrations,
    });
    const timestamp = Date.parse("2026-08-31T12:00:00.000Z");
    legacyHandle.sqlite
      .prepare(
        `INSERT INTO attempts (
          id, mode, status, question_ids, current_question_index,
          elapsed_seconds, score, total_questions, started_at,
          submitted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        "legacy-before-0001",
        "mock",
        "submitted",
        '["q-legacy"]',
        0,
        15,
        1,
        1,
        timestamp,
        timestamp,
        timestamp,
        timestamp,
      );
    legacyHandle.close();

    legacyHandle = createDatabase({
      databasePath: legacyDatabasePath,
      migrationsFolder,
    });
    try {
      const columns = legacyHandle.sqlite
        .prepare("PRAGMA table_info(attempts)")
        .all()
        .map((column) => (column as { name: string }).name);
      expect(columns).toContain("user_id");
      expect(
        legacyHandle.sqlite
          .prepare("SELECT id, user_id FROM attempts WHERE id = ?")
          .get("legacy-before-0001"),
      ).toEqual({ id: "legacy-before-0001", user_id: null });

      const first = createUser(
        { username: "마이그레이션 사용자", passwordHash: "password-hash" },
        legacyHandle.db,
      );
      expect(
        legacyHandle.sqlite
          .prepare("SELECT user_id FROM attempts WHERE id = ?")
          .get("legacy-before-0001"),
      ).toEqual({ user_id: first.id });
    } finally {
      legacyHandle.close();
    }
  });

  it("assigns legacy submissions only to the first user and removes stale work", () => {
    const now = new Date("2026-08-31T12:00:00.000Z");
    handle.db
      .insert(attempts)
      .values([
        {
          id: "legacy-submitted",
          userId: null,
          mode: "mock",
          status: "submitted",
          questionIds: ["q-1"],
          currentQuestionIndex: 0,
          elapsedSeconds: 30,
          score: 1,
          totalQuestions: 1,
          startedAt: now,
          submittedAt: now,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "legacy-in-progress",
          userId: null,
          mode: "mock",
          status: "in_progress",
          questionIds: ["q-2"],
          currentQuestionIndex: 0,
          elapsedSeconds: 10,
          score: null,
          totalQuestions: 1,
          startedAt: now,
          submittedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      ])
      .run();
    handle.db
      .insert(attemptAnswers)
      .values([
        {
          attemptId: "legacy-submitted",
          questionId: "q-1",
          selectedChoice: 1,
          correctChoice: 1,
          isCorrect: true,
          explanation: "해설",
          answeredAt: now,
          checkedAt: now,
        },
        {
          attemptId: "legacy-in-progress",
          questionId: "q-2",
          selectedChoice: 2,
          correctChoice: null,
          isCorrect: null,
          explanation: null,
          answeredAt: now,
          checkedAt: null,
        },
      ])
      .run();

    const first = createUser(
      { username: "첫 사용자", passwordHash: "first-hash" },
      handle.db,
    );

    expect(
      handle.db
        .select({ userId: attempts.userId })
        .from(attempts)
        .where(eq(attempts.id, "legacy-submitted"))
        .get(),
    ).toEqual({ userId: first.id });
    expect(
      handle.db
        .select()
        .from(attempts)
        .where(eq(attempts.id, "legacy-in-progress"))
        .get(),
    ).toBeUndefined();
    expect(
      handle.db
        .select()
        .from(attemptAnswers)
        .where(eq(attemptAnswers.attemptId, "legacy-in-progress"))
        .all(),
    ).toEqual([]);

    handle.db
      .insert(attempts)
      .values({
        id: "later-orphan",
        userId: null,
        mode: "mock",
        status: "submitted",
        questionIds: ["q-3"],
        currentQuestionIndex: 0,
        elapsedSeconds: 20,
        score: 0,
        totalQuestions: 1,
        startedAt: now,
        submittedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    createUser(
      { username: "두 번째 사용자", passwordHash: "second-hash" },
      handle.db,
    );

    expect(
      handle.db
        .select({ userId: attempts.userId })
        .from(attempts)
        .where(eq(attempts.id, "later-orphan"))
        .get(),
    ).toEqual({ userId: null });
  });

  it("finds only unexpired sessions and supports expiry cleanup and revoke", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-31T12:00:00.000Z"));
    const user = createUser(
      { username: "세션 사용자", passwordHash: "password-hash" },
      handle.db,
    );
    createSession(
      {
        tokenHash: "valid-token-hash",
        userId: user.id,
        expiresAt: new Date("2026-08-31T13:00:00.000Z"),
      },
      handle.db,
    );
    createSession(
      {
        tokenHash: "expired-token-hash",
        userId: user.id,
        expiresAt: new Date("2026-08-31T11:00:00.000Z"),
      },
      handle.db,
    );

    expect(findUserBySessionTokenHash("valid-token-hash", handle.db)).toEqual({
      id: user.id,
      username: user.username,
    });
    expect(
      findUserBySessionTokenHash("expired-token-hash", handle.db),
    ).toBeNull();
    expect(deleteExpiredSessions(handle.db)).toBe(1);
    expect(
      handle.db.select().from(sessions).orderBy(sessions.tokenHash).all(),
    ).toHaveLength(1);
    expect(revokeSession("valid-token-hash", handle.db)).toBe(true);
    expect(revokeSession("valid-token-hash", handle.db)).toBe(false);
    expect(findUserBySessionTokenHash("valid-token-hash", handle.db)).toBeNull();
  });
});
