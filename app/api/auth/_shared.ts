import { ZodError, z } from "zod";

export const credentialsSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "아이디는 2자 이상 입력해 주세요.")
    .max(20, "아이디는 20자 이하로 입력해 주세요.")
    .regex(
      /^[\p{L}\p{N}._-]+$/u,
      "아이디에는 글자, 숫자, 마침표, 밑줄, 하이픈만 사용할 수 있습니다.",
    ),
  password: z
    .string()
    .min(6, "비밀번호는 6자 이상 입력해 주세요.")
    .max(128, "비밀번호는 128자 이하로 입력해 주세요."),
});

export const signupCredentialsSchema = credentialsSchema
  .extend({
    passwordConfirm: z.string(),
  })
  .refine((input) => input.password === input.passwordConfirm, {
    message: "비밀번호 확인이 일치하지 않습니다.",
    path: ["passwordConfirm"],
  });

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("Origin");

  if (!origin) {
    return;
  }

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    const forwardedHost = request.headers
      .get("X-Forwarded-Host")
      ?.split(",")[0]
      ?.trim();
    const requestHost =
      forwardedHost || request.headers.get("Host") || requestUrl.host;
    const forwardedProtocol = request.headers
      .get("X-Forwarded-Proto")
      ?.split(",")[0]
      ?.trim();
    const requestProtocol =
      forwardedProtocol || requestUrl.protocol.replace(/:$/, "");

    if (
      originUrl.host === requestHost &&
      originUrl.protocol === `${requestProtocol}:`
    ) {
      return;
    }
  } catch {
    // Fall through to the same generic rejection used for a different origin.
  }

  throw new AuthRequestError("허용되지 않은 요청입니다.", 403);
}

export class AuthRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AuthRequestError";
  }
}

export function authErrorResponse(error: unknown) {
  if (error instanceof ZodError) {
    return Response.json(
      {
        error: error.issues[0]?.message ?? "입력 내용을 확인해 주세요.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (error instanceof AuthRequestError) {
    return Response.json(
      { error: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (error instanceof SyntaxError) {
    return Response.json(
      { error: "요청 내용을 확인해 주세요." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  console.error(error);
  return Response.json(
    { error: "로그인 정보를 처리하지 못했습니다." },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
