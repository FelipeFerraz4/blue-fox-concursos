export interface QuestionComment {
  id: string;
  questionId: string;
  userId: string;
  authorCode: string;
  authorName: string;
  body: string;
  isOfficialExplanation: boolean;
  createdAt: string;
  updatedAt: string;
}
