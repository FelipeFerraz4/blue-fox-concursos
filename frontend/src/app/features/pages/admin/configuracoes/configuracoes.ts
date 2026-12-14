import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CollaborationService } from '../../../../core/services/collaboration/collaboration.service';
import type { ModerationSettings } from '../../../../shared/model/types/collaboration.model';

@Component({
  selector: 'app-admin-configuracoes-page',
  imports: [FormsModule],
  templateUrl: './configuracoes.html',
  styleUrl: './configuracoes.css',
})
export class AdminConfiguracoesPage implements OnInit {
  private readonly collab = inject(CollaborationService);

  protected readonly settings = signal<ModerationSettings>({
    suggestionMode: 'MANUAL',
    suggestionThreshold: 2,
    reportAutoHide: false,
    reportAutoHideThreshold: 3,
  });
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly feedback = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.settings.set(await this.collab.getSettings());
    } catch {
      this.error.set('Não foi possível carregar as configurações.');
    } finally {
      this.loading.set(false);
    }
  }

  protected patch(partial: Partial<ModerationSettings>): void {
    this.settings.update((cur) => ({ ...cur, ...partial }));
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.feedback.set(null);
    this.error.set(null);
    try {
      this.settings.set(await this.collab.updateSettings(this.settings()));
      this.feedback.set('Configurações salvas.');
    } catch {
      this.error.set('Não foi possível salvar as configurações.');
    } finally {
      this.saving.set(false);
    }
  }
}
