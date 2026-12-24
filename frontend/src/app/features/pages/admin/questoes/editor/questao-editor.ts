import { Component, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../../core/services/auth/roles.constants';
import { CatalogError, catalogError } from '../../../../../core/services/catalog/catalog-errors';
import { QUESTION_TYPE_LABEL, formatDateOnly } from '../../../../../core/services/catalog/catalog-labels';
import { CatalogStore } from '../../../../../core/services/catalog/catalog.store';
import { QuestionsService, STATUS_LABEL } from '../../../../../core/services/questions/questions.service';
import { TopicsStore } from '../../../../../core/services/topics/topics.store';
import { ConfirmDialog } from '../../../../../shared/components/general/confirm-dialog/confirm-dialog';
import { MarkdownView } from '../../../../../shared/components/general/markdown/markdown';
import { TopicPicker } from '../../../../../shared/components/general/topic-picker/topic-picker';
import { Exam, QuestionType } from '../../../../../shared/model/types/catalog.model';
import { Question, QuestionPayload, QuestionStatus } from '../../../../../shared/model/types/question.model';
import { Topic } from '../../../../../shared/model/types/topic.model';

const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
const MAX_TOPICS = 5;

interface TopicLink {
  topicId: string;
  isPrimary: boolean;
}

/**
 * Cadastro e edição de uma questão (tela inteira, não diálogo: o formulário é longo).
 * As regras são as mesmas do backend (QuestionsService), checadas aqui antes de enviar para
 * a mensagem sair em português e no campo certo.
 */
@Component({
  selector: 'app-questao-editor',
  imports: [ReactiveFormsModule, RouterLink, MarkdownView, TopicPicker, ConfirmDialog],
  templateUrl: './questao-editor.html',
  styleUrl: './questao-editor.css',
})
export class QuestaoEditorPage implements OnInit {
  /** Parâmetro da rota (withComponentInputBinding); ausente em /admin/questoes/nova. */
  readonly id = input<string>();

  private readonly api = inject(QuestionsService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly topics = inject(TopicsStore);
  protected readonly catalog = inject(CatalogStore);
  private readonly fb = inject(FormBuilder);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);

  protected readonly letters = LETTERS;
  protected readonly typeLabel = QUESTION_TYPE_LABEL;
  protected readonly types: QuestionType[] = ['MULTIPLE_CHOICE', 'TRUE_FALSE'];
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly statuses = Object.keys(STATUS_LABEL) as QuestionStatus[];
  protected readonly isAdmin = computed(() => this.auth.hasAnyRole([KeycloakRole.QUIZ_ADMIN]));

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal<CatalogError | null>(null);
  protected readonly notice = signal<string | null>(this.api.takeFlash());
  protected readonly question = signal<Question | null>(null);
  protected readonly status = signal<QuestionStatus>('APPROVED');
  protected readonly previewStatement = signal(false);
  protected readonly previewExplanation = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    type: ['MULTIPLE_CHOICE' as QuestionType],
    hasBaseText: [false],
    baseTitle: ['', Validators.maxLength(120)],
    baseContent: ['', Validators.maxLength(20000)],
    baseSource: ['', Validators.maxLength(300)],
    statement: ['', [Validators.required, Validators.maxLength(20000), Validators.pattern(/\S/)]],
    alternatives: this.fb.nonNullable.array(LETTERS.slice(0, 5).map(() => this.fb.nonNullable.control('', Validators.maxLength(5000)))),
    answer: [''],
    annulled: [false],
    explanation: ['', Validators.maxLength(10000)],
    exams: this.fb.array<ReturnType<QuestaoEditorPage['examGroup']>>([]),
  });
  protected readonly topicLinks = signal<TopicLink[]>([]);

  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly type = computed(() => this.formValue().type ?? 'MULTIPLE_CHOICE');
  protected readonly hasBaseText = computed(() => !!this.formValue().hasBaseText);
  /** Quantas alternativas a questão usa (2 a 5); as de baixo ficam escondidas. */
  protected readonly altCount = signal(5);
  protected readonly excludedTopics = computed(() => new Set(this.topicLinks().map((t) => t.topicId)));

  /** Provas que podem ser escolhidas: ativas e as já ligadas. */
  protected readonly examOptions = computed(() => {
    const linked = new Set(this.question()?.exams.map((e) => e.examId) ?? []);
    return this.catalog.exams().filter((e) => !e.archivedAt || linked.has(e.id));
  });

  get alternatives(): FormArray {
    return this.form.controls.alternatives;
  }

  get exams() {
    return this.form.controls.exams;
  }

  // O id da rota só chega depois do construtor
  ngOnInit(): void {
    void this.init();
  }

  private async init(): Promise<void> {
    try {
      await Promise.all([this.topics.load(), this.catalog.load()]);
      const id = this.id();
      if (id) this.fill(await this.api.get(id));
    } catch (err) {
      this.loadError.set(catalogError(err).text);
    } finally {
      this.loading.set(false);
    }
  }

  private fill(q: Question): void {
    this.question.set(q);
    this.status.set(q.status);
    this.altCount.set(Math.max(2, q.alternatives.length || 5));
    this.form.reset({
      type: q.type,
      hasBaseText: !!q.baseText,
      baseTitle: q.baseText?.title ?? '',
      baseContent: q.baseText?.content ?? '',
      baseSource: q.baseText?.source ?? '',
      statement: q.statement,
      alternatives: LETTERS.map((l) => q.alternatives.find((a) => a.letter === l)?.text ?? ''),
      answer: q.answer ?? '',
      annulled: q.annulled,
      explanation: q.explanation ?? '',
    });
    this.exams.clear();
    for (const link of q.exams) this.exams.push(this.examGroup(link.examId, link.number, link.section ?? '', link.variant ?? ''));
    this.topicLinks.set(q.topics.map((t) => ({ topicId: t.topicId, isPrimary: t.isPrimary })));
  }

  protected examGroup(examId = '', number: number | null = null, section = '', variant = '') {
    return this.fb.group({
      examId: [examId, Validators.required],
      number: [number, [Validators.required, Validators.min(1), Validators.max(500)]],
      section: [section, Validators.maxLength(120)],
      variant: [variant, Validators.maxLength(60)],
    });
  }

  // ---------------------------------------------------------------------------
  // Alternativas, temas, provas
  // ---------------------------------------------------------------------------

  protected setType(type: QuestionType): void {
    this.form.controls.type.setValue(type);
    // O gabarito muda de natureza (letra × certo/errado)
    this.form.controls.answer.setValue('');
  }

  protected addAlternative(): void {
    this.altCount.set(Math.min(5, this.altCount() + 1));
  }

  protected removeAlternative(): void {
    const last = LETTERS[this.altCount() - 1];
    this.alternatives.at(this.altCount() - 1).setValue('');
    if (this.form.controls.answer.value === last) this.form.controls.answer.setValue('');
    this.altCount.set(Math.max(2, this.altCount() - 1));
  }

  protected addTopic(topic: Topic): void {
    const links = this.topicLinks();
    if (links.length >= MAX_TOPICS || links.some((l) => l.topicId === topic.id)) return;
    this.topicLinks.set([...links, { topicId: topic.id, isPrimary: links.length === 0 }]);
  }

  protected removeTopic(topicId: string): void {
    const rest = this.topicLinks().filter((l) => l.topicId !== topicId);
    if (rest.length && !rest.some((l) => l.isPrimary)) rest[0] = { ...rest[0], isPrimary: true };
    this.topicLinks.set(rest);
  }

  protected setPrimary(topicId: string): void {
    this.topicLinks.set(this.topicLinks().map((l) => ({ ...l, isPrimary: l.topicId === topicId })));
  }

  protected topicArchived(topicId: string): boolean {
    return !this.topics.selectable().some((t) => t.id === topicId);
  }

  protected addExam(): void {
    this.exams.push(this.examGroup());
  }

  protected removeExam(index: number): void {
    this.exams.removeAt(index);
  }

  protected examLabel(e: Exam): string {
    return `${e.agencyLabel} · ${e.contestLabel} · ${e.positionLabel} · ${formatDateOnly(e.date)}${e.code ? ` · caderno ${e.code}` : ''}`;
  }

  // ---------------------------------------------------------------------------
  // Validação e envio
  // ---------------------------------------------------------------------------

  /** Problemas que impedem salvar, em português (mesmas regras do backend). */
  protected readonly problems = computed(() => {
    this.formValue();
    const v = this.form.getRawValue();
    const list: string[] = [];
    if (!v.statement.trim()) list.push('Escreva o enunciado.');
    if (v.hasBaseText && !v.baseContent.trim()) list.push('Escreva o texto-base ou desmarque "Tem texto-base".');
    if (v.type === 'MULTIPLE_CHOICE') {
      const empty = v.alternatives.slice(0, this.altCount()).findIndex((t) => !t.trim());
      if (empty !== -1) list.push(`Preencha a alternativa ${LETTERS[empty]}.`);
    }
    if (!v.answer && !v.annulled) list.push('Marque o gabarito (ou "Questão anulada").');
    const links = this.topicLinks();
    if (!links.length) list.push('Escolha pelo menos um tema.');
    if (this.form.controls.exams.invalid) list.push('Complete as provas: escolha a prova e o número da questão (1 a 500).');
    const examIds = v.exams.map((e) => e.examId).filter(Boolean);
    if (new Set(examIds).size !== examIds.length) list.push('A mesma prova aparece duas vezes.');
    return list;
  });

  async save(): Promise<void> {
    this.submitted.set(true);
    this.error.set(null);
    if (this.problems().length || this.form.invalid) return;
    const v = this.form.getRawValue();
    const payload: QuestionPayload = {
      type: v.type,
      statement: v.statement.trim(),
      baseText: v.hasBaseText ? { title: v.baseTitle.trim() || null, content: v.baseContent.trim(), source: v.baseSource.trim() || null } : null,
      alternatives:
        v.type === 'MULTIPLE_CHOICE' ? v.alternatives.slice(0, this.altCount()).map((text, i) => ({ letter: LETTERS[i], text: text.trim() })) : [],
      answer: v.answer || null,
      annulled: v.annulled,
      explanation: v.explanation.trim() || null,
      topics: this.topicLinks(),
      exams: v.exams.map((e) => ({
        examId: e.examId ?? '',
        number: Number(e.number),
        section: e.section?.trim() || null,
        variant: e.variant?.trim() || null,
      })),
    };
    const current = this.question();
    this.saving.set(true);
    try {
      let saved = await this.api.save(payload, current?.id);
      if (current && this.isAdmin() && this.status() !== saved.status) saved = await this.api.setStatus(saved.id, this.status());
      if (current) {
        this.fill(saved);
        this.notice.set('Questão salva.');
      } else {
        this.api.flash.set(saved.status === 'PENDING' ? 'Questão criada. Ela fica pendente até o admin aprovar.' : 'Questão criada.');
        void this.router.navigate(['/admin/questoes', saved.id], { replaceUrl: true });
      }
    } catch (err) {
      this.error.set(catalogError(err));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(): Promise<void> {
    const q = this.question();
    if (!q) return;
    const ok = await this.confirmDialog().ask({
      title: 'Excluir esta questão?',
      message: 'Ela sai do banco e de todas as provas em que aparece. Não dá para desfazer. Para só tirar dos simulados, arquive (status).',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    this.saving.set(true);
    try {
      await this.api.remove(q.id);
      this.api.flash.set('Questão excluída.');
      void this.router.navigate(['/admin/questoes']);
    } catch (err) {
      this.error.set(catalogError(err));
    } finally {
      this.saving.set(false);
    }
  }
}
