import "server-only";

import { z } from "zod";

import questionData from "@/content/questions.json";
import type {
  AnswerResponse,
  GradeResponse,
  PublicQuestion,
} from "@/lib/question-types";

const assetSchema = z.object({
  src: z.string().startsWith("/"),
  alt: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

const questionSchema = z.object({
  id: z.string().min(1),
  round: z.number().int().positive(),
  subject: z.number().int().min(1).max(4),
  subjectName: z.string().min(1),
  ordinal: z.number().int().positive(),
  stem: z.string().min(1),
  context: z.string().min(1).optional(),
  choices: z.array(z.string().min(1)).length(4),
  correctChoice: z.number().int().min(1).max(4),
  explanation: z.string().min(1),
  asset: assetSchema.optional(),
});

const questionSetSchema = z.object({
  version: z.string().min(1),
  questions: z.array(questionSchema).min(1),
});

const parsedQuestionSet = questionSetSchema.parse(questionData);
const ids = parsedQuestionSet.questions.map((question) => question.id);

if (new Set(ids).size !== ids.length) {
  throw new Error("문제 데이터에 중복된 ID가 있습니다.");
}

const questionById = new Map(
  parsedQuestionSet.questions.map((question) => [question.id, question]),
);

export const questionSetVersion = parsedQuestionSet.version;

export function getPublicQuestions(): PublicQuestion[] {
  return parsedQuestionSet.questions.map((question) => ({
    id: question.id,
    round: question.round,
    subject: question.subject,
    subjectName: question.subjectName,
    ordinal: question.ordinal,
    stem: question.stem,
    ...(question.context ? { context: question.context } : {}),
    choices: [...question.choices],
    ...(question.asset ? { asset: { ...question.asset } } : {}),
  }));
}

export function getQuestionIds(): string[] {
  return [...ids];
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
    };
  });

  return {
    results,
    correctCount: results.filter((result) => result.isCorrect).length,
    total: results.length,
  };
}
