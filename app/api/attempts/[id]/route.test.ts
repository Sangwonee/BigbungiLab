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

import {
  AttemptConflictError,
  AttemptNotFoundError,
  discardAttempt,
} from "@/lib/db";

import { DELETE } from "./route";

const mockedDiscardAttempt = vi.mocked(discardAttempt);

function routeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("DELETE /api/attempts/[id]", () => {
  beforeEach(() => {
    mockedDiscardAttempt.mockReset();
  });

  it("discards an in-progress attempt", async () => {
    const response = await DELETE(
      new Request("http://localhost/api/attempts/attempt-1", {
        method: "DELETE",
      }),
      routeContext("attempt-1"),
    );

    expect(mockedDiscardAttempt).toHaveBeenCalledOnce();
    expect(mockedDiscardAttempt).toHaveBeenCalledWith("attempt-1");
    expect(response.status).toBe(204);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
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
