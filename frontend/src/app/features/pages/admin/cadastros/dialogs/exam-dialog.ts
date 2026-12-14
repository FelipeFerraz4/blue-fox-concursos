import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ANSWER_KEY_LABEL, QUESTION_TYPE_LABEL, positionLabel } from '../../../../../core/services/catalog/catalog-labels';
import { CatalogStore } from '../../../../../core/services/catalog/catalog.store';
import { AnswerKeyStatus, Exam, QuestionType } from '../../../../../shared/model/types/catalog.model';
import { ContestDialog } from './contest-dialog';
import { FormDialogBase, numberOrNull, orNull } from '../../../../../shared/components/general/form-dialog/form-dialog-base';
import { PositionDialog } from './position-dialog';

/** Pré-seleção ao abrir "Nova prova" a partir de um cargo. */
export interface ExamPreset {
  contestId?: string;
  positionId?: string;
}

@Component({
  selector: 'app-exam-dialog',
  imports: [ReactiveFormsModule, ContestDialog, PositionDialog],
  template: `
    <dialog #dialog class="dialog dialog-full" [attr.aria-labelledby]="uid + '-title'" (close)="onClosed()">
      <form class="form-stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <h2 [id]="uid + '-title'">{{ editing() ? 'Editar prova' : 'Nova prova' }}</h2>

        <div class="field">
          <label [for]="uid + '-contest'">Concurso</label>
          <div class="select-row">
            <select [id]="uid + '-contest'" class="input" formControlName="contestId" [attr.aria-invalid]="invalid(form.controls.contestId)">
              <option value="" disabled>Escolha o concurso</option>
              @for (c of contestOptions(); track c.id) {
                <option [value]="c.id">{{ c.agency.label }} · {{ c.name }} ({{ c.year }}) · {{ c.board.label }}{{ c.archivedAt ? ' (arquivado)' : '' }}</option>
              }
            </select>
            <button type="button" class="btn btn-ghost btn-sm" (click)="newContest()">+ Novo<span class="sr-only"> concurso</span></button>
          </div>
          @if (invalid(form.controls.contestId)) { <span class="field-error">Escolha o concurso.</span> }
        </div>

        <div class="field">
          <label [for]="uid + '-position'">Cargo</label>
          <div class="select-row">
            <select [id]="uid + '-position'" class="input" formControlName="positionId" [attr.aria-invalid]="invalid(form.controls.positionId)">
              <option value="" disabled>{{ selectedContest() ? (positionOptions().length ? 'Escolha o cargo' : 'Concurso sem cargos: crie um') : 'Escolha o concurso antes' }}</option>
              @for (p of positionOptions(); track p.id) {
                <option [value]="p.id">{{ positionLabel(p) }}{{ p.archivedAt ? ' (arquivado)' : '' }}</option>
              }
            </select>
            <button type="button" class="btn btn-ghost btn-sm" (click)="newPosition()" [disabled]="!selectedContest()">+ Novo<span class="sr-only"> cargo</span></button>
          </div>
          @if (invalid(form.controls.positionId)) { <span class="field-error">Escolha o cargo.</span> }
        </div>

        <div class="grid-2">
          <div class="field">
            <label [for]="uid + '-date'">Data da prova</label>
            <input [id]="uid + '-date'" class="input" type="date" formControlName="date" [attr.aria-invalid]="invalid(form.controls.date)" />
            @if (invalid(form.controls.date)) { <span class="field-error">Informe a data.</span> }
          </div>
          <div class="field">
            <label [for]="uid + '-code'">Caderno / tipo <span class="hint">(opcional)</span></label>
            <input [id]="uid + '-code'" class="input" formControlName="code" autocomplete="off" placeholder="Tipo 1, Branco…" />
          </div>
        </div>

        <fieldset class="field">
          <legend>Tipo de questão</legend>
          <div class="choices">
            @for (t of types; track t) {
              <label><input type="radio" formControlName="questionType" [value]="t" /> {{ typeLabel[t] }}</label>
            }
          </div>
          @if (!editing()) { <span class="hint">Vem do padrão da banca; troque se esta prova for diferente.</span> }
        </fieldset>

        <div class="grid-2">
          <div class="field">
            <label [for]="uid + '-total'">Nº de questões <span class="hint">(opcional)</span></label>
            <input [id]="uid + '-total'" class="input" type="number" inputmode="numeric" min="1" max="500" formControlName="totalQuestions" [attr.aria-invalid]="invalid(form.controls.totalQuestions)" />
            @if (invalid(form.controls.totalQuestions)) { <span class="field-error">Entre 1 e 500.</span> }
          </div>
          <div class="field">
            <label [for]="uid + '-duration'">Duração em minutos <span class="hint">(opcional)</span></label>
            <input [id]="uid + '-duration'" class="input" type="number" inputmode="numeric" min="1" max="1440" formControlName="durationMin" [attr.aria-invalid]="invalid(form.controls.durationMin)" />
            @if (invalid(form.controls.durationMin)) { <span class="field-error">Entre 1 e 1440.</span> }
          </div>
        </div>

        <fieldset class="field">
          <legend>Gabarito</legend>
          <div class="choices">
            @for (s of keyStatuses; track s) {
              <label><input type="radio" formControlName="answerKeyStatus" [value]="s" /> {{ keyLabel[s] }}</label>
            }
          </div>
        </fieldset>

        <div class="field">
          <label [for]="uid + '-notes'">Observações <span class="hint">(opcional)</span></label>
          <textarea [id]="uid + '-notes'" class="input textarea" rows="3" formControlName="notes"></textarea>
        </div>

        @if (error(); as e) { <p class="alert alert-danger" role="alert">{{ e }}</p> }
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" (click)="cancel()">Cancelar</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ saving() ? 'Salvando…' : 'Salvar' }}</button>
        </div>
      </form>
    </dialog>
    <app-contest-dialog />
    <app-position-dialog />
  `,
})
export class ExamDialog extends FormDialogBase<Exam> {
  private readonly store = inject(CatalogStore);
  private readonly contestDialog = viewChild.required(ContestDialog);
  private readonly positionDialog = viewChild.required(PositionDialog);
  private readonly target = signal<Exam | null>(null);

  protected readonly positionLabel = positionLabel;
  protected readonly types: QuestionType[] = ['MULTIPLE_CHOICE', 'TRUE_FALSE'];
  protected readonly typeLabel = QUESTION_TYPE_LABEL;
  protected readonly keyStatuses: AnswerKeyStatus[] = ['PRELIMINARY', 'FINAL'];
  protected readonly keyLabel = ANSWER_KEY_LABEL;

  protected readonly form = inject(FormBuilder).group({
    contestId: ['', Validators.required],
    positionId: ['', Validators.required],
    date: ['', Validators.required],
    code: ['', Validators.maxLength(20)],
    questionType: ['MULTIPLE_CHOICE' as QuestionType],
    totalQuestions: [null as number | null, [Validators.min(1), Validators.max(500)]],
    durationMin: [null as number | null, [Validators.min(1), Validators.max(1440)]],
    answerKeyStatus: ['PRELIMINARY' as AnswerKeyStatus],
    notes: ['', Validators.maxLength(2000)],
  });

  private readonly contestId = toSignal(this.form.controls.contestId.valueChanges, { initialValue: '' });
  protected readonly selectedContest = computed(() => this.store.contests().find((c) => c.id === this.contestId()) ?? null);

  // Ativos, mais o atual de quem está editando
  protected readonly contestOptions = computed(() =>
    this.store.contests().filter((c) => !c.archivedAt || c.id === this.target()?.contestId),
  );
  protected readonly positionOptions = computed(() =>
    (this.selectedContest()?.positions ?? []).filter((p) => !p.archivedAt || p.id === this.target()?.positionId),
  );

  constructor() {
    super();
    // Trocou o concurso: limpa o cargo que não é dele; na prova nova, aplica o tipo padrão da banca
    this.form.controls.contestId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => this.onContestChange(id ?? ''));
  }

  open(exam?: Exam, preset: ExamPreset = {}): Promise<Exam | null> {
    this.target.set(exam ?? null);
    this.form.reset({
      contestId: exam?.contestId ?? preset.contestId ?? '',
      positionId: exam?.positionId ?? preset.positionId ?? '',
      date: exam?.date ?? '',
      code: exam?.code ?? '',
      questionType: exam?.questionType ?? 'MULTIPLE_CHOICE',
      totalQuestions: exam?.totalQuestions ?? null,
      durationMin: exam?.durationMin ?? null,
      answerKeyStatus: exam?.answerKeyStatus ?? 'PRELIMINARY',
      notes: exam?.notes ?? '',
    });
    return this.show(!!exam);
  }

  private onContestChange(contestId: string): void {
    const contest = this.store.contests().find((c) => c.id === contestId);
    const positionId = this.form.controls.positionId.value;
    if (!contest?.positions.some((p) => p.id === positionId)) {
      const active = contest?.positions.filter((p) => !p.archivedAt) ?? [];
      this.form.controls.positionId.setValue(active.length === 1 ? active[0].id : '');
    }
    if (contest && !this.target() && !this.form.controls.questionType.dirty) {
      const board = this.store.boards().find((b) => b.id === contest.boardId);
      if (board) this.form.controls.questionType.setValue(board.defaultQuestionType);
    }
  }

  async newContest(): Promise<void> {
    const contest = await this.contestDialog().open();
    if (contest) this.form.controls.contestId.setValue(contest.id);
  }

  async newPosition(): Promise<void> {
    const contest = this.selectedContest();
    if (!contest) return;
    const position = await this.positionDialog().open(contest);
    if (position) this.form.controls.positionId.setValue(position.id);
  }

  submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const payload = {
      positionId: v.positionId ?? '',
      date: v.date ?? '',
      code: orNull(v.code),
      questionType: v.questionType ?? 'MULTIPLE_CHOICE',
      totalQuestions: numberOrNull(v.totalQuestions),
      durationMin: numberOrNull(v.durationMin),
      answerKeyStatus: v.answerKeyStatus ?? 'PRELIMINARY',
      notes: orNull(v.notes),
    };
    void this.persist(() => this.store.saveExam(payload, this.target()?.id));
  }
}
