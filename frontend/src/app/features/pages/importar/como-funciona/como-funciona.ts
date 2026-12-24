import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ImportsService } from '../../../../core/services/imports/imports.service';
import type { ExistingExamItem } from '../../../../shared/model/types/import.model';

@Component({
  selector: 'app-como-importar-page',
  imports: [RouterLink],
  templateUrl: './como-funciona.html',
  styleUrl: './como-funciona.css',
})
export class ComoImportarPage implements OnInit {
  private readonly imports = inject(ImportsService);

  protected readonly exams = signal<ExistingExamItem[]>([]);
  protected readonly loadingExams = signal(true);
  protected readonly topicCount = signal<number | null>(null);
  protected readonly copying = signal(false);
  protected readonly downloading = signal(false);
  protected readonly feedback = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly openStep = signal<number | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const [exams, promptInfo] = await Promise.all([this.imports.listExistingExams(), this.imports.getPrompt()]);
      this.exams.set(exams);
      this.topicCount.set(promptInfo.topicCount);
    } catch {
      this.error.set('Não foi possível carregar as informações de importação.');
    } finally {
      this.loadingExams.set(false);
    }
  }

  protected toggleStep(step: number): void {
    this.openStep.update((cur) => (cur === step ? null : step));
  }

  protected async copyPrompt(): Promise<void> {
    this.copying.set(true);
    this.feedback.set(null);
    this.error.set(null);
    try {
      const { prompt } = await this.imports.getPrompt();
      await navigator.clipboard.writeText(prompt);
      this.feedback.set('Prompt copiado com a árvore de temas atual!');
    } catch {
      this.error.set('Não foi possível copiar o prompt para a área de transferência.');
    } finally {
      this.copying.set(false);
    }
  }

  protected async downloadKit(): Promise<void> {
    this.downloading.set(true);
    this.feedback.set(null);
    this.error.set(null);
    try {
      const blob = await this.imports.downloadKitZip();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kit-importacao-blue-fox.zip';
      a.click();
      URL.revokeObjectURL(url);
      this.feedback.set('Kit (.zip) baixado com a árvore de temas atual.');
    } catch {
      this.error.set('Não foi possível baixar o kit (.zip).');
    } finally {
      this.downloading.set(false);
    }
  }
}
