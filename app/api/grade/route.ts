import { NextResponse } from "next/server";
import { z } from "zod";

import { gradeAnswers } from "@/lib/questions";
import {
  AuthenticationRequiredError,
  requireApiUser,
} from "@/lib/auth/session";

export const runtime = "nodejs";

const requestSchema = z.object({
  responses: z
    .array(
      z.object({
        questionId: z.string().min(1),
        selectedChoice: z.number().int().min(1).max(4),
      }),
    )
    .min(1)
    .max(400),
});

export async function POST(request: Request) {
  try {
    await requireApiUser();
    const payload = requestSchema.safeParse(await request.json());

    if (!payload.success) {
      return NextResponse.json(
        { message: "답안 형식이 올바르지 않습니다." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(gradeAnswers(payload.data.responses), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      return NextResponse.json(
        { message: error.message },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const message =
      error instanceof Error ? error.message : "채점 중 오류가 발생했습니다.";

    return NextResponse.json(
      { message },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}
