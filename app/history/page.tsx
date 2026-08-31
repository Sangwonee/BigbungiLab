import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ClipboardList,
  Clock3,
  FileCheck2,
  History,
  Target,
} from "lucide-react";

import { AccountNav } from "@/components/account-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requirePageUser } from "@/lib/auth/session";
import { listAttempts } from "@/lib/db";
import { getReviewQuestions } from "@/lib/questions";

export const metadata: Metadata = {
  title: "모의고사 응시 기록 | 빅분기 학습실",
};

export const dynamic = "force-dynamic";

function formatElapsed(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60)
    .toString()
    .padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");

  return hours > 0
    ? `${hours.toString().padStart(2, "0")}:${minutes}:${remainder}`
    : `${minutes}:${remainder}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatConvertedScore(score: number, total: number) {
  if (total === 0) return "0";

  return new Intl.NumberFormat("ko-KR", {
    maximumFractionDigits: 2,
  }).format((score / total) * 100);
}

export default async function HistoryPage() {
  const user = await requirePageUser();
  const attempts = listAttempts(
    user.id,
    { mode: "mock", status: "submitted", limit: 200 },
  );

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,oklch(0.94_0.04_265),transparent_32%),linear-gradient(to_bottom,oklch(0.985_0.006_266),oklch(0.965_0.012_266))]">
      <header className="border-b border-white/75 bg-white/88 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button asChild variant="ghost" size="icon" aria-label="홈으로 돌아가기">
              <Link href="/">
                <ChevronLeft aria-hidden="true" />
              </Link>
            </Button>
            <div className="min-w-0">
              <p className="truncate font-extrabold tracking-[-0.01em] text-slate-950">
                모의고사 응시 기록
              </p>
              <p className="hidden text-xs text-muted-foreground sm:block">
                제출한 시험의 점수와 풀이 확인
              </p>
            </div>
          </div>
          <AccountNav username={user.username} />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <section className="max-w-3xl">
          <Badge className="mb-4 bg-indigo-100 text-indigo-800 hover:bg-indigo-100">
            <History aria-hidden="true" /> 총 {attempts.length}회 응시
          </Badge>
          <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.035em] text-slate-950 sm:text-5xl">
            풀었던 모의고사를
            <br />
            다시 확인하세요
          </h1>
          <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">
            최근 기록부터 점수와 소요시간을 비교하고, 틀린 문제의 해설을 복습할 수 있어요.
          </p>
        </section>

        {attempts.length === 0 ? (
          <Card className="mt-10 items-center gap-5 rounded-3xl border-0 bg-white/90 px-5 py-12 text-center shadow-xl shadow-slate-900/5 ring-1 ring-slate-900/8">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <ClipboardList className="size-7" aria-hidden="true" />
            </div>
            <div>
              <CardTitle className="text-xl font-extrabold text-slate-950">
                아직 제출한 모의고사가 없어요
              </CardTitle>
              <CardDescription className="mt-2 leading-6 text-slate-600">
                한 회차를 끝까지 풀고 제출하면 여기에 결과가 쌓입니다.
              </CardDescription>
            </div>
            <Button asChild className="h-10 rounded-xl px-4">
              <Link href="/mock">
                모의고사 풀기 <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </Card>
        ) : (
          <section className="mt-10 grid gap-4 md:grid-cols-2" aria-label="제출한 모의고사 목록">
            {attempts.map((attempt) => {
              const firstQuestion = getReviewQuestions(attempt.questionIds.slice(0, 1))[0];
              const score = attempt.score ?? 0;
              const submittedAt = attempt.submittedAt ?? attempt.updatedAt;

              return (
                <Card
                  key={attempt.id}
                  className="gap-5 rounded-3xl border-0 bg-white/92 py-6 shadow-lg shadow-slate-900/5 ring-1 ring-slate-900/8"
                >
                  <CardHeader className="gap-3 px-6">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-extrabold tracking-[0.1em] text-indigo-600 uppercase">
                          실전 모의고사
                        </p>
                        <CardTitle className="mt-1.5 text-xl font-extrabold text-slate-950">
                          {firstQuestion?.collectionTitle ?? "기출복원 모의고사"}
                        </CardTitle>
                      </div>
                      <Badge className="shrink-0 border-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                        <FileCheck2 aria-hidden="true" /> 제출 완료
                      </Badge>
                    </div>
                    <CardDescription className="flex items-center gap-1.5 text-sm text-slate-500">
                      <CalendarDays className="size-4" aria-hidden="true" />
                      {formatDate(submittedAt)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="px-6">
                    <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3">
                      <div>
                        <dt className="text-xs text-slate-500">정답</dt>
                        <dd className="mt-1 font-extrabold text-slate-950">
                          {score}/{attempt.totalQuestions}
                        </dd>
                      </div>
                      <div>
                        <dt className="flex items-center gap-1 text-xs text-slate-500">
                          <Target className="size-3" aria-hidden="true" /> 환산
                        </dt>
                        <dd className="mt-1 font-extrabold text-slate-950">
                          {formatConvertedScore(score, attempt.totalQuestions)}점
                        </dd>
                      </div>
                      <div>
                        <dt className="flex items-center gap-1 text-xs text-slate-500">
                          <Clock3 className="size-3" aria-hidden="true" /> 시간
                        </dt>
                        <dd className="mt-1 font-extrabold text-slate-950">
                          {formatElapsed(attempt.elapsedSeconds)}
                        </dd>
                      </div>
                    </dl>
                    <Button asChild className="mt-4 h-10 w-full rounded-xl">
                      <Link href={`/history/${attempt.id}`}>
                        결과 보기 <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
