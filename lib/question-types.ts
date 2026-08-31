export type QuestionAsset = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type PublicQuestion = {
  id: string;
  round: number;
  subject: number;
  subjectName: string;
  ordinal: number;
  stem: string;
  context?: string;
  choices: string[];
  asset?: QuestionAsset;
};

export type AnswerResponse = {
  questionId: string;
  selectedChoice: number;
};

export type QuestionResult = AnswerResponse & {
  correctChoice: number;
  isCorrect: boolean;
  explanation: string;
};

export type GradeResponse = {
  results: QuestionResult[];
  correctCount: number;
  total: number;
};
