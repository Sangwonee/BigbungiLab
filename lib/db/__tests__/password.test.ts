import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "../../auth/password";

describe("password hashing", () => {
  it("uses a random salt and verifies only the matching password", async () => {
    const first = await hashPassword("올바른 비밀번호 123!");
    const second = await hashPassword("올바른 비밀번호 123!");

    expect(first).not.toBe(second);
    expect(first).not.toContain("올바른 비밀번호");
    await expect(verifyPassword("올바른 비밀번호 123!", first)).resolves.toBe(
      true,
    );
    await expect(verifyPassword("틀린 비밀번호", first)).resolves.toBe(false);
  });

  it.each([
    "",
    "plain-text",
    "scrypt$1$16384$8$1$bad salt$bad hash",
    "scrypt$1$999999999$8$1$c2FsdA$aGFzaA",
    "scrypt$1$16384$8$1$c2FsdA$aGFzaA",
  ])("rejects a malformed stored hash without throwing: %s", async (stored) => {
    await expect(verifyPassword("password", stored)).resolves.toBe(false);
  });
});
