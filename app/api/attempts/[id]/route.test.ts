import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => {
  class AttemptNotFoundError extends Error {}
  class AttemptConflictError extends Error {}
  class AttemptValidationError extends Error {}

  return {
    AttemptNotFoundError,
    AttemptConflictError,
    AttemptValidationError,
    discardAttempt: vi.fn(),
    getAttempt: vi.fn(),
    saveAttemptProgress: vi.fn(),
  };
});

vi.mock("@/lib/questions", () => ({ gradeAnswers: vi.fn() }));

vi.mock("@/lib/auth/session", () => {
  class AuthenticationRequiredError extends Error {
    constructor() {
      super("로그인이 필요합니다.");
    }
  }

  return {
    AuthenticationRequiredError,
    requireApiUser: vi.fn(),
  };
});

import {
  AttemptConflictError,
  AttemptNotFoundError,
  discardAttempt,
} from "@/lib/db";
import {
  AuthenticationRequiredError,
  requireApiUser,
} from "@/lib/auth/session";

import { DELETE } from "./route";

const mockedDiscardAttempt = vi.mocked(discardAttempt);
const mockedRequireApiUser = vi.mocked(requireApiUser);

function routeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("DELETE /api/attempts/[id]", () => {
  beforeEach(() => {
    mockedDiscardAttempt.mockReset();
    mockedRequireApiUser.mockReset();
    mockedRequireApiUser.mockResolvedValue({ id: "user-1", username: "tester" });
  });

  it("discards an in-progress attempt", async () => {
    const response = await DELETE(
      new Request("http://localhost/api/attempts/attempt-1", {
        method: "DELETE",
      }),
      routeContext("attempt-1"),
    );

    expect(mockedDiscardAttempt).toHaveBeenCalledOnce();
    expect(mockedDiscardAttempt).toHaveBeenCalledWith("user-1", "attempt-1");
    expect(response.status).toBe(204);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
  });

  it("returns 401 without a login session", async () => {
    mockedRequireApiUser.mockRejectedValueOnce(
      new AuthenticationRequiredError(),
    );

    const response = await DELETE(
      new Request("http://localhost/api/attempts/attempt-1", {
        method: "DELETE",
      }),
      routeContext("attempt-1"),
    );

    expect(response.status).toBe(401);
    expect(mockedDiscardAttempt).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({ error: "로그인이 필요합니다." });
  });

  it("returns 404 for a missing attempt", async () => {
    mockedDiscardAttempt.mockImplementationOnce(() => {
      throw new AttemptNotFoundError("missing");
    });

    const response = await DELETE(
      new Request("http://localhost/api/attempts/missing", {
        method: "DELETE",
      }),
      routeContext("missing"),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "학습 기록을 찾을 수 없습니다.",
    });
  });

  it("returns 409 instead of deleting a submitted attempt", async () => {
    mockedDiscardAttempt.mockImplementationOnce(() => {
      throw new AttemptConflictError(
        "제출 완료된 학습 기록은 삭제할 수 없습니다.",
      );
    });

    const response = await DELETE(
      new Request("http://localhost/api/attempts/completed", {
        method: "DELETE",
      }),
      routeContext("completed"),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "제출 완료된 학습 기록은 삭제할 수 없습니다.",
    });
  });
});
