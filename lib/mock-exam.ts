export const MOCK_EXAM_QUESTION_COUNT = 80;
export const MOCK_EXAM_SUBJECT_COUNT = 4;
export const MOCK_EXAM_QUESTIONS_PER_SUBJECT =
  MOCK_EXAM_QUESTION_COUNT / MOCK_EXAM_SUBJECT_COUNT;

type MockQuestionCandidate = {
  id: string;
  subject: number;
  ordinal: number;
};

function compareByOriginalOrder(
  left: MockQuestionCandidate,
  right: MockQuestionCandidate,
) {
  return left.ordinal - right.ordinal || left.id.localeCompare(right.id);
}

/**
 * Builds one deterministic 80-question mock exam from a restored past round.
 * The first 20 questions in each subject are preferred. If a subject has fewer
 * than 20 restored questions, the earliest remaining questions in the round
 * fill the gap. The returned questions always follow their original order.
 */
export function selectMockExamQuestions<T extends MockQuestionCandidate>(
  questions: readonly T[],
): T[] {
  if (questions.length < MOCK_EXAM_QUESTION_COUNT) {
    return [];
  }

  const orderedQuestions = [...questions].sort(compareByOriginalOrder);
  const selectedIds = new Set<string>();

  for (let subject = 1; subject <= MOCK_EXAM_SUBJECT_COUNT; subject += 1) {
    orderedQuestions
      .filter((question) => question.subject === subject)
      .slice(0, MOCK_EXAM_QUESTIONS_PER_SUBJECT)
      .forEach((question) => selectedIds.add(question.id));
  }

  for (const question of orderedQuestions) {
    if (selectedIds.size >= MOCK_EXAM_QUESTION_COUNT) {
      break;
    }

    selectedIds.add(question.id);
  }

  return orderedQuestions.filter((question) => selectedIds.has(question.id));
}
