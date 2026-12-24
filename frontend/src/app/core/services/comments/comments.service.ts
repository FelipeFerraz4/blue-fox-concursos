import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { QuestionComment } from '../../../shared/model/types/comment.model';

@Injectable({ providedIn: 'root' })
export class CommentsService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  list(questionId: string): Promise<QuestionComment[]> {
    return firstValueFrom(this.http.get<QuestionComment[]>(`${this.api}/questions/${questionId}/comments`));
  }

  create(questionId: string, body: string, isOfficialExplanation = false): Promise<QuestionComment> {
    return firstValueFrom(
      this.http.post<QuestionComment>(`${this.api}/questions/${questionId}/comments`, {
        body,
        isOfficialExplanation,
      }),
    );
  }

  update(id: string, patch: { body?: string; isOfficialExplanation?: boolean }): Promise<QuestionComment> {
    return firstValueFrom(this.http.patch<QuestionComment>(`${this.api}/comments/${id}`, patch));
  }

  remove(id: string): Promise<{ ok: true }> {
    return firstValueFrom(this.http.delete<{ ok: true }>(`${this.api}/comments/${id}`));
  }
}
