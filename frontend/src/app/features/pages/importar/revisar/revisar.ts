import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../core/services/auth/roles.constants';
import { SPHERE_LABEL } from '../../../../core/services/catalog/catalog-labels';
import { ImportWizardStore } from '../../../../core/services/imports/import-wizard.store';
import { ImportsService } from '../../../../core/services/imports/imports.service';
import { ImportSteps } from '../import-steps/import-steps';

/** Etapa 3 da importação: só mostra o que vai ser gravado. Para mudar algo, volta para a conferência. */
@Component({
  selector: 'app-importar-revisar-page',
  imports: [RouterLink, ImportSteps],
  templateUrl: './revisar.html',
  styleUrl: './revisar.css',
})
export class ImportarRevisarPage implements OnInit {
  private readonly imports = inject(ImportsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly wizard = inject(ImportWizardStore);

  protected readonly sphereLabel = SPHERE_LABEL;
  protected readonly preview = this.wizard.finalPreview;
  protected readonly newTopics = computed(() => (this.preview()?.topics ?? []).filter((t) => t.isNew));
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    if (!this.preview()) {
      void this.router.navigate([this.wizard.form() ? '/importar/conferir' : '/importar']);
    }
  }

  protected formatDate(date: string | null): string {
    if (!date) return 'Sem data';
    const [y, m, d] = date.split('-');
    return `${d}/${m}/${y}`;
  }

  protected async confirm(): Promise<void> {
    const parts = this.wizard.parts();
    if (!parts) return;
    this.submitting.set(true);
    this.error.set(null);
    try {
      const batch = await this.imports.createImport(parts, this.wizard.overrides());
      this.wizard.reset();
      const isAdmin = this.auth.hasAnyRole([KeycloakRole.QUIZ_ADMIN]);
      await this.router.navigate([isAdmin ? '/admin/lotes' : '/importacoes'], { queryParams: { lote: batch.id } });
    } catch {
      this.error.set('Erro ao gravar o lote de importação.');
    } finally {
      this.submitting.set(false);
    }
  }
}
