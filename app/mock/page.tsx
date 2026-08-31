import type { Metadata } from "next";

import { ExamSession } from "@/components/exam-session";
import { getPublicQuestions } from "@/lib/questions";

export const metadata: Metadata = {
  title: "실전 모의고사 | 빅분기 학습실",
};

export default function MockPage() {
  return <ExamSession mode="mock" questions={getPublicQuestions()} />;
}
