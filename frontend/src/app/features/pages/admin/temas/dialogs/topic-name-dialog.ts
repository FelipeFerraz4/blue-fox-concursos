import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TopicsStore } from '../../../../../core/services/topics/topics.store';
import { FormDialogBase } from '../../../../../shared/components/general/form-dialog/form-dialog-base';
import { Topic } from '../../../../../shared/model/types/topic.model';

/** Criar tema (raiz ou filho) e renomear. */
@Component({
  selector: 'app-topic-name-dialog',
  imports: [ReactiveFormsModule],
  template: `
    <dialog #dialog class="dialog" [attr.aria-labelledby]="uid + '-title'" (close)="onClosed()">
      <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <h2 [id]="uid + '-title'">{{ editing() ? 'Renomear tema' : parentLabel() ? 'Novo subtema' : 'Novo tema' }}</h2>
        @if (parentLabel(); as p) { <p class="hint">Dentro de <strong>{{ p }}</strong></p> }
        <div class="field">
          <label [for]="uid + '-name'">Nome</label>
          <input [id]="uid + '-name'" class="input" formControlName="name" autocomplete="off" placeholder="Banco de Dados" [attr.aria-invalid]="invalid(form.controls.name)" />
          @if (invalid(form.controls.name)) { <span class="field-error">Informe o nome (até 120 caracteres).</span> }
          @if (editing()) { <span class="hint">O caminho dos subtemas é atualizado junto; as questões continuam ligadas.</span> }
        </div>
        @if (error(); as e) { <p class="alert alert-danger" role="alert">{{ e }}</p> }
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" (click)="cancel()">Cancelar</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ saving() ? 'Salvando…' : 'Salvar' }}</button>
        </div>
      </form>
    </dialog>
  `,
})
export class TopicNameDialog extends FormDialogBase<Topic> {
  private readonly store = inject(TopicsStore);
  private target: { topic: Topic } | { parentId: string | null } = { parentId: null };

  protected readonly parentLabel = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120), Validators.pattern(/\S/)]],
  });

  /** Novo tema: open(null) na raiz, open(pai) para subtema. */
  create(parent: Topic | null): Promise<Topic | null> {
    this.target = { parentId: parent?.id ?? null };
    this.parentLabel.set(parent ? this.store.label(parent.id) : '');
    this.form.reset({ name: '' });
    return this.show(false);
  }

  rename(topic: Topic): Promise<Topic | null> {
    this.target = { topic };
    this.parentLabel.set('');
    this.form.reset({ name: topic.name });
    return this.show(true);
  }

  submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const name = this.form.getRawValue().name.trim();
    const target = this.target;
    void this.persist(() => ('topic' in target ? this.store.rename(target.topic.id, name) : this.store.create(name, target.parentId)));
  }
}
