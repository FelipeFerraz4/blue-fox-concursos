import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CollaborationService } from '../../../../core/services/collaboration/collaboration.service';
import type { SuggestionStatus, TopicSuggestionView } from '../../../../shared/model/types/collaboration.model';

@Component({
  selector: 'app-admin-sugestoes-page',
  imports: [RouterLink],
  templateUrl: './sugestoes.html',
  styleUrl: './sugestoes.css',
})
export class AdminSugestoesPage implements OnInit {
  private readonly collab = inject(CollaborationService);

  protected readonly filter = signal<SuggestionStatus | ''>('PENDING');
  protected readonly items = signal<TopicSuggestionView[]>([]);
  protected readonly loading = signal(true);
  protected readonly busyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async setFilter(status: SuggestionStatus | ''): Promise<void> {
    this.filter.set(status);
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const f = this.filter();
      this.items.set(await this.collab.listSuggestions(f || undefined));
    } catch {
      this.error.set('Não foi possível carregar as sugestões.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async approve(id: string): Promise<void> {
    this.busyId.set(id);
    try {
      await this.collab.approveSuggestion(id);
      await this.load();
    } catch {
      this.error.set('Não foi possível aprovar a sugestão.');
    } finally {
      this.busyId.set(null);
    }
  }

  protected async reject(id: string): Promise<void> {
    this.busyId.set(id);
    try {
      await this.collab.rejectSuggestion(id);
      await this.load();
    } catch {
      this.error.set('Não foi possível rejeitar a sugestão.');
    } finally {
      this.busyId.set(null);
    }
  }

  protected async undo(id: string): Promise<void> {
    this.busyId.set(id);
    try {
      await this.collab.undoSuggestion(id);
      await this.load();
    } catch {
      this.error.set('Não foi possível desfazer a sugestão.');
    } finally {
      this.busyId.set(null);
    }
  }

  protected actionLabel(s: TopicSuggestionView): string {
    if (s.action === 'NEW_TOPIC') {
      return `Novo tema: "${s.newTopicName}"${s.newTopicParentName ? ` sob ${s.newTopicParentName}` : ''}`;
    }
    return `${s.action === 'ADD' ? 'Adicionar' : 'Remover'} tema: ${s.topicName ?? '—'}`;
  }

  protected statusLabel(status: SuggestionStatus): string {
    switch (status) {
      case 'APPROVED':
        return 'Aprovada';
      case 'AUTO_APPROVED':
        return 'Aplicada automaticamente';
      case 'REJECTED':
        return 'Rejeitada';
      case 'UNDONE':
        return 'Desfeita';
      default:
        return 'Pendente';
    }
  }
}
