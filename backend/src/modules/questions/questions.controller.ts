import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { CATALOG_EDIT_ROLES, KeycloakRole } from '../auth/roles.constants.js';
import { Roles } from '../auth/roles.decorator.js';
import {
  ListQuestionsQuery,
  QuestionDto,
  QuestionPageDto,
  QuestionStatusDto,
  SaveQuestionDto,
} from './questions.dto.js';
import { QuestionsService } from './questions.service.js';

const SAVE_ERRORS = {
  bad: { description: 'code INVALID_QUESTION (rule broken) or PARENT_ARCHIVED' },
  conflict: { description: 'code DUPLICATE_QUESTION (with existingId) or DUPLICATE (question number taken in the exam)' },
};

// Painel do banco de questões: editor e admin. Quem só faz simulados recebe as questões pela fase 5.
// Status (aprovar, esconder, arquivar) e excluir: só admin.
@ApiTags('questions')
@ApiBearerAuth()
@Roles(...CATALOG_EDIT_ROLES)
@Controller('questions')
export class QuestionsController {
  constructor(private readonly questions: QuestionsService) {}

  @Get()
  @ApiOperation({ summary: 'Paginated list; with examId the order is the question number in that exam' })
  @ApiOkResponse({ type: QuestionPageDto })
  list(@Query() query: ListQuestionsQuery): Promise<QuestionPageDto> {
    return this.questions.list(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: QuestionDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<QuestionDto> {
    return this.questions.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create (admin: APPROVED; editor: PENDING)' })
  @ApiOkResponse({ type: QuestionDto })
  @ApiBadRequestResponse(SAVE_ERRORS.bad)
  @ApiConflictResponse(SAVE_ERRORS.conflict)
  create(@CurrentUser() user: KeycloakUser, @Body() dto: SaveQuestionDto): Promise<QuestionDto> {
    return this.questions.create(dto, { sub: user.sub, roles: user.roles });
  }

  @Put(':id')
  @ApiOperation({ summary: 'Save the whole question (alternatives, topics and exam links are replaced)' })
  @ApiOkResponse({ type: QuestionDto })
  @ApiBadRequestResponse(SAVE_ERRORS.bad)
  @ApiConflictResponse(SAVE_ERRORS.conflict)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveQuestionDto): Promise<QuestionDto> {
    return this.questions.update(id, dto);
  }

  @Patch(':id/status')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOkResponse({ type: QuestionDto })
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: QuestionStatusDto): Promise<QuestionDto> {
    return this.questions.setStatus(id, dto.status);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.questions.remove(id);
  }
}
