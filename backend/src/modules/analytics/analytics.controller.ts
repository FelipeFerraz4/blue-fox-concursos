import { Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { KeycloakRole, QUIZ_ACCESS_ROLES } from '../auth/roles.constants.js';
import { Roles } from '../auth/roles.decorator.js';
import type { AdminDashboardDto, DueReviewsDto, UserAnalyticsDto } from './analytics.dto.js';
import { AnalyticsService } from './analytics.service.js';

@ApiTags('analytics')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get personal performance analytics across topics, boards, types and weeks' })
  getMyAnalytics(@CurrentUser() user: KeycloakUser): Promise<UserAnalyticsDto> {
    return this.analytics.getUserAnalytics(user.sub);
  }

  @Get('reviews/due')
  @ApiOperation({ summary: 'Get due spaced-repetition questions for today' })
  getDueReviews(@CurrentUser() user: KeycloakUser): Promise<DueReviewsDto> {
    return this.analytics.getDueReviews(user.sub);
  }

  @Post('reviews/start')
  @ApiOperation({ summary: 'Start a practice session with due spaced-repetition questions' })
  startDueReviews(@CurrentUser() user: KeycloakUser): Promise<{ practiceId: string }> {
    return this.analytics.startDueReviewPractice(user.sub);
  }

  @Get('admin')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Get admin dashboard metrics (admin only)' })
  getAdminDashboard(): Promise<AdminDashboardDto> {
    return this.analytics.getAdminDashboard();
  }
}
