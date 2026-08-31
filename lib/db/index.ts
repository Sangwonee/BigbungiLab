export {
  closeDatabase,
  createDatabase,
  getDatabase,
  type DatabaseHandle,
  type StudyDatabase,
} from "./client";
export {
  AttemptConflictError,
  AttemptNotFoundError,
  AttemptValidationError,
  createOrResumeAttempt,
  discardAttempt,
  finalizeAttempt,
  getAttempt,
  getStudyStats,
  listAttempts,
  saveAttemptProgress,
  type AnswerInput,
  type AttemptAnswerDto,
  type AttemptDto,
  type AttemptSummaryDto,
  type GradedAnswerInput,
  type StudyStatsDto,
} from "./attempts";
export {
  createSession,
  deleteExpiredSessions,
  findUserBySessionTokenHash,
  revokeSession,
  type SessionDto,
  type SessionUserDto,
} from "./sessions";
export {
  UserConflictError,
  createUser,
  findUserByUsername,
  hasUsers,
  normalizeUsernameKey,
  type UserDto,
} from "./users";
export {
  ATTEMPT_MODES,
  ATTEMPT_STATUSES,
  attemptAnswers,
  attempts,
  sessions,
  users,
  type AttemptMode,
  type AttemptStatus,
  type SessionRow,
  type UserRow,
} from "./schema";
