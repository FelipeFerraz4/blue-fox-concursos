import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { QUIZ_ACCESS_ROLES } from '../auth/roles.constants.js';
import { Roles } from '../auth/roles.decorator.js';
import { CreateCommentDto, UpdateCommentDto, type QuestionCommentDto } from './comments.dto.js';
import { CommentsService } from './comments.service.js';

@ApiTags('comments')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller()
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get('questions/:questionId/comments')
  @ApiOperation({ summary: 'List comments and official explanation for a question' })
  list(@Param('questionId', ParseUUIDPipe) questionId: string): Promise<QuestionCommentDto[]> {
    return this.comments.list(questionId);
  }

  @Post('questions/:questionId/comments')
  @ApiOperation({ summary: 'Add a comment to a question' })
  create(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: KeycloakUser,
  ): Promise<QuestionCommentDto> {
    return this.comments.create(questionId, dto, user);
  }

  @Patch('comments/:id')
  @ApiOperation({ summary: 'Edit own comment or toggle official explanation (admin)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCommentDto,
    @CurrentUser() user: KeycloakUser,
  ): Promise<QuestionCommentDto> {
    return this.comments.update(id, dto, user);
  }

  @Delete('comments/:id')
  @ApiOperation({ summary: 'Delete own comment (or any as admin)' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: KeycloakUser): Promise<{ ok: true }> {
    return this.comments.remove(id, user);
  }
}
