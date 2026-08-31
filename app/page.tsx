import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  Database,
  GraduationCap,
  HardDrive,
  Layers3,
  Trophy,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getStudyStats } from "@/lib/db";
import { getQuestionBankSummary } from "@/lib/questions";

export const dynamic = "force-dynamic";

const modes = [
  {
    href: "/practice",
    icon: BookOpenCheck,
    eyebrow: "학습 모드",
    title: "한 문제씩 확실하게",
    description: "답을 고르면 바로 채점하고, 핵심 해설까지 이어서 확인합니다.",
    detail: "즉시 채점 · 문제별 해설",
    tone: "bg-emerald-50 text-emerald-700",
  },
  {
    href: "/mock",
    icon: Clock3,
    eyebrow: "실전 모드",
    title: "끝까지 풀고 한 번에 채점",
    description: "시험 중에는 정답을 숨기고, 제출한 뒤 점수와 오답을 확인합니다.",
    detail: "제12회 80문항 · 일괄 채점",
    tone: "bg-indigo-50 text-indigo-700",
  },
];

export default function Home() {
  const stats = getStudyStats();
  const questionBank = getQuestionBankSummary();

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,oklch(0.94_0.04_265),transparent_34%),linear-gradient(to_bottom,oklch(0.985_0.006_266),oklch(0.965_0.012_266))]">
      <header className="border-b border-white/75 bg-white/88 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/20">
              <GraduationCap className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-bold tracking-[-0.01em]">빅분기 학습실</p>
              <p className="text-xs text-muted-foreground">나만의 로컬 CBT</p>
            </div>
          </div>
          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
            <HardDrive aria-hidden="true" /> 로컬 전용
          </Badge>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <section className="max-w-3xl">
          <Badge variant="outline" className="mb-4 border-primary/20 bg-white/70 text-primary">
            기출·과목별 문제은행 전체 수록
          </Badge>
          <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.035em] text-slate-950 sm:text-5xl">
            오늘은 어떤 방식으로
            <br />
            공부할까요?
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            문제는 한 화면에 하나씩 보여주고, 학습 기록은 내 컴퓨터에만 안전하게 저장합니다.
          </p>
        </section>

        <section className="mt-8 grid gap-4 md:grid-cols-2" aria-label="풀이 모드 선택">
          {modes.map((mode) => {
            const Icon = mode.icon;
            return (
              <Card
                key={mode.href}
                className="group gap-5 rounded-3xl border-0 bg-white/90 py-6 shadow-xl shadow-slate-900/6 ring-1 ring-slate-900/8 transition-transform hover:-translate-y-1"
              >
                <CardHeader className="gap-4 px-6 sm:px-7">
                  <div className={`flex size-12 items-center justify-center rounded-2xl ${mode.tone}`}>
                    <Icon className="size-6" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold tracking-[0.12em] text-primary uppercase">
                      {mode.eyebrow}
                    </p>
                    <CardTitle className="mt-2 text-xl font-extrabold tracking-[-0.02em] text-slate-950 sm:text-2xl">
                      {mode.title}
                    </CardTitle>
                    <CardDescription className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">
                      {mode.description}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-4 px-6 sm:px-7">
                  <span className="text-xs font-semibold text-muted-foreground">{mode.detail}</span>
                  <Button asChild className="h-10 rounded-xl px-4 shadow-md shadow-primary/15">
                    <Link href={mode.href}>
                      시작하기 <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </section>

        <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="학습 현황">
          <div className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/65 px-4 py-4 shadow-sm backdrop-blur">
            <Layers3 className="size-5 text-primary" aria-hidden="true" />
            <div>
              <p className="text-lg font-extrabold text-slate-950">
                {questionBank.questions.toLocaleString("ko-KR")}문항
              </p>
              <p className="text-xs text-muted-foreground">전체 문제은행</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/65 px-4 py-4 shadow-sm backdrop-blur">
            <Database className="size-5 text-primary" aria-hidden="true" />
            <div>
              <p className="text-lg font-extrabold text-slate-950">SQLite</p>
              <p className="text-xs text-muted-foreground">진행·점수 자동 저장</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/65 px-4 py-4 shadow-sm backdrop-blur">
            <CheckCircle2 className="size-5 text-emerald-600" aria-hidden="true" />
            <div>
              <p className="text-lg font-extrabold text-slate-950">{stats.submittedAttempts}회</p>
              <p className="text-xs text-muted-foreground">완료한 학습 세션</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/65 px-4 py-4 shadow-sm backdrop-blur">
            <Trophy className="size-5 text-amber-600" aria-hidden="true" />
            <div>
              <p className="text-lg font-extrabold text-slate-950">{stats.accuracyRate}%</p>
              <p className="text-xs text-muted-foreground">누적 정답률</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
