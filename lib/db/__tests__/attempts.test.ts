import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AttemptConflictError,
  AttemptNotFoundError,
  createOrResumeAttempt,
  discardAttempt,
  finalizeAttempt,
  getAttempt,
  getStudyStats,
  listAttempts,
  saveAttemptProgress,
} from "../attempts";
import { createDatabase, type DatabaseHandle } from "../client";
import { createUser } from "../users";

const migrationsFolder = resolve(process.cwd(), "drizzle");

describe("local study database", () => {
  let temporaryDirectory: string;
  let databasePath: string;
  let handle: DatabaseHandle;
  let userId: string;

  beforeEach(() => {
    temporaryDirectory = mkdtempSync(join(tmpdir(), "bigdata-study-db-"));
    databasePath = join(temporaryDirectory, "nested", "exam.sqlite");
    handle = createDatabase({ databasePath, migrationsFolder });
    userId = createUser(
      { username: "학습자", passwordHash: "test-password-hash" },
      handle.db,
    ).id;
  });

  afterEach(() => {
    handle.close();
    rmSync(temporaryDirectory, { recursive: true, force: true });
  });

  it("creates and migrates an empty database with the required pragmas", () => {
    expect(handle.sqlite.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(handle.sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(handle.sqlite.pragma("busy_timeout", { simple: true })).toBe(5000);
    expect(handle.sqlite.pragma("synchronous", { simple: true })).toBe(1);

    const tableNames = handle.sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      )
      .all()
      .map((row) => (row as { name: string }).name);

    expect(tableNames).toContain("attempts");
    expect(tableNames).toContain("attempt_answers");
    expect(tableNames).toContain("users");
    expect(tableNames).toContain("sessions");
    expect(tableNames).toContain("__drizzle_migrations");
  });

  it("reapplies migrations safely and preserves an in-progress attempt", () => {
    const created = createOrResumeAttempt(
      userId,
      {
        mode: "practice",
        questionIds: ["q-1", "q-2"],
      },
      handle.db,
    );
    saveAttemptProgress(
      userId,
      created.attempt.id,
      {
        currentQuestionIndex: 1,
        elapsedSeconds: 42,
        answers: [
          {
            questionId: "q-1",
            selectedChoice: 2,
            correctChoice: 2,
            isCorrect: true,
            explanation: "정답 해설",
          },
        ],
      },
      handle.db,
    );

    handle.close();
    handle = createDatabase({ databasePath, migrationsFolder });

    const restored = getAttempt(userId, created.attempt.id, handle.db);
    expect(restored.currentQuestionIndex).toBe(1);
    expect(restored.elapsedSeconds).toBe(42);
    expect(restored.answers).toEqual([
      expect.objectContaining({
        questionId: "q-1",
        selectedChoice: 2,
        correctChoice: 2,
        isCorrect: true,
      }),
    ]);
  });

  it("resumes only an attempt with the same mode and ordered question set", () => {
    const first = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-1", "q-2"] },
      handle.db,
    );
    const resumed = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-1", "q-2"] },
      handle.db,
    );
    const differentOrder = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-2", "q-1"] },
      handle.db,
    );

    expect(first.resumed).toBe(false);
    expect(resumed.resumed).toBe(true);
    expect(resumed.attempt.id).toBe(first.attempt.id);
    expect(differentOrder.resumed).toBe(false);
  });

  it("starts over by discarding matching in-progress attempts when resume is disabled", () => {
    const first = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-1", "q-2"] },
      handle.db,
    );
    saveAttemptProgress(
      userId,
      first.attempt.id,
      {
        currentQuestionIndex: 1,
        answers: [{ questionId: "q-1", selectedChoice: 2 }],
      },
      handle.db,
    );
    const differentSet = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-2", "q-1"] },
      handle.db,
    );

    const restarted = createOrResumeAttempt(
      userId,
      {
        mode: "mock",
        questionIds: ["q-1", "q-2"],
        resumeExisting: false,
      },
      handle.db,
    );

    expect(restarted.resumed).toBe(false);
    expect(restarted.attempt.id).not.toBe(first.attempt.id);
    expect(restarted.attempt).toEqual(
      expect.objectContaining({
        currentQuestionIndex: 0,
        elapsedSeconds: 0,
        answers: [],
      }),
    );
    expect(() => getAttempt(userId, first.attempt.id, handle.db)).toThrow(
      AttemptNotFoundError,
    );
    expect(getAttempt(userId, differentSet.attempt.id, handle.db).id).toBe(
      differentSet.attempt.id,
    );
  });

  it("keeps matching submitted attempts when starting over", () => {
    const completed = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-1"] },
      handle.db,
    );
    finalizeAttempt(
      userId,
      completed.attempt.id,
      {
        results: [
          {
            questionId: "q-1",
            selectedChoice: 1,
            correctChoice: 1,
            isCorrect: true,
            explanation: "해설",
          },
        ],
      },
      handle.db,
    );

    const restarted = createOrResumeAttempt(
      userId,
      {
        mode: "mock",
        questionIds: ["q-1"],
        resumeExisting: false,
      },
      handle.db,
    );

    expect(restarted.attempt.id).not.toBe(completed.attempt.id);
    expect(getAttempt(userId, completed.attempt.id, handle.db).status).toBe(
      "submitted",
    );
  });

  it("keeps mock answers ungraded until an atomic final submission", () => {
    const { attempt } = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-1", "q-2"] },
      handle.db,
    );
    const saved = saveAttemptProgress(
      userId,
      attempt.id,
      {
        currentQuestionIndex: 1,
        answers: [
          { questionId: "q-1", selectedChoice: 1 },
          { questionId: "q-2", selectedChoice: 3 },
        ],
      },
      handle.db,
    );

    expect(saved.status).toBe("in_progress");
    expect(saved.answers).toEqual([
      expect.objectContaining({
        questionId: "q-1",
        correctChoice: null,
        isCorrect: null,
        explanation: null,
      }),
      expect.objectContaining({
        questionId: "q-2",
        correctChoice: null,
        isCorrect: null,
        explanation: null,
      }),
    ]);

    const submitted = finalizeAttempt(
      userId,
      attempt.id,
      {
        elapsedSeconds: 180,
        results: [
          {
            questionId: "q-1",
            selectedChoice: 1,
            correctChoice: 1,
            isCorrect: true,
            explanation: "첫 번째 해설",
          },
          {
            questionId: "q-2",
            selectedChoice: 3,
            correctChoice: 4,
            isCorrect: false,
            explanation: "두 번째 해설",
          },
        ],
      },
      handle.db,
    );

    expect(submitted.status).toBe("submitted");
    expect(submitted.score).toBe(1);
    expect(submitted.elapsedSeconds).toBe(180);
    expect(submitted.answers[1]).toEqual(
      expect.objectContaining({
        correctChoice: 4,
        isCorrect: false,
        explanation: "두 번째 해설",
      }),
    );
    expect(() =>
      saveAttemptProgress(
        userId,
        attempt.id,
        { elapsedSeconds: 181 },
        handle.db,
      ),
    ).toThrow(AttemptConflictError);
  });

  it("discards an in-progress attempt and cascades to its answers", () => {
    const { attempt } = createOrResumeAttempt(
      userId,
      { mode: "practice", questionIds: ["q-1", "q-2"] },
      handle.db,
    );
    saveAttemptProgress(
      userId,
      attempt.id,
      {
        answers: [
          {
            questionId: "q-1",
            selectedChoice: 2,
            correctChoice: 2,
            isCorrect: true,
            explanation: "해설",
          },
        ],
      },
      handle.db,
    );

    discardAttempt(userId, attempt.id, handle.db);

    expect(() => getAttempt(userId, attempt.id, handle.db)).toThrow(
      AttemptNotFoundError,
    );
    const answerCount = handle.sqlite
      .prepare("SELECT COUNT(*) AS count FROM attempt_answers WHERE attempt_id = ?")
      .get(attempt.id) as { count: number };
    expect(answerCount.count).toBe(0);
  });

  it("does not discard a submitted attempt", () => {
    const { attempt } = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-1"] },
      handle.db,
    );
    finalizeAttempt(
      userId,
      attempt.id,
      {
        results: [
          {
            questionId: "q-1",
            selectedChoice: 1,
            correctChoice: 1,
            isCorrect: true,
            explanation: "해설",
          },
        ],
      },
      handle.db,
    );

    expect(() => discardAttempt(userId, attempt.id, handle.db)).toThrow(
      AttemptConflictError,
    );
    expect(getAttempt(userId, attempt.id, handle.db)).toEqual(
      expect.objectContaining({ id: attempt.id, status: "submitted" }),
    );
  });

  it("reports a missing attempt when discarding", () => {
    expect(() => discardAttempt(userId, "missing-attempt", handle.db)).toThrow(
      AttemptNotFoundError,
    );
  });

  it("isolates attempt CRUD and statistics by user", () => {
    const otherUserId = createUser(
      { username: "다른 학습자", passwordHash: "other-password-hash" },
      handle.db,
    ).id;
    const own = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-1"] },
      handle.db,
    ).attempt;
    const other = createOrResumeAttempt(
      otherUserId,
      { mode: "mock", questionIds: ["q-1"] },
      handle.db,
    ).attempt;

    expect(other.id).not.toBe(own.id);
    expect(() => getAttempt(otherUserId, own.id, handle.db)).toThrow(
      AttemptNotFoundError,
    );
    expect(() =>
      saveAttemptProgress(
        otherUserId,
        own.id,
        { elapsedSeconds: 10 },
        handle.db,
      ),
    ).toThrow(AttemptNotFoundError);
    expect(() => discardAttempt(otherUserId, own.id, handle.db)).toThrow(
      AttemptNotFoundError,
    );
    expect(listAttempts(userId, undefined, handle.db).map(({ id }) => id)).toEqual([
      own.id,
    ]);
    expect(
      listAttempts(otherUserId, undefined, handle.db).map(({ id }) => id),
    ).toEqual([other.id]);

    finalizeAttempt(
      userId,
      own.id,
      {
        results: [
          {
            questionId: "q-1",
            selectedChoice: 1,
            correctChoice: 1,
            isCorrect: true,
            explanation: "해설",
          },
        ],
      },
      handle.db,
    );

    expect(getStudyStats(userId, handle.db)).toEqual(
      expect.objectContaining({
        submittedAttempts: 1,
        gradedAnswers: 1,
        correctAnswers: 1,
      }),
    );
    expect(getStudyStats(otherUserId, handle.db)).toEqual(
      expect.objectContaining({
        submittedAttempts: 0,
        gradedAnswers: 0,
        correctAnswers: 0,
      }),
    );

    discardAttempt(otherUserId, other.id, handle.db);
    expect(() => getAttempt(otherUserId, other.id, handle.db)).toThrow(
      AttemptNotFoundError,
    );
  });

  it("aggregates scores and weak questions from graded answers", () => {
    const { attempt } = createOrResumeAttempt(
      userId,
      { mode: "mock", questionIds: ["q-1", "q-2"] },
      handle.db,
    );
    finalizeAttempt(
      userId,
      attempt.id,
      {
        results: [
          {
            questionId: "q-1",
            selectedChoice: 1,
            correctChoice: 1,
            isCorrect: true,
            explanation: "해설",
          },
          {
            questionId: "q-2",
            selectedChoice: 1,
            correctChoice: 2,
            isCorrect: false,
            explanation: "해설",
          },
        ],
      },
      handle.db,
    );

    const stats = getStudyStats(userId, handle.db);
    expect(stats.submittedAttempts).toBe(1);
    expect(stats.mockAttempts).toBe(1);
    expect(stats.gradedAnswers).toBe(2);
    expect(stats.correctAnswers).toBe(1);
    expect(stats.accuracyRate).toBe(50);
    expect(stats.bestMock).toEqual(
      expect.objectContaining({ score: 1, totalQuestions: 2, percentage: 50 }),
    );
    expect(stats.weakQuestions[0]).toEqual(
      expect.objectContaining({ questionId: "q-2", accuracyRate: 0 }),
    );
  });
});
