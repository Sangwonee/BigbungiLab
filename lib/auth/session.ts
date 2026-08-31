import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  createSession,
  deleteExpiredSessions,
  findUserBySessionTokenHash,
  hasUsers,
  revokeSession,
} from "@/lib/db";

const SESSION_COOKIE_NAME = "bigdata-study-session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 14;
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,64}$/;

export type AuthenticatedUser = {
  id: string;
  username: string;
};

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("로그인이 필요합니다.");
    this.name = "AuthenticationRequiredError";
  }
}

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function sessionCookieOptions(expires?: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.AUTH_COOKIE_SECURE === "true",
    path: "/",
    ...(expires
      ? { expires, maxAge: SESSION_DURATION_SECONDS }
      : { expires: new Date(0), maxAge: 0 }),
  };
}

export async function startUserSession(userId: string) {
  deleteExpiredSessions();

  const cookieStore = await cookies();
  const previousToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (previousToken && SESSION_TOKEN_PATTERN.test(previousToken)) {
    revokeSession(hashSessionToken(previousToken));
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000);

  createSession({
    tokenHash: hashSessionToken(token),
    userId,
    expiresAt,
  });

  cookieStore.set(SESSION_COOKIE_NAME, token, sessionCookieOptions(expiresAt));
}

export async function endUserSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token && SESSION_TOKEN_PATTERN.test(token)) {
    revokeSession(hashSessionToken(token));
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", sessionCookieOptions());
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  if (!token || !SESSION_TOKEN_PATTERN.test(token)) {
    return null;
  }

  const user = findUserBySessionTokenHash(hashSessionToken(token));
  return user ? { id: user.id, username: user.username } : null;
}

export async function requireApiUser() {
  const user = await getCurrentUser();

  if (!user) {
    throw new AuthenticationRequiredError();
  }

  return user;
}

export async function requirePageUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect(hasUsers() ? "/login" : "/signup");
  }

  return user;
}

export async function redirectAuthenticatedUser() {
  if (await getCurrentUser()) {
    redirect("/");
  }
}
