import { z } from "zod";

import { errorResponse, noStoreJson } from "./_shared";
import {
  AttemptValidationError,
  createOrResumeAttempt,
  listAttempts,
} from "@/lib/db";
import { requireApiUser } from "@/lib/auth/session";
import { getQuestionIds } from "@/lib/questions";

export const runtime = "nodejs";

const questionIdsSchema = z
  .array(z.string().trim().min(1).max(120))
  .min(1)
  .max(400)
  .superRefine((questionIds, context) => {
    const seen = new Set<string>();
    questionIds.forEach((questionId, index) => {
      if (seen.has(questionId)) {
        context.addIssue({
          code: "custom",
          message: "같은 문제 ID를 두 번 넣을 수 없습니다.",
          path: [index],
        });
      }
      seen.add(questionId);
    });
  });

const createAttemptSchema = z.object({
  mode: z.enum(["practice", "mock"]),
  questionIds: questionIdsSchema,
  resumeExisting: z.boolean().optional().default(true),
});

const listAttemptsSchema = z.object({
  mode: z.enum(["practice", "mock"]).optional(),
  status: z.enum(["in_progress", "submitted"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

function assertKnownQuestions(questionIds: string[]) {
  const knownIds = new Set(getQuestionIds());
  const unknownIds = questionIds.filter((questionId) => !knownIds.has(questionId));

  if (unknownIds.length > 0) {
    throw new AttemptValidationError(
      `등록되지 않은 문제 ID가 있습니다: ${unknownIds.join(", ") || "확인 필요"}`,
    );
  }
}

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(request.url);
    const filters = listAttemptsSchema.parse({
      mode: searchParams.get("mode") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    return noStoreJson({ attempts: listAttempts(user.id, filters) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const input = createAttemptSchema.parse(await request.json());
    assertKnownQuestions(input.questionIds);
    const result = createOrResumeAttempt(user.id, input);

    return noStoreJson(result, { status: result.resumed ? 200 : 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
