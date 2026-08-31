import { randomUUID } from "node:crypto";

import { and, desc, eq, inArray } from "drizzle-orm";

import { getDatabase, type StudyDatabase } from "./client";
import {
  attemptAnswers,
  attempts,
  type AttemptAnswerRow,
  type AttemptMode,
  type AttemptRow,
  type AttemptStatus,
} from "./schema";

export type AnswerInput = {
  questionId: string;
  selectedChoice: number;
};

export type GradedAnswerInput = AnswerInput & {
  correctChoice: number;
  isCorrect: boolean;
  explanation: string;
};

export type AttemptAnswerDto = {
  questionId: string;
  selectedChoice: number;
  correctChoice: number | null;
  isCorrect: boolean | null;
  explanation: string | null;
  answeredAt: string;
  checkedAt: string | null;
};

export type AttemptDto = {
  id: string;
  mode: AttemptMode;
  status: AttemptStatus;
  questionIds: string[];
  currentQuestionIndex: number;
  elapsedSeconds: number;
  score: number | null;
  totalQuestions: number;
  startedAt: string;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  answers: AttemptAnswerDto[];
};

export type AttemptSummaryDto = Omit<AttemptDto, "answers"> & {
  answeredCount: number;
};

export class AttemptNotFoundError extends Error {
  constructor(attemptId: string) {
    super(`Attempt ${attemptId} was not found.`);
    this.name = "AttemptNotFoundError";
  }
}

export class AttemptConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttemptConflictError";
  }
}

export class AttemptValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttemptValidationError";
  }
}

function asIsoString(date: Date | null) {
  return date?.toISOString() ?? null;
}

function toAnswerDto(answer: AttemptAnswerRow): AttemptAnswerDto {
  return {
    questionId: answer.questionId,
    selectedChoice: answer.selectedChoice,
    correctChoice: answer.correctChoice,
    isCorrect: answer.isCorrect,
    explanation: answer.explanation,
    answeredAt: answer.answeredAt.toISOString(),
    checkedAt: asIsoString(answer.checkedAt),
  };
}

function toAttemptDto(
  attempt: AttemptRow,
  answersForAttempt: AttemptAnswerRow[],
): AttemptDto {
  const shouldHideResults =
    attempt.mode === "mock" && attempt.status === "in_progress";

  return {
    id: attempt.id,
    mode: attempt.mode,
    status: attempt.status,
    questionIds: attempt.questionIds,
    currentQuestionIndex: attempt.currentQuestionIndex,
    elapsedSeconds: attempt.elapsedSeconds,
    score: attempt.score,
    totalQuestions: attempt.totalQuestions,
    startedAt: attempt.startedAt.toISOString(),
    submittedAt: asIsoString(attempt.submittedAt),
    createdAt: attempt.createdAt.toISOString(),
    updatedAt: attempt.updatedAt.toISOString(),
    answers: answersForAttempt.map((answer) => {
      const dto = toAnswerDto(answer);

      if (!shouldHideResults) {
        return dto;
      }

      return {
        ...dto,
        correctChoice: null,
        isCorrect: null,
        explanation: null,
        checkedAt: null,
      };
    }),
  };
}

function databaseOrDefault(database?: StudyDatabase) {
  return database ?? getDatabase().db;
}

function sameQuestionSet(left: string[], right: string[]) {
  return (
    left.length === right.length &&
    left.every((questionId, index) => questionId === right[index])
  );
}

function assertQuestionIdsBelong(attempt: AttemptRow, answers: AnswerInput[]) {
  const allowedQuestionIds = new Set(attempt.questionIds);
  const seen = new Set<string>();

  for (const answer of answers) {
    if (!allowedQuestionIds.has(answer.questionId)) {
      throw new AttemptValidationError(
        `Question ${answer.questionId} does not belong to attempt ${attempt.id}.`,
      );
    }

    if (seen.has(answer.questionId)) {
      throw new AttemptValidationError(
        `Question ${answer.questionId} appears more than once.`,
      );
    }

    seen.add(answer.questionId);
  }
}

export function getAttempt(
  userId: string,
  attemptId: string,
  database?: StudyDatabase,
) {
  const db = databaseOrDefault(database);
  const attempt = db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
    .get();

  if (!attempt) {
    throw new AttemptNotFoundError(attemptId);
  }

  const answersForAttempt = db
    .select()
    .from(attemptAnswers)
    .where(eq(attemptAnswers.attemptId, attemptId))
    .all();

  const answerOrder = new Map(
    attempt.questionIds.map((questionId, index) => [questionId, index]),
  );
  answersForAttempt.sort(
    (left, right) =>
      (answerOrder.get(left.questionId) ?? Number.MAX_SAFE_INTEGER) -
      (answerOrder.get(right.questionId) ?? Number.MAX_SAFE_INTEGER),
  );

  return toAttemptDto(attempt, answersForAttempt);
}

export function createOrResumeAttempt(
  userId: string,
  input: {
    mode: AttemptMode;
    questionIds: string[];
    resumeExisting?: boolean;
  },
  database?: StudyDatabase,
) {
  const db = databaseOrDefault(database);

  const candidates = db
    .select()
    .from(attempts)
    .where(
      and(
        eq(attempts.userId, userId),
        eq(attempts.mode, input.mode),
        eq(attempts.status, "in_progress"),
      ),
    )
    .orderBy(desc(attempts.updatedAt))
    .all();
  const matchingAttempts = candidates.filter((candidate) =>
    sameQuestionSet(candidate.questionIds, input.questionIds),
  );

  if (input.resumeExisting !== false && matchingAttempts[0]) {
    return {
      attempt: getAttempt(userId, matchingAttempts[0].id, db),
      resumed: true,
    };
  }

  if (input.resumeExisting === false && matchingAttempts.length > 0) {
    db.delete(attempts)
      .where(
        and(
          eq(attempts.userId, userId),
          inArray(
            attempts.id,
            matchingAttempts.map((attempt) => attempt.id),
          ),
          eq(attempts.status, "in_progress"),
        ),
      )
      .run();
  }

  const now = new Date();
  const id = randomUUID();
  db.insert(attempts)
    .values({
      id,
      userId,
      mode: input.mode,
      status: "in_progress",
      questionIds: input.questionIds,
      currentQuestionIndex: 0,
      elapsedSeconds: 0,
      score: null,
      totalQuestions: input.questionIds.length,
      startedAt: now,
      submittedAt: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return { attempt: getAttempt(userId, id, db), resumed: false };
}

export function discardAttempt(
  userId: string,
  attemptId: string,
  database?: StudyDatabase,
) {
  const db = databaseOrDefault(database);

  db.transaction((tx) => {
    const deletion = tx
      .delete(attempts)
      .where(
        and(
          eq(attempts.id, attemptId),
          eq(attempts.userId, userId),
          eq(attempts.status, "in_progress"),
        ),
      )
      .run();

    if (deletion.changes === 1) {
      return;
    }

    const existing = tx
      .select({ status: attempts.status })
      .from(attempts)
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
      .get();

    if (!existing) {
      throw new AttemptNotFoundError(attemptId);
    }

    throw new AttemptConflictError(
      "제출 완료된 학습 기록은 삭제할 수 없습니다.",
    );
  });
}

export function listAttempts(
  userId: string,
  filters?: {
    mode?: AttemptMode;
    status?: AttemptStatus;
    limit?: number;
  },
  database?: StudyDatabase,
): AttemptSummaryDto[] {
  const db = databaseOrDefault(database);
  const conditions = [
    eq(attempts.userId, userId),
    filters?.mode ? eq(attempts.mode, filters.mode) : undefined,
    filters?.status ? eq(attempts.status, filters.status) : undefined,
  ].filter((condition) => condition !== undefined);
  const rows = db
    .select()
    .from(attempts)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(attempts.updatedAt))
    .limit(filters?.limit ?? 20)
    .all();

  if (rows.length === 0) {
    return [];
  }

  const answerRows = db
    .select({ attemptId: attemptAnswers.attemptId })
    .from(attemptAnswers)
    .where(inArray(attemptAnswers.attemptId, rows.map((row) => row.id)))
    .all();
  const answerCounts = new Map<string, number>();

  for (const answer of answerRows) {
    answerCounts.set(
      answer.attemptId,
      (answerCounts.get(answer.attemptId) ?? 0) + 1,
    );
  }

  return rows.map((row) => {
    const dto = toAttemptDto(row, []);

    return {
      id: dto.id,
      mode: dto.mode,
      status: dto.status,
      questionIds: dto.questionIds,
      currentQuestionIndex: dto.currentQuestionIndex,
      elapsedSeconds: dto.elapsedSeconds,
      score: dto.score,
      totalQuestions: dto.totalQuestions,
      startedAt: dto.startedAt,
      submittedAt: dto.submittedAt,
      createdAt: dto.createdAt,
      updatedAt: dto.updatedAt,
      answeredCount: answerCounts.get(row.id) ?? 0,
    };
  });
}

export function saveAttemptProgress(
  userId: string,
  attemptId: string,
  update: {
    currentQuestionIndex?: number;
    elapsedSeconds?: number;
    answers?: Array<AnswerInput | GradedAnswerInput>;
  },
  database?: StudyDatabase,
) {
  const db = databaseOrDefault(database);
  const now = new Date();

  db.transaction((tx) => {
    const attempt = tx
      .select()
      .from(attempts)
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
      .get();

    if (!attempt) {
      throw new AttemptNotFoundError(attemptId);
    }

    if (attempt.status !== "in_progress") {
      throw new AttemptConflictError("A submitted attempt cannot be changed.");
    }

    if (
      update.currentQuestionIndex !== undefined &&
      update.currentQuestionIndex >= attempt.totalQuestions
    ) {
      throw new AttemptValidationError(
        "currentQuestionIndex must point to a question in the attempt.",
      );
    }

    const answerInputs = update.answers ?? [];
    assertQuestionIdsBelong(attempt, answerInputs);

    for (const answer of answerInputs) {
      const graded = "isCorrect" in answer;

      if (attempt.mode === "mock" && graded) {
        throw new AttemptValidationError(
          "Mock answers cannot be graded before submission.",
        );
      }

      tx.insert(attemptAnswers)
        .values({
          attemptId,
          questionId: answer.questionId,
          selectedChoice: answer.selectedChoice,
          correctChoice: graded ? answer.correctChoice : null,
          isCorrect: graded ? answer.isCorrect : null,
          explanation: graded ? answer.explanation : null,
          answeredAt: now,
          checkedAt: graded ? now : null,
        })
        .onConflictDoUpdate({
          target: [attemptAnswers.attemptId, attemptAnswers.questionId],
          set: {
            selectedChoice: answer.selectedChoice,
            correctChoice: graded ? answer.correctChoice : null,
            isCorrect: graded ? answer.isCorrect : null,
            explanation: graded ? answer.explanation : null,
            answeredAt: now,
            checkedAt: graded ? now : null,
          },
        })
        .run();
    }

    tx.update(attempts)
      .set({
        currentQuestionIndex:
          update.currentQuestionIndex ?? attempt.currentQuestionIndex,
        elapsedSeconds: update.elapsedSeconds ?? attempt.elapsedSeconds,
        updatedAt: now,
      })
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
      .run();
  });

  return getAttempt(userId, attemptId, db);
}

export function finalizeAttempt(
  userId: string,
  attemptId: string,
  input: {
    results: GradedAnswerInput[];
    elapsedSeconds?: number;
  },
  database?: StudyDatabase,
) {
  const db = databaseOrDefault(database);
  const now = new Date();

  db.transaction((tx) => {
    const attempt = tx
      .select()
      .from(attempts)
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
      .get();

    if (!attempt) {
      throw new AttemptNotFoundError(attemptId);
    }

    if (attempt.status !== "in_progress") {
      throw new AttemptConflictError("This attempt has already been submitted.");
    }

    assertQuestionIdsBelong(attempt, input.results);

    if (
      input.results.length !== attempt.totalQuestions ||
      !attempt.questionIds.every((questionId) =>
        input.results.some((result) => result.questionId === questionId),
      )
    ) {
      throw new AttemptValidationError(
        "Every question in the attempt must have exactly one answer before submission.",
      );
    }

    for (const result of input.results) {
      tx.insert(attemptAnswers)
        .values({
          attemptId,
          questionId: result.questionId,
          selectedChoice: result.selectedChoice,
          correctChoice: result.correctChoice,
          isCorrect: result.isCorrect,
          explanation: result.explanation,
          answeredAt: now,
          checkedAt: now,
        })
        .onConflictDoUpdate({
          target: [attemptAnswers.attemptId, attemptAnswers.questionId],
          set: {
            selectedChoice: result.selectedChoice,
            correctChoice: result.correctChoice,
            isCorrect: result.isCorrect,
            explanation: result.explanation,
            answeredAt: now,
            checkedAt: now,
          },
        })
        .run();
    }

    const score = input.results.filter((result) => result.isCorrect).length;
    tx.update(attempts)
      .set({
        status: "submitted",
        score,
        elapsedSeconds: input.elapsedSeconds ?? attempt.elapsedSeconds,
        currentQuestionIndex: attempt.totalQuestions - 1,
        submittedAt: now,
        updatedAt: now,
      })
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
      .run();
  });

  return getAttempt(userId, attemptId, db);
}

export type StudyStatsDto = {
  submittedAttempts: number;
  practiceAttempts: number;
  mockAttempts: number;
  gradedAnswers: number;
  correctAnswers: number;
  accuracyRate: number;
  bestMock: {
    attemptId: string;
    score: number;
    totalQuestions: number;
    percentage: number;
  } | null;
  recentAttempts: AttemptSummaryDto[];
  weakQuestions: Array<{
    questionId: string;
    attempts: number;
    correct: number;
    incorrect: number;
    accuracyRate: number;
  }>;
};

function percentage(correct: number, total: number) {
  return total === 0 ? 0 : Math.round((correct / total) * 1000) / 10;
}

export function getStudyStats(
  userId: string,
  database?: StudyDatabase,
): StudyStatsDto {
  const db = databaseOrDefault(database);
  const allAttempts = db
    .select()
    .from(attempts)
    .where(eq(attempts.userId, userId))
    .orderBy(desc(attempts.updatedAt))
    .all();
  const allAnswers =
    allAttempts.length === 0
      ? []
      : db
          .select()
          .from(attemptAnswers)
          .where(
            inArray(
              attemptAnswers.attemptId,
              allAttempts.map((attempt) => attempt.id),
            ),
          )
          .all();
  const submitted = allAttempts.filter(
    (attempt) => attempt.status === "submitted",
  );
  const gradedAnswers = allAnswers.filter(
    (answer) => answer.isCorrect !== null,
  );
  const correctAnswers = gradedAnswers.filter(
    (answer) => answer.isCorrect,
  ).length;
  const mockAttempts = submitted.filter((attempt) => attempt.mode === "mock");
  const bestMockAttempt = mockAttempts.reduce<AttemptRow | null>(
    (best, candidate) => {
      if (!best) {
        return candidate;
      }

      const bestPercentage = percentage(best.score ?? 0, best.totalQuestions);
      const candidatePercentage = percentage(
        candidate.score ?? 0,
        candidate.totalQuestions,
      );

      return candidatePercentage > bestPercentage ? candidate : best;
    },
    null,
  );
  const perQuestion = new Map<
    string,
    { attempts: number; correct: number }
  >();

  for (const answer of gradedAnswers) {
    const current = perQuestion.get(answer.questionId) ?? {
      attempts: 0,
      correct: 0,
    };
    current.attempts += 1;
    current.correct += answer.isCorrect ? 1 : 0;
    perQuestion.set(answer.questionId, current);
  }

  const recentAttempts = listAttempts(userId, { limit: 10 }, db);

  return {
    submittedAttempts: submitted.length,
    practiceAttempts: submitted.filter((attempt) => attempt.mode === "practice")
      .length,
    mockAttempts: mockAttempts.length,
    gradedAnswers: gradedAnswers.length,
    correctAnswers,
    accuracyRate: percentage(correctAnswers, gradedAnswers.length),
    bestMock: bestMockAttempt
      ? {
          attemptId: bestMockAttempt.id,
          score: bestMockAttempt.score ?? 0,
          totalQuestions: bestMockAttempt.totalQuestions,
          percentage: percentage(
            bestMockAttempt.score ?? 0,
            bestMockAttempt.totalQuestions,
          ),
        }
      : null,
    recentAttempts,
    weakQuestions: [...perQuestion.entries()]
      .map(([questionId, counts]) => ({
        questionId,
        attempts: counts.attempts,
        correct: counts.correct,
        incorrect: counts.attempts - counts.correct,
        accuracyRate: percentage(counts.correct, counts.attempts),
      }))
      .sort(
        (left, right) =>
          left.accuracyRate - right.accuracyRate ||
          right.attempts - left.attempts ||
          left.questionId.localeCompare(right.questionId),
      ),
  };
}
