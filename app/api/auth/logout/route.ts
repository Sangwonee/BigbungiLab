import { endUserSession } from "@/lib/auth/session";

import { assertSameOrigin, authErrorResponse } from "../_shared";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await endUserSession();

    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
