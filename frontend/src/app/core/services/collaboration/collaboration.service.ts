import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  ModerationSettings,
  PendingCounts,
  QuestionReportView,
  ReportCategory,
  ReportStatus,
  SuggestionAction,
  SuggestionStatus,
  TopicSuggestionView,
} from '../../../shared/model/types/collaboration.model';

@Injectable({ providedIn: 'root' })
export class CollaborationService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  getSettings(): Promise<ModerationSettings> {
    return firstValueFrom(this.http.get<ModerationSettings>(`${this.api}/admin/settings`));
  }

  updateSettings(settings: ModerationSettings): Promise<ModerationSettings> {
    return firstValueFrom(this.http.put<ModerationSettings>(`${this.api}/admin/settings`, settings));
  }

  getPendingCounts(): Promise<PendingCounts> {
    return firstValueFrom(this.http.get<PendingCounts>(`${this.api}/admin/pending-counts`));
  }

  createSuggestion(body: {
    questionId: string;
    action: SuggestionAction;
    topicId?: string;
    newTopicName?: string;
    newTopicParentId?: string | null;
  }): Promise<TopicSuggestionView> {
    return firstValueFrom(this.http.post<TopicSuggestionView>(`${this.api}/suggestions`, body));
  }

  listSuggestions(status?: SuggestionStatus): Promise<TopicSuggestionView[]> {
    return firstValueFrom(
      this.http.get<TopicSuggestionView[]>(`${this.api}/suggestions`, status ? { params: { status } } : undefined),
    );
  }

  approveSuggestion(id: string): Promise<TopicSuggestionView> {
    return firstValueFrom(this.http.post<TopicSuggestionView>(`${this.api}/suggestions/${id}/approve`, {}));
  }

  rejectSuggestion(id: string): Promise<TopicSuggestionView> {
    return firstValueFrom(this.http.post<TopicSuggestionView>(`${this.api}/suggestions/${id}/reject`, {}));
  }

  undoSuggestion(id: string): Promise<TopicSuggestionView> {
    return firstValueFrom(this.http.post<TopicSuggestionView>(`${this.api}/suggestions/${id}/undo`, {}));
  }

  createReport(body: { questionId: string; category: ReportCategory; message: string }): Promise<QuestionReportView> {
    return firstValueFrom(this.http.post<QuestionReportView>(`${this.api}/reports`, body));
  }

  listMyReports(): Promise<QuestionReportView[]> {
    return firstValueFrom(this.http.get<QuestionReportView[]>(`${this.api}/reports/mine`));
  }

  listReports(status?: ReportStatus): Promise<QuestionReportView[]> {
    return firstValueFrom(
      this.http.get<QuestionReportView[]>(`${this.api}/reports`, status ? { params: { status } } : undefined),
    );
  }

  updateReport(
    id: string,
    body: { status: ReportStatus; internalNote?: string; restoreQuestion?: boolean },
  ): Promise<QuestionReportView> {
    return firstValueFrom(this.http.patch<QuestionReportView>(`${this.api}/reports/${id}`, body));
  }
}
