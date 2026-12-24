import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QUESTION_TYPE_LABEL, normalizeSearch } from '../../../../core/services/catalog/catalog-labels';
import { CatalogStore } from '../../../../core/services/catalog/catalog.store';
import { EMPTY_FILTERS, QuestionsService, STATUS_LABEL } from '../../../../core/services/questions/questions.service';
import { TopicsStore } from '../../../../core/services/topics/topics.store';
import { TopicPicker } from '../../../../shared/components/general/topic-picker/topic-picker';
import { QuestionType } from '../../../../shared/model/types/catalog.model';
import { QuestionFilters, QuestionPage, QuestionStatus } from '../../../../shared/model/types/question.model';
import { Topic } from '../../../../shared/model/types/topic.model';

const PAGE_SIZE = 20;

/**
 * Banco de questões (editor e admin): lista com filtros por prova, ramo de tema, status e tipo,
 * e busca no enunciado. Os filtros ficam guardados no QuestionsService ao abrir uma questão e voltar.
 */
@Component({
  selector: 'app-admin-questoes',
  imports: [RouterLink, TopicPicker],
  templateUrl: './questoes.html',
  styleUrl: './questoes.css',
})
export class AdminQuestoesPage {
  private readonly api = inject(QuestionsService);
  protected readonly topics = inject(TopicsStore);
  protected readonly catalog = inject(CatalogStore);

  protected readonly statusLabel = STATUS_LABEL;
  protected readonly typeLabel = QUESTION_TYPE_LABEL;
  protected readonly statuses = Object.keys(STATUS_LABEL) as QuestionStatus[];
  protected readonly types = Object.keys(QUESTION_TYPE_LABEL) as QuestionType[];

  protected readonly filters = this.api.filters;
  protected readonly page = signal<QuestionPage | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly notice = signal<string | null>(this.api.takeFlash());

  protected readonly pages = computed(() => Math.max(1, Math.ceil((this.page()?.total ?? 0) / PAGE_SIZE)));
  protected readonly hasFilters = computed(() => {
    const f = this.filters();
    return !!(f.search || f.topicId || f.examId || f.status || f.type);
  });
  /** Provas no filtro: as com questões primeiro, mais recentes antes. */
  protected readonly examOptions = computed(() =>
    [...this.catalog.exams()].sort((a, b) => Number(b.questionCount > 0) - Number(a.questionCount > 0) || b.date.localeCompare(a.date)),
  );

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private requestId = 0;

  constructor() {
    // Temas e provas alimentam os filtros; a lista não espera por eles
    void this.topics.load().catch(() => undefined);
    void this.catalog.load().catch(() => undefined);
    void this.fetch();
  }

  async fetch(): Promise<void> {
    const id = ++this.requestId;
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const page = await this.api.list(this.filters(), PAGE_SIZE);
      if (id === this.requestId) this.page.set(page);
    } catch {
      if (id === this.requestId) this.loadError.set(true);
    } finally {
      if (id === this.requestId) this.loading.set(false);
    }
  }

  protected update(patch: Partial<QuestionFilters>): void {
    this.filters.set({ ...this.filters(), page: 1, ...patch });
    void this.fetch();
  }

  protected onSearch(event: Event): void {
    const search = (event.target as HTMLInputElement).value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.update({ search }), 300);
  }

  protected value(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected pickTopic(topic: Topic): void {
    this.update({ topicId: topic.id });
  }

  protected goTo(page: number): void {
    this.filters.set({ ...this.filters(), page });
    void this.fetch();
  }

  protected clear(): void {
    this.filters.set({ ...EMPTY_FILTERS });
    void this.fetch();
  }

  protected highlight(text: string): boolean {
    const term = normalizeSearch(this.filters().search);
    return !!term && normalizeSearch(text).includes(term);
  }

  protected examLabel(e: { agencyLabel: string; contestLabel: string; positionLabel: string; date: string; code: string | null }): string {
    const [y, m, d] = e.date.split('-');
    return `${e.agencyLabel} · ${e.contestLabel} · ${e.positionLabel} · ${d}/${m}/${y}${e.code ? ` · caderno ${e.code}` : ''}`;
  }
}
