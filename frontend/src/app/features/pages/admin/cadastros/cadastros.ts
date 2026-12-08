import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../core/services/auth/roles.constants';
import { catalogError } from '../../../../core/services/catalog/catalog-errors';
import {
  ANSWER_KEY_LABEL,
  LEVEL_LABEL,
  QUESTION_TYPE_LABEL,
  SPHERE_LABEL,
  dependentsText,
  formatDateOnly,
  normalizeSearch,
  positionLabel,
} from '../../../../core/services/catalog/catalog-labels';
import { CatalogKind } from '../../../../core/services/catalog/catalog.service';
import { CatalogStore } from '../../../../core/services/catalog/catalog.store';
import { ConfirmDialog } from '../../../../shared/components/general/confirm-dialog/confirm-dialog';
import { Agency, Board, Contest, Exam, Position } from '../../../../shared/model/types/catalog.model';
import { AgencyDialog } from './dialogs/agency-dialog';
import { BoardDialog } from './dialogs/board-dialog';
import { ContestDialog } from './dialogs/contest-dialog';
import { ExamDialog } from './dialogs/exam-dialog';
import { PositionDialog } from './dialogs/position-dialog';

export type CatalogTab = 'bancas' | 'orgaos' | 'concursos' | 'provas';

interface Notice {
  kind: 'success' | 'error';
  text: string;
}

const TABS: { id: CatalogTab; label: string; add: string }[] = [
  { id: 'bancas', label: 'Bancas', add: 'Nova banca' },
  { id: 'orgaos', label: 'Órgãos', add: 'Novo órgão' },
  { id: 'concursos', label: 'Concursos', add: 'Novo concurso' },
  { id: 'provas', label: 'Provas', add: 'Nova prova' },
];

/** Nome de cada tipo para as mensagens ("Banca arquivada."). */
const KIND_NAME: Record<CatalogKind, { name: string; female: boolean }> = {
  board: { name: 'Banca', female: true },
  agency: { name: 'Órgão', female: false },
  contest: { name: 'Concurso', female: false },
  position: { name: 'Cargo', female: false },
  exam: { name: 'Prova', female: true },
};

/**
 * Cadastros (editor e admin): bancas, órgãos, concursos (com os cargos dentro) e provas.
 * Editor cria e edita; só o admin arquiva e exclui (o backend também recusa). Excluir algo em uso
 * é bloqueado pela API (HAS_DEPENDENTS): a tela explica o motivo e oferece arquivar.
 */
@Component({
  selector: 'app-admin-cadastros',
  imports: [AgencyDialog, BoardDialog, ContestDialog, ExamDialog, PositionDialog, ConfirmDialog],
  templateUrl: './cadastros.html',
  styleUrl: './cadastros.css',
})
export class AdminCadastrosPage {
  protected readonly store = inject(CatalogStore);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly boardDialog = viewChild.required(BoardDialog);
  private readonly agencyDialog = viewChild.required(AgencyDialog);
  private readonly contestDialog = viewChild.required(ContestDialog);
  private readonly positionDialog = viewChild.required(PositionDialog);
  private readonly examDialog = viewChild.required(ExamDialog);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);

  protected readonly tabs = TABS;
  protected readonly typeLabel = QUESTION_TYPE_LABEL;
  protected readonly sphereLabel = SPHERE_LABEL;
  protected readonly levelLabel = LEVEL_LABEL;
  protected readonly keyLabel = ANSWER_KEY_LABEL;
  protected readonly positionLabel = positionLabel;
  protected readonly formatDate = formatDateOnly;

  /** Arquivar e excluir: só o admin do app. */
  protected readonly isAdmin = computed(() => this.auth.hasAnyRole([KeycloakRole.QUIZ_ADMIN]));

  protected readonly tab = signal<CatalogTab>(this.initialTab());
  protected readonly currentTab = computed(() => TABS.find((t) => t.id === this.tab()) ?? TABS[0]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly busyId = signal<string | null>(null);

  protected readonly search = signal('');
  protected readonly showArchived = signal(false);
  protected readonly boardFilter = signal('');
  protected readonly contestFilter = signal('');

  private readonly term = computed(() => normalizeSearch(this.search()));

  protected readonly boards = computed(() =>
    this.store.boards().filter((b) => this.visible(b.archivedAt, b.acronym, b.name)),
  );
  protected readonly agencies = computed(() =>
    this.store.agencies().filter((a) => this.visible(a.archivedAt, a.name, a.acronym)),
  );
  protected readonly contests = computed(() =>
    this.store
      .contests()
      .filter((c) => !this.boardFilter() || c.boardId === this.boardFilter())
      .filter((c) =>
        this.visible(c.archivedAt, c.name, c.agency.label, c.board.label, String(c.year), ...c.positions.map(positionLabel)),
      ),
  );
  protected readonly exams = computed(() =>
    this.store
      .exams()
      .filter((e) => !this.contestFilter() || e.contestId === this.contestFilter())
      .filter((e) =>
        this.visible(e.archivedAt, e.positionLabel, e.contestLabel, e.agencyLabel, e.boardLabel, e.code, formatDateOnly(e.date)),
      ),
  );

  /** Total do cadastro da aba (para "3 de 10"). */
  protected readonly totals = computed(() => ({
    bancas: [this.boards().length, this.store.boards().length],
    orgaos: [this.agencies().length, this.store.agencies().length],
    concursos: [this.contests().length, this.store.contests().length],
    provas: [this.exams().length, this.store.exams().length],
  }));

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      await this.store.load();
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  selectTab(tab: CatalogTab): void {
    this.tab.set(tab);
    this.search.set('');
    this.notice.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { aba: tab }, replaceUrl: true });
  }

  /** Setas esquerda/direita trocam de aba (padrão ARIA de tabs). */
  onTabKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const i = TABS.findIndex((t) => t.id === this.tab());
    const next = TABS[(i + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    this.selectTab(next.id);
    const tab = (event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`#tab-${next.id}`);
    tab?.focus();
    tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ---------------------------------------------------------------------------
  // Criar / editar
  // ---------------------------------------------------------------------------

  async add(): Promise<void> {
    switch (this.tab()) {
      case 'bancas':
        return this.saved('board', await this.boardDialog().open());
      case 'orgaos':
        return this.saved('agency', await this.agencyDialog().open());
      case 'concursos':
        return this.saved('contest', await this.contestDialog().open());
      case 'provas':
        return this.saved('exam', await this.examDialog().open(undefined, { contestId: this.contestFilter() || undefined }));
    }
  }

  async editBoard(board: Board): Promise<void> {
    this.saved('board', await this.boardDialog().open(board), true);
  }
  async editAgency(agency: Agency): Promise<void> {
    this.saved('agency', await this.agencyDialog().open(agency), true);
  }
  async editContest(contest: Contest): Promise<void> {
    this.saved('contest', await this.contestDialog().open(contest), true);
  }
  async addPosition(contest: Contest): Promise<void> {
    this.saved('position', await this.positionDialog().open(contest));
  }
  async editPosition(contest: Contest, position: Position): Promise<void> {
    this.saved('position', await this.positionDialog().open(contest, position), true);
  }
  async editExam(exam: Exam): Promise<void> {
    this.saved('exam', await this.examDialog().open(exam), true);
  }
  async addExamFor(contest: Contest, position: Position): Promise<void> {
    this.saved('exam', await this.examDialog().open(undefined, { contestId: contest.id, positionId: position.id }));
  }

  private saved(kind: CatalogKind, item: unknown, edited = false): void {
    if (!item) return;
    const { name, female } = KIND_NAME[kind];
    const verb = edited ? (female ? 'atualizada' : 'atualizado') : female ? 'criada' : 'criado';
    this.say('success', `${name} ${verb}.`);
  }

  // ---------------------------------------------------------------------------
  // Arquivar / excluir (só admin)
  // ---------------------------------------------------------------------------

  async setArchived(kind: CatalogKind, id: string, label: string, archived: boolean): Promise<void> {
    if (archived) {
      const ok = await this.confirmDialog().ask({
        title: `Arquivar ${label}?`,
        message: 'Some das listas de escolha e dos filtros, mas nada é apagado e o que já usa continua igual. Dá para restaurar depois.',
        confirmLabel: 'Arquivar',
      });
      if (!ok) return;
    }
    await this.run(id, async () => {
      await this.store.setArchived(kind, id, archived);
      const { name, female } = KIND_NAME[kind];
      this.say('success', `${name} ${archived ? (female ? 'arquivada' : 'arquivado') : female ? 'restaurada' : 'restaurado'}.`);
    });
  }

  async remove(kind: CatalogKind, id: string, label: string, archivedAt: string | null): Promise<void> {
    const ok = await this.confirmDialog().ask({
      title: `Excluir ${label}?`,
      message: 'A exclusão não tem volta. Se o item estiver em uso, ele não é excluído.',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;

    this.busyId.set(id);
    this.notice.set(null);
    try {
      await this.store.remove(kind, id);
      const { name, female } = KIND_NAME[kind];
      this.say('success', `${name} ${female ? 'excluída' : 'excluído'}.`);
    } catch (err) {
      const error = catalogError(err);
      if (error.code !== 'HAS_DEPENDENTS') {
        this.say('error', error.text);
        return;
      }
      const usedBy = dependentsText(error.dependents ?? {});
      if (archivedAt) {
        this.say('error', `Não dá para excluir ${label}: está em uso por ${usedBy} e já está arquivado. Exclua antes o que depende do item.`);
        return;
      }
      this.busyId.set(null);
      const archive = await this.confirmDialog().ask({
        title: `${label} está em uso`,
        message: `Não dá para excluir: está em uso por ${usedBy}. Arquivar esconde das listas de escolha sem apagar nada.`,
        confirmLabel: 'Arquivar em vez disso',
      });
      if (archive) {
        await this.run(id, async () => {
          await this.store.setArchived(kind, id, true);
          const { name, female } = KIND_NAME[kind];
          this.say('success', `${name} ${female ? 'arquivada' : 'arquivado'}.`);
        });
      }
    } finally {
      this.busyId.set(null);
    }
  }

  // ---------------------------------------------------------------------------

  protected boardLabel(b: Board): string {
    return `a banca ${b.acronym}`;
  }
  protected agencyLabel(a: Agency): string {
    return `o órgão ${a.acronym ?? a.name}`;
  }
  protected contestLabel(c: Contest): string {
    return `o concurso ${c.agency.label} ${c.name} (${c.year})`;
  }
  protected examLabel(e: Exam): string {
    return `a prova de ${formatDateOnly(e.date)} (${e.positionLabel})`;
  }

  protected countText(n: number, one: string, many: string): string {
    return `${n} ${n === 1 ? one : many}`;
  }

  protected inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  private visible(archivedAt: string | null, ...fields: (string | null)[]): boolean {
    if (archivedAt && !this.showArchived()) return false;
    const term = this.term();
    return !term || fields.some((f) => f && normalizeSearch(f).includes(term));
  }

  private async run(id: string, action: () => Promise<void>): Promise<void> {
    this.busyId.set(id);
    this.notice.set(null);
    try {
      await action();
    } catch (err) {
      this.say('error', catalogError(err).text);
    } finally {
      this.busyId.set(null);
    }
  }

  private say(kind: Notice['kind'], text: string): void {
    this.notice.set({ kind, text });
  }

  private initialTab(): CatalogTab {
    const aba = this.route.snapshot.queryParamMap.get('aba');
    return TABS.some((t) => t.id === aba) ? (aba as CatalogTab) : 'bancas';
  }
}
