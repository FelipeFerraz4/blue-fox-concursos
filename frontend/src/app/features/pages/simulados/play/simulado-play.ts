import { Component, HostListener, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PracticeService } from '../../../../core/services/practice/practice.service';
import { MarkdownView } from '../../../../shared/components/general/markdown/markdown';
import { QuestionComments } from '../../../../shared/components/general/question-comments/question-comments';
import { ReportQuestionDialog } from '../../../../shared/components/general/report-question-dialog/report-question-dialog';
import { SuggestTopicDialog } from '../../../../shared/components/general/suggest-topic-dialog/suggest-topic-dialog';
import type { PracticeDetail, PracticeQuestionItem } from '../../../../shared/model/types/practice.model';

@Component({
  selector: 'app-simulado-play-page',
  imports: [RouterLink, MarkdownView, QuestionComments, SuggestTopicDialog, ReportQuestionDialog],
  templateUrl: './simulado-play.html',
  styleUrl: './simulado-play.css',
})
export class SimuladoPlayPage implements OnInit, OnDestroy {
  private readonly practice = inject(PracticeService);
  private readonly router = inject(Router);

  readonly id = input<string>('');

  protected readonly detail = signal<PracticeDetail | null>(null);
  protected readonly currentIndex = signal(0);
  protected readonly loading = signal(true);
  protected readonly finishing = signal(false);
  protected readonly retrying = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly elapsedSec = signal(0);

  private timerId: ReturnType<typeof setInterval> | null = null;
  private questionSeconds = 0;

  protected readonly currentQuestion = computed<PracticeQuestionItem | null>(() => {
    const d = this.detail();
    if (!d || d.questions.length === 0) return null;
    return d.questions[this.currentIndex()] ?? null;
  });

  async ngOnInit(): Promise<void> {
    await this.load();
    this.timerId = setInterval(() => {
      if (this.detail()?.status === 'IN_PROGRESS') {
        this.elapsedSec.update((s) => s + 1);
        this.questionSeconds++;
      }
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.timerId) clearInterval(this.timerId);
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const data = await this.practice.getById(this.id());
      this.detail.set(data);
      this.elapsedSec.set(data.totalTimeSec);
      const firstUnanswered = data.questions.findIndex((q) => q.selectedAnswer === null && !q.annulled);
      this.currentIndex.set(firstUnanswered >= 0 ? firstUnanswered : 0);
      this.questionSeconds = this.currentQuestion()?.timeSpentSec ?? 0;
    } catch {
      this.error.set('Não foi possível carregar o simulado.');
    } finally {
      this.loading.set(false);
    }
  }

  @HostListener('window:keydown', ['$event'])
  protected onKeyDown(event: KeyboardEvent): void {
    const d = this.detail();
    const q = this.currentQuestion();
    if (!d || d.status !== 'IN_PROGRESS' || !q) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.goTo(this.currentIndex() + 1);
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.goTo(this.currentIndex() - 1);
      return;
    }

    const upper = event.key.toUpperCase();
    if (q.type === 'TRUE_FALSE' && (upper === 'C' || upper === 'E')) {
      void this.selectAnswer(upper);
    } else if (q.type === 'MULTIPLE_CHOICE' && q.alternatives.some((a) => a.letter === upper)) {
      void this.selectAnswer(upper);
    }
  }

  protected goTo(index: number): void {
    const d = this.detail();
    if (!d || index < 0 || index >= d.questions.length) return;
    this.currentIndex.set(index);
    this.questionSeconds = d.questions[index].timeSpentSec;
  }

  protected async selectAnswer(letter: string): Promise<void> {
    const d = this.detail();
    const q = this.currentQuestion();
    if (!d || !q || d.status !== 'IN_PROGRESS' || q.annulled) return;

    const next = q.selectedAnswer === letter ? null : letter;
    try {
      const res = await this.practice.answerQuestion(d.id, q.questionId, {
        selectedAnswer: next,
        timeSpentSec: this.questionSeconds,
      });
      this.patchQuestion(q.questionId, {
        selectedAnswer: res.selectedAnswer,
        flaggedForReview: res.flaggedForReview,
        timeSpentSec: res.timeSpentSec,
        revealed: res.revealed,
        answer: res.answer,
        isCorrect: res.isCorrect,
        explanation: res.explanation,
      });
    } catch {
      this.error.set('Não foi possível salvar a resposta.');
    }
  }

  protected async toggleFlag(): Promise<void> {
    const d = this.detail();
    const q = this.currentQuestion();
    if (!d || !q || d.status !== 'IN_PROGRESS') return;

    try {
      const res = await this.practice.answerQuestion(d.id, q.questionId, {
        flaggedForReview: !q.flaggedForReview,
        timeSpentSec: this.questionSeconds,
      });
      this.patchQuestion(q.questionId, { flaggedForReview: res.flaggedForReview });
    } catch {
      this.error.set('Não foi possível marcar a questão.');
    }
  }

  protected async finish(): Promise<void> {
    const d = this.detail();
    if (!d) return;
    this.finishing.set(true);
    this.error.set(null);
    try {
      this.detail.set(await this.practice.finish(d.id));
    } catch {
      this.error.set('Não foi possível finalizar o simulado.');
    } finally {
      this.finishing.set(false);
    }
  }

  protected async retryWrong(): Promise<void> {
    const d = this.detail();
    if (!d) return;
    this.retrying.set(true);
    this.error.set(null);
    try {
      const next = await this.practice.retryWrong(d.id);
      await this.router.navigate(['/simulados', next.id]);
      await this.load();
    } catch {
      this.error.set('Não foi possível criar o simulado com as erradas.');
    } finally {
      this.retrying.set(false);
    }
  }

  protected formatDuration(totalSec: number): string {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  private patchQuestion(questionId: string, patch: Partial<PracticeQuestionItem>): void {
    this.detail.update((d) => {
      if (!d) return d;
      const questions = d.questions.map((item) => (item.questionId === questionId ? { ...item, ...patch } : item));
      return {
        ...d,
        questions,
        answeredCount: questions.filter((q) => q.selectedAnswer !== null).length,
      };
    });
  }
}
