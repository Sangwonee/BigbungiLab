"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { History, LoaderCircle, LogOut, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";

type AccountNavProps = {
  username: string;
};

export function AccountNav({ username }: AccountNavProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function logout() {
    if (loggingOut) return;

    setLoggingOut(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
          message?: string;
        } | null;
        throw new Error(
          payload?.error ?? payload?.message ?? "로그아웃하지 못했습니다.",
        );
      }

      router.replace("/login");
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "로그아웃하지 못했습니다.",
      );
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <nav className="flex items-center gap-1 sm:gap-2" aria-label="계정 메뉴">
        <span
          className="hidden max-w-32 items-center gap-1.5 truncate px-1 text-sm font-bold text-slate-700 sm:inline-flex"
          title={`${username} 계정`}
        >
          <UserRound className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{username}</span>
        </span>
        <Button asChild variant="ghost" className="h-9 rounded-xl px-2.5">
          <Link href="/history">
            <History aria-hidden="true" />
            <span className="hidden sm:inline">응시 기록</span>
            <span className="sm:hidden">기록</span>
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={loggingOut}
          onClick={() => void logout()}
          className="h-9 rounded-xl px-2.5 text-slate-600"
        >
          {loggingOut ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <LogOut aria-hidden="true" />
          )}
          <span className="hidden md:inline">로그아웃</span>
          <span className="sr-only md:hidden">로그아웃</span>
        </Button>
      </nav>
      {errorMessage && (
        <p className="text-xs font-semibold text-rose-700" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
