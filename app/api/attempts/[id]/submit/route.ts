import { z } from "zod";

import {
  answersSchema,
  errorResponse,
  noStoreJson,
  readOptionalJson,
} from "../../_shared";
import {
  AttemptConflictError,
  AttemptValidationError,
  finalizeAttempt,
  getAttempt,
} from "@/lib/db";
import { gradeAnswers } from "@/lib/questions";

export const runtime = "nodejs";

const submitAttemptSchema = z.object({
  answers: answersSchema.optional(),
  elapsedSeconds: z.number().int().min(0).optional(),
});

type SubmitRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: SubmitRouteContext) {
  try {
    const { id } = await context.params;
    const input = submitAttemptSchema.parse(await readOptionalJson(request));
    const current = getAttempt(id);

    if (current.status === "submitted") {
      throw new AttemptConflictError("This attempt has already been submitted.");
    }

    const selectedByQuestion = new Map(
      current.answers.map((answer) => [
        answer.questionId,
        {
          questionId: answer.questionId,
          selectedChoice: answer.selectedChoice,
        },
      ]),
    );

    for (const answer of input.answers ?? []) {
      if (!current.questionIds.includes(answer.questionId)) {
        throw new AttemptValidationError(
          `Question ${answer.questionId} does not belong to attempt ${id}.`,
        );
      }
      selectedByQuestion.set(answer.questionId, answer);
    }

    const missingQuestionIds = current.questionIds.filter(
      (questionId) => !selectedByQuestion.has(questionId),
    );

    if (missingQuestionIds.length > 0) {
      throw new AttemptValidationError(
        `답하지 않은 문제가 있습니다: ${missingQuestionIds.join(", ")}`,
      );
    }

    const responses = current.questionIds.map((questionId) =>
      selectedByQuestion.get(questionId)!,
    );
    let grading: ReturnType<typeof gradeAnswers>;

    try {
      grading = gradeAnswers(responses);
    } catch {
      throw new AttemptValidationError(
        "저장된 문제와 현재 문제 데이터가 일치하지 않아 제출할 수 없습니다.",
      );
    }
    const returnedIds = new Set(
      grading.results.map((result) => result.questionId),
    );

    if (
      grading.total !== current.totalQuestions ||
      current.questionIds.some((questionId) => !returnedIds.has(questionId))
    ) {
      throw new AttemptValidationError(
        "저장된 문제와 현재 문제 데이터가 일치하지 않아 제출할 수 없습니다.",
      );
    }

    const attempt = finalizeAttempt(id, {
      results: grading.results,
      elapsedSeconds: input.elapsedSeconds,
    });

    return noStoreJson({ attempt, grading });
  } catch (error) {
    return errorResponse(error);
  }
}
