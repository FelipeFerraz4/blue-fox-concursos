import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ImportWizardStore, type LoadedJsonFile } from '../../../core/services/imports/import-wizard.store';
import { ImportsService } from '../../../core/services/imports/imports.service';
import type { ImportPreview } from '../../../shared/model/types/import.model';
import { ImportSteps } from './import-steps/import-steps';

/** Etapa 1 da importação: enviar o arquivo. A conferência e a revisão ficam nas páginas seguintes. */
@Component({
  selector: 'app-importar-page',
  imports: [FormsModule, RouterLink, ImportSteps],
  templateUrl: './importar.html',
  styleUrl: './importar.css',
})
export class ImportarPage {
  private readonly imports = inject(ImportsService);
  private readonly router = inject(Router);
  protected readonly wizard = inject(ImportWizardStore);

  /** Prévia inválida (os erros ficam nesta etapa; a válida segue para a conferência) */
  protected readonly invalidPreview = signal<ImportPreview | null>(null);
  protected readonly validating = signal(false);
  protected readonly copying = signal(false);
  protected readonly feedback = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected async copyPrompt(): Promise<void> {
    this.copying.set(true);
    this.feedback.set(null);
    this.error.set(null);
    try {
      const { prompt, topicCount } = await this.imports.getPrompt();
      await navigator.clipboard.writeText(prompt);
      this.feedback.set(`Prompt copiado (${topicCount} temas ativos incluídos).`);
    } catch {
      this.error.set('Não foi possível copiar o prompt.');
    } finally {
      this.copying.set(false);
    }
  }

  protected async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const selected = Array.from(input.files ?? []);
    if (!selected.length) return;

    this.error.set(null);
    this.invalidPreview.set(null);
    const loaded: LoadedJsonFile[] = [...this.wizard.files()];
    for (const file of selected) {
      try {
        const text = await file.text();
        loaded.push({ name: file.name, data: JSON.parse(text) });
      } catch {
        this.error.set(`O arquivo "${file.name}" não é um JSON válido.`);
        input.value = '';
        return;
      }
    }
    this.wizard.files.set(loaded);
    this.wizard.invalidate();
    input.value = '';
  }

  protected removeFile(index: number): void {
    this.wizard.files.update((list) => list.filter((_, i) => i !== index));
    this.wizard.invalidate();
    this.invalidPreview.set(null);
  }

  protected onPaste(value: string): void {
    this.wizard.pastedJson.set(value);
    this.wizard.invalidate();
    this.invalidPreview.set(null);
  }

  protected clearAll(): void {
    this.wizard.reset();
    this.invalidPreview.set(null);
    this.error.set(null);
    this.feedback.set(null);
  }

  private collectParts(): unknown[] | null {
    const files = this.wizard.files();
    if (files.length > 0) {
      return files.map((f) => f.data);
    }
    const raw = this.wizard.pastedJson().trim();
    if (!raw) {
      this.error.set('Envie um ou mais arquivos .json ou cole o JSON gerado pela IA.');
      return null;
    }
    try {
      return [JSON.parse(raw)];
    } catch {
      this.error.set('O texto colado não é um JSON válido.');
      return null;
    }
  }

  protected async next(): Promise<void> {
    this.error.set(null);
    this.feedback.set(null);
    this.invalidPreview.set(null);
    const parts = this.collectParts();
    if (!parts) return;

    this.validating.set(true);
    try {
      const res = await this.imports.preview(parts);
      if (!res.valid || !res.exam) {
        this.invalidPreview.set(res);
        return;
      }
      this.wizard.startConference(parts, res);
      await this.router.navigate(['/importar/conferir']);
    } catch {
      this.error.set('Não foi possível validar o arquivo no servidor.');
    } finally {
      this.validating.set(false);
    }
  }
}
