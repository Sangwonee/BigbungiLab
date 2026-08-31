import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  MOCK_EXAM_QUESTION_COUNT,
  selectMockExamQuestions,
} from "../mock-exam";
import {
  getMockCollections,
  getPublicMockQuestions,
  getPublicQuestions,
} from "../questions";

describe("mock exam question selection", () => {
  it("lists every eligible past round and excludes course banks", () => {
    const collections = getMockCollections();

    expect(collections.map((collection) => collection.round)).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(collections).toHaveLength(11);
    expect(
      collections.every(
        (collection) =>
          collection.kind === "past" &&
          collection.questionCount === MOCK_EXAM_QUESTION_COUNT &&
          collection.mockEligible,
      ),
    ).toBe(true);
  });

  it("returns exactly 80 deterministic questions in original order", () => {
    for (const collection of getMockCollections()) {
      const first = getPublicMockQuestions(collection.id);
      const second = getPublicMockQuestions(collection.id);

      expect(first).toHaveLength(MOCK_EXAM_QUESTION_COUNT);
      expect(second.map((question) => question.id)).toEqual(
        first.map((question) => question.id),
      );
      expect(
        first.every(
          (question, index) =>
            index === 0 || first[index - 1].ordinal < question.ordinal,
        ),
      ).toBe(true);
    }
  });

  it("prioritizes the first 20 questions from every subject", () => {
    for (const collection of getMockCollections()) {
      const allQuestions = getPublicQuestions(collection.id);
      const selectedIds = new Set(
        getPublicMockQuestions(collection.id).map((question) => question.id),
      );

      for (let subject = 1; subject <= 4; subject += 1) {
        const preferredIds = allQuestions
          .filter((question) => question.subject === subject)
          .slice(0, 20)
          .map((question) => question.id);

        expect(
          preferredIds.every((questionId) => selectedIds.has(questionId)),
        ).toBe(true);
      }
    }
  });

  it("fills a subject shortage from the earliest remaining round questions", () => {
    const questions = [
      ...makeSubjectQuestions(1, 18, 1),
      ...makeSubjectQuestions(2, 25, 19),
      ...makeSubjectQuestions(3, 20, 44),
      ...makeSubjectQuestions(4, 20, 64),
    ];

    const selected = selectMockExamQuestions(questions);
    const subjectCounts = countBySubject(selected);

    expect(selected).toHaveLength(80);
    expect(subjectCounts).toEqual({ 1: 18, 2: 22, 3: 20, 4: 20 });
    expect(selected.map((question) => question.ordinal)).toEqual(
      [...selected].map((question) => question.ordinal).sort((a, b) => a - b),
    );
  });

  it("rejects missing, course, and undersized collections", () => {
    expect(getPublicMockQuestions("missing-collection")).toEqual([]);
    expect(getPublicMockQuestions("course-subject-1")).toEqual([]);
    expect(
      selectMockExamQuestions(makeSubjectQuestions(1, 79, 1)),
    ).toEqual([]);
  });
});

function makeSubjectQuestions(subject: number, count: number, start: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `subject-${subject}-question-${index + 1}`,
    subject,
    ordinal: start + index,
  }));
}

function countBySubject(
  questions: Array<{ subject: number }>,
): Record<number, number> {
  return questions.reduce<Record<number, number>>((counts, question) => {
    counts[question.subject] = (counts[question.subject] ?? 0) + 1;
    return counts;
  }, {});
}
