import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateCommentDto {
  @IsString()
  @MinLength(2)
  body!: string;

  @IsOptional()
  @IsBoolean()
  isOfficialExplanation?: boolean;
}

export class UpdateCommentDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  body?: string;

  @IsOptional()
  @IsBoolean()
  isOfficialExplanation?: boolean;
}

export interface QuestionCommentDto {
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
