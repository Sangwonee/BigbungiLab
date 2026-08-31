import { hashPassword } from "@/lib/auth/password";
import { startUserSession } from "@/lib/auth/session";
import { createUser, UserConflictError } from "@/lib/db";

import {
  assertSameOrigin,
  AuthRequestError,
  authErrorResponse,
  signupCredentialsSchema,
} from "../_shared";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = signupCredentialsSchema.parse(await request.json());
    const passwordHash = await hashPassword(input.password);

    let user: ReturnType<typeof createUser>;
    try {
      user = createUser({ username: input.username, passwordHash });
    } catch (error) {
      if (error instanceof UserConflictError) {
        throw new AuthRequestError("이미 사용 중인 아이디입니다.", 409);
      }
      throw error;
    }

    await startUserSession(user.id);

    return Response.json(
      { user: { id: user.id, username: user.username } },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
