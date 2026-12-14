import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { QUIZ_ACCESS_ROLES } from '../auth/roles.constants.js';
import { Roles } from '../auth/roles.decorator.js';
import {
  AnswerPracticeQuestionDto,
  CreatePracticeDto,
  CustomPracticeFiltersDto,
  type PracticeDetailDto,
  type PracticeOptionsDto,
  type PracticeSummaryDto,
} from './practice.dto.js';
import { PracticeService } from './practice.service.js';

@ApiTags('practice')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('practice')
export class PracticeController {
  constructor(private readonly practice: PracticeService) {}

  @Get('options')
  @ApiOperation({ summary: 'List available exams and filter options for practice sessions' })
  getOptions(@CurrentUser() user: KeycloakUser): Promise<PracticeOptionsDto> {
    return this.practice.getOptions(user);
  }

  @Post('count')
  @ApiOperation({ summary: 'Count matching questions for custom practice filters' })
  countCustom(@Body() filters: CustomPracticeFiltersDto, @CurrentUser() user: KeycloakUser): Promise<{ count: number }> {
    return this.practice.countCustom(filters, user);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new practice exam (original exam or custom filters)' })
  create(@Body() dto: CreatePracticeDto, @CurrentUser() user: KeycloakUser): Promise<PracticeDetailDto> {
    return this.practice.create(dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'List my practice exams' })
  list(@CurrentUser() user: KeycloakUser): Promise<PracticeSummaryDto[]> {
    return this.practice.list(user.sub);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a practice exam with questions and results' })
  getById(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: KeycloakUser): Promise<PracticeDetailDto> {
    return this.practice.getById(id, user.sub);
  }

  @Patch(':id/questions/:questionId')
  @ApiOperation({ summary: 'Save answer, review flag or elapsed time for a question' })
  answerQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body() dto: AnswerPracticeQuestionDto,
    @CurrentUser() user: KeycloakUser,
  ) {
    return this.practice.answerQuestion(id, questionId, dto, user.sub);
  }

  @Post(':id/finish')
  @ApiOperation({ summary: 'Finish a practice exam and compute score and topic breakdown' })
  finish(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: KeycloakUser): Promise<PracticeDetailDto> {
    return this.practice.finish(id, user.sub);
  }

  @Post(':id/retry-wrong')
  @ApiOperation({ summary: 'Create a new practice exam with only wrong questions from a finished one' })
  retryWrong(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: KeycloakUser): Promise<PracticeDetailDto> {
    return this.practice.retryWrong(id, user.sub);
  }
}
