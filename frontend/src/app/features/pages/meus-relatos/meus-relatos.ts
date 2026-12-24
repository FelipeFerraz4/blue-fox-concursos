import { Component, OnInit, inject, signal } from '@angular/core';
import { CollaborationService } from '../../../core/services/collaboration/collaboration.service';
import {
  REPORT_CATEGORY_LABELS,
  type QuestionReportView,
  type ReportStatus,
} from '../../../shared/model/types/collaboration.model';

@Component({
  selector: 'app-meus-relatos-page',
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <h1>Meus relatos</h1>
          <p class="lead">Acompanhe o andamento dos problemas que você relatou.</p>
        </div>
      </header>

      @if (error()) {
        <div class="alert alert-danger" role="alert">{{ error() }}</div>
      }

      @if (loading()) {
        <p class="muted">Carregando...</p>
      } @else if (items().length === 0) {
        <div class="card"><p class="muted">Você ainda não enviou nenhum relato.</p></div>
      } @else {
        <div class="list">
          @for (r of items(); track r.id) {
            <article class="card item-card">
              <div class="item-head">
                <span class="badge badge-brand">{{ categoryLabels[r.category] }}</span>
                <span class="badge" [class.badge-warning]="r.status === 'NEW' || r.status === 'IN_REVIEW'" [class.badge-success]="r.status === 'FIXED'">
                  {{ statusLabel(r.status) }}
                </span>
              </div>
              <p>{{ r.message }}</p>
              <p class="muted small">{{ r.questionPreview }}</p>
            </article>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .page { display: grid; gap: 1rem; }
    .lead { margin: 0.25rem 0 0; color: var(--text-muted); }
    .list { display: grid; gap: 0.75rem; }
    .item-card { display: grid; gap: 0.5rem; }
    .item-card p { margin: 0; }
    .item-head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .muted { color: var(--text-muted); }
    .small { font-size: 0.85rem; }
  `,
})
export class MeusRelatosPage implements OnInit {
  private readonly collab = inject(CollaborationService);

  protected readonly items = signal<QuestionReportView[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly categoryLabels = REPORT_CATEGORY_LABELS;

  async ngOnInit(): Promise<void> {
    try {
      this.items.set(await this.collab.listMyReports());
    } catch {
      this.error.set('Não foi possível carregar seus relatos.');
    } finally {
      this.loading.set(false);
    }
  }

  protected statusLabel(status: ReportStatus): string {
    switch (status) {
      case 'IN_REVIEW':
        return 'Em análise';
      case 'FIXED':
        return 'Corrigido';
      case 'DISMISSED':
        return 'Descartado';
      default:
        return 'Novo';
    }
  }
}
