import { verifyPassword } from "@/lib/auth/password";
import { startUserSession } from "@/lib/auth/session";
import { findUserByUsername } from "@/lib/db";

import {
  assertSameOrigin,
  AuthRequestError,
  authErrorResponse,
  credentialsSchema,
} from "../_shared";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = credentialsSchema.parse(await request.json());
    const user = findUserByUsername(input.username);

    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new AuthRequestError("아이디 또는 비밀번호가 올바르지 않습니다.", 401);
    }

    await startUserSession(user.id);

    return Response.json(
      { user: { id: user.id, username: user.username } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
