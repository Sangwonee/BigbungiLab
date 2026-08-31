import { z } from "zod";

import {
  answersSchema,
  errorResponse,
  noStoreJson,
} from "../_shared";
import {
  AttemptValidationError,
  discardAttempt,
  getAttempt,
  saveAttemptProgress,
} from "@/lib/db";
import { gradeAnswers } from "@/lib/questions";
import { requireApiUser } from "@/lib/auth/session";

export const runtime = "nodejs";

const updateAttemptSchema = z
  .object({
    currentQuestionIndex: z.number().int().min(0).optional(),
    elapsedSeconds: z.number().int().min(0).optional(),
    answers: answersSchema.optional(),
  })
  .refine(
    (input) =>
      input.currentQuestionIndex !== undefined ||
      input.elapsedSeconds !== undefined ||
      input.answers !== undefined,
    { message: "저장할 진행 상태가 없습니다." },
  );

type AttemptRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: AttemptRouteContext) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    return noStoreJson({ attempt: getAttempt(user.id, id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: AttemptRouteContext) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const input = updateAttemptSchema.parse(await request.json());
    const current = getAttempt(user.id, id);
    let answers = input.answers;
    let grading: ReturnType<typeof gradeAnswers> | undefined;

    if (current.mode === "practice" && answers && answers.length > 0) {
      const unknownIds = answers
        .map((answer) => answer.questionId)
        .filter((questionId) => !current.questionIds.includes(questionId));

      if (unknownIds.length > 0) {
        throw new AttemptValidationError(
          `현재 학습에 포함되지 않은 문제 ID가 있습니다: ${unknownIds.join(", ")}`,
        );
      }

      grading = gradeAnswers(answers);
      const returnedIds = new Set(
        grading.results.map((result) => result.questionId),
      );
      const ungradedIds = answers
        .map((answer) => answer.questionId)
        .filter((questionId) => !returnedIds.has(questionId));

      if (grading.total !== answers.length || ungradedIds.length > 0) {
        throw new AttemptValidationError(
          `채점하지 못한 문제 ID가 있습니다: ${ungradedIds.join(", ") || "확인 필요"}`,
        );
      }

      answers = grading.results;
    }

    const attempt = saveAttemptProgress(user.id, id, {
      currentQuestionIndex: input.currentQuestionIndex,
      elapsedSeconds: input.elapsedSeconds,
      answers,
    });

    return noStoreJson({ attempt, grading });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: AttemptRouteContext) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    discardAttempt(user.id, id);

    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
