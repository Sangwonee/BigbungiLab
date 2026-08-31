export type QuestionAsset = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type QuestionCollection = {
  id: string;
  kind: "past" | "course";
  title: string;
  description: string;
  questionCount: number;
  round: number | null;
  subject: number | null;
  mockEligible: boolean;
};

export type PublicQuestion = {
  id: string;
  collectionId: string;
  collectionTitle: string;
  kind: "past" | "course";
  round: number | null;
  subject: number;
  subjectName: string;
  ordinal: number;
  stem: string;
  choices: string[];
  assets: QuestionAsset[];
};

export type ReviewQuestion = PublicQuestion & {
  solutionAsset: QuestionAsset;
};

export type AnswerResponse = {
  questionId: string;
  selectedChoice: number;
};

export type QuestionResult = AnswerResponse & {
  correctChoice: number;
  isCorrect: boolean;
  explanation: string;
  solutionAsset?: QuestionAsset;
};

export type GradeResponse = {
  results: QuestionResult[];
  correctCount: number;
  total: number;
};
