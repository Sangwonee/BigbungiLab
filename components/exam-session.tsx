"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock3,
  HardDrive,
  Home,
  LoaderCircle,
  RotateCcw,
  Send,
  X,
  XCircle,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import type {
  GradeResponse,
  PublicQuestion,
  QuestionResult,
} from "@/lib/question-types";

type ExamSessionProps = {
  mode: "practice" | "mock";
  questions: PublicQuestion[];
  title: string;
  backHref: string;
};

type AnswerMap = Record<string, number>;
type ResultMap = Record<string, QuestionResult>;
type SaveStatus = "preparing" | "saving" | "saved" | "error";

type StoredAnswer = {
  questionId: string;
  selectedChoice: number;
  correctChoice: number | null;
  isCorrect: boolean | null;
  explanation: string | null;
};

type StoredAttempt = {
  id: string;
  mode: "practice" | "mock";
  status: "in_progress" | "submitted";
  questionIds: string[];
  currentQuestionIndex: number;
  elapsedSeconds: number;
  score: number | null;
  totalQuestions: number;
  answers: StoredAnswer[];
};

const choiceLabels = ["①", "②", "③", "④"];

function formatElapsed(seconds: number) {
  const minutes = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const payload = (await response.json()) as T & {
    error?: string;
    message?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error ?? payload.message ?? "학습 기록을 저장하지 못했습니다.",
    );
  }

  return payload;
}

function resultMapFromAttempt(attempt: StoredAttempt): ResultMap {
  return Object.fromEntries(
    attempt.answers
      .filter(
        (
          answer,
        ): answer is StoredAnswer & {
          correctChoice: number;
          isCorrect: boolean;
          explanation: string;
        } =>
          answer.correctChoice !== null &&
          answer.isCorrect !== null &&
          answer.explanation !== null,
      )
      .map((answer) => [
        answer.questionId,
        {
          questionId: answer.questionId,
          selectedChoice: answer.selectedChoice,
          correctChoice: answer.correctChoice,
          isCorrect: answer.isCorrect,
          explanation: answer.explanation,
        },
      ]),
  );
}

function resultMapFromGrading(grading: GradeResponse): ResultMap {
  return Object.fromEntries(
    grading.results.map((result) => [result.questionId, result]),
  );
}

export function ExamSession({
  mode,
  questions,
  title,
  backHref,
}: ExamSessionProps) {
  const questionIds = useMemo(
    () => questions.map((question) => question.id),
    [questions],
  );
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("preparing");
  const [resumedSession, setResumedSession] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [results, setResults] = useState<ResultMap>({});
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentQuestion = questions[currentIndex];
  const currentResult = results[currentQuestion.id];
  const answeredCount = Object.keys(answers).length;
  const correctCount = Object.values(results).filter((result) => result.isCorrect).length;
  const unansweredQuestions = useMemo(
    () => questions.filter((question) => answers[question.id] === undefined),
    [answers, questions],
  );
  const progressValue =
    mode === "practice"
      ? (Object.keys(results).length / questions.length) * 100
      : (answeredCount / questions.length) * 100;

  const applyStoredAttempt = useCallback((attempt: StoredAttempt) => {
    setAttemptId(attempt.id);
    setCurrentIndex(
      Math.min(attempt.currentQuestionIndex, Math.max(0, attempt.questionIds.length - 1)),
    );
    setElapsedSeconds(attempt.elapsedSeconds);
    setAnswers(
      Object.fromEntries(
        attempt.answers.map((answer) => [answer.questionId, answer.selectedChoice]),
      ),
    );
    setResults(resultMapFromAttempt(attempt));
    setSubmitted(attempt.status === "submitted");
  }, []);

  const startAttempt = useCallback(
    async (resumeExisting: boolean) => {
      try {
        const payload = await requestJson<{
          attempt: StoredAttempt;
          resumed: boolean;
        }>("/api/attempts", {
          method: "POST",
          body: JSON.stringify({ mode, questionIds, resumeExisting }),
        });
        applyStoredAttempt(payload.attempt);
        setResumedSession(payload.resumed && payload.attempt.answers.length > 0);
        setSaveStatus("saved");
      } catch (error) {
        setAttemptId(null);
        setSaveStatus("error");
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "학습 기록을 준비하지 못했습니다.",
        );
      }
    },
    [applyStoredAttempt, mode, questionIds],
  );

  useEffect(() => {
    let active = true;

    void requestJson<{ attempt: StoredAttempt; resumed: boolean }>(
      "/api/attempts",
      {
        method: "POST",
        body: JSON.stringify({ mode, questionIds, resumeExisting: true }),
      },
    )
      .then((payload) => {
        if (!active) return;
        applyStoredAttempt(payload.attempt);
        setResumedSession(payload.resumed && payload.attempt.answers.length > 0);
        setSaveStatus("saved");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAttemptId(null);
        setSaveStatus("error");
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "학습 기록을 준비하지 못했습니다.",
        );
      });

    return () => {
      active = false;
    };
  }, [applyStoredAttempt, mode, questionIds]);

  useEffect(() => {
    if (mode !== "mock" || submitted) return;

    const timer = window.setInterval(() => {
      setElapsedSeconds((seconds) => seconds + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [mode, submitted]);

  useEffect(() => {
    if (
      mode !== "mock" ||
      submitted ||
      !attemptId ||
      elapsedSeconds === 0 ||
      elapsedSeconds % 10 !== 0
    ) {
      return;
    }

    void requestJson<{ attempt: StoredAttempt }>(`/api/attempts/${attemptId}`, {
      method: "PATCH",
      body: JSON.stringify({ elapsedSeconds }),
    }).catch(() => setSaveStatus("error"));
  }, [attemptId, elapsedSeconds, mode, submitted]);

  async function selectChoice(value: string) {
    const selectedChoice = Number(value);

    if (!attemptId || (mode === "practice" && (currentResult || checkingId))) {
      return;
    }

    setAnswers((previous) => ({
      ...previous,
      [currentQuestion.id]: selectedChoice,
    }));
    setErrorMessage(null);
    setSaveStatus("saving");

    if (mode === "practice") setCheckingId(currentQuestion.id);

    try {
      const payload = await requestJson<{
        attempt: StoredAttempt;
        grading?: GradeResponse;
      }>(
        `/api/attempts/${attemptId}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            currentQuestionIndex: currentIndex,
            elapsedSeconds,
            answers: [{ questionId: currentQuestion.id, selectedChoice }],
          }),
        },
      );
      setResults((previous) => ({
        ...previous,
        ...resultMapFromAttempt(payload.attempt),
        ...(payload.grading ? resultMapFromGrading(payload.grading) : {}),
      }));
      setSaveStatus("saved");
    } catch (error) {
      if (mode === "practice") {
        setAnswers((previous) => {
          const next = { ...previous };
          delete next[currentQuestion.id];
          return next;
        });
      }
      setSaveStatus("error");
      setErrorMessage(
        error instanceof Error ? error.message : "답안을 저장하지 못했습니다.",
      );
    } finally {
      setCheckingId(null);
    }
  }

  function navigateTo(index: number) {
    const nextIndex = Math.min(Math.max(index, 0), questions.length - 1);
    setCurrentIndex(nextIndex);

    if (!attemptId || submitted) return;

    setSaveStatus("saving");
    void requestJson<{ attempt: StoredAttempt }>(`/api/attempts/${attemptId}`, {
      method: "PATCH",
      body: JSON.stringify({
        currentQuestionIndex: nextIndex,
        elapsedSeconds,
      }),
    })
      .then(() => setSaveStatus("saved"))
      .catch(() => setSaveStatus("error"));
  }

  async function finishAttempt() {
    if (!attemptId) {
      setErrorMessage("학습 기록을 준비한 뒤 다시 제출해 주세요.");
      return;
    }

    setIsSubmitting(true);
    setSaveStatus("saving");
    setErrorMessage(null);

    try {
      const payload = await requestJson<{
        attempt: StoredAttempt;
        grading: GradeResponse;
      }>(
        `/api/attempts/${attemptId}/submit`,
        {
          method: "POST",
          body: JSON.stringify({
            answers: questions.map((question) => ({
              questionId: question.id,
              selectedChoice: answers[question.id],
            })),
            elapsedSeconds,
          }),
        },
      );
      setResults(resultMapFromGrading(payload.grading));
      setSubmitted(true);
      setCurrentIndex(0);
      setSaveStatus("saved");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setSaveStatus("error");
      setErrorMessage(
        error instanceof Error ? error.message : "채점 중 오류가 발생했습니다.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitMock() {
    if (unansweredQuestions.length > 0) {
      const firstUnansweredIndex = questions.findIndex(
        (question) => question.id === unansweredQuestions[0].id,
      );
      navigateTo(firstUnansweredIndex);
      return;
    }

    await finishAttempt();
  }

  function moveNext() {
    if (currentIndex < questions.length - 1) {
      navigateTo(currentIndex + 1);
      return;
    }

    if (mode === "practice") {
      if (unansweredQuestions.length > 0) {
        const firstUnansweredIndex = questions.findIndex(
          (question) => question.id === unansweredQuestions[0].id,
        );
        navigateTo(firstUnansweredIndex);
        return;
      }

      void finishAttempt();
    }
  }

  function resetSession() {
    setAttemptId(null);
    setSaveStatus("preparing");
    setResumedSession(false);
    setCurrentIndex(0);
    setAnswers({});
    setResults({});
    setCheckingId(null);
    setIsSubmitting(false);
    setSubmitted(false);
    setElapsedSeconds(0);
    setErrorMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    void startAttempt(false);
  }

  const isPractice = mode === "practice";
  const collectionId = questions[0]?.collectionId;
  const modeSwitchHref = isPractice
    ? questions[0]?.kind === "past" && collectionId
      ? `/mock/${collectionId}`
      : "/mock"
    : collectionId
      ? `/practice/${collectionId}`
      : "/practice";
  const pageTitle = isPractice ? title : `${title} 실전 모의고사`;
  const pageSubtitle = isPractice
    ? "답을 고르면 바로 정답과 해설을 확인합니다."
    : "모든 문제를 푼 뒤 제출하면 한 번에 채점합니다.";
  const saveLabel = {
    preparing: "준비 중",
    saving: "저장 중",
    saved: "저장 완료",
    error: "저장 확인 필요",
  }[saveStatus];

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,oklch(0.94_0.04_265),transparent_32%),linear-gradient(to_bottom,oklch(0.985_0.006_266),oklch(0.965_0.012_266))]">
      <header className="sticky top-0 z-30 border-b border-white/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button asChild variant="ghost" size="icon" aria-label="이전 화면으로 돌아가기">
              <Link href={backHref}>
                <ChevronLeft aria-hidden="true" />
              </Link>
            </Button>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-slate-950 sm:text-base">
                {pageTitle}
              </p>
              <p className="hidden text-xs text-muted-foreground sm:block">{pageSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                "h-8 border-0 px-3",
                isPractice
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-indigo-100 text-indigo-800",
              )}
            >
              {isPractice ? (
                <BookOpenCheck aria-hidden="true" />
              ) : (
                <Clock3 aria-hidden="true" />
              )}
              {isPractice ? "즉시 채점" : formatElapsed(elapsedSeconds)}
            </Badge>
          </div>
        </div>
        <Progress value={progressValue} className="h-1 rounded-none bg-slate-200" />
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {resumedSession && !submitted && (
          <div className="mb-5 flex items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-800">
            <HardDrive className="size-4" aria-hidden="true" />
            마지막으로 풀던 위치와 답안을 불러왔어요.
          </div>
        )}

        {submitted && (
          <section
            className="mb-6 overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-xl shadow-slate-950/15 sm:p-8"
            aria-labelledby="result-title"
          >
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <Badge className="mb-3 border border-white/10 bg-white/10 text-emerald-200 hover:bg-white/10">
                  채점 완료
                </Badge>
                <h1 id="result-title" className="text-2xl font-extrabold tracking-[-0.025em] sm:text-3xl">
                  {correctCount}문제를 맞혔어요
                </h1>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  아래에서 문항별 정답과 해설을 차례로 복습할 수 있습니다.
                </p>
              </div>
              <div className="flex items-end gap-4">
                <div className="text-right">
                  <p className="text-xs font-bold tracking-[0.12em] text-slate-400 uppercase">Score</p>
                  <p className="mt-1 text-4xl font-black tracking-[-0.04em] text-emerald-300">
                    {Math.round((correctCount / questions.length) * 100)}
                    <span className="ml-1 text-base font-bold text-slate-400">점</span>
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetSession}
                  disabled={saveStatus === "preparing"}
                  className="h-10 border-white/20 bg-white/10 px-4 text-white hover:bg-white/20 hover:text-white"
                >
                  <RotateCcw aria-hidden="true" /> 다시 풀기
                </Button>
              </div>
            </div>
          </section>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <Card className="gap-0 overflow-hidden rounded-3xl border-0 bg-white py-0 shadow-xl shadow-slate-900/7 ring-1 ring-slate-900/8">
            <CardContent className="px-5 py-6 sm:px-8 sm:py-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="bg-indigo-50 text-indigo-700">
                    {currentQuestion.subjectName}
                  </Badge>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {currentQuestion.round
                      ? `제${currentQuestion.round}회 · ${isPractice ? currentQuestion.ordinal : currentIndex + 1}번`
                      : `${currentQuestion.subject}과목 · ${currentQuestion.ordinal}번`}
                  </span>
                </div>
                <span className="text-sm font-extrabold text-slate-500">
                  {currentIndex + 1} <span className="font-medium text-slate-300">/</span> {questions.length}
                </span>
              </div>

              <h1 className="mt-6 text-lg leading-8 font-extrabold tracking-[-0.018em] text-slate-950 sm:text-xl sm:leading-9">
                <span className="mr-2 text-primary">{currentIndex + 1}.</span>
                {currentQuestion.stem}
              </h1>

              {currentQuestion.assets.map((asset) => (
                <div
                  key={asset.src}
                  className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3"
                >
                  <Image
                    src={asset.src}
                    alt={asset.alt}
                    width={asset.width}
                    height={asset.height}
                    className="h-auto w-full object-contain"
                    priority={currentIndex === 0}
                  />
                </div>
              ))}

              <RadioGroup
                className="mt-6 gap-3"
                value={answers[currentQuestion.id]?.toString() ?? ""}
                onValueChange={(value) => void selectChoice(value)}
                disabled={
                  Boolean(currentResult) ||
                  checkingId === currentQuestion.id ||
                  submitted ||
                  !attemptId ||
                  saveStatus === "preparing" ||
                  saveStatus === "saving"
                }
                aria-label={`${currentIndex + 1}번 문제 선택지`}
              >
                {currentQuestion.choices.map((choice, index) => {
                  const choiceNumber = index + 1;
                  const selected = answers[currentQuestion.id] === choiceNumber;
                  const isCorrectChoice = currentResult?.correctChoice === choiceNumber;
                  const isWrongSelection = selected && currentResult && !currentResult.isCorrect;

                  return (
                    <label
                      key={choiceNumber}
                      className={cn(
                        "group flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm leading-6 transition-colors sm:px-5 sm:text-base",
                        !currentResult && !submitted && "hover:border-primary/40 hover:bg-indigo-50/50",
                        selected && !currentResult && "border-primary bg-indigo-50 ring-2 ring-primary/10",
                        isCorrectChoice && "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100",
                        isWrongSelection && "border-rose-400 bg-rose-50 ring-2 ring-rose-100",
                        (currentResult || submitted) && "cursor-default",
                      )}
                    >
                      <RadioGroupItem value={choiceNumber.toString()} className="mt-1" />
                      <span
                        className={cn(
                          "font-bold text-slate-500",
                          isCorrectChoice && "text-emerald-700",
                          isWrongSelection && "text-rose-700",
                        )}
                        aria-hidden="true"
                      >
                        {choiceLabels[index]}
                      </span>
                      <span className="flex-1 text-slate-700">{choice}</span>
                      {isCorrectChoice && <Check className="mt-1 size-5 text-emerald-600" aria-label="정답" />}
                      {isWrongSelection && <X className="mt-1 size-5 text-rose-600" aria-label="오답 선택" />}
                    </label>
                  );
                })}
              </RadioGroup>

              {checkingId === currentQuestion.id && (
                <div className="mt-5 flex items-center gap-2 rounded-2xl bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-700" aria-live="polite">
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  정답을 확인하고 있어요.
                </div>
              )}

              {currentResult && (
                <section
                  className={cn(
                    "mt-5 rounded-2xl border px-5 py-5",
                    currentResult.isCorrect
                      ? "border-emerald-200 bg-emerald-50"
                      : "border-rose-200 bg-rose-50",
                  )}
                  aria-live="polite"
                >
                  <div className="flex items-center gap-2">
                    {currentResult.isCorrect ? (
                      <CheckCircle2 className="size-5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <XCircle className="size-5 text-rose-600" aria-hidden="true" />
                    )}
                    <p
                      className={cn(
                        "font-extrabold",
                        currentResult.isCorrect ? "text-emerald-800" : "text-rose-800",
                      )}
                    >
                      {currentResult.isCorrect
                        ? "정답입니다!"
                        : `정답은 ${choiceLabels[currentResult.correctChoice - 1]}입니다.`}
                    </p>
                  </div>
                  <div className="mt-4 border-t border-current/10 pt-4">
                    <p className="text-xs font-extrabold tracking-[0.12em] text-slate-500 uppercase">핵심 해설</p>
                    <p className="mt-2 text-sm leading-7 text-slate-700 sm:text-base">
                      {currentResult.explanation}
                    </p>
                    {currentResult.solutionAsset && (
                      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                        <Image
                          src={currentResult.solutionAsset.src}
                          alt={currentResult.solutionAsset.alt}
                          width={currentResult.solutionAsset.width}
                          height={currentResult.solutionAsset.height}
                          className="h-auto w-full object-contain"
                        />
                      </div>
                    )}
                  </div>
                </section>
              )}

              {errorMessage && (
                <div
                  className="mt-5 flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 sm:flex-row sm:items-center sm:justify-between"
                  role="alert"
                >
                  <span>{errorMessage}</span>
                  {!attemptId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSaveStatus("preparing");
                        setErrorMessage(null);
                        void startAttempt(true);
                      }}
                      className="border-rose-300 bg-white text-rose-700 hover:bg-rose-100 hover:text-rose-800"
                    >
                      다시 연결
                    </Button>
                  )}
                </div>
              )}

              <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigateTo(currentIndex - 1)}
                  disabled={currentIndex === 0 || saveStatus === "saving"}
                  className="h-10 rounded-xl px-4"
                >
                  <ArrowLeft aria-hidden="true" /> 이전
                </Button>

                {!submitted && currentIndex === questions.length - 1 && mode === "mock" ? (
                  <SubmitDialog
                    unansweredCount={unansweredQuestions.length}
                    submitting={isSubmitting}
                    disabled={!attemptId || saveStatus === "preparing" || saveStatus === "saving"}
                    onConfirm={() => void submitMock()}
                  />
                ) : (
                  <Button
                    type="button"
                    onClick={moveNext}
                    disabled={
                      submitted
                        ? currentIndex === questions.length - 1
                        : !attemptId ||
                          saveStatus === "preparing" ||
                          saveStatus === "saving" ||
                          isSubmitting ||
                          (isPractice && !currentResult)
                    }
                    className="h-10 rounded-xl px-4 shadow-md shadow-primary/15"
                  >
                    {isPractice && currentIndex === questions.length - 1 && !submitted
                      ? unansweredQuestions.length > 0
                        ? "미응답 풀기"
                        : "학습 결과 보기"
                      : "다음"}
                    <ArrowRight aria-hidden="true" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <aside className="space-y-4 lg:sticky lg:top-24" aria-label="문제 답안지">
            <Card className="gap-0 rounded-3xl border-0 bg-white py-0 shadow-lg shadow-slate-900/6 ring-1 ring-slate-900/8">
              <CardContent className="px-5 py-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-slate-950">문제 답안지</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {submitted
                        ? `${correctCount} / ${questions.length} 정답`
                        : `${answeredCount} / ${questions.length} 응답`}
                    </p>
                  </div>
                  {!isPractice && !submitted && (
                    <span className="font-mono text-sm font-bold text-indigo-700">
                      {formatElapsed(elapsedSeconds)}
                    </span>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-5 gap-2 sm:grid-cols-10 lg:grid-cols-5">
                  {questions.map((question, index) => {
                    const result = results[question.id];
                    const isAnswered = answers[question.id] !== undefined;
                    const isCurrent = index === currentIndex;

                    return (
                      <button
                        key={question.id}
                        type="button"
                        onClick={() => navigateTo(index)}
                        disabled={saveStatus === "saving"}
                        aria-label={`${index + 1}번 문제${isAnswered ? ", 응답함" : ", 미응답"}`}
                        aria-current={isCurrent ? "step" : undefined}
                        className={cn(
                          "flex aspect-square items-center justify-center rounded-xl border text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          !isAnswered && "border-slate-200 bg-white text-slate-400 hover:bg-slate-50",
                          isAnswered && !result && "border-indigo-200 bg-indigo-50 text-indigo-700",
                          result?.isCorrect && "border-emerald-200 bg-emerald-100 text-emerald-800",
                          result && !result.isCorrect && "border-rose-200 bg-rose-100 text-rose-800",
                          isCurrent && "ring-2 ring-primary ring-offset-2",
                        )}
                      >
                        {index + 1}
                      </button>
                    );
                  })}
                </div>

                {!submitted && (
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-muted-foreground">
                    <span>{isPractice ? "채점 완료" : "응답 완료"}</span>
                    <span className="font-extrabold text-slate-700">
                      {isPractice ? Object.keys(results).length : answeredCount}문항
                    </span>
                  </div>
                )}

                <div
                  className={cn(
                    "mt-4 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold",
                    saveStatus === "error"
                      ? "bg-rose-50 text-rose-700"
                      : "bg-slate-50 text-slate-600",
                  )}
                  aria-live="polite"
                >
                  {saveStatus === "saving" || saveStatus === "preparing" ? (
                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <HardDrive className="size-3.5" aria-hidden="true" />
                  )}
                  {saveLabel}
                </div>

                {!submitted && mode === "mock" && currentIndex !== questions.length - 1 && (
                  <div className="mt-4">
                    <SubmitDialog
                      unansweredCount={unansweredQuestions.length}
                      submitting={isSubmitting}
                      disabled={!attemptId || saveStatus === "preparing" || saveStatus === "saving"}
                      onConfirm={() => void submitMock()}
                      fullWidth
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex items-center justify-between gap-3 px-2 text-xs text-muted-foreground">
              <Link href="/" className="inline-flex items-center gap-1.5 hover:text-primary">
                <Home className="size-3.5" aria-hidden="true" /> 홈
              </Link>
              <Link
                href={modeSwitchHref}
                className="inline-flex items-center gap-1.5 hover:text-primary"
              >
                {isPractice ? "실전 모드로" : "학습 모드로"} <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

function SubmitDialog({
  unansweredCount,
  submitting,
  disabled = false,
  onConfirm,
  fullWidth = false,
}: {
  unansweredCount: number;
  submitting: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  fullWidth?: boolean;
}) {
  const hasUnanswered = unansweredCount > 0;

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          disabled={submitting || disabled}
          className={cn("h-10 rounded-xl px-4", fullWidth && "w-full")}
        >
          {submitting ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Send aria-hidden="true" />
          )}
          답안 제출
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {hasUnanswered ? "아직 풀지 않은 문제가 있어요" : "답안을 제출할까요?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {hasUnanswered
              ? `${unansweredCount}문항이 미응답 상태입니다. 첫 미응답 문제로 이동할게요.`
              : "제출하면 채점 결과와 모든 문제의 해설이 공개됩니다."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>취소</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {hasUnanswered ? "문제 풀러 가기" : "제출하고 채점하기"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
