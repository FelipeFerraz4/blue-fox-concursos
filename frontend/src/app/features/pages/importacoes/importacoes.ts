import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ImportsService } from '../../../core/services/imports/imports.service';
import { MarkdownView } from '../../../shared/components/general/markdown/markdown';
import type { ImportBatchDetail, ImportBatchSummary } from '../../../shared/model/types/import.model';

@Component({
  selector: 'app-importacoes-page',
  imports: [RouterLink, MarkdownView],
  templateUrl: './importacoes.html',
  styleUrl: './importacoes.css',
})
export class ImportacoesPage implements OnInit {
  private readonly imports = inject(ImportsService);
  private readonly route = inject(ActivatedRoute);

  protected readonly batches = signal<ImportBatchSummary[]>([]);
  protected readonly selected = signal<ImportBatchDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly uploadingId = signal<string | null>(null);
  protected readonly feedback = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.loadBatches();
    const loteId = this.route.snapshot.queryParamMap.get('lote');
    if (loteId) {
      await this.openBatch(loteId);
    }
  }

  protected async loadBatches(): Promise<void> {
    this.loading.set(true);
    try {
      this.batches.set(await this.imports.listBatches('mine'));
    } catch {
      this.error.set('Não foi possível carregar seus lotes.');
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

  protected async onUploadImage(questionId: string, target: 'statement' | 'baseText', event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.uploadingId.set(questionId);
    this.feedback.set(null);
    this.error.set(null);
    try {
      const media = await this.imports.uploadMedia(file);
      await this.imports.attachQuestionImage(questionId, media.id, target);
      const current = this.selected();
      if (current) {
        this.selected.set(await this.imports.getBatch(current.id));
        await this.loadBatches();
      }
      this.feedback.set('Imagem anexada à questão.');
    } catch {
      this.error.set('Não foi possível enviar a imagem (PNG, JPG, WebP ou GIF até 5 MB).');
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
      default:
        return 'Pendente';
    }
  }
}
