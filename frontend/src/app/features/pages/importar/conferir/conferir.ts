import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SPHERE_LABEL } from '../../../../core/services/catalog/catalog-labels';
import { CatalogStore } from '../../../../core/services/catalog/catalog.store';
import { ImportWizardStore, NEW_ITEM, type ExamConferenceForm } from '../../../../core/services/imports/import-wizard.store';
import { ImportsService } from '../../../../core/services/imports/imports.service';
import type { GovernmentSphere } from '../../../../shared/model/types/catalog.model';
import { ImportSteps } from '../import-steps/import-steps';

type StatusKind = 'ok' | 'new' | 'check';
interface FieldStatus {
  kind: StatusKind;
  text: string;
}

/**
 * Etapa 2 da importação: os dados da prova já vêm preenchidos com o que o sistema achou no arquivo
 * e nos cadastros; a pessoa só corrige o que estiver errado. As etiquetas dizem de onde veio cada valor
 * e o que merece conferência.
 */
@Component({
  selector: 'app-importar-conferir-page',
  imports: [FormsModule, RouterLink, ImportSteps],
  templateUrl: './conferir.html',
  styleUrl: './conferir.css',
})
export class ImportarConferirPage implements OnInit {
  private readonly imports = inject(ImportsService);
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogStore);
  protected readonly wizard = inject(ImportWizardStore);

  protected readonly NEW = NEW_ITEM;
  protected readonly sphereLabel = SPHERE_LABEL;
  protected readonly spheres = Object.keys(SPHERE_LABEL) as GovernmentSphere[];

  protected readonly checking = signal(false);
  protected readonly errors = signal<string[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.wizard.form;
  /** Prévia mais recente (com as correções, se já houve uma) para as etiquetas */
  protected readonly exam = computed(() => (this.wizard.finalPreview() ?? this.wizard.filePreview())?.exam ?? null);
  private readonly fileExam = computed(() => this.wizard.filePreview()?.exam ?? null);

  protected readonly boardOptions = computed(() => {
    const active = this.catalog.activeBoards();
    const chosen = this.form()?.boardChoice;
    const extra = this.catalog.boards().filter((b) => b.id === chosen && !active.includes(b));
    return [...active, ...extra].sort((a, b) => a.acronym.localeCompare(b.acronym, 'pt-BR'));
  });

  protected readonly agencyOptions = computed(() => {
    const active = this.catalog.activeAgencies();
    const chosen = this.form()?.agencyChoice;
    const extra = this.catalog.agencies().filter((a) => a.id === chosen && !active.includes(a));
    return [...active, ...extra].sort((a, b) => (a.acronym ?? a.name).localeCompare(b.acronym ?? b.name, 'pt-BR'));
  });

  protected readonly status = computed(() => {
    const f = this.form();
    const ex = this.exam();
    const fileEx = this.fileExam();
    if (!f || !ex) return null;
    const pick = (choice: string, matchedId: string | null | undefined, female: boolean): FieldStatus =>
      choice === NEW_ITEM
        ? { kind: 'new', text: female ? 'Nova: será cadastrada' : 'Novo: será cadastrado' }
        : choice === matchedId
          ? { kind: 'ok', text: female ? 'Encontrada nos cadastros' : 'Encontrado nos cadastros' }
          : { kind: 'ok', text: female ? 'Escolhida por você' : 'Escolhido por você' };
    return {
      board: pick(f.boardChoice, fileEx?.board.id, true),
      agency: pick(f.agencyChoice, fileEx?.agency.id, false),
      sphere: {
        kind: 'check',
        text: ex.sphereInformed ? 'Veio do arquivo: confira' : 'Padrão: confira',
      } satisfies FieldStatus,
      contest: ex.willCreate.contest
        ? ({ kind: 'new', text: 'Novo: será cadastrado' } satisfies FieldStatus)
        : ({ kind: 'ok', text: 'Encontrado' } satisfies FieldStatus),
      position: ex.willCreate.position
        ? ({ kind: 'new', text: 'Novo: será cadastrado' } satisfies FieldStatus)
        : ({ kind: 'ok', text: 'Encontrado' } satisfies FieldStatus),
      code: ex.willCreate.exam
        ? ({ kind: 'new', text: 'Prova nova' } satisfies FieldStatus)
        : ({ kind: 'ok', text: 'Prova já cadastrada: as questões serão vinculadas ou atualizadas' } satisfies FieldStatus),
      year: (ex.deduced.includes('ano')
        ? { kind: 'ok', text: 'Deduzido da data' }
        : { kind: 'ok', text: 'Do arquivo' }) satisfies FieldStatus,
      date: (f.date ? { kind: 'ok', text: 'Do arquivo' } : { kind: 'check', text: 'Sem data: preencha se souber' }) satisfies FieldStatus,
      type: (ex.deduced.includes('tipo')
        ? { kind: 'ok', text: 'Deduzido das alternativas' }
        : { kind: 'ok', text: 'Do arquivo' }) satisfies FieldStatus,
      answerKey: { kind: 'check', text: 'Confira no PDF do gabarito' } satisfies FieldStatus,
    };
  });

  ngOnInit(): void {
    if (!this.wizard.hasParts() || !this.form()) {
      void this.router.navigate(['/importar']);
      return;
    }
    if (!this.catalog.loaded()) {
      this.catalog.load().catch(() => this.error.set('Não foi possível carregar bancas e órgãos.'));
    }
  }

  protected patch<K extends keyof ExamConferenceForm>(key: K, value: ExamConferenceForm[K]): void {
    this.wizard.patch(key, value);
    this.errors.set([]);
  }

  protected numberOrNull(value: unknown): number | null {
    const n = Number(value);
    return value === '' || value === null || !Number.isFinite(n) ? null : Math.trunc(n);
  }

  private localErrors(f: ExamConferenceForm): string[] {
    const list: string[] = [];
    if (f.boardChoice === NEW_ITEM && (!f.boardName.trim() || !f.boardAcronym.trim())) {
      list.push('Banca nova: informe o nome e a sigla.');
    }
    if (f.agencyChoice === NEW_ITEM && !f.agencyName.trim()) list.push('Órgão novo: informe o nome.');
    if (!f.contestName.trim()) list.push('Informe o nome do concurso.');
    if (!f.year || f.year < 1950 || f.year > 2100) list.push('Informe o ano do concurso (entre 1950 e 2100).');
    if (!f.positionName.trim()) list.push('Informe o cargo.');
    if (!f.code.trim()) list.push('Informe o número da prova.');
    if (f.durationMin !== null && f.durationMin < 1) list.push('A duração deve ser um número positivo de minutos.');
    return list;
  }

  protected async next(): Promise<void> {
    const f = this.form();
    const parts = this.wizard.parts();
    if (!f || !parts) return;
    this.error.set(null);
    const local = this.localErrors(f);
    this.errors.set(local);
    if (local.length > 0) return;

    this.checking.set(true);
    try {
      const res = await this.imports.preview(parts, this.wizard.overrides());
      if (!res.valid) {
        this.errors.set(res.errors);
        return;
      }
      this.wizard.finalPreview.set(res);
      await this.router.navigate(['/importar/revisar']);
    } catch {
      this.error.set('Não foi possível conferir os dados no servidor.');
    } finally {
      this.checking.set(false);
    }
  }
}
