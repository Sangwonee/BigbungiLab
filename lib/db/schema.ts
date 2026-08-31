import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const ATTEMPT_MODES = ["practice", "mock"] as const;
export const ATTEMPT_STATUSES = ["in_progress", "submitted"] as const;

export type AttemptMode = (typeof ATTEMPT_MODES)[number];
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  usernameKey: text("username_key").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("sessions_user_id_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const attempts = sqliteTable(
  "attempts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    mode: text("mode", { enum: ATTEMPT_MODES }).notNull(),
    status: text("status", { enum: ATTEMPT_STATUSES })
      .notNull()
      .default("in_progress"),
    questionIds: text("question_ids", { mode: "json" })
      .$type<string[]>()
      .notNull(),
    currentQuestionIndex: integer("current_question_index")
      .notNull()
      .default(0),
    elapsedSeconds: integer("elapsed_seconds").notNull().default(0),
    score: integer("score"),
    totalQuestions: integer("total_questions").notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("attempts_user_status_mode_updated_idx").on(
      table.userId,
      table.status,
      table.mode,
      table.updatedAt,
    ),
    check(
      "attempts_mode_check",
      sql`${table.mode} IN ('practice', 'mock')`,
    ),
    check(
      "attempts_status_check",
      sql`${table.status} IN ('in_progress', 'submitted')`,
    ),
    check(
      "attempts_current_question_index_check",
      sql`${table.currentQuestionIndex} >= 0`,
    ),
    check(
      "attempts_elapsed_seconds_check",
      sql`${table.elapsedSeconds} >= 0`,
    ),
    check(
      "attempts_total_questions_check",
      sql`${table.totalQuestions} > 0`,
    ),
    check(
      "attempts_score_check",
      sql`${table.score} IS NULL OR (${table.score} >= 0 AND ${table.score} <= ${table.totalQuestions})`,
    ),
  ],
);

export const attemptAnswers = sqliteTable(
  "attempt_answers",
  {
    attemptId: text("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    selectedChoice: integer("selected_choice").notNull(),
    correctChoice: integer("correct_choice"),
    isCorrect: integer("is_correct", { mode: "boolean" }),
    explanation: text("explanation"),
    answeredAt: integer("answered_at", { mode: "timestamp_ms" }).notNull(),
    checkedAt: integer("checked_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    primaryKey({ columns: [table.attemptId, table.questionId] }),
    index("attempt_answers_question_idx").on(table.questionId),
    check(
      "attempt_answers_selected_choice_check",
      sql`${table.selectedChoice} BETWEEN 1 AND 4`,
    ),
    check(
      "attempt_answers_correct_choice_check",
      sql`${table.correctChoice} IS NULL OR ${table.correctChoice} BETWEEN 1 AND 4`,
    ),
    check(
      "attempt_answers_is_correct_check",
      sql`${table.isCorrect} IS NULL OR ${table.isCorrect} IN (0, 1)`,
    ),
  ],
);

export type AttemptRow = typeof attempts.$inferSelect;
export type NewAttemptRow = typeof attempts.$inferInsert;
export type AttemptAnswerRow = typeof attemptAnswers.$inferSelect;
export type NewAttemptAnswerRow = typeof attemptAnswers.$inferInsert;
export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type SessionRow = typeof sessions.$inferSelect;
export type NewSessionRow = typeof sessions.$inferInsert;
