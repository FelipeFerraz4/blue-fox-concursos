import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { AdminDashboard, DueReviews, UserAnalytics } from '../../../shared/model/types/analytics.model';

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/analytics`;

  getMyAnalytics(): Promise<UserAnalytics> {
    return firstValueFrom(this.http.get<UserAnalytics>(`${this.base}/me`));
  }

  getDueReviews(): Promise<DueReviews> {
    return firstValueFrom(this.http.get<DueReviews>(`${this.base}/reviews/due`));
  }

  startDueReviews(): Promise<{ practiceId: string }> {
    return firstValueFrom(this.http.post<{ practiceId: string }>(`${this.base}/reviews/start`, {}));
  }

  getAdminDashboard(): Promise<AdminDashboard> {
    return firstValueFrom(this.http.get<AdminDashboard>(`${this.base}/admin`));
  }
}
