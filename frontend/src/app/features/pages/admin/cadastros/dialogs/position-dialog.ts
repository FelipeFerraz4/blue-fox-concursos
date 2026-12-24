import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LEVEL_LABEL } from '../../../../../core/services/catalog/catalog-labels';
import { CatalogStore } from '../../../../../core/services/catalog/catalog.store';
import { Contest, EducationLevel, Position } from '../../../../../shared/model/types/catalog.model';
import { FormDialogBase, orNull } from '../../../../../shared/components/general/form-dialog/form-dialog-base';

@Component({
  selector: 'app-position-dialog',
  imports: [ReactiveFormsModule],
  template: `
    <dialog #dialog class="dialog" [attr.aria-labelledby]="uid + '-title'" (close)="onClosed()">
      <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <h2 [id]="uid + '-title'">{{ editing() ? 'Editar cargo' : 'Novo cargo' }}</h2>
        @if (contestLabel(); as c) { <p class="hint">{{ c }}</p> }
        <div class="field">
          <label [for]="uid + '-name'">Cargo</label>
          <input [id]="uid + '-name'" class="input" formControlName="name" autocomplete="off" placeholder="Analista de Sistemas" [attr.aria-invalid]="invalid(form.controls.name)" />
          @if (invalid(form.controls.name)) { <span class="field-error">Informe o cargo (2 a 200 caracteres).</span> }
        </div>
        <div class="field">
          <label [for]="uid + '-specialty'">Ênfase / especialidade <span class="hint">(opcional)</span></label>
          <input [id]="uid + '-specialty'" class="input" formControlName="specialty" autocomplete="off" placeholder="Infraestrutura" />
          <span class="hint">O mesmo cargo pode aparecer uma vez por ênfase.</span>
        </div>
        <div class="grid-2">
          <div class="field">
            <label [for]="uid + '-level'">Escolaridade</label>
            <select [id]="uid + '-level'" class="input" formControlName="level">
              @for (l of levels; track l) { <option [value]="l">{{ levelLabel[l] }}</option> }
            </select>
          </div>
          <div class="field">
            <label [for]="uid + '-area'">Área <span class="hint">(opcional)</span></label>
            <input [id]="uid + '-area'" class="input" formControlName="area" autocomplete="off" placeholder="Tecnologia da Informação" />
          </div>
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
export class PositionDialog extends FormDialogBase<Position> {
  private readonly store = inject(CatalogStore);
  private target: { contestId: string } | { id: string } = { contestId: '' };

  protected readonly contestLabel = signal('');
  protected readonly levels = Object.keys(LEVEL_LABEL) as EducationLevel[];
  protected readonly levelLabel = LEVEL_LABEL;
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    specialty: ['', [Validators.maxLength(200)]],
    level: ['HIGHER' as EducationLevel],
    area: ['', [Validators.maxLength(120)]],
  });

  /** Cargo sempre pertence a um concurso: novo = open(concurso); editar = open(concurso, cargo). */
  open(contest: Contest, position?: Position): Promise<Position | null> {
    this.target = position ? { id: position.id } : { contestId: contest.id };
    this.contestLabel.set(`${contest.agency.label} · ${contest.name} (${contest.year}) · ${contest.board.label}`);
    this.form.reset({
      name: position?.name ?? '',
      specialty: position?.specialty ?? '',
      level: position?.level ?? 'HIGHER',
      area: position?.area ?? '',
    });
    return this.show(!!position);
  }

  submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const payload = { name: v.name.trim(), specialty: orNull(v.specialty), level: v.level, area: orNull(v.area) };
    void this.persist(() => this.store.savePosition(payload, this.target));
  }
}
