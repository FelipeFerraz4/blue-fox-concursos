import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { QUESTION_TYPE_LABEL } from '../../../../../core/services/catalog/catalog-labels';
import { CatalogStore } from '../../../../../core/services/catalog/catalog.store';
import { Board, QuestionType } from '../../../../../shared/model/types/catalog.model';
import { FormDialogBase, orNull } from '../../../../../shared/components/general/form-dialog/form-dialog-base';

@Component({
  selector: 'app-board-dialog',
  imports: [ReactiveFormsModule],
  template: `
    <dialog #dialog class="dialog" [attr.aria-labelledby]="uid + '-title'" (close)="onClosed()">
      <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <h2 [id]="uid + '-title'">{{ editing() ? 'Editar banca' : 'Nova banca' }}</h2>
        <div class="grid-2">
          <div class="field">
            <label [for]="uid + '-acronym'">Sigla</label>
            <input [id]="uid + '-acronym'" class="input" formControlName="acronym" autocomplete="off" placeholder="Cesgranrio" [attr.aria-invalid]="invalid(form.controls.acronym)" />
            @if (invalid(form.controls.acronym)) { <span class="field-error">Informe a sigla (até 30 caracteres).</span> }
          </div>
          <div class="field">
            <label [for]="uid + '-name'">Nome</label>
            <input [id]="uid + '-name'" class="input" formControlName="name" autocomplete="off" placeholder="Fundação Cesgranrio" [attr.aria-invalid]="invalid(form.controls.name)" />
            @if (invalid(form.controls.name)) { <span class="field-error">Informe o nome (2 a 120 caracteres).</span> }
          </div>
        </div>
        <div class="field">
          <label [for]="uid + '-website'">Site <span class="hint">(opcional)</span></label>
          <input [id]="uid + '-website'" class="input" type="url" inputmode="url" formControlName="website" autocomplete="off" placeholder="https://" [attr.aria-invalid]="invalid(form.controls.website)" />
          @if (invalid(form.controls.website)) { <span class="field-error">Use um endereço completo, começando com https://</span> }
        </div>
        <fieldset class="field">
          <legend>Tipo de questão padrão</legend>
          <div class="choices">
            @for (t of types; track t) {
              <label><input type="radio" formControlName="defaultQuestionType" [value]="t" /> {{ typeLabel[t] }}</label>
            }
          </div>
          <span class="hint">As provas novas desta banca já vêm com este tipo.</span>
        </fieldset>
        @if (error(); as e) { <p class="alert alert-danger" role="alert">{{ e }}</p> }
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" (click)="cancel()">Cancelar</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ saving() ? 'Salvando…' : 'Salvar' }}</button>
        </div>
      </form>
    </dialog>
  `,
})
export class BoardDialog extends FormDialogBase<Board> {
  private readonly store = inject(CatalogStore);
  private target: Board | null = null;

  protected readonly types: QuestionType[] = ['MULTIPLE_CHOICE', 'TRUE_FALSE'];
  protected readonly typeLabel = QUESTION_TYPE_LABEL;
  protected readonly form = inject(FormBuilder).nonNullable.group({
    acronym: ['', [Validators.required, Validators.maxLength(30)]],
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    website: ['', [Validators.pattern(/^https?:\/\/\S+$/), Validators.maxLength(300)]],
    defaultQuestionType: ['MULTIPLE_CHOICE' as QuestionType],
  });

  open(board?: Board): Promise<Board | null> {
    this.target = board ?? null;
    this.form.reset({
      acronym: board?.acronym ?? '',
      name: board?.name ?? '',
      website: board?.website ?? '',
      defaultQuestionType: board?.defaultQuestionType ?? 'MULTIPLE_CHOICE',
    });
    return this.show(!!board);
  }

  submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const payload = { acronym: v.acronym.trim(), name: v.name.trim(), website: orNull(v.website), defaultQuestionType: v.defaultQuestionType };
    void this.persist(() => this.store.saveBoard(payload, this.target?.id));
  }
}
