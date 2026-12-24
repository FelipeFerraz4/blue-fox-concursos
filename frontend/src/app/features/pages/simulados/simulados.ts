import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PracticeService } from '../../../core/services/practice/practice.service';
import { TopicsStore } from '../../../core/services/topics/topics.store';
import { TopicPicker } from '../../../shared/components/general/topic-picker/topic-picker';
import type {
  CorrectionMode,
  CustomPracticeFilters,
  PracticeMode,
  PracticeOptions,
  PracticeSituation,
  PracticeSummary,
} from '../../../shared/model/types/practice.model';
import type { QuestionType } from '../../../shared/model/types/import.model';

@Component({
  selector: 'app-simulados-page',
  imports: [FormsModule, RouterLink, TopicPicker],
  templateUrl: './simulados.html',
  styleUrl: './simulados.css',
})
export class SimuladosPage implements OnInit {
  private readonly practice = inject(PracticeService);
  private readonly topicsStore = inject(TopicsStore);
  private readonly router = inject(Router);

  protected readonly mode = signal<PracticeMode>('EXAM');
  protected readonly options = signal<PracticeOptions>({ exams: [], boards: [], agencies: [], years: [] });
  protected readonly history = signal<PracticeSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly starting = signal(false);
  protected readonly error = signal<string | null>(null);

  // Modo Prova Original
  protected readonly selectedExamId = signal('');
  protected readonly selectedExam = computed(() =>
    this.options().exams.find((e) => e.id === this.selectedExamId()) ?? null,
  );
  protected readonly useExamDuration = signal(true);
  /** Versão da prova (língua estrangeira); obrigatória quando a prova tem versões */
  protected readonly selectedVariant = signal('');
  protected readonly needsVariant = computed(() => (this.selectedExam()?.variants.length ?? 0) > 0 && !this.selectedVariant());

  // Modo Personalizado
  protected readonly selectedTopicIds = signal<string[]>([]);
  protected readonly selectedBoardId = signal('');
  protected readonly selectedAgencyId = signal('');
  protected readonly selectedYear = signal('');
  protected readonly selectedType = signal<QuestionType | ''>('');
  protected readonly situation = signal<PracticeSituation>('ALL');
  protected readonly questionLimit = signal(20);
  protected readonly customDurationMin = signal<number | null>(null);
  protected readonly matchingCount = signal<number | null>(null);

  // Opções comuns
  protected readonly correctionMode = signal<CorrectionMode>('END');
  protected readonly trueFalsePenalty = signal(false);

  async ngOnInit(): Promise<void> {
    try {
      const [opts, list] = await Promise.all([
        this.practice.getOptions(),
        this.practice.list(),
        this.topicsStore.load(),
      ]);
      this.options.set(opts);
      this.history.set(list);
      if (opts.exams.length > 0) {
        this.onSelectExam(opts.exams[0].id);
      }
      await this.refreshCount();
    } catch {
      this.error.set('Não foi possível carregar os simulados.');
    } finally {
      this.loading.set(false);
    }
  }

  protected onSelectExam(examId: string): void {
    this.selectedExamId.set(examId);
    this.selectedVariant.set('');
    const exam = this.options().exams.find((e) => e.id === examId);
    if (exam) {
      this.trueFalsePenalty.set(exam.questionType === 'TRUE_FALSE');
    }
  }

  protected addTopic(topicId: string | null): void {
    if (!topicId || this.selectedTopicIds().includes(topicId)) return;
    this.selectedTopicIds.update((list) => [...list, topicId]);
    void this.refreshCount();
  }

  protected removeTopic(topicId: string): void {
    this.selectedTopicIds.update((list) => list.filter((id) => id !== topicId));
    void this.refreshCount();
  }

  protected topicLabel(id: string): string {
    return this.topicsStore.labels().get(id) ?? id;
  }

  protected currentFilters(): CustomPracticeFilters {
    return {
      topicIds: this.selectedTopicIds().length ? this.selectedTopicIds() : undefined,
      boardIds: this.selectedBoardId() ? [this.selectedBoardId()] : undefined,
      agencyIds: this.selectedAgencyId() ? [this.selectedAgencyId()] : undefined,
      years: this.selectedYear() ? [Number(this.selectedYear())] : undefined,
      type: this.selectedType() || undefined,
      situation: this.situation(),
    };
  }

  protected async refreshCount(): Promise<void> {
    try {
      const { count } = await this.practice.countCustom(this.currentFilters());
      this.matchingCount.set(count);
    } catch {
      this.matchingCount.set(null);
    }
  }

  protected async start(): Promise<void> {
    this.starting.set(true);
    this.error.set(null);
    try {
      const exam = this.selectedExam();
      const created =
        this.mode() === 'EXAM'
          ? await this.practice.create({
              mode: 'EXAM',
              examId: this.selectedExamId(),
              examVariant: this.selectedVariant() || undefined,
              correctionMode: this.correctionMode(),
              trueFalsePenalty: this.trueFalsePenalty(),
              durationMin: this.useExamDuration() ? (exam?.durationMin ?? null) : null,
            })
          : await this.practice.create({
              mode: 'CUSTOM',
              filters: this.currentFilters(),
              limit: this.questionLimit(),
              correctionMode: this.correctionMode(),
              trueFalsePenalty: this.trueFalsePenalty(),
              durationMin: this.customDurationMin(),
            });
      await this.router.navigate(['/simulados', created.id]);
    } catch {
      this.error.set('Não foi possível iniciar o simulado com essas opções.');
    } finally {
      this.starting.set(false);
    }
  }
}
