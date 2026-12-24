import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CATALOG_EDIT_ROLES, KeycloakRole, QUIZ_ACCESS_ROLES } from '../auth/roles.constants.js';
import { Roles } from '../auth/roles.decorator.js';
import { ArchiveTopicDto, CreateTopicDto, MergeTopicDto, MoveTopicDto, RenameTopicDto, TopicDto } from './topics.dto.js';
import { TopicsService } from './topics.service.js';

// Ler: qualquer papel (filtros dos simulados). Criar, renomear, mover: editor e admin.
// Mesclar, arquivar e excluir: só admin.
@ApiTags('topics')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('topics')
export class TopicsController {
  constructor(private readonly topics: TopicsService) {}

  @Get()
  @ApiOperation({ summary: 'Flat topic list (archived included); the client builds the tree from parentId' })
  @ApiOkResponse({ type: [TopicDto] })
  list(): Promise<TopicDto[]> {
    return this.topics.list();
  }

  @Post()
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: TopicDto })
  @ApiConflictResponse({ description: 'code DUPLICATE: a sibling with the same name exists' })
  create(@Body() dto: CreateTopicDto): Promise<TopicDto> {
    return this.topics.create(dto);
  }

  @Patch(':id')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOperation({ summary: 'Rename (recomputes the path of the whole branch)' })
  @ApiOkResponse({ type: TopicDto })
  @ApiConflictResponse({ description: 'code DUPLICATE' })
  rename(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RenameTopicDto): Promise<TopicDto> {
    return this.topics.rename(id, dto);
  }

  @Post(':id/move')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: TopicDto })
  @ApiBadRequestResponse({ description: 'code INVALID_MOVE: into its own branch' })
  @ApiConflictResponse({ description: 'code DUPLICATE' })
  move(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MoveTopicDto): Promise<TopicDto> {
    return this.topics.move(id, dto);
  }

  @Post(':id/merge')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOperation({ summary: 'Merge into another topic (questions and children go to the target; the source is deleted)' })
  @ApiOkResponse({ type: TopicDto, description: 'The target topic' })
  @ApiBadRequestResponse({ description: 'code INVALID_MERGE' })
  @ApiConflictResponse({ description: 'code DUPLICATE: a child of the source clashes with a child of the target' })
  merge(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MergeTopicDto): Promise<TopicDto> {
    return this.topics.merge(id, dto);
  }

  @Patch(':id/archive')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOkResponse({ type: TopicDto })
  archive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveTopicDto): Promise<TopicDto> {
    return this.topics.setArchived(id, dto.archived);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'code HAS_DEPENDENTS (topics, questions)' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.topics.remove(id);
  }
}
