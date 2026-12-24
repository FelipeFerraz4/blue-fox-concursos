import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnalyticsService } from '../../../../core/services/analytics/analytics.service';
import type { AdminDashboard } from '../../../../shared/model/types/analytics.model';

@Component({
  selector: 'app-admin-painel-page',
  imports: [RouterLink],
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <h1>Painel do admin</h1>
          <p class="lead">Visão geral do banco de questões, cobertura de temas e filas de moderação.</p>
        </div>
      </header>

      @if (error()) {
        <div class="alert alert-danger" role="alert">{{ error() }}</div>
      }

      @if (loading()) {
        <p class="muted">Carregando...</p>
      } @else if (data(); as d) {
        <section class="card summary-grid">
          <a class="stat-link" routerLink="/admin/lotes">
            <strong>{{ d.pendingBatches }}</strong><span>Lotes pendentes</span>
          </a>
          <a class="stat-link" routerLink="/admin/relatos">
            <strong>{{ d.pendingReports }}</strong><span>Relatos abertos</span>
          </a>
          <a class="stat-link" routerLink="/admin/sugestoes">
            <strong>{{ d.pendingSuggestions }}</strong><span>Sugestões pendentes</span>
          </a>
          <a class="stat-link" routerLink="/admin/sugestoes">
            <strong>{{ d.autoApprovedSuggestions }}</strong><span>Sugestões autoaplicadas</span>
          </a>
        </section>

        <div class="grid-2">
          <section class="card">
            <h2>Questões por status</h2>
            <ul class="simple-list">
              @for (s of d.questionsByStatus; track s.status) {
                <li><span>{{ statusLabel(s.status) }}</span><strong>{{ s.count }}</strong></li>
              }
            </ul>
          </section>

          <section class="card">
            <h2>Questões por banca</h2>
            <ul class="simple-list">
              @for (b of d.questionsByBoard; track b.board) {
                <li><span>{{ b.board }}</span><strong>{{ b.count }}</strong></li>
              }
            </ul>
          </section>
        </div>

        <section class="card">
          <h2>Temas com menos questões</h2>
          <ul class="simple-list">
            @for (t of d.lowCoverageTopics; track t.id) {
              <li><span>{{ t.name }}</span><span class="badge badge-brand">{{ t.questionCount }} questões</span></li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: `
    .page { display: grid; gap: 1rem; }
    .lead { margin: 0.25rem 0 0; color: var(--text-muted); }
    .summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
    @media (min-width: 640px) { .summary-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
    .stat-link { display: grid; gap: 0.125rem; text-decoration: none; color: inherit; }
    .stat-link strong { font-size: 1.4rem; color: var(--link); }
    .stat-link span { font-size: 0.85rem; color: var(--text-muted); }
    .simple-list { list-style: none; padding: 0; margin: 0.5rem 0 0; display: grid; gap: 0.5rem; }
    .simple-list li { display: flex; justify-content: space-between; align-items: center; }
    .muted { color: var(--text-muted); }
  `,
})
export class AdminPainelPage implements OnInit {
  private readonly analytics = inject(AnalyticsService);
  protected readonly data = signal<AdminDashboard | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.data.set(await this.analytics.getAdminDashboard());
    } catch {
      this.error.set('Não foi possível carregar o painel.');
    } finally {
      this.loading.set(false);
    }
  }

  protected statusLabel(status: string): string {
    switch (status) {
      case 'APPROVED':
        return 'Aprovadas';
      case 'PENDING':
        return 'Pendentes';
      case 'HIDDEN':
        return 'Ocultas';
      default:
        return 'Arquivadas';
    }
  }
}
