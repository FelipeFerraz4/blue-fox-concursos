import { Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CollaborationService } from '../../../../core/services/collaboration/collaboration.service';
import { TopicsStore } from '../../../../core/services/topics/topics.store';
import type { SuggestionAction } from '../../../model/types/collaboration.model';
import { TopicPicker } from '../topic-picker/topic-picker';

@Component({
  selector: 'app-suggest-topic-dialog',
  imports: [FormsModule, TopicPicker],
  template: `
    <dialog #dialog class="dialog" (cancel)="onCancel($event)">
      <div class="dialog-head">
        <h2>Sugerir tema</h2>
        <button type="button" class="btn btn-ghost btn-sm" (click)="close()" aria-label="Fechar">✕</button>
      </div>
      <form class="form-stack" (ngSubmit)="submit()">
        <div class="field">
          <label for="sug-action">Ação</label>
          <select id="sug-action" class="input" [ngModel]="action()" (ngModelChange)="action.set($event)" name="action">
            <option value="ADD">Adicionar tema existente</option>
            <option value="REMOVE">Remover tema incorreto</option>
            <option value="NEW_TOPIC">Propor tema novo</option>
          </select>
        </div>

        @if (action() === 'NEW_TOPIC') {
          <div class="field">
            <label for="sug-new-name">Nome do novo tema</label>
            <input id="sug-new-name" class="input" type="text" [ngModel]="newTopicName()" (ngModelChange)="newTopicName.set($event)" name="newTopicName" required />
          </div>
          <div class="field">
            <span class="field-label">Tema pai (opcional)</span>
            <app-topic-picker placeholder="Raiz ou escolha um tema pai..." (picked)="parentTopicId.set($event.id)" />
          </div>
        } @else {
          <div class="field">
            <span class="field-label">Tema</span>
            <app-topic-picker placeholder="Buscar tema..." (picked)="topicId.set($event.id)" />
          </div>
        }

        @if (error()) {
          <div class="alert alert-danger" role="alert">{{ error() }}</div>
        }
        @if (success()) {
          <div class="alert alert-success" role="status">{{ success() }}</div>
        }

        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" (click)="close()">Fechar</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">
            {{ saving() ? 'Enviando...' : 'Enviar sugestão' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class SuggestTopicDialog {
  private readonly collab = inject(CollaborationService);
  private readonly topicsStore = inject(TopicsStore);

  @ViewChild('dialog') private readonly dialogRef?: ElementRef<HTMLDialogElement>;

  private questionId = '';
  protected readonly action = signal<SuggestionAction>('ADD');
  protected readonly topicId = signal<string | null>(null);
  protected readonly parentTopicId = signal<string | null>(null);
  protected readonly newTopicName = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);

  async open(questionId: string): Promise<void> {
    this.questionId = questionId;
    this.action.set('ADD');
    this.topicId.set(null);
    this.parentTopicId.set(null);
    this.newTopicName.set('');
    this.error.set(null);
    this.success.set(null);
    await this.topicsStore.load();
    this.dialogRef?.nativeElement.showModal();
  }

  protected close(): void {
    this.dialogRef?.nativeElement.close();
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected async submit(): Promise<void> {
    this.error.set(null);
    this.success.set(null);
    if (this.action() === 'NEW_TOPIC' && !this.newTopicName().trim()) {
      this.error.set('Informe o nome do novo tema.');
      return;
    }
    if (this.action() !== 'NEW_TOPIC' && !this.topicId()) {
      this.error.set('Selecione um tema.');
      return;
    }

    this.saving.set(true);
    try {
      const res = await this.collab.createSuggestion({
        questionId: this.questionId,
        action: this.action(),
        topicId: this.action() === 'NEW_TOPIC' ? undefined : (this.topicId() ?? undefined),
        newTopicName: this.action() === 'NEW_TOPIC' ? this.newTopicName().trim() : undefined,
        newTopicParentId: this.action() === 'NEW_TOPIC' ? this.parentTopicId() : undefined,
      });
      this.success.set(
        res.status === 'APPROVED' || res.status === 'AUTO_APPROVED'
          ? 'Sugestão aplicada!'
          : 'Sugestão enviada para moderação.',
      );
    } catch {
      this.error.set('Não foi possível enviar a sugestão (talvez você já tenha votado nela).');
    } finally {
      this.saving.set(false);
    }
  }
}
