import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SPHERE_LABEL } from '../../../../../core/services/catalog/catalog-labels';
import { CatalogStore } from '../../../../../core/services/catalog/catalog.store';
import { Agency, GovernmentSphere } from '../../../../../shared/model/types/catalog.model';
import { FormDialogBase, orNull } from '../../../../../shared/components/general/form-dialog/form-dialog-base';

@Component({
  selector: 'app-agency-dialog',
  imports: [ReactiveFormsModule],
  template: `
    <dialog #dialog class="dialog" [attr.aria-labelledby]="uid + '-title'" (close)="onClosed()">
      <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <h2 [id]="uid + '-title'">{{ editing() ? 'Editar órgão' : 'Novo órgão' }}</h2>
        <div class="field">
          <label [for]="uid + '-name'">Nome</label>
          <input [id]="uid + '-name'" class="input" formControlName="name" autocomplete="off" placeholder="Petrobras Transporte S.A." [attr.aria-invalid]="invalid(form.controls.name)" />
          @if (invalid(form.controls.name)) { <span class="field-error">Informe o nome (2 a 160 caracteres).</span> }
        </div>
        <div class="grid-2">
          <div class="field">
            <label [for]="uid + '-acronym'">Sigla <span class="hint">(opcional)</span></label>
            <input [id]="uid + '-acronym'" class="input" formControlName="acronym" autocomplete="off" placeholder="Transpetro" />
            <span class="hint">Aparece nas listas no lugar do nome.</span>
          </div>
          <div class="field">
            <label [for]="uid + '-sphere'">Esfera</label>
            <select [id]="uid + '-sphere'" class="input" formControlName="sphere">
              @for (s of spheres; track s) { <option [value]="s">{{ sphereLabel[s] }}</option> }
            </select>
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
export class AgencyDialog extends FormDialogBase<Agency> {
  private readonly store = inject(CatalogStore);
  private target: Agency | null = null;

  protected readonly spheres = Object.keys(SPHERE_LABEL) as GovernmentSphere[];
  protected readonly sphereLabel = SPHERE_LABEL;
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    acronym: ['', [Validators.maxLength(30)]],
    sphere: ['FEDERAL' as GovernmentSphere],
  });

  open(agency?: Agency): Promise<Agency | null> {
    this.target = agency ?? null;
    this.form.reset({ name: agency?.name ?? '', acronym: agency?.acronym ?? '', sphere: agency?.sphere ?? 'FEDERAL' });
    return this.show(!!agency);
  }

  submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    void this.persist(() => this.store.saveAgency({ name: v.name.trim(), acronym: orNull(v.acronym), sphere: v.sphere }, this.target?.id));
  }
}
