import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../core/services/auth/roles.constants';
import { CommentsService } from '../../../../core/services/comments/comments.service';
import type { QuestionComment } from '../../../model/types/comment.model';
import { MarkdownView } from '../markdown/markdown';

@Component({
  selector: 'app-question-comments',
  imports: [DatePipe, FormsModule, MarkdownView],
  template: `
    <details class="comments-box" (toggle)="onToggle($event)">
      <summary>Comentários ({{ comments().length }})</summary>

      <div class="comments-body">
        @if (loading()) {
          <p class="muted small">Carregando comentários...</p>
        } @else if (comments().length === 0) {
          <p class="muted small">Nenhum comentário ainda. Seja o primeiro a comentar!</p>
        } @else {
          <ul class="comment-list">
            @for (c of comments(); track c.id) {
              <li class="comment-item" [class.official]="c.isOfficialExplanation">
                <div class="comment-head">
                  <div>
                    <strong>{{ c.authorName }}</strong>
                    <span class="muted small"> ({{ c.authorCode }}) · {{ c.createdAt | date: 'dd/MM/yyyy HH:mm' }}</span>
                    @if (c.isOfficialExplanation) {
                      <span class="badge badge-success">Explicação oficial</span>
                    }
                  </div>
                  <div class="comment-actions">
                    @if (isAdmin()) {
                      <button type="button" class="btn btn-ghost btn-sm" (click)="toggleOfficial(c)">
                        {{ c.isOfficialExplanation ? 'Desmarcar oficial' : 'Marcar oficial' }}
                      </button>
                    }
                    @if (isAdmin() || c.userId === currentUserId()) {
                      <button type="button" class="btn btn-ghost btn-sm" (click)="remove(c.id)">Excluir</button>
                    }
                  </div>
                </div>
                <app-markdown [text]="c.body" />
              </li>
            }
          </ul>
        }

        <form class="comment-form" (ngSubmit)="submit()">
          <textarea
            class="input"
            rows="3"
            placeholder="Escreva um comentário ou explicação (aceita Markdown)..."
            [ngModel]="draft()"
            (ngModelChange)="draft.set($event)"
            name="draft"
          ></textarea>
          <div class="comment-submit-row">
            @if (isAdmin()) {
              <label class="check-row">
                <input type="checkbox" [ngModel]="markOfficial()" (ngModelChange)="markOfficial.set($event)" name="markOfficial" />
                <span>Marcar como explicação oficial</span>
              </label>
            }
            <button type="submit" class="btn btn-primary btn-sm" [disabled]="saving() || draft().trim().length < 2">
              {{ saving() ? 'Enviando...' : 'Comentar' }}
            </button>
          </div>
          @if (error()) {
            <p class="alert alert-danger small" role="alert">{{ error() }}</p>
          }
        </form>
      </div>
    </details>
  `,
  styles: `
    .comments-box { background: var(--surface-2); border-radius: 0.5rem; padding: 0.5rem 0.75rem; }
    .comments-box summary { cursor: pointer; font-weight: 600; }
    .comments-body { display: grid; gap: 0.75rem; margin-top: 0.75rem; }
    .comment-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.625rem; }
    .comment-item { padding: 0.625rem; border-radius: 0.5rem; background: var(--surface-1); border: 1px solid var(--border-subtle); display: grid; gap: 0.375rem; }
    .comment-item.official { border-color: var(--success-border); background: var(--success-bg); }
    .comment-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .comment-actions { display: flex; gap: 0.375rem; }
    .comment-form { display: grid; gap: 0.5rem; }
    .comment-submit-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .check-row { display: flex; align-items: center; gap: 0.375rem; cursor: pointer; font-size: 0.875rem; }
    .muted { color: var(--text-muted); }
    .small { font-size: 0.85rem; margin: 0; }
  `,
})
export class QuestionComments {
  private readonly service = inject(CommentsService);
  private readonly auth = inject(AuthService);

  readonly questionId = input.required<string>();

  protected readonly comments = signal<QuestionComment[]>([]);
  protected readonly loading = signal(false);
  protected readonly loaded = signal(false);
  protected readonly draft = signal('');
  protected readonly markOfficial = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly isAdmin = computed(() => this.auth.hasAnyRole([KeycloakRole.QUIZ_ADMIN]));
  protected readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? '');

  constructor() {
    effect(() => {
      const qid = this.questionId();
      if (qid && this.loaded()) {
        void this.load(qid);
      } else {
        this.comments.set([]);
        this.loaded.set(false);
      }
    });
  }

  protected onToggle(event: Event): void {
    const details = event.target as HTMLDetailsElement;
    if (details.open && !this.loaded()) {
      this.loaded.set(true);
      void this.load(this.questionId());
    }
  }

  private async load(questionId: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.comments.set(await this.service.list(questionId));
    } catch {
      this.error.set('Não foi possível carregar os comentários.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async submit(): Promise<void> {
    const body = this.draft().trim();
    if (body.length < 2) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.service.create(this.questionId(), body, this.markOfficial());
      this.draft.set('');
      this.markOfficial.set(false);
      this.loaded.set(true);
      await this.load(this.questionId());
    } catch {
      this.error.set('Não foi possível enviar o comentário.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async toggleOfficial(c: QuestionComment): Promise<void> {
    try {
      await this.service.update(c.id, { isOfficialExplanation: !c.isOfficialExplanation });
      await this.load(this.questionId());
    } catch {
      this.error.set('Não foi possível atualizar o comentário.');
    }
  }

  protected async remove(id: string): Promise<void> {
    try {
      await this.service.remove(id);
      this.comments.update((list) => list.filter((c) => c.id !== id));
    } catch {
      this.error.set('Não foi possível excluir o comentário.');
    }
  }
}
