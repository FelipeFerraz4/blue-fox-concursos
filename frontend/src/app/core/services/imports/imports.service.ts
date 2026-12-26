import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  ExistingExamItem,
  ImportBatchDetail,
  ImportBatchSummary,
  ImportExamOverrides,
  ImportPreview,
  MediaAsset,
} from '../../../shared/model/types/import.model';

@Injectable({ providedIn: 'root' })
export class ImportsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/imports`;

  getPrompt(): Promise<{ prompt: string; topicCount: number }> {
    return firstValueFrom(this.http.get<{ prompt: string; topicCount: number }>(`${this.base}/prompt`));
  }

  downloadKitZip(): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.base}/kit.zip`, { responseType: 'blob' }));
  }

  listExistingExams(): Promise<ExistingExamItem[]> {
    return firstValueFrom(this.http.get<ExistingExamItem[]>(`${this.base}/exams`));
  }

  preview(parts: unknown[], exam?: ImportExamOverrides): Promise<ImportPreview> {
    return firstValueFrom(this.http.post<ImportPreview>(`${this.base}/preview`, exam ? { parts, exam } : { parts }));
  }

  createImport(parts: unknown[], exam?: ImportExamOverrides): Promise<ImportBatchSummary> {
    return firstValueFrom(this.http.post<ImportBatchSummary>(this.base, exam ? { parts, exam } : { parts }));
  }

  listBatches(scope: 'mine' | 'all' = 'mine'): Promise<ImportBatchSummary[]> {
    return firstValueFrom(this.http.get<ImportBatchSummary[]>(`${this.base}/batches`, { params: { scope } }));
  }

  getBatch(id: string): Promise<ImportBatchDetail> {
    return firstValueFrom(this.http.get<ImportBatchDetail>(`${this.base}/batches/${id}`));
  }

  uploadMedia(file: File): Promise<MediaAsset> {
    const form = new FormData();
    form.append('file', file);
    return firstValueFrom(this.http.post<MediaAsset>(`${environment.apiUrl}/media`, form));
  }

  attachQuestionImage(
    questionId: string,
    mediaId: string,
    target: 'statement' | 'baseText',
    caption?: string,
  ): Promise<{ ok: true }> {
    return firstValueFrom(
      this.http.post<{ ok: true }>(`${this.base}/questions/${questionId}/image`, { mediaId, target, caption }),
    );
  }

  approveBatch(id: string): Promise<ImportBatchDetail> {
    return firstValueFrom(this.http.post<ImportBatchDetail>(`${this.base}/batches/${id}/approve`, {}));
  }

  rejectBatch(id: string, notes?: string): Promise<ImportBatchDetail> {
    return firstValueFrom(this.http.post<ImportBatchDetail>(`${this.base}/batches/${id}/reject`, { notes }));
  }

  reviewQuestion(batchId: string, questionId: string, decision: 'APPROVED' | 'REJECTED'): Promise<ImportBatchDetail> {
    return firstValueFrom(
      this.http.post<ImportBatchDetail>(`${this.base}/batches/${batchId}/questions/${questionId}/review`, { decision }),
    );
  }
}
