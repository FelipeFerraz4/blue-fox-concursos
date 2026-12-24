import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { QuestionStatus, QuestionType } from '../../generated/prisma/enums.js';

export const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
/** Certo/errado: C = certo, E = errado (como no gabarito da Cebraspe). */
export const TRUE_FALSE_ANSWERS = ['C', 'E'] as const;

/** Aceita null e '' como "sem valor" nos campos opcionais. */
const optional = () => ValidateIf((_, v: unknown) => v !== null && v !== '' && v !== undefined);

export class AlternativeInput {
  @ApiProperty({ enum: LETTERS })
  @IsIn(LETTERS)
  letter: string;

  @ApiProperty()
  @IsString()
  @Length(1, 5000)
  text: string;
}

export class TopicLinkInput {
  @ApiProperty()
  @IsUUID()
  topicId: string;

  @ApiProperty()
  @IsBoolean()
  isPrimary: boolean;
}

export class ExamLinkInput {
  @ApiProperty()
  @IsUUID()
  examId: string;

  @ApiProperty({ description: 'Question number in this exam' })
  @IsInt()
  @Min(1)
  @Max(500)
  number: number;

  @ApiPropertyOptional({ nullable: true, example: 'Conhecimentos Específicos' })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(120)
  section?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    example: 'Inglês',
    description: 'Exam version (foreign language choice); empty = common to every version',
  })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(60)
  variant?: string | null;
}

export class BaseTextInput {
  @ApiPropertyOptional({ nullable: true, example: 'Texto I' })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(120)
  title?: string | null;

  @ApiProperty()
  @IsString()
  @Length(1, 20000)
  content: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(300)
  source?: string | null;
}

/** Corpo de criar e de salvar (PUT: a questão inteira, como no formulário). */
export class SaveQuestionDto {
  @ApiProperty({ enum: QuestionType })
  @IsEnum(QuestionType)
  type: QuestionType;

  @ApiProperty({ description: 'Simple Markdown (no raw HTML)' })
  @IsString()
  @Length(1, 20000)
  statement: string;

  @ApiPropertyOptional({
    type: BaseTextInput,
    nullable: true,
    description: 'Shared text. On update, editing it changes it for every question that uses it; null unlinks it',
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @ValidateNested()
  @Type(() => BaseTextInput)
  baseText?: BaseTextInput | null;

  @ApiProperty({ type: [AlternativeInput], description: 'A–E for multiple choice (2 to 5, from A); empty for true/false' })
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => AlternativeInput)
  alternatives: AlternativeInput[];

  @ApiPropertyOptional({ nullable: true, type: String, description: 'Letter (A–E) or C/E; null only when annulled' })
  @IsOptional()
  @optional()
  @IsIn([...LETTERS])
  answer?: string | null;

  @ApiProperty()
  @IsBoolean()
  annulled: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(10000)
  explanation?: string | null;

  @ApiProperty({ type: [TopicLinkInput], description: '1 to 5 topics, exactly one primary' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => TopicLinkInput)
  topics: TopicLinkInput[];

  @ApiProperty({ type: [ExamLinkInput], description: 'Exams where this question appears (may be empty)' })
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ExamLinkInput)
  exams: ExamLinkInput[];
}

export class QuestionStatusDto {
  @ApiProperty({ enum: QuestionStatus })
  @IsEnum(QuestionStatus)
  status: QuestionStatus;
}

export class ListQuestionsQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() examId?: string;
  @ApiPropertyOptional({ description: 'Topic branch (the topic and everything below it)' }) @IsOptional() @IsUUID() topicId?: string;
  @ApiPropertyOptional({ enum: QuestionStatus }) @IsOptional() @IsEnum(QuestionStatus) status?: QuestionStatus;
  @ApiPropertyOptional({ enum: QuestionType }) @IsOptional() @IsEnum(QuestionType) type?: QuestionType;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

// ---------------------------------------------------------------------------
// Respostas
// ---------------------------------------------------------------------------

export class LabelRef {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'Tecnologia da Informação › Banco de Dados › SQL' }) label: string;
}

export class ExamLinkView {
  @ApiProperty() examId: string;
  @ApiProperty() number: number;
  @ApiProperty({ nullable: true, type: String }) section: string | null;
  @ApiProperty({ nullable: true, type: String, example: 'Inglês' }) variant: string | null;
  @ApiProperty({ example: 'Transpetro · PSP (2026) · Analista · 11/08/2026' }) label: string;
}

export class TopicLinkView {
  @ApiProperty() topicId: string;
  @ApiProperty() isPrimary: boolean;
  @ApiProperty() label: string;
  @ApiProperty() archived: boolean;
}

export class BaseTextView {
  @ApiProperty() id: string;
  @ApiProperty({ nullable: true, type: String }) title: string | null;
  @ApiProperty() content: string;
  @ApiProperty({ nullable: true, type: String }) source: string | null;
  @ApiProperty({ description: 'How many questions use this text (this one included)' }) questionCount: number;
}

export class QuestionSummaryDto {
  @ApiProperty() id: string;
  @ApiProperty({ enum: QuestionType }) type: QuestionType;
  @ApiProperty({ enum: QuestionStatus }) status: QuestionStatus;
  @ApiProperty() annulled: boolean;
  @ApiProperty({ nullable: true, type: String }) answer: string | null;
  @ApiProperty({ description: 'Start of the statement, plain text' }) preview: string;
  @ApiProperty({ type: LabelRef, nullable: true }) primaryTopic: LabelRef | null;
  @ApiProperty() topicCount: number;
  @ApiProperty({ type: [ExamLinkView] }) exams: ExamLinkView[];
  @ApiProperty() hasBaseText: boolean;
  @ApiProperty() updatedAt: string;
}

export class QuestionPageDto {
  @ApiProperty({ type: [QuestionSummaryDto] }) items: QuestionSummaryDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() pageSize: number;
}

export class AlternativeView {
  @ApiProperty() letter: string;
  @ApiProperty() text: string;
}

export class QuestionDto {
  @ApiProperty() id: string;
  @ApiProperty({ enum: QuestionType }) type: QuestionType;
  @ApiProperty({ enum: QuestionStatus }) status: QuestionStatus;
  @ApiProperty() statement: string;
  @ApiProperty({ type: BaseTextView, nullable: true }) baseText: BaseTextView | null;
  @ApiProperty({ type: [AlternativeView] }) alternatives: AlternativeView[];
  @ApiProperty({ nullable: true, type: String }) answer: string | null;
  @ApiProperty() annulled: boolean;
  @ApiProperty({ nullable: true, type: String }) explanation: string | null;
  @ApiProperty({ type: [TopicLinkView] }) topics: TopicLinkView[];
  @ApiProperty({ type: [ExamLinkView] }) exams: ExamLinkView[];
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
}
