import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronLeft, Clock3, FileCheck2 } from "lucide-react";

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
import { getMockCollections } from "@/lib/questions";

export const metadata: Metadata = {
  title: "실전 모의고사 | 빅분기 학습실",
};

export default async function MockPage() {
  const user = await requirePageUser();
  const collections = getMockCollections();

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
                실전 모의고사
              </p>
              <p className="hidden text-xs text-muted-foreground sm:block">
                회차를 골라 80문항 응시
              </p>
            </div>
          </div>
          <AccountNav username={user.username} />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <section className="max-w-3xl">
          <Badge className="mb-4 bg-indigo-100 text-indigo-800 hover:bg-indigo-100">
            <Clock3 aria-hidden="true" /> 제2회부터 제12회까지
          </Badge>
          <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.035em] text-slate-950 sm:text-5xl">
            응시할 기출 회차를
            <br />
            선택하세요
          </h1>
          <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">
            시험 중에는 정답과 해설을 숨기고, 80문항을 모두 푼 뒤 제출하면 한 번에 채점합니다.
          </p>
        </section>

        <section className="mt-10" aria-labelledby="mock-rounds-title">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-white text-primary shadow-sm ring-1 ring-slate-900/8">
              <FileCheck2 className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="mock-rounds-title" className="text-xl font-extrabold text-slate-950">
                기출복원 회차
              </h2>
              <p className="text-sm text-muted-foreground">
                총 {collections.length}개 회차 · 회차별 80문항
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {collections.map((collection) => (
              <Card
                key={collection.id}
                className="group gap-4 rounded-2xl border-0 bg-white/90 py-5 shadow-lg shadow-slate-900/5 ring-1 ring-slate-900/8 transition-transform hover:-translate-y-0.5"
              >
                <CardHeader className="gap-2 px-5">
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle className="text-lg font-extrabold text-slate-950">
                      {collection.title}
                    </CardTitle>
                    <Badge variant="secondary" className="shrink-0 bg-indigo-50 text-indigo-700">
                      80문항
                    </Badge>
                  </div>
                  <CardDescription className="leading-6">
                    마지막 문제까지 푼 뒤 제출하고 결과를 확인합니다.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-3 px-5">
                  <span className="text-xs font-semibold text-muted-foreground">
                    일괄 채점 · 문항별 해설
                  </span>
                  <Button asChild size="sm" className="rounded-xl">
                    <Link href={`/mock/${collection.id}`}>
                      응시하기 <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
