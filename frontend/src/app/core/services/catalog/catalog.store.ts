import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Agency,
  AgencyPayload,
  Board,
  BoardPayload,
  Contest,
  ContestPayload,
  Exam,
  ExamPayload,
  Position,
  PositionPayload,
} from '../../../shared/model/types/catalog.model';
import { CatalogKind, CatalogService } from './catalog.service';

/**
 * Estado dos cadastros em Signals. Os quatro cadastros são pequenos (uso privado), então toda
 * alteração recarrega as listas: as contagens (concursos por banca, provas por cargo…) ficam certas
 * sem lógica duplicada no front. Os métodos de salvar devolvem o item, para o "criar na hora".
 */
@Injectable({ providedIn: 'root' })
export class CatalogStore {
  private readonly api = inject(CatalogService);

  readonly boards = signal<Board[]>([]);
  readonly agencies = signal<Agency[]>([]);
  readonly contests = signal<Contest[]>([]);
  readonly exams = signal<Exam[]>([]);
  readonly loaded = signal(false);

  readonly activeBoards = computed(() => this.boards().filter((b) => !b.archivedAt));
  readonly activeAgencies = computed(() => this.agencies().filter((a) => !a.archivedAt));
  readonly activeContests = computed(() => this.contests().filter((c) => !c.archivedAt));

  async load(): Promise<void> {
    const [boards, agencies, contests, exams] = await Promise.all([
      this.api.boards(),
      this.api.agencies(),
      this.api.contests(),
      this.api.exams(),
    ]);
    this.boards.set(boards);
    this.agencies.set(agencies);
    this.contests.set(contests);
    this.exams.set(exams);
    this.loaded.set(true);
  }

  saveBoard(payload: BoardPayload, id?: string): Promise<Board> {
    return this.afterSave(this.api.saveBoard(payload, id));
  }
  saveAgency(payload: AgencyPayload, id?: string): Promise<Agency> {
    return this.afterSave(this.api.saveAgency(payload, id));
  }
  saveContest(payload: ContestPayload, id?: string): Promise<Contest> {
    return this.afterSave(this.api.saveContest(payload, id));
  }
  savePosition(payload: PositionPayload, target: { contestId: string } | { id: string }): Promise<Position> {
    return this.afterSave(this.api.savePosition(payload, target));
  }
  saveExam(payload: ExamPayload, id?: string): Promise<Exam> {
    return this.afterSave(this.api.saveExam(payload, id));
  }

  async setArchived(kind: CatalogKind, id: string, archived: boolean): Promise<void> {
    await this.afterSave(this.api.setArchived(kind, id, archived));
  }

  async remove(kind: CatalogKind, id: string): Promise<void> {
    await this.afterSave(this.api.remove(kind, id));
  }

  private async afterSave<T>(request: Promise<T>): Promise<T> {
    const result = await request;
    // Recarregar falhar não desfaz o que foi salvo: a lista só fica desatualizada até a próxima ação
    await this.load().catch(() => undefined);
    return result;
  }
}
