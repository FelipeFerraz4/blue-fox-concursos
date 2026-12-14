import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AnalyticsService } from '../../../core/services/analytics/analytics.service';
import { AuthService } from '../../../core/services/auth/auth.service';
import { roleLabel } from '../../../core/services/auth/roles.constants';
import { MeService } from '../../../core/services/me/me.service';

@Component({
  selector: 'app-inicio',
  imports: [DatePipe, RouterLink],
  templateUrl: './inicio.html',
  styleUrl: './inicio.css',
})
export class InicioPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly analytics = inject(AnalyticsService);
  private readonly router = inject(Router);
  protected readonly meService = inject(MeService);
  protected readonly firstName = computed(() => this.auth.currentUser()?.firstName ?? '');
  protected readonly role = computed(() => roleLabel(this.auth.currentUser()?.roles ?? []));
  protected readonly dueCount = signal<number | null>(null);
  protected readonly startingReview = signal(false);

  async ngOnInit(): Promise<void> {
    try {
      const due = await this.analytics.getDueReviews();
      this.dueCount.set(due.count);
    } catch {
      this.dueCount.set(0);
    }
  }

  protected async startReview(): Promise<void> {
    this.startingReview.set(true);
    try {
      const { practiceId } = await this.analytics.startDueReviews();
      await this.router.navigate(['/simulados', practiceId]);
    } finally {
      this.startingReview.set(false);
    }
  }
}
