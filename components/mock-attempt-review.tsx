"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock3,
  FileCheck2,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ReviewQuestion } from "@/lib/question-types";

export type MockReviewAttempt = {
  id: string;
  score: number;
  totalQuestions: number;
  elapsedSeconds: number;
  submittedAt: string;
  answers: Array<{
    questionId: string;
    selectedChoice: number;
    correctChoice: number;
    isCorrect: boolean;
    explanation: string;
  }>;
};

type MockAttemptReviewProps = {
  attempt: MockReviewAttempt;
  questions: ReviewQuestion[];
};

const choiceLabels = ["①", "②", "③", "④"];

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

function formatSubmittedAt(value: string) {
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

export function MockAttemptReview({
  attempt,
  questions,
}: MockAttemptReviewProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const answerByQuestionId = useMemo(
    () =>
      new Map(
        attempt.answers.map((answer) => [answer.questionId, answer] as const),
      ),
    [attempt.answers],
  );
  const currentQuestion = questions[currentIndex];
  const currentAnswer = answerByQuestionId.get(currentQuestion.id);
  const selectedChoice = currentAnswer?.selectedChoice;
  const isCorrect = currentAnswer?.isCorrect === true;
  const collectionId = questions[0].collectionId;
  const collectionTitle = questions[0].collectionTitle;
  const wrongCount = attempt.totalQuestions - attempt.score;

  function navigateTo(index: number) {
    setCurrentIndex(Math.min(Math.max(index, 0), questions.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,oklch(0.94_0.04_265),transparent_32%),linear-gradient(to_bottom,oklch(0.985_0.006_266),oklch(0.965_0.012_266))]">
      <header className="sticky top-0 z-30 border-b border-white/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button asChild variant="ghost" size="icon" aria-label="응시 기록으로 돌아가기">
              <Link href="/history">
                <ChevronLeft aria-hidden="true" />
              </Link>
            </Button>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-slate-950 sm:text-base">
                {collectionTitle} 결과
              </p>
              <p className="hidden text-xs text-muted-foreground sm:block">
                제출한 답안과 문항별 해설을 복습합니다.
              </p>
            </div>
          </div>
          <Badge className="h-8 border-0 bg-emerald-100 px-3 text-emerald-800 hover:bg-emerald-100">
            <FileCheck2 aria-hidden="true" /> 읽기 전용
          </Badge>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <section
          className="mb-6 overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-xl shadow-slate-950/15 sm:p-8"
          aria-labelledby="review-result-title"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <Badge className="mb-3 border border-white/10 bg-white/10 text-emerald-200 hover:bg-white/10">
                채점 완료
              </Badge>
              <h1
                id="review-result-title"
                className="text-2xl font-extrabold tracking-[-0.025em] sm:text-3xl"
              >
                {attempt.score}문제를 맞혔어요
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                {formatSubmittedAt(attempt.submittedAt)} 응시 · 아래에서 문항별 결과를 확인하세요.
              </p>
            </div>

            <dl className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="min-w-24 rounded-2xl bg-white/8 px-3 py-3 sm:px-4">
                <dt className="text-xs text-slate-400">정답</dt>
                <dd className="mt-1 text-lg font-extrabold text-emerald-300">
                  {attempt.score}/{attempt.totalQuestions}
                </dd>
              </div>
              <div className="min-w-24 rounded-2xl bg-white/8 px-3 py-3 sm:px-4">
                <dt className="text-xs text-slate-400">환산점수</dt>
                <dd className="mt-1 text-lg font-extrabold">
                  {formatConvertedScore(attempt.score, attempt.totalQuestions)}점
                </dd>
              </div>
              <div className="min-w-24 rounded-2xl bg-white/8 px-3 py-3 sm:px-4">
                <dt className="flex items-center gap-1 text-xs text-slate-400">
                  <Clock3 className="size-3" aria-hidden="true" /> 소요시간
                </dt>
                <dd className="mt-1 text-lg font-extrabold">
                  {formatElapsed(attempt.elapsedSeconds)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section aria-labelledby="review-question-title">
            <Card className="gap-0 rounded-3xl border-0 bg-white/95 py-0 shadow-xl shadow-slate-900/6 ring-1 ring-slate-900/8">
              <CardContent className="px-5 py-6 sm:px-8 sm:py-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="border-primary/20 bg-primary/5 text-primary">
                      {currentQuestion.subjectName}
                    </Badge>
                    <span className="text-sm font-extrabold text-slate-500">
                      {currentIndex + 1} / {questions.length}
                    </span>
                  </div>
                  <Badge
                    className={cn(
                      "border-0",
                      isCorrect
                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                        : "bg-rose-100 text-rose-800 hover:bg-rose-100",
                    )}
                  >
                    {isCorrect ? (
                      <CheckCircle2 aria-hidden="true" />
                    ) : (
                      <XCircle aria-hidden="true" />
                    )}
                    {isCorrect ? "정답" : "오답"}
                  </Badge>
                </div>

                <h2
                  id="review-question-title"
                  className="mt-5 whitespace-pre-line text-lg leading-8 font-extrabold tracking-[-0.015em] text-slate-950 sm:text-xl"
                >
                  {currentQuestion.stem}
                </h2>

                {currentQuestion.assets.length > 0 && (
                  <div className="mt-5 space-y-3">
                    {currentQuestion.assets.map((asset) => (
                      <div
                        key={asset.src}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2"
                      >
                        <Image
                          src={asset.src}
                          alt={asset.alt}
                          width={asset.width}
                          height={asset.height}
                          className="h-auto w-full"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <ol className="mt-6 space-y-3" aria-label="선택지와 채점 결과">
                  {currentQuestion.choices.map((choice, index) => {
                    const choiceNumber = index + 1;
                    const isAnswer = choiceNumber === currentAnswer?.correctChoice;
                    const isMine = choiceNumber === selectedChoice;

                    return (
                      <li
                        key={`${currentQuestion.id}-${choiceNumber}`}
                        className={cn(
                          "flex min-h-14 items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm leading-6",
                          isAnswer
                            ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                            : isMine
                              ? "border-rose-300 bg-rose-50 text-rose-950"
                              : "border-slate-200 bg-white text-slate-700",
                        )}
                      >
                        <span className="pt-px text-base font-extrabold" aria-hidden="true">
                          {choiceLabels[index]}
                        </span>
                        <span className="min-w-0 flex-1 whitespace-pre-line">{choice}</span>
                        <span className="flex shrink-0 flex-wrap justify-end gap-1">
                          {isMine && (
                            <Badge
                              variant="outline"
                              className={cn(
                                "border-0",
                                isAnswer
                                  ? "bg-emerald-200/70 text-emerald-900"
                                  : "bg-rose-200/70 text-rose-900",
                              )}
                            >
                              내 답
                            </Badge>
                          )}
                          {isAnswer && (
                            <Badge className="border-0 bg-emerald-600 text-white hover:bg-emerald-600">
                              <Check aria-hidden="true" /> 정답
                            </Badge>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ol>

                {selectedChoice === undefined && (
                  <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
                    이 문항에 저장된 답안이 없습니다.
                  </p>
                )}

                <section className="mt-7 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-5 sm:p-6" aria-labelledby="explanation-title">
                  <div className="flex items-center gap-2">
                    <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-white">
                      {isCorrect ? (
                        <Check className="size-4" aria-hidden="true" />
                      ) : (
                        <X className="size-4" aria-hidden="true" />
                      )}
                    </div>
                    <h3 id="explanation-title" className="font-extrabold text-slate-950">
                      문제 해설
                    </h3>
                  </div>
                  <p className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-700">
                    {currentAnswer?.explanation ?? "저장된 해설이 없습니다."}
                  </p>
                  <div className="mt-5 overflow-hidden rounded-xl border border-indigo-100 bg-white p-2">
                    <Image
                      src={currentQuestion.solutionAsset.src}
                      alt={currentQuestion.solutionAsset.alt}
                      width={currentQuestion.solutionAsset.width}
                      height={currentQuestion.solutionAsset.height}
                      className="h-auto w-full"
                    />
                  </div>
                </section>

                <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={currentIndex === 0}
                    onClick={() => navigateTo(currentIndex - 1)}
                    className="h-10 rounded-xl px-4"
                  >
                    <ArrowLeft aria-hidden="true" /> 이전
                  </Button>
                  <Button
                    type="button"
                    disabled={currentIndex === questions.length - 1}
                    onClick={() => navigateTo(currentIndex + 1)}
                    className="h-10 rounded-xl px-4"
                  >
                    다음 <ArrowRight aria-hidden="true" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <Card className="gap-4 rounded-2xl border-0 bg-white/90 py-5 shadow-lg shadow-slate-900/5 ring-1 ring-slate-900/8">
              <CardContent className="px-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-extrabold text-slate-950">문항 바로가기</h2>
                  <span className="text-xs font-semibold text-slate-500">
                    오답 {wrongCount}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-8 gap-1.5 sm:grid-cols-10 lg:grid-cols-5">
                  {questions.map((question, index) => {
                    const answer = answerByQuestionId.get(question.id);
                    const correct = answer?.isCorrect === true;

                    return (
                      <button
                        type="button"
                        key={question.id}
                        aria-label={`${index + 1}번 ${correct ? "정답" : "오답"}`}
                        aria-current={currentIndex === index ? "true" : undefined}
                        onClick={() => navigateTo(index)}
                        className={cn(
                          "flex aspect-square min-h-8 items-center justify-center rounded-lg text-xs font-extrabold transition outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          correct
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-rose-100 text-rose-800 hover:bg-rose-200",
                          currentIndex === index && "ring-2 ring-primary ring-offset-2",
                        )}
                      >
                        {index + 1}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-emerald-400" /> 정답
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-rose-400" /> 오답
                  </span>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-2">
              <Button asChild className="h-10 rounded-xl">
                <Link href={`/mock/${collectionId}`}>
                  <RotateCcw aria-hidden="true" /> 이 회차 다시 풀기
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-10 rounded-xl bg-white/75">
                <Link href="/history">
                  <FileCheck2 aria-hidden="true" /> 응시 기록 목록
                </Link>
              </Button>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
