import { Module } from '@nestjs/common';
import { AgenciesService } from './agencies.service.js';
import { BoardsService } from './boards.service.js';
import { AgenciesController, BoardsController, ContestsController, ExamsController } from './catalog.controller.js';
import { ContestsService } from './contests.service.js';
import { ExamsService } from './exams.service.js';

/** Cadastros (fase 2): bancas, órgãos, concursos + cargos, provas. */
@Module({
  controllers: [BoardsController, AgenciesController, ContestsController, ExamsController],
  providers: [BoardsService, AgenciesService, ContestsService, ExamsService],
  exports: [BoardsService, AgenciesService, ContestsService, ExamsService],
})
export class CatalogModule {}
