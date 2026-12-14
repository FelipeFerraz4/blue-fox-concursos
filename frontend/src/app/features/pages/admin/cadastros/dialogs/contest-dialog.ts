import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CatalogStore } from '../../../../../core/services/catalog/catalog.store';
import { Contest } from '../../../../../shared/model/types/catalog.model';
import { AgencyDialog } from './agency-dialog';
import { BoardDialog } from './board-dialog';
import { FormDialogBase, orNull } from '../../../../../shared/components/general/form-dialog/form-dialog-base';

@Component({
  selector: 'app-contest-dialog',
  imports: [ReactiveFormsModule, AgencyDialog, BoardDialog],
  template: `
    <dialog #dialog class="dialog" [attr.aria-labelledby]="uid + '-title'" (close)="onClosed()">
      <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <h2 [id]="uid + '-title'">{{ editing() ? 'Editar concurso' : 'Novo concurso' }}</h2>

        <div class="field">
          <label [for]="uid + '-agency'">Órgão</label>
          <div class="select-row">
            <select [id]="uid + '-agency'" class="input" formControlName="agencyId" [attr.aria-invalid]="invalid(form.controls.agencyId)">
              <option value="" disabled>Escolha o órgão</option>
              @for (a of agencyOptions(); track a.id) {
                <option [value]="a.id">{{ a.acronym ? a.acronym + ' · ' + a.name : a.name }}{{ a.archivedAt ? ' (arquivado)' : '' }}</option>
              }
            </select>
            <button type="button" class="btn btn-ghost btn-sm" (click)="newAgency()">+ Novo<span class="sr-only"> órgão</span></button>
          </div>
          @if (invalid(form.controls.agencyId)) { <span class="field-error">Escolha o órgão.</span> }
        </div>

        <div class="field">
          <label [for]="uid + '-board'">Banca</label>
          <div class="select-row">
            <select [id]="uid + '-board'" class="input" formControlName="boardId" [attr.aria-invalid]="invalid(form.controls.boardId)">
              <option value="" disabled>Escolha a banca</option>
              @for (b of boardOptions(); track b.id) {
                <option [value]="b.id">{{ b.acronym }}{{ b.archivedAt ? ' (arquivada)' : '' }}</option>
              }
            </select>
            <button type="button" class="btn btn-ghost btn-sm" (click)="newBoard()">+ Nova<span class="sr-only"> banca</span></button>
          </div>
          @if (invalid(form.controls.boardId)) { <span class="field-error">Escolha a banca.</span> }
        </div>

        <div class="grid-2 grid-year">
          <div class="field">
            <label [for]="uid + '-year'">Ano</label>
            <input [id]="uid + '-year'" class="input" type="number" inputmode="numeric" min="1980" max="2100" formControlName="year" [attr.aria-invalid]="invalid(form.controls.year)" />
            @if (invalid(form.controls.year)) { <span class="field-error">Ano entre 1980 e 2100.</span> }
          </div>
          <div class="field">
            <label [for]="uid + '-name'">Nome</label>
            <input [id]="uid + '-name'" class="input" formControlName="name" autocomplete="off" placeholder="Processo Seletivo Público" [attr.aria-invalid]="invalid(form.controls.name)" />
            @if (invalid(form.controls.name)) { <span class="field-error">Informe o nome (2 a 200 caracteres).</span> }
          </div>
        </div>

        <div class="field">
          <label [for]="uid + '-notice'">Link do edital <span class="hint">(opcional)</span></label>
          <input [id]="uid + '-notice'" class="input" type="url" inputmode="url" formControlName="noticeUrl" autocomplete="off" placeholder="https://" [attr.aria-invalid]="invalid(form.controls.noticeUrl)" />
          @if (invalid(form.controls.noticeUrl)) { <span class="field-error">Use um endereço completo, começando com https://</span> }
        </div>

        @if (!editing()) { <p class="hint">Os cargos você adiciona depois, no cartão do concurso.</p> }
        @if (error(); as e) { <p class="alert alert-danger" role="alert">{{ e }}</p> }
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" (click)="cancel()">Cancelar</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ saving() ? 'Salvando…' : 'Salvar' }}</button>
        </div>
      </form>
    </dialog>
    <app-agency-dialog />
    <app-board-dialog />
  `,
})
export class ContestDialog extends FormDialogBase<Contest> {
  private readonly store = inject(CatalogStore);
  private readonly agencyDialog = viewChild.required(AgencyDialog);
  private readonly boardDialog = viewChild.required(BoardDialog);
  private readonly target = signal<Contest | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    agencyId: ['', Validators.required],
    boardId: ['', Validators.required],
    year: [new Date().getFullYear(), [Validators.required, Validators.min(1980), Validators.max(2100)]],
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    noticeUrl: ['', [Validators.pattern(/^https?:\/\/\S+$/), Validators.maxLength(500)]],
  });

  // Só itens ativos, mais o atual de quem está editando (mesmo que tenha sido arquivado depois)
  protected readonly agencyOptions = computed(() =>
    this.store.agencies().filter((a) => !a.archivedAt || a.id === this.target()?.agencyId),
  );
  protected readonly boardOptions = computed(() =>
    this.store.boards().filter((b) => !b.archivedAt || b.id === this.target()?.boardId),
  );

  open(contest?: Contest): Promise<Contest | null> {
    this.target.set(contest ?? null);
    this.form.reset({
      agencyId: contest?.agencyId ?? '',
      boardId: contest?.boardId ?? '',
      year: contest?.year ?? new Date().getFullYear(),
      name: contest?.name ?? '',
      noticeUrl: contest?.noticeUrl ?? '',
    });
    return this.show(!!contest);
  }

  async newAgency(): Promise<void> {
    const agency = await this.agencyDialog().open();
    if (agency) this.form.controls.agencyId.setValue(agency.id);
  }

  async newBoard(): Promise<void> {
    const board = await this.boardDialog().open();
    if (board) this.form.controls.boardId.setValue(board.id);
  }

  submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const payload = { agencyId: v.agencyId, boardId: v.boardId, year: Number(v.year), name: v.name.trim(), noticeUrl: orNull(v.noticeUrl) };
    void this.persist(() => this.store.saveContest(payload, this.target()?.id));
  }
}
