import type { Metadata } from "next";

import { ExamSession } from "@/components/exam-session";
import { getPublicQuestions } from "@/lib/questions";

export const metadata: Metadata = {
  title: "한 문제씩 학습 | 빅분기 학습실",
};

export default function PracticePage() {
  return <ExamSession mode="practice" questions={getPublicQuestions()} />;
}
