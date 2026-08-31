import { ZodError, z } from "zod";

import {
  AttemptConflictError,
  AttemptNotFoundError,
  AttemptValidationError,
} from "@/lib/db";
import { AuthenticationRequiredError } from "@/lib/auth/session";

export const answerInputSchema = z.object({
  questionId: z.string().trim().min(1).max(120),
  selectedChoice: z.number().int().min(1).max(4),
});

export function uniqueQuestionIds<T extends { questionId: string }>(
  values: T[],
  context: z.RefinementCtx,
) {
  const seen = new Set<string>();

  values.forEach((value, index) => {
    if (seen.has(value.questionId)) {
      context.addIssue({
        code: "custom",
        message: "같은 문제의 답은 한 번만 전송할 수 있습니다.",
        path: [index, "questionId"],
      });
    }
    seen.add(value.questionId);
  });
}

export const answersSchema = z
  .array(answerInputSchema)
  .max(400)
  .superRefine(uniqueQuestionIds);

export function errorResponse(error: unknown) {
  if (error instanceof AuthenticationRequiredError) {
    return Response.json(
      { error: error.message },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (error instanceof ZodError) {
    return Response.json(
      {
        error: "요청 값이 올바르지 않습니다.",
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  if (error instanceof AttemptNotFoundError) {
    return Response.json({ error: "학습 기록을 찾을 수 없습니다." }, { status: 404 });
  }

  if (error instanceof AttemptValidationError) {
    return Response.json({ error: error.message }, { status: 400 });
  }

  if (error instanceof AttemptConflictError) {
    return Response.json({ error: error.message }, { status: 409 });
  }

  if (error instanceof SyntaxError) {
    return Response.json(
      { error: "JSON 요청 본문을 확인해 주세요." },
      { status: 400 },
    );
  }

  console.error(error);
  return Response.json(
    { error: "학습 기록을 처리하는 중 오류가 발생했습니다." },
    { status: 500 },
  );
}

export function noStoreJson(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store");

  return Response.json(data, { ...init, headers });
}

export async function readOptionalJson(request: Request) {
  const text = await request.text();
  return text.trim() ? JSON.parse(text) : {};
}
