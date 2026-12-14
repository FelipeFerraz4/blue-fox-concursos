import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ImportsService } from '../../../../core/services/imports/imports.service';
import { MarkdownView } from '../../../../shared/components/general/markdown/markdown';
import type { ImportBatchDetail, ImportBatchSummary } from '../../../../shared/model/types/import.model';

@Component({
  selector: 'app-admin-lotes-page',
  imports: [MarkdownView],
  templateUrl: './lotes.html',
  styleUrl: './lotes.css',
})
export class AdminLotesPage implements OnInit {
  private readonly imports = inject(ImportsService);
  private readonly route = inject(ActivatedRoute);

  protected readonly batches = signal<ImportBatchSummary[]>([]);
  protected readonly selected = signal<ImportBatchDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly uploadingId = signal<string | null>(null);
  protected readonly feedback = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.loadBatches();
    const loteId = this.route.snapshot.queryParamMap.get('lote') || this.batches()[0]?.id;
    if (loteId) {
      await this.openBatch(loteId);
    }
  }

  protected async loadBatches(): Promise<void> {
    this.loading.set(true);
    try {
      this.batches.set(await this.imports.listBatches('all'));
    } catch {
      this.error.set('Não foi possível carregar os lotes.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async openBatch(id: string): Promise<void> {
    this.error.set(null);
    try {
      this.selected.set(await this.imports.getBatch(id));
    } catch {
      this.error.set('Não foi possível abrir os detalhes do lote.');
    }
  }

  protected async approveAll(id: string): Promise<void> {
    this.busy.set(true);
    this.feedback.set(null);
    this.error.set(null);
    try {
      this.selected.set(await this.imports.approveBatch(id));
      await this.loadBatches();
      this.feedback.set('Lote aprovado e liberado para simulados.');
    } catch {
      this.error.set('Não foi possível aprovar o lote.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async rejectAll(id: string): Promise<void> {
    this.busy.set(true);
    this.feedback.set(null);
    this.error.set(null);
    try {
      this.selected.set(await this.imports.rejectBatch(id));
      await this.loadBatches();
      this.feedback.set('Lote rejeitado.');
    } catch {
      this.error.set('Não foi possível rejeitar o lote.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async reviewQuestion(questionId: string, decision: 'APPROVED' | 'REJECTED'): Promise<void> {
    const batch = this.selected();
    if (!batch) return;
    this.busy.set(true);
    this.feedback.set(null);
    this.error.set(null);
    try {
      this.selected.set(await this.imports.reviewQuestion(batch.id, questionId, decision));
      await this.loadBatches();
    } catch {
      this.error.set('Não foi possível atualizar a questão.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async onUploadImage(questionId: string, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.uploadingId.set(questionId);
    this.feedback.set(null);
    this.error.set(null);
    try {
      const media = await this.imports.uploadMedia(file);
      await this.imports.attachQuestionImage(questionId, media.id, 'statement');
      const current = this.selected();
      if (current) {
        this.selected.set(await this.imports.getBatch(current.id));
        await this.loadBatches();
      }
      this.feedback.set('Imagem anexada à questão.');
    } catch {
      this.error.set('Não foi possível enviar a imagem.');
    } finally {
      this.uploadingId.set(null);
    }
  }

  protected statusLabel(status: string): string {
    switch (status) {
      case 'APPROVED':
        return 'Aprovado';
      case 'REJECTED':
        return 'Rejeitado';
      case 'PARTIAL':
        return 'Parcial';
      case 'ARCHIVED':
        return 'Rejeitada';
      default:
        return 'Pendente';
    }
  }
}
