import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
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

/** Tipos de cadastro que arquivam e excluem pelo mesmo formato de rota. */
export type CatalogKind = 'board' | 'agency' | 'contest' | 'position' | 'exam';

const PATHS: Record<CatalogKind, string> = {
  board: 'boards',
  agency: 'agencies',
  contest: 'contests',
  position: 'positions',
  exam: 'exams',
};

/** Chamadas de /api/catalog. Ler: qualquer papel do app; criar/editar: editor e admin; arquivar/excluir: admin. */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/catalog`;

  boards(): Promise<Board[]> {
    return firstValueFrom(this.http.get<Board[]>(`${this.base}/boards`));
  }
  agencies(): Promise<Agency[]> {
    return firstValueFrom(this.http.get<Agency[]>(`${this.base}/agencies`));
  }
  contests(): Promise<Contest[]> {
    return firstValueFrom(this.http.get<Contest[]>(`${this.base}/contests`));
  }
  exams(): Promise<Exam[]> {
    return firstValueFrom(this.http.get<Exam[]>(`${this.base}/exams`));
  }

  saveBoard(payload: BoardPayload, id?: string): Promise<Board> {
    return this.save<Board>('boards', payload, id);
  }
  saveAgency(payload: AgencyPayload, id?: string): Promise<Agency> {
    return this.save<Agency>('agencies', payload, id);
  }
  saveContest(payload: ContestPayload, id?: string): Promise<Contest> {
    return this.save<Contest>('contests', payload, id);
  }
  saveExam(payload: ExamPayload, id?: string): Promise<Exam> {
    return this.save<Exam>('exams', payload, id);
  }

  /** Cargo novo entra pelo concurso; edição vai direto em /positions/:id. */
  savePosition(payload: PositionPayload, target: { contestId: string } | { id: string }): Promise<Position> {
    return 'id' in target
      ? firstValueFrom(this.http.patch<Position>(`${this.base}/positions/${target.id}`, payload))
      : firstValueFrom(this.http.post<Position>(`${this.base}/contests/${target.contestId}/positions`, payload));
  }

  setArchived(kind: CatalogKind, id: string, archived: boolean): Promise<unknown> {
    return firstValueFrom(this.http.patch(`${this.base}/${PATHS[kind]}/${id}/archive`, { archived }));
  }

  remove(kind: CatalogKind, id: string): Promise<unknown> {
    return firstValueFrom(this.http.delete(`${this.base}/${PATHS[kind]}/${id}`));
  }

  private save<T>(path: string, payload: object, id?: string): Promise<T> {
    return firstValueFrom(
      id ? this.http.patch<T>(`${this.base}/${path}/${id}`, payload) : this.http.post<T>(`${this.base}/${path}`, payload),
    );
  }
}
