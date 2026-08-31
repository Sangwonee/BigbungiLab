import type { Metadata } from "next";

import { ExamSession } from "@/components/exam-session";
import { getPublicQuestions, getQuestionCollection } from "@/lib/questions";

export const metadata: Metadata = {
  title: "실전 모의고사 | 빅분기 학습실",
};

export default function MockPage() {
  const collection = getQuestionCollection("past-round-12");

  if (!collection) {
    throw new Error("제12회 모의고사 문제를 찾을 수 없습니다.");
  }

  return (
    <ExamSession
      mode="mock"
      questions={getPublicQuestions(collection.id)}
      title={collection.title}
      backHref="/"
    />
  );
}
