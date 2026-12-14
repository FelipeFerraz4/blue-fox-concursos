import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../core/services/auth/roles.constants';
import { ImportsService } from '../../../core/services/imports/imports.service';
import type { ImportPreview } from '../../../shared/model/types/import.model';

interface LoadedJsonFile {
  name: string;
  data: unknown;
}

@Component({
  selector: 'app-importar-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './importar.html',
  styleUrl: './importar.css',
})
export class ImportarPage {
  private readonly imports = inject(ImportsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly files = signal<LoadedJsonFile[]>([]);
  protected readonly pastedJson = signal('');
  protected readonly preview = signal<ImportPreview | null>(null);
  protected readonly validating = signal(false);
  protected readonly submitting = signal(false);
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
    this.preview.set(null);
    const loaded: LoadedJsonFile[] = [...this.files()];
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
    this.files.set(loaded);
    input.value = '';
  }

  protected removeFile(index: number): void {
    this.files.update((list) => list.filter((_, i) => i !== index));
    this.preview.set(null);
  }

  protected clearAll(): void {
    this.files.set([]);
    this.pastedJson.set('');
    this.preview.set(null);
    this.error.set(null);
    this.feedback.set(null);
  }

  private collectParts(): unknown[] | null {
    if (this.files().length > 0) {
      return this.files().map((f) => f.data);
    }
    const raw = this.pastedJson().trim();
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

  protected async runPreview(): Promise<void> {
    this.error.set(null);
    this.feedback.set(null);
    const parts = this.collectParts();
    if (!parts) return;

    this.validating.set(true);
    try {
      const res = await this.imports.preview(parts);
      this.preview.set(res);
    } catch {
      this.error.set('Não foi possível validar o arquivo no servidor.');
    } finally {
      this.validating.set(false);
    }
  }

  protected async confirmImport(): Promise<void> {
    const parts = this.collectParts();
    if (!parts) return;

    this.submitting.set(true);
    this.error.set(null);
    try {
      const batch = await this.imports.createImport(parts);
      const isAdmin = this.auth.hasAnyRole([KeycloakRole.QUIZ_ADMIN]);
      await this.router.navigate([isAdmin ? '/admin/lotes' : '/importacoes'], {
        queryParams: { lote: batch.id },
      });
    } catch {
      this.error.set('Erro ao gravar o lote de importação.');
    } finally {
      this.submitting.set(false);
    }
  }
}
