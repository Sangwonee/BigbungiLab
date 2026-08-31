import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ExamSession } from "@/components/exam-session";
import { requirePageUser } from "@/lib/auth/session";
import {
  getPublicQuestions,
  getQuestionCollection,
  getQuestionCollections,
} from "@/lib/questions";

type PracticeCollectionPageProps = {
  params: Promise<{ collectionId: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return getQuestionCollections().map((collection) => ({
    collectionId: collection.id,
  }));
}

export async function generateMetadata({
  params,
}: PracticeCollectionPageProps): Promise<Metadata> {
  const { collectionId } = await params;
  const collection = getQuestionCollection(collectionId);

  return {
    title: collection
      ? `${collection.title} 학습 | 빅분기 학습실`
      : "문제은행 | 빅분기 학습실",
  };
}

export default async function PracticeCollectionPage({
  params,
}: PracticeCollectionPageProps) {
  await requirePageUser();
  const { collectionId } = await params;
  const collection = getQuestionCollection(collectionId);

  if (!collection) {
    notFound();
  }

  const questions = getPublicQuestions(collection.id);

  if (questions.length === 0) {
    notFound();
  }

  return (
    <ExamSession
      mode="practice"
      questions={questions}
      title={collection.title}
      backHref="/practice"
    />
  );
}
