import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/password", () => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  startUserSession: vi.fn(),
  endUserSession: vi.fn(),
}));

vi.mock("@/lib/db", () => {
  class UserConflictError extends Error {}

  return {
    UserConflictError,
    createUser: vi.fn(),
    findUserByUsername: vi.fn(),
  };
});

import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { endUserSession, startUserSession } from "@/lib/auth/session";
import {
  createUser,
  findUserByUsername,
  UserConflictError,
} from "@/lib/db";

import { POST as login } from "./login/route";
import { POST as logout } from "./logout/route";
import { POST as signup } from "./signup/route";

const mockedHashPassword = vi.mocked(hashPassword);
const mockedVerifyPassword = vi.mocked(verifyPassword);
const mockedStartUserSession = vi.mocked(startUserSession);
const mockedEndUserSession = vi.mocked(endUserSession);
const mockedCreateUser = vi.mocked(createUser);
const mockedFindUser = vi.mocked(findUserByUsername);

function jsonRequest(path: string, body?: unknown, origin = "http://localhost") {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      Origin: origin,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("authentication routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedHashPassword.mockResolvedValue("stored-password-hash");
    mockedVerifyPassword.mockResolvedValue(true);
    mockedCreateUser.mockReturnValue({
      id: "user-1",
      username: "study_user",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    mockedFindUser.mockReturnValue({
      id: "user-1",
      username: "study_user",
      usernameKey: "study_user",
      passwordHash: "stored-password-hash",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  it("creates an account and starts a session", async () => {
    const response = await signup(
      jsonRequest("/api/auth/signup", {
        username: "study_user",
        password: "secret12",
        passwordConfirm: "secret12",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedHashPassword).toHaveBeenCalledWith("secret12");
    expect(mockedCreateUser).toHaveBeenCalledWith({
      username: "study_user",
      passwordHash: "stored-password-hash",
    });
    expect(mockedStartUserSession).toHaveBeenCalledWith("user-1");
    expect(await response.json()).toEqual({
      user: { id: "user-1", username: "study_user" },
    });
  });

  it("returns a friendly conflict for an existing username", async () => {
    mockedCreateUser.mockImplementationOnce(() => {
      throw new UserConflictError("study_user");
    });

    const response = await signup(
      jsonRequest("/api/auth/signup", {
        username: "study_user",
        password: "secret12",
        passwordConfirm: "secret12",
      }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "이미 사용 중인 아이디입니다.",
    });
    expect(mockedStartUserSession).not.toHaveBeenCalled();
  });

  it("rejects a mismatched signup password confirmation", async () => {
    const response = await signup(
      jsonRequest("/api/auth/signup", {
        username: "study_user",
        password: "secret12",
        passwordConfirm: "different12",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "비밀번호 확인이 일치하지 않습니다.",
    });
    expect(mockedHashPassword).not.toHaveBeenCalled();
    expect(mockedCreateUser).not.toHaveBeenCalled();
  });

  it("logs in without exposing whether the username or password was wrong", async () => {
    mockedVerifyPassword.mockResolvedValueOnce(false);

    const response = await login(
      jsonRequest("/api/auth/login", {
        username: "study_user",
        password: "wrong-password",
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "아이디 또는 비밀번호가 올바르지 않습니다.",
    });
    expect(mockedStartUserSession).not.toHaveBeenCalled();
  });

  it("accepts the browser origin from the actual Host header", async () => {
    const response = await login(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Host: "127.0.0.1:3000",
          Origin: "http://127.0.0.1:3000",
        },
        body: JSON.stringify({
          username: "study_user",
          password: "secret12",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mockedStartUserSession).toHaveBeenCalledWith("user-1");
  });

  it("uses the forwarded protocol and rejects a scheme mismatch", async () => {
    const proxiedResponse = await login(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Host: "study.local",
          Origin: "https://study.local",
          "X-Forwarded-Proto": "https",
        },
        body: JSON.stringify({
          username: "study_user",
          password: "secret12",
        }),
      }),
    );

    expect(proxiedResponse.status).toBe(200);

    const mismatchedResponse = await login(
      new Request("http://study.local/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://study.local",
        },
        body: JSON.stringify({
          username: "study_user",
          password: "secret12",
        }),
      }),
    );

    expect(mismatchedResponse.status).toBe(403);
  });

  it("logs out idempotently", async () => {
    const response = await logout(jsonRequest("/api/auth/logout"));

    expect(response.status).toBe(204);
    expect(mockedEndUserSession).toHaveBeenCalledOnce();
  });

  it("rejects a cross-origin authentication request", async () => {
    const response = await login(
      jsonRequest(
        "/api/auth/login",
        { username: "study_user", password: "secret12" },
        "https://example.com",
      ),
    );

    expect(response.status).toBe(403);
    expect(mockedFindUser).not.toHaveBeenCalled();
  });
});
