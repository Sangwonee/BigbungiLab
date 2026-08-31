import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GraduationCap, ShieldCheck } from "lucide-react";

import { AuthForm } from "@/components/auth-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { redirectAuthenticatedUser } from "@/lib/auth/session";
import { hasUsers } from "@/lib/db";

export const metadata: Metadata = {
  title: "로그인 | 빅분기 학습실",
};

export default async function LoginPage() {
  await redirectAuthenticatedUser();

  if (!hasUsers()) {
    redirect("/signup");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top_left,oklch(0.94_0.04_265),transparent_38%),linear-gradient(to_bottom,oklch(0.985_0.006_266),oklch(0.965_0.012_266))] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <GraduationCap className="size-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-lg font-extrabold tracking-[-0.02em] text-slate-950">
              빅분기 학습실
            </p>
            <p className="text-xs text-slate-500">내 응시 기록을 이어서 관리하세요</p>
          </div>
        </div>

        <Card className="gap-6 rounded-3xl border-0 bg-white/95 py-7 shadow-2xl shadow-slate-900/8 ring-1 ring-slate-900/8 sm:py-8">
          <CardHeader className="gap-2 px-6 sm:px-8">
            <CardTitle className="text-2xl font-extrabold tracking-[-0.025em] text-slate-950">
              로그인
            </CardTitle>
            <CardDescription className="leading-6 text-slate-600">
              아이디와 비밀번호를 입력하고 공부를 시작하세요.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-6 sm:px-8">
            <AuthForm mode="login" />
          </CardContent>
        </Card>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          응시 기록은 로그인한 계정에만 저장됩니다.
        </p>
      </div>
    </main>
  );
}
