import { Injectable, computed, signal } from '@angular/core';
import type { GovernmentSphere } from '../../../shared/model/types/catalog.model';
import type {
  AnswerKeyStatus,
  ImportExamOverrides,
  ImportPreview,
  QuestionType,
} from '../../../shared/model/types/import.model';

export interface LoadedJsonFile {
  name: string;
  data: unknown;
}

/** Valor do select de banca/órgão que significa "cadastrar novo" */
export const NEW_ITEM = 'new';

/** Formulário da conferência (etapa 2), preenchido com o que o sistema achou no arquivo */
export interface ExamConferenceForm {
  boardChoice: string; // id da banca ou NEW_ITEM
  boardName: string;
  boardAcronym: string;
  agencyChoice: string; // id do órgão ou NEW_ITEM
  agencyName: string;
  agencyAcronym: string;
  agencySphere: GovernmentSphere;
  contestName: string;
  year: number | null;
  date: string; // '' = sem data
  positionName: string;
  specialty: string;
  code: string;
  durationMin: number | null;
  questionType: QuestionType;
  answerKeyStatus: AnswerKeyStatus;
}

/**
 * Estado da importação em três páginas (/importar → /importar/conferir → /importar/revisar).
 * Fica na memória (os arquivos não são gravados em lugar nenhum antes da confirmação):
 * recarregar a página volta para a etapa 1.
 */
@Injectable({ providedIn: 'root' })
export class ImportWizardStore {
  readonly files = signal<LoadedJsonFile[]>([]);
  readonly pastedJson = signal('');
  /** Partes enviadas na etapa 1 (arquivos ou o JSON colado) */
  readonly parts = signal<unknown[] | null>(null);
  /** Prévia só do arquivo (etapa 1): dá os valores iniciais e as etiquetas da conferência */
  readonly filePreview = signal<ImportPreview | null>(null);
  readonly form = signal<ExamConferenceForm | null>(null);
  /** Prévia com as correções aplicadas (etapa 2 → 3) */
  readonly finalPreview = signal<ImportPreview | null>(null);

  readonly hasParts = computed(() => (this.parts()?.length ?? 0) > 0);

  /** O arquivo mudou: a conferência anterior não vale mais */
  invalidate(): void {
    this.parts.set(null);
    this.filePreview.set(null);
    this.form.set(null);
    this.finalPreview.set(null);
  }

  reset(): void {
    this.files.set([]);
    this.pastedJson.set('');
    this.invalidate();
  }

  /** Etapa 1 → 2: guarda a prévia do arquivo e monta o formulário (mantém o que já foi editado) */
  startConference(parts: unknown[], preview: ImportPreview): void {
    this.parts.set(parts);
    this.filePreview.set(preview);
    this.finalPreview.set(null);
    if (!this.form() && preview.exam) {
      this.form.set(formFromPreview(preview));
    }
  }

  patch<K extends keyof ExamConferenceForm>(key: K, value: ExamConferenceForm[K]): void {
    this.form.update((f) => (f ? { ...f, [key]: value } : f));
    this.finalPreview.set(null);
  }

  overrides(): ImportExamOverrides | undefined {
    const f = this.form();
    if (!f) return undefined;
    const newBoard = f.boardChoice === NEW_ITEM;
    const newAgency = f.agencyChoice === NEW_ITEM;
    return {
      boardId: newBoard ? null : f.boardChoice,
      ...(newBoard ? { boardName: f.boardName.trim(), boardAcronym: f.boardAcronym.trim() } : {}),
      agencyId: newAgency ? null : f.agencyChoice,
      ...(newAgency
        ? { agencyName: f.agencyName.trim(), agencyAcronym: f.agencyAcronym.trim(), agencySphere: f.agencySphere }
        : {}),
      contestName: f.contestName.trim(),
      ...(f.year ? { year: f.year } : {}),
      date: f.date || null,
      positionName: f.positionName.trim(),
      specialty: f.specialty.trim() || null,
      code: f.code.trim(),
      durationMin: f.durationMin || null,
      questionType: f.questionType,
      answerKeyStatus: f.answerKeyStatus,
    };
  }
}

export function formFromPreview(preview: ImportPreview): ExamConferenceForm | null {
  const ex = preview.exam;
  if (!ex) return null;
  return {
    boardChoice: ex.board.id ?? NEW_ITEM,
    boardName: ex.board.name,
    boardAcronym: ex.board.acronym,
    agencyChoice: ex.agency.id ?? NEW_ITEM,
    agencyName: ex.agency.name,
    agencyAcronym: ex.agency.acronym,
    agencySphere: ex.agency.sphere,
    contestName: ex.contestName,
    year: ex.year,
    date: ex.date ?? '',
    positionName: ex.positionName,
    specialty: ex.specialty ?? '',
    code: ex.code,
    durationMin: ex.durationMin,
    questionType: ex.questionType,
    answerKeyStatus: ex.answerKeyStatus,
  };
}
