import { Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CollaborationService } from '../../../../core/services/collaboration/collaboration.service';
import { REPORT_CATEGORY_LABELS, type ReportCategory } from '../../../model/types/collaboration.model';

@Component({
  selector: 'app-report-question-dialog',
  imports: [FormsModule],
  template: `
    <dialog #dialog class="dialog" (cancel)="onCancel($event)">
      <div class="dialog-head">
        <h2>Relatar problema</h2>
        <button type="button" class="btn btn-ghost btn-sm" (click)="close()" aria-label="Fechar">✕</button>
      </div>
      <form class="form-stack" (ngSubmit)="submit()">
        <div class="field">
          <label for="rep-cat">Categoria</label>
          <select id="rep-cat" class="input" [ngModel]="category()" (ngModelChange)="category.set($event)" name="category">
            @for (cat of categories; track cat.value) {
              <option [value]="cat.value">{{ cat.label }}</option>
            }
          </select>
        </div>

        <div class="field">
          <label for="rep-msg">O que está errado?</label>
          <textarea id="rep-msg" class="input" rows="4" [ngModel]="message()" (ngModelChange)="message.set($event)" name="message" required placeholder="Descreva o problema..."></textarea>
        </div>

        @if (error()) {
          <div class="alert alert-danger" role="alert">{{ error() }}</div>
        }
        @if (success()) {
          <div class="alert alert-success" role="status">{{ success() }}</div>
        }

        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" (click)="close()">Fechar</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">
            {{ saving() ? 'Enviando...' : 'Enviar relato' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class ReportQuestionDialog {
  private readonly collab = inject(CollaborationService);

  @ViewChild('dialog') private readonly dialogRef?: ElementRef<HTMLDialogElement>;

  protected readonly categories = (Object.entries(REPORT_CATEGORY_LABELS) as [ReportCategory, string][]).map(
    ([value, label]) => ({ value, label }),
  );

  private questionId = '';
  protected readonly category = signal<ReportCategory>('WRONG_ANSWER');
  protected readonly message = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);

  open(questionId: string): void {
    this.questionId = questionId;
    this.category.set('WRONG_ANSWER');
    this.message.set('');
    this.error.set(null);
    this.success.set(null);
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
    if (this.message().trim().length < 3) {
      this.error.set('Descreva o problema com pelo menos 3 caracteres.');
      return;
    }

    this.saving.set(true);
    try {
      await this.collab.createReport({
        questionId: this.questionId,
        category: this.category(),
        message: this.message().trim(),
      });
      this.success.set('Relato enviado! Obrigado por ajudar a melhorar o banco.');
      this.message.set('');
    } catch {
      this.error.set('Não foi possível enviar o relato.');
    } finally {
      this.saving.set(false);
    }
  }
}
