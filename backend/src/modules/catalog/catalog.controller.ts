import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CATALOG_EDIT_ROLES, KeycloakRole, QUIZ_ACCESS_ROLES } from '../auth/roles.constants.js';
import { Roles } from '../auth/roles.decorator.js';
import { AgenciesService } from './agencies.service.js';
import { BoardsService } from './boards.service.js';
import {
  AgencyDto,
  ArchiveDto,
  BoardDto,
  ContestDto,
  CreateAgencyDto,
  CreateBoardDto,
  CreateContestDto,
  CreateExamDto,
  CreatePositionDto,
  ExamDto,
  PositionDto,
  UpdateAgencyDto,
  UpdateBoardDto,
  UpdateContestDto,
  UpdateExamDto,
  UpdatePositionDto,
} from './catalog.dto.js';
import { ContestsService } from './contests.service.js';
import { ExamsService } from './exams.service.js';

// Permissões: ler = qualquer papel do app (os filtros dos simulados usam estes cadastros);
// criar/editar = editor e admin; arquivar/excluir = só admin. O @Roles do método substitui o da classe.
const DELETE_DOC = { description: 'code HAS_DEPENDENTS (with counts): archive instead' };
const DUPLICATE_DOC = { description: 'code DUPLICATE' };

@ApiTags('catalog')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('catalog/boards')
export class BoardsController {
  constructor(private readonly boards: BoardsService) {}

  @Get()
  @ApiOperation({ summary: 'List exam boards (archived included)' })
  @ApiOkResponse({ type: [BoardDto] })
  list(): Promise<BoardDto[]> {
    return this.boards.list();
  }

  @Post()
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: BoardDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  create(@Body() dto: CreateBoardDto): Promise<BoardDto> {
    return this.boards.create(dto);
  }

  @Patch(':id')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: BoardDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBoardDto): Promise<BoardDto> {
    return this.boards.update(id, dto);
  }

  @Patch(':id/archive')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOkResponse({ type: BoardDto })
  archive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveDto): Promise<BoardDto> {
    return this.boards.setArchived(id, dto.archived);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiNoContentResponse()
  @ApiConflictResponse(DELETE_DOC)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.boards.remove(id);
  }
}

@ApiTags('catalog')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('catalog/agencies')
export class AgenciesController {
  constructor(private readonly agencies: AgenciesService) {}

  @Get()
  @ApiOperation({ summary: 'List agencies (archived included)' })
  @ApiOkResponse({ type: [AgencyDto] })
  list(): Promise<AgencyDto[]> {
    return this.agencies.list();
  }

  @Post()
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: AgencyDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  create(@Body() dto: CreateAgencyDto): Promise<AgencyDto> {
    return this.agencies.create(dto);
  }

  @Patch(':id')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: AgencyDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAgencyDto): Promise<AgencyDto> {
    return this.agencies.update(id, dto);
  }

  @Patch(':id/archive')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOkResponse({ type: AgencyDto })
  archive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveDto): Promise<AgencyDto> {
    return this.agencies.setArchived(id, dto.archived);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiNoContentResponse()
  @ApiConflictResponse(DELETE_DOC)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.agencies.remove(id);
  }
}

@ApiTags('catalog')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('catalog')
export class ContestsController {
  constructor(private readonly contests: ContestsService) {}

  @Get('contests')
  @ApiOperation({ summary: 'List contests with their positions (archived included)' })
  @ApiOkResponse({ type: [ContestDto] })
  list(): Promise<ContestDto[]> {
    return this.contests.list();
  }

  @Post('contests')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: ContestDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  create(@Body() dto: CreateContestDto): Promise<ContestDto> {
    return this.contests.create(dto);
  }

  @Patch('contests/:id')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: ContestDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContestDto): Promise<ContestDto> {
    return this.contests.update(id, dto);
  }

  @Patch('contests/:id/archive')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOkResponse({ type: ContestDto })
  archive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveDto): Promise<ContestDto> {
    return this.contests.setArchived(id, dto.archived);
  }

  @Delete('contests/:id')
  @HttpCode(204)
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiNoContentResponse()
  @ApiConflictResponse(DELETE_DOC)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.contests.remove(id);
  }

  @Post('contests/:id/positions')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOperation({ summary: 'Add a position to a contest' })
  @ApiOkResponse({ type: PositionDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  addPosition(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreatePositionDto): Promise<PositionDto> {
    return this.contests.addPosition(id, dto);
  }

  @Patch('positions/:id')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: PositionDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  updatePosition(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePositionDto): Promise<PositionDto> {
    return this.contests.updatePosition(id, dto);
  }

  @Patch('positions/:id/archive')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOkResponse({ type: PositionDto })
  archivePosition(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveDto): Promise<PositionDto> {
    return this.contests.setPositionArchived(id, dto.archived);
  }

  @Delete('positions/:id')
  @HttpCode(204)
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiNoContentResponse()
  @ApiConflictResponse(DELETE_DOC)
  removePosition(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.contests.removePosition(id);
  }
}

@ApiTags('catalog')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('catalog/exams')
export class ExamsController {
  constructor(private readonly exams: ExamsService) {}

  @Get()
  @ApiOperation({ summary: 'List exams (archived included)' })
  @ApiOkResponse({ type: [ExamDto] })
  list(): Promise<ExamDto[]> {
    return this.exams.list();
  }

  @Post()
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: ExamDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  create(@Body() dto: CreateExamDto): Promise<ExamDto> {
    return this.exams.create(dto);
  }

  @Patch(':id')
  @Roles(...CATALOG_EDIT_ROLES)
  @ApiOkResponse({ type: ExamDto })
  @ApiConflictResponse(DUPLICATE_DOC)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExamDto): Promise<ExamDto> {
    return this.exams.update(id, dto);
  }

  @Patch(':id/archive')
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiOkResponse({ type: ExamDto })
  archive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveDto): Promise<ExamDto> {
    return this.exams.setArchived(id, dto.archived);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(KeycloakRole.QUIZ_ADMIN)
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.exams.remove(id);
  }
}
