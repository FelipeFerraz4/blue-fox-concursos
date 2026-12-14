import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CollaborationService } from '../../../../core/services/collaboration/collaboration.service';
import {
  REPORT_CATEGORY_LABELS,
  type QuestionReportView,
  type ReportStatus,
} from '../../../../shared/model/types/collaboration.model';

@Component({
  selector: 'app-admin-relatos-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './relatos.html',
  styleUrl: './relatos.css',
})
export class AdminRelatosPage implements OnInit {
  private readonly collab = inject(CollaborationService);

  protected readonly filter = signal<ReportStatus | ''>('NEW');
  protected readonly items = signal<QuestionReportView[]>([]);
  protected readonly loading = signal(true);
  protected readonly busyId = signal<string | null>(null);
  protected readonly notes = new Map<string, string>();
  protected readonly error = signal<string | null>(null);
  protected readonly categoryLabels = REPORT_CATEGORY_LABELS;

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async setFilter(status: ReportStatus | ''): Promise<void> {
    this.filter.set(status);
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const f = this.filter();
      const rows = await this.collab.listReports(f || undefined);
      this.items.set(rows);
      for (const r of rows) {
        if (!this.notes.has(r.id)) this.notes.set(r.id, r.internalNote ?? '');
      }
    } catch {
      this.error.set('Não foi possível carregar os relatos.');
    } finally {
      this.loading.set(false);
    }
  }

  protected getNote(id: string): string {
    return this.notes.get(id) ?? '';
  }

  protected setNote(id: string, value: string): void {
    this.notes.set(id, value);
  }

  protected async update(id: string, status: ReportStatus, restoreQuestion = false): Promise<void> {
    this.busyId.set(id);
    this.error.set(null);
    try {
      await this.collab.updateReport(id, {
        status,
        internalNote: this.getNote(id),
        restoreQuestion,
      });
      await this.load();
    } catch {
      this.error.set('Não foi possível atualizar o relato.');
    } finally {
      this.busyId.set(null);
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
