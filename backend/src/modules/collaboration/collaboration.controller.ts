import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ReportStatus, SuggestionStatus } from '../../generated/prisma/enums.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { KeycloakRole, QUIZ_ACCESS_ROLES } from '../auth/roles.constants.js';
import { Roles } from '../auth/roles.decorator.js';
import {
  CreateReportDto,
  CreateSuggestionDto,
  UpdateReportDto,
  UpdateSettingsDto,
  type ModerationSettingsDto,
  type PendingCountsDto,
  type QuestionReportViewDto,
  type TopicSuggestionViewDto,
} from './collaboration.dto.js';
import { CollaborationService } from './collaboration.service.js';

@ApiTags('collaboration')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller()
export class CollaborationController {
  constructor(private readonly collab: CollaborationService) {}

  @Get('admin/settings')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Get moderation settings (admin only)' })
  getSettings(): Promise<ModerationSettingsDto> {
    return this.collab.getSettings();
  }

  @Put('admin/settings')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Update moderation settings (admin only)' })
  updateSettings(@Body() dto: UpdateSettingsDto): Promise<ModerationSettingsDto> {
    return this.collab.updateSettings(dto);
  }

  @Get('admin/pending-counts')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Get pending moderation counts for admin badges' })
  getPendingCounts(): Promise<PendingCountsDto> {
    return this.collab.getPendingCounts();
  }

  @Post('suggestions')
  @ApiOperation({ summary: 'Suggest adding, removing or creating a topic for a question' })
  createSuggestion(@Body() dto: CreateSuggestionDto, @CurrentUser() user: KeycloakUser): Promise<TopicSuggestionViewDto> {
    return this.collab.createSuggestion(dto, user);
  }

  @Get('suggestions')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'List topic suggestions (admin only)' })
  listSuggestions(@Query('status') status?: SuggestionStatus): Promise<TopicSuggestionViewDto[]> {
    return this.collab.listSuggestions(status);
  }

  @Post('suggestions/:id/approve')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Approve a topic suggestion (admin only)' })
  approveSuggestion(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: KeycloakUser,
  ): Promise<TopicSuggestionViewDto> {
    return this.collab.approveSuggestion(id, user);
  }

  @Post('suggestions/:id/reject')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Reject a topic suggestion (admin only)' })
  rejectSuggestion(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: KeycloakUser,
  ): Promise<TopicSuggestionViewDto> {
    return this.collab.rejectSuggestion(id, user);
  }

  @Post('suggestions/:id/undo')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Undo an applied topic suggestion (admin only)' })
  undoSuggestion(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: KeycloakUser,
  ): Promise<TopicSuggestionViewDto> {
    return this.collab.undoSuggestion(id, user);
  }

  @Post('reports')
  @ApiOperation({ summary: 'Report an issue on a question' })
  createReport(@Body() dto: CreateReportDto, @CurrentUser() user: KeycloakUser): Promise<QuestionReportViewDto> {
    return this.collab.createReport(dto, user);
  }

  @Get('reports/mine')
  @ApiOperation({ summary: 'List my submitted reports' })
  listMyReports(@CurrentUser() user: KeycloakUser): Promise<QuestionReportViewDto[]> {
    return this.collab.listReports(undefined, user.sub);
  }

  @Get('reports')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'List all question reports (admin only)' })
  listReports(@Query('status') status?: ReportStatus): Promise<QuestionReportViewDto[]> {
    return this.collab.listReports(status);
  }

  @Patch('reports/:id')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Update report status, internal note or restore hidden question (admin only)' })
  updateReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportDto,
    @CurrentUser() user: KeycloakUser,
  ): Promise<QuestionReportViewDto> {
    return this.collab.updateReport(id, dto, user);
  }
}
