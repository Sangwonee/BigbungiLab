"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle, LockKeyhole, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";

type AuthFormProps = {
  mode: "login" | "signup";
};

type AuthResponse = {
  user?: {
    id: string;
    username: string;
  };
  error?: string;
  message?: string;
};

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isLogin = mode === "login";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    setSubmitting(true);
    setErrorMessage(null);

    if (!isLogin && password !== passwordConfirm) {
      setErrorMessage("비밀번호 확인이 일치하지 않습니다.");
      setSubmitting(false);
      return;
    }

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          password,
          ...(!isLogin ? { passwordConfirm } : {}),
        }),
      });
      const payload = (await response.json().catch(() => null)) as AuthResponse | null;

      if (!response.ok || !payload?.user) {
        throw new Error(
          payload?.error ??
            payload?.message ??
            (isLogin
              ? "아이디 또는 비밀번호를 확인해 주세요."
              : "회원가입 정보를 확인해 주세요."),
        );
      }

      router.replace("/");
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "잠시 후 다시 시도해 주세요.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <div className="space-y-2">
        <label htmlFor={`${mode}-username`} className="text-sm font-bold text-slate-800">
          아이디
        </label>
        <div className="relative">
          <UserRound
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id={`${mode}-username`}
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            autoFocus
            minLength={2}
            maxLength={20}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="사용할 아이디"
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-base text-slate-950 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-3 focus:ring-primary/15"
          />
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor={`${mode}-password`} className="text-sm font-bold text-slate-800">
          비밀번호
        </label>
        <div className="relative">
          <LockKeyhole
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id={`${mode}-password`}
            name="password"
            type="password"
            autoComplete={isLogin ? "current-password" : "new-password"}
            required
            minLength={6}
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="비밀번호 입력"
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-base text-slate-950 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-3 focus:ring-primary/15"
          />
        </div>
      </div>

      {!isLogin && (
        <div className="space-y-2">
          <label
            htmlFor={`${mode}-password-confirm`}
            className="text-sm font-bold text-slate-800"
          >
            비밀번호 확인
          </label>
          <div className="relative">
            <LockKeyhole
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id={`${mode}-password-confirm`}
              name="passwordConfirm"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              maxLength={128}
              value={passwordConfirm}
              onChange={(event) => setPasswordConfirm(event.target.value)}
              placeholder="비밀번호 다시 입력"
              className="h-12 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-base text-slate-950 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-3 focus:ring-primary/15"
            />
          </div>
        </div>
      )}

      <div className="min-h-5" aria-live="polite">
        {errorMessage && (
          <p className="text-sm font-semibold text-rose-700" role="alert">
            {errorMessage}
          </p>
        )}
      </div>

      <Button
        type="submit"
        disabled={submitting}
        className="h-12 w-full rounded-xl text-base font-bold shadow-lg shadow-primary/15"
      >
        {submitting ? (
          <LoaderCircle className="animate-spin" aria-hidden="true" />
        ) : (
          <ArrowRight aria-hidden="true" />
        )}
        {isLogin ? "로그인" : "회원가입"}
      </Button>

      <p className="text-center text-sm text-slate-600">
        {isLogin ? "처음 사용하시나요?" : "이미 계정이 있나요?"}{" "}
        <Link
          href={isLogin ? "/signup" : "/login"}
          className="font-bold text-primary underline-offset-4 hover:underline"
        >
          {isLogin ? "회원가입" : "로그인"}
        </Link>
      </p>
    </form>
  );
}
