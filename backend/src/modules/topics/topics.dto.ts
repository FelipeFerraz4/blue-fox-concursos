import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, Length, ValidateIf } from 'class-validator';

export class CreateTopicDto {
  @ApiProperty({ example: 'Banco de Dados' })
  @IsString()
  @Length(1, 120)
  name: string;

  @ApiPropertyOptional({ nullable: true, description: 'Parent topic; null/absent = root' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  parentId?: string | null;
}

export class RenameTopicDto {
  @ApiProperty()
  @IsString()
  @Length(1, 120)
  name: string;
}

export class MoveTopicDto {
  @ApiProperty({ nullable: true, type: String, description: 'New parent; null = move to the root' })
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  parentId: string | null;
}

export class MergeTopicDto {
  @ApiProperty({ description: 'Topic that receives the questions and children; the source is deleted' })
  @IsUUID()
  targetId: string;
}

export class ArchiveTopicDto {
  @ApiProperty()
  @IsBoolean()
  archived: boolean;
}

export class TopicDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() slug: string;
  @ApiProperty({ nullable: true, type: String }) parentId: string | null;
  @ApiProperty({ example: 'ti/banco-de-dados/sql' }) path: string;
  @ApiProperty() depth: number;
  @ApiProperty() order: number;
  @ApiProperty({ nullable: true, type: String }) archivedAt: string | null;
  @ApiProperty() childCount: number;
  @ApiProperty({ description: 'Questions linked directly to this topic' }) questionCount: number;
  @ApiProperty({ description: 'Distinct non-archived questions in the whole branch' }) branchQuestionCount: number;
}
