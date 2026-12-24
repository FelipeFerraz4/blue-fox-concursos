import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  CreatePracticeRequest,
  CustomPracticeFilters,
  PracticeDetail,
  PracticeOptions,
  PracticeSummary,
} from '../../../shared/model/types/practice.model';

@Injectable({ providedIn: 'root' })
export class PracticeService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/practice`;

  getOptions(): Promise<PracticeOptions> {
    return firstValueFrom(this.http.get<PracticeOptions>(`${this.base}/options`));
  }

  countCustom(filters: CustomPracticeFilters): Promise<{ count: number }> {
    return firstValueFrom(this.http.post<{ count: number }>(`${this.base}/count`, filters));
  }

  create(req: CreatePracticeRequest): Promise<PracticeDetail> {
    return firstValueFrom(this.http.post<PracticeDetail>(this.base, req));
  }

  list(): Promise<PracticeSummary[]> {
    return firstValueFrom(this.http.get<PracticeSummary[]>(this.base));
  }

  getById(id: string): Promise<PracticeDetail> {
    return firstValueFrom(this.http.get<PracticeDetail>(`${this.base}/${id}`));
  }

  answerQuestion(
    practiceId: string,
    questionId: string,
    body: { selectedAnswer?: string | null; flaggedForReview?: boolean; timeSpentSec?: number },
  ): Promise<{
    selectedAnswer: string | null;
    flaggedForReview: boolean;
    timeSpentSec: number;
    revealed: boolean;
    answer: string | null;
    isCorrect: boolean | null;
    explanation: string | null;
  }> {
    return firstValueFrom(this.http.patch<{
      selectedAnswer: string | null;
      flaggedForReview: boolean;
      timeSpentSec: number;
      revealed: boolean;
      answer: string | null;
      isCorrect: boolean | null;
      explanation: string | null;
    }>(`${this.base}/${practiceId}/questions/${questionId}`, body));
  }

  finish(id: string): Promise<PracticeDetail> {
    return firstValueFrom(this.http.post<PracticeDetail>(`${this.base}/${id}/finish`, {}));
  }

  retryWrong(id: string): Promise<PracticeDetail> {
    return firstValueFrom(this.http.post<PracticeDetail>(`${this.base}/${id}/retry-wrong`, {}));
  }
}
