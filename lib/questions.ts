import "server-only";

import { z } from "zod";

import questionData from "../content/question-bank.json";
import {
  MOCK_EXAM_QUESTION_COUNT,
  selectMockExamQuestions,
} from "./mock-exam";
import type {
  AnswerResponse,
  GradeResponse,
  PublicQuestion,
  QuestionCollection,
  ReviewQuestion,
} from "@/lib/question-types";

const assetSchema = z.object({
  src: z.string().startsWith("/"),
  alt: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

const questionSchema = z.object({
  id: z.string().min(1),
  collectionId: z.string().min(1),
  kind: z.enum(["past", "course"]),
  round: z.number().int().positive().nullable(),
  subject: z.number().int().min(1).max(4),
  subjectName: z.string().min(1),
  ordinal: z.number().int().positive(),
  stem: z.string().min(1),
  choices: z.array(z.string().min(1)).length(4),
  correctChoice: z.number().int().min(1).max(4),
  explanation: z.string().min(1),
  assets: z.array(assetSchema),
  solutionAsset: assetSchema,
});

const collectionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["past", "course"]),
  title: z.string().min(1),
  description: z.string().min(1),
  questionCount: z.number().int().positive(),
  round: z.number().int().positive().nullable(),
  subject: z.number().int().min(1).max(4).nullable(),
  mockEligible: z.boolean(),
});

const questionBankSchema = z.object({
  version: z.string().min(1),
  totals: z.object({
    questions: z.number().int().positive(),
    past: z.number().int().positive(),
    course: z.number().int().positive(),
    collections: z.number().int().positive(),
  }),
  collections: z.array(collectionSchema).min(1),
  questions: z.array(questionSchema).min(1),
});

const parsedQuestionBank = questionBankSchema.parse(questionData);
const ids = parsedQuestionBank.questions.map((question) => question.id);

if (new Set(ids).size !== ids.length) {
  throw new Error("문제 데이터에 중복된 ID가 있습니다.");
}

const collectionById = new Map(
  parsedQuestionBank.collections.map((collection) => [collection.id, collection]),
);

for (const collection of parsedQuestionBank.collections) {
  const actualCount = parsedQuestionBank.questions.filter(
    (question) => question.collectionId === collection.id,
  ).length;

  if (actualCount !== collection.questionCount) {
    throw new Error(
      `${collection.id} 문항 수가 목록(${collection.questionCount})과 실제(${actualCount})가 다릅니다.`,
    );
  }
}

for (const question of parsedQuestionBank.questions) {
  const collection = collectionById.get(question.collectionId);

  if (!collection || collection.kind !== question.kind) {
    throw new Error(`${question.id}의 문제 묶음 연결이 올바르지 않습니다.`);
  }
}

const questionById = new Map(
  parsedQuestionBank.questions.map((question) => [question.id, question]),
);

function toPublicQuestion(
  question: (typeof parsedQuestionBank.questions)[number],
  collection: QuestionCollection,
): PublicQuestion {
  return {
    id: question.id,
    collectionId: question.collectionId,
    collectionTitle: collection.title,
    kind: question.kind,
    round: question.round,
    subject: question.subject,
    subjectName: question.subjectName,
    ordinal: question.ordinal,
    stem: question.stem,
    choices: [...question.choices],
    assets: question.assets.map((asset) => ({ ...asset })),
  };
}

export const questionSetVersion = parsedQuestionBank.version;

export function getQuestionCollections(
  kind?: QuestionCollection["kind"],
): QuestionCollection[] {
  return parsedQuestionBank.collections
    .filter((collection) => !kind || collection.kind === kind)
    .map((collection) => ({ ...collection }));
}

export function getQuestionCollection(
  collectionId: string,
): QuestionCollection | undefined {
  const collection = collectionById.get(collectionId);
  return collection ? { ...collection } : undefined;
}

export function getPublicQuestions(collectionId: string): PublicQuestion[] {
  const collection = collectionById.get(collectionId);

  if (!collection) {
    return [];
  }

  return parsedQuestionBank.questions
    .filter((question) => question.collectionId === collectionId)
    .map((question) => toPublicQuestion(question, collection));
}

export function getMockCollections(): QuestionCollection[] {
  return parsedQuestionBank.collections
    .filter(
      (collection) =>
        collection.kind === "past" &&
        collection.questionCount >= MOCK_EXAM_QUESTION_COUNT,
    )
    .sort((left, right) => (left.round ?? 0) - (right.round ?? 0))
    .map((collection) => ({
      ...collection,
      questionCount: MOCK_EXAM_QUESTION_COUNT,
      mockEligible: true,
    }));
}

export function getPublicMockQuestions(
  collectionId: string,
): PublicQuestion[] {
  const collection = collectionById.get(collectionId);

  if (
    !collection ||
    collection.kind !== "past" ||
    collection.questionCount < MOCK_EXAM_QUESTION_COUNT
  ) {
    return [];
  }

  return selectMockExamQuestions(
    parsedQuestionBank.questions.filter(
      (question) => question.collectionId === collectionId,
    ),
  ).map((question) => toPublicQuestion(question, collection));
}

export function getQuestionIds(): string[] {
  return [...ids];
}

export function getReviewQuestions(questionIds: string[]): ReviewQuestion[] {
  return questionIds.flatMap((questionId) => {
    const question = questionById.get(questionId);

    if (!question) {
      return [];
    }

    const collection = collectionById.get(question.collectionId);

    if (!collection) {
      return [];
    }

    return [
      {
        ...toPublicQuestion(question, collection),
        solutionAsset: { ...question.solutionAsset },
      },
    ];
  });
}

export function getQuestionBankSummary() {
  return { ...parsedQuestionBank.totals };
}

export function gradeAnswers(responses: AnswerResponse[]): GradeResponse {
  const seen = new Set<string>();

  const results = responses.map((response) => {
    if (seen.has(response.questionId)) {
      throw new Error(`중복 답안입니다: ${response.questionId}`);
    }
    seen.add(response.questionId);

    const question = questionById.get(response.questionId);
    if (!question) {
      throw new Error(`존재하지 않는 문제입니다: ${response.questionId}`);
    }

    if (!Number.isInteger(response.selectedChoice) || response.selectedChoice < 1 || response.selectedChoice > 4) {
      throw new Error(`선택지는 1~4 사이여야 합니다: ${response.questionId}`);
    }

    return {
      ...response,
      correctChoice: question.correctChoice,
      isCorrect: response.selectedChoice === question.correctChoice,
      explanation: question.explanation,
      solutionAsset: { ...question.solutionAsset },
    };
  });

  return {
    results,
    correctCount: results.filter((result) => result.isCorrect).length,
    total: results.length,
  };
}
