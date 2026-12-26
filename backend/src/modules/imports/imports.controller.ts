import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { Roles } from '../auth/roles.decorator.js';
import { KeycloakRole, QUIZ_IMPORT_ROLES } from '../auth/roles.constants.js';
import {
  AttachQuestionImageDto,
  ImportPartsDto,
  RejectBatchDto,
  ReviewBatchQuestionDto,
  type ExistingExamItemDto,
  type ImportBatchDetailDto,
  type ImportBatchSummaryDto,
  type ImportPreviewDto,
} from './imports.dto.js';
import { ImportsService } from './imports.service.js';

@ApiTags('imports')
@ApiBearerAuth()
@Roles(...QUIZ_IMPORT_ROLES)
@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get('prompt')
  @ApiOperation({ summary: 'Generate the AI prompt with the current topics tree' })
  getPrompt(): Promise<{ prompt: string; topicCount: number }> {
    return this.imports.getPrompt();
  }

  @Get('kit.zip')
  @ApiOperation({ summary: 'Download the import kit zip with the current topics tree' })
  async getKitZip(@Res() res: Response): Promise<void> {
    const zip = await this.imports.getKitZip();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="kit-importacao-blue-fox.zip"');
    res.send(zip);
  }

  @Get('exams')
  @ApiOperation({ summary: 'List exams already in the bank (to avoid duplicate imports)' })
  listExistingExams(): Promise<ExistingExamItemDto[]> {
    return this.imports.listExistingExams();
  }

  @Post('preview')
  @ApiOperation({ summary: 'Validate JSON part(s) and preview exam, topics and duplicate matches' })
  preview(@Body() dto: ImportPartsDto): Promise<ImportPreviewDto> {
    return this.imports.preview(dto.parts, dto.exam);
  }

  @Post()
  @ApiOperation({ summary: 'Create an import batch from validated JSON part(s)' })
  create(@Body() dto: ImportPartsDto, @CurrentUser() user: KeycloakUser): Promise<ImportBatchSummaryDto> {
    return this.imports.createImport(dto.parts, user, dto.exam);
  }

  @Get('batches')
  @ApiOperation({ summary: 'List import batches (mine or all for admin)' })
  listBatches(
    @CurrentUser() user: KeycloakUser,
    @Query('scope') scope?: 'mine' | 'all',
  ): Promise<ImportBatchSummaryDto[]> {
    return this.imports.listBatches(user, scope === 'all' ? 'all' : 'mine');
  }

  @Get('batches/:id')
  @ApiOperation({ summary: 'Get import batch details with rendered questions' })
  getBatch(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: KeycloakUser): Promise<ImportBatchDetailDto> {
    return this.imports.getBatch(id, user);
  }

  @Post('questions/:questionId/image')
  @ApiOperation({ summary: 'Attach an uploaded image to a question or its base text' })
  attachImage(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body() dto: AttachQuestionImageDto,
  ): Promise<{ ok: true }> {
    return this.imports.attachQuestionImage(questionId, dto.mediaId, dto.target, dto.caption);
  }

  @Post('batches/:id/approve')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Approve all pending questions in a batch (admin only)' })
  approveBatch(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: KeycloakUser,
  ): Promise<ImportBatchDetailDto> {
    return this.imports.approveBatch(id, user);
  }

  @Post('batches/:id/reject')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Reject all pending questions in a batch (admin only)' })
  rejectBatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectBatchDto,
    @CurrentUser() user: KeycloakUser,
  ): Promise<ImportBatchDetailDto> {
    return this.imports.rejectBatch(id, user, dto.notes);
  }

  @Post('batches/:id/questions/:questionId/review')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Approve or reject a single question in a batch (admin only)' })
  reviewQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body() dto: ReviewBatchQuestionDto,
    @CurrentUser() user: KeycloakUser,
  ): Promise<ImportBatchDetailDto> {
    return this.imports.reviewQuestion(id, questionId, dto.decision, user);
  }
}
