import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ExamSession } from "@/components/exam-session";
import { requirePageUser } from "@/lib/auth/session";
import {
  getMockCollections,
  getPublicMockQuestions,
  getQuestionCollection,
} from "@/lib/questions";

type MockCollectionPageProps = {
  params: Promise<{ collectionId: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return getMockCollections().map((collection) => ({
    collectionId: collection.id,
  }));
}

export async function generateMetadata({
  params,
}: MockCollectionPageProps): Promise<Metadata> {
  const { collectionId } = await params;
  const collection = getQuestionCollection(collectionId);

  return {
    title: collection
      ? `${collection.title} 실전 모의고사 | 빅분기 학습실`
      : "실전 모의고사 | 빅분기 학습실",
  };
}

export default async function MockCollectionPage({
  params,
}: MockCollectionPageProps) {
  await requirePageUser();
  const { collectionId } = await params;
  const collection = getQuestionCollection(collectionId);
  const questions = getPublicMockQuestions(collectionId);

  if (!collection || questions.length !== 80) {
    notFound();
  }

  return (
    <ExamSession
      mode="mock"
      questions={questions}
      title={collection.title}
      backHref="/mock"
    />
  );
}
