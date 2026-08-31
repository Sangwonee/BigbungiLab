import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MockAttemptReview } from "@/components/mock-attempt-review";
import { requirePageUser } from "@/lib/auth/session";
import { AttemptNotFoundError, getAttempt } from "@/lib/db";
import { getReviewQuestions } from "@/lib/questions";

type HistoryAttemptPageProps = {
  params: Promise<{ attemptId: string }>;
};

export const metadata: Metadata = {
  title: "모의고사 결과 | 빅분기 학습실",
};

export const dynamic = "force-dynamic";

export default async function HistoryAttemptPage({
  params,
}: HistoryAttemptPageProps) {
  const user = await requirePageUser();
  const { attemptId } = await params;
  let attempt: ReturnType<typeof getAttempt>;

  try {
    attempt = getAttempt(user.id, attemptId);
  } catch (error) {
    if (error instanceof AttemptNotFoundError) {
      notFound();
    }

    throw error;
  }

  if (
    attempt.mode !== "mock" ||
    attempt.status !== "submitted" ||
    attempt.score === null ||
    attempt.submittedAt === null
  ) {
    notFound();
  }

  const questions = getReviewQuestions(attempt.questionIds);
  const completeAnswers = attempt.answers.filter(
    (
      answer,
    ): answer is typeof answer & {
      correctChoice: number;
      isCorrect: boolean;
      explanation: string;
    } =>
      answer.correctChoice !== null &&
      answer.isCorrect !== null &&
      answer.explanation !== null,
  );

  if (
    questions.length !== attempt.questionIds.length ||
    questions.length === 0 ||
    completeAnswers.length !== attempt.questionIds.length
  ) {
    notFound();
  }

  return (
    <MockAttemptReview
      questions={questions}
      attempt={{
        id: attempt.id,
        score: attempt.score,
        totalQuestions: attempt.totalQuestions,
        elapsedSeconds: attempt.elapsedSeconds,
        submittedAt: attempt.submittedAt,
        answers: completeAnswers.map((answer) => ({
          questionId: answer.questionId,
          selectedChoice: answer.selectedChoice,
          correctChoice: answer.correctChoice,
          isCorrect: answer.isCorrect,
          explanation: answer.explanation,
        })),
      }}
    />
  );
}
