import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { AnswerKeyStatus, EducationLevel, GovernmentSphere, QuestionType } from '../../generated/prisma/enums.js';

/** Campo opcional que aceita null/"" para apagar o valor. */
const optional = () => ValidateIf((_o, v) => v !== null && v !== undefined && v !== '');

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

export class CreateBoardDto {
  @ApiProperty({ example: 'Fundação Cesgranrio' })
  @IsString()
  @Length(2, 120)
  name: string;

  @ApiProperty({ example: 'Cesgranrio' })
  @IsString()
  @Length(1, 30)
  acronym: string;

  @ApiPropertyOptional({ example: 'https://www.cesgranrio.org.br', nullable: true, type: String })
  @IsOptional()
  @optional()
  @IsUrl({ require_protocol: true })
  @MaxLength(300)
  website?: string | null;

  @ApiPropertyOptional({ enum: QuestionType, default: QuestionType.MULTIPLE_CHOICE })
  @IsOptional()
  @IsEnum(QuestionType)
  defaultQuestionType?: QuestionType;
}
export class UpdateBoardDto extends PartialType(CreateBoardDto) {}

export class CreateAgencyDto {
  @ApiProperty({ example: 'Petrobras Transporte S.A.' })
  @IsString()
  @Length(2, 160)
  name: string;

  @ApiPropertyOptional({ example: 'Transpetro', nullable: true, type: String })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(30)
  acronym?: string | null;

  @ApiProperty({ enum: GovernmentSphere })
  @IsEnum(GovernmentSphere)
  sphere: GovernmentSphere;
}
export class UpdateAgencyDto extends PartialType(CreateAgencyDto) {}

export class CreateContestDto {
  @ApiProperty()
  @IsUUID()
  agencyId: string;

  @ApiProperty()
  @IsUUID()
  boardId: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(1980)
  @Max(2100)
  year: number;

  @ApiProperty({ example: 'PSP Transpetro Nível Superior 2026.4' })
  @IsString()
  @Length(2, 200)
  name: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @optional()
  @IsUrl({ require_protocol: true })
  @MaxLength(500)
  noticeUrl?: string | null;
}
export class UpdateContestDto extends PartialType(CreateContestDto) {}

export class CreatePositionDto {
  @ApiProperty({ example: 'Profissional Transpetro de Nível Superior - Júnior' })
  @IsString()
  @Length(2, 200)
  name: string;

  @ApiPropertyOptional({ example: 'Ênfase 4: Análise de Sistemas - Infraestrutura', nullable: true, type: String })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(200)
  specialty?: string | null;

  @ApiPropertyOptional({ enum: EducationLevel, default: EducationLevel.HIGHER })
  @IsOptional()
  @IsEnum(EducationLevel)
  level?: EducationLevel;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(120)
  area?: string | null;
}
export class UpdatePositionDto extends PartialType(CreatePositionDto) {}

export class CreateExamDto {
  @ApiProperty()
  @IsUUID()
  positionId: string;

  @ApiPropertyOptional({ example: '32', nullable: true, type: String, description: 'Booklet number/code' })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(20)
  code?: string | null;

  @ApiProperty({ example: '2026-08-11', description: 'YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @Length(10, 10)
  date: string;

  @ApiPropertyOptional({ enum: QuestionType, description: 'Defaults to the board default' })
  @IsOptional()
  @IsEnum(QuestionType)
  questionType?: QuestionType;

  @ApiPropertyOptional({ example: 270, nullable: true, type: Number })
  @IsOptional()
  @optional()
  @IsInt()
  @Min(1)
  @Max(1440)
  durationMin?: number | null;

  @ApiPropertyOptional({ example: 70, nullable: true, type: Number })
  @IsOptional()
  @optional()
  @IsInt()
  @Min(1)
  @Max(500)
  totalQuestions?: number | null;

  @ApiPropertyOptional({ enum: AnswerKeyStatus, default: AnswerKeyStatus.PRELIMINARY })
  @IsOptional()
  @IsEnum(AnswerKeyStatus)
  answerKeyStatus?: AnswerKeyStatus;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @optional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
export class UpdateExamDto extends PartialType(CreateExamDto) {}

export class ArchiveDto {
  @ApiProperty({ description: 'true archives, false restores' })
  @IsBoolean()
  archived: boolean;
}

// ---------------------------------------------------------------------------
// Saída
// ---------------------------------------------------------------------------

export class BoardDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() acronym: string;
  @ApiProperty({ nullable: true, type: String }) website: string | null;
  @ApiProperty({ enum: QuestionType }) defaultQuestionType: QuestionType;
  @ApiProperty({ nullable: true, type: String }) archivedAt: string | null;
  @ApiProperty({ description: 'Contests using this board' }) contestCount: number;
}

export class AgencyDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true, type: String }) acronym: string | null;
  @ApiProperty({ enum: GovernmentSphere }) sphere: GovernmentSphere;
  @ApiProperty({ nullable: true, type: String }) archivedAt: string | null;
  @ApiProperty() contestCount: number;
}

export class PositionDto {
  @ApiProperty() id: string;
  @ApiProperty() contestId: string;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true, type: String }) specialty: string | null;
  @ApiProperty({ enum: EducationLevel }) level: EducationLevel;
  @ApiProperty({ nullable: true, type: String }) area: string | null;
  @ApiProperty({ nullable: true, type: String }) archivedAt: string | null;
  @ApiProperty() examCount: number;
}

class RefDto {
  @ApiProperty() id: string;
  @ApiProperty() label: string;
}

export class ContestDto {
  @ApiProperty() id: string;
  @ApiProperty() agencyId: string;
  @ApiProperty() boardId: string;
  @ApiProperty({ type: RefDto }) agency: RefDto;
  @ApiProperty({ type: RefDto }) board: RefDto;
  @ApiProperty() year: number;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true, type: String }) noticeUrl: string | null;
  @ApiProperty({ nullable: true, type: String }) archivedAt: string | null;
  @ApiProperty({ type: [PositionDto] }) positions: PositionDto[];
  @ApiProperty({ description: 'Exams in all positions' }) examCount: number;
}

export class ExamDto {
  @ApiProperty() id: string;
  @ApiProperty() positionId: string;
  @ApiProperty() contestId: string;
  @ApiProperty({ nullable: true, type: String }) code: string | null;
  @ApiProperty({ example: '2026-08-11' }) date: string;
  @ApiProperty({ enum: QuestionType }) questionType: QuestionType;
  @ApiProperty({ nullable: true, type: Number }) durationMin: number | null;
  @ApiProperty({ nullable: true, type: Number }) totalQuestions: number | null;
  @ApiProperty({ enum: AnswerKeyStatus }) answerKeyStatus: AnswerKeyStatus;
  @ApiProperty({ nullable: true, type: String }) notes: string | null;
  @ApiProperty({ nullable: true, type: String }) archivedAt: string | null;
  @ApiProperty({ description: 'Position name (with specialty)' }) positionLabel: string;
  @ApiProperty({ description: 'Contest name and year' }) contestLabel: string;
  @ApiProperty() boardLabel: string;
  @ApiProperty() agencyLabel: string;
  @ApiProperty({ description: 'Questions linked to this exam' }) questionCount: number;
}
