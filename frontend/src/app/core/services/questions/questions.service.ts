import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  Question,
  QuestionFilters,
  QuestionPage,
  QuestionPayload,
  QuestionStatus,
} from '../../../shared/model/types/question.model';

export const EMPTY_FILTERS: QuestionFilters = { search: '', topicId: '', examId: '', status: '', type: '', page: 1 };

/** Banco de questões (/api/questions, editor e admin). Guarda os filtros da lista ao abrir uma questão e voltar. */
@Injectable({ providedIn: 'root' })
export class QuestionsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/questions`;

  readonly filters = signal<QuestionFilters>({ ...EMPTY_FILTERS });
  /** Aviso de uma vez só, mostrado na próxima tela (ex.: "Questão excluída." ao voltar para a lista). */
  readonly flash = signal<string | null>(null);

  takeFlash(): string | null {
    const text = this.flash();
    this.flash.set(null);
    return text;
  }

  list(filters: QuestionFilters, pageSize = 20): Promise<QuestionPage> {
    let params = new HttpParams().set('page', filters.page).set('pageSize', pageSize);
    for (const key of ['search', 'topicId', 'examId', 'status', 'type'] as const) {
      const value = filters[key].trim();
      if (value) params = params.set(key, value);
    }
    return firstValueFrom(this.http.get<QuestionPage>(this.base, { params }));
  }

  get(id: string): Promise<Question> {
    return firstValueFrom(this.http.get<Question>(`${this.base}/${id}`));
  }

  save(payload: QuestionPayload, id?: string): Promise<Question> {
    return firstValueFrom(
      id ? this.http.put<Question>(`${this.base}/${id}`, payload) : this.http.post<Question>(this.base, payload),
    );
  }

  setStatus(id: string, status: QuestionStatus): Promise<Question> {
    return firstValueFrom(this.http.patch<Question>(`${this.base}/${id}/status`, { status }));
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.base}/${id}`));
  }
}

export const STATUS_LABEL: Record<QuestionStatus, string> = {
  PENDING: 'Pendente',
  APPROVED: 'Aprovada',
  HIDDEN: 'Oculta',
  ARCHIVED: 'Arquivada',
};
