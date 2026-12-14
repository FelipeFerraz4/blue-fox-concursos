import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../core/services/auth/roles.constants';
import { catalogError } from '../../../../core/services/catalog/catalog-errors';
import { dependentsText, normalizeSearch } from '../../../../core/services/catalog/catalog-labels';
import { QuestionsService, EMPTY_FILTERS } from '../../../../core/services/questions/questions.service';
import { TopicsStore } from '../../../../core/services/topics/topics.store';
import { ConfirmDialog } from '../../../../shared/components/general/confirm-dialog/confirm-dialog';
import { Topic } from '../../../../shared/model/types/topic.model';
import { TopicNameDialog } from './dialogs/topic-name-dialog';
import { TopicTargetDialog } from './dialogs/topic-target-dialog';

interface Notice {
  kind: 'success' | 'error';
  text: string;
}

/**
 * Árvore de temas (editor e admin): profundidade livre, contagem de questões por ramo, busca,
 * criar subtema, renomear, mover (arrastar no computador ou "Mover para…"), mesclar, arquivar e
 * excluir (os três últimos só admin). Tocar no nome seleciona o tema e mostra as ações dele.
 */
@Component({
  selector: 'app-admin-temas',
  imports: [NgTemplateOutlet, TopicNameDialog, TopicTargetDialog, ConfirmDialog],
  templateUrl: './temas.html',
  styleUrl: './temas.css',
})
export class AdminTemasPage {
  protected readonly store = inject(TopicsStore);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly questions = inject(QuestionsService);

  private readonly nameDialog = viewChild.required(TopicNameDialog);
  private readonly targetDialog = viewChild.required(TopicTargetDialog);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);

  protected readonly isAdmin = computed(() => this.auth.hasAnyRole([KeycloakRole.QUIZ_ADMIN]));
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly busy = signal(false);

  protected readonly search = signal('');
  protected readonly showArchived = signal(false);
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedId = signal<string | null>(null);
  protected readonly selected = computed(() => (this.selectedId() ? (this.store.byId().get(this.selectedId()!) ?? null) : null));

  // Arrastar e soltar (computador)
  protected readonly dragId = signal<string | null>(null);
  protected readonly dropId = signal<string | null>(null);
  private dragBranch = new Set<string>();

  /** Busca: temas cujo nome bate. */
  protected readonly matches = computed(() => {
    const term = normalizeSearch(this.search());
    if (!term) return null;
    return new Set(this.store.topics().filter((t) => normalizeSearch(t.name).includes(term)).map((t) => t.id));
  });

  /** Na busca, aparecem os temas que batem e os ancestrais deles (abertos). */
  private readonly searchVisible = computed(() => {
    const matches = this.matches();
    if (!matches) return null;
    const byId = this.store.byId();
    const visible = new Set<string>();
    for (const id of matches) {
      let node = byId.get(id);
      while (node && !visible.has(node.id)) {
        visible.add(node.id);
        node = node.parentId ? byId.get(node.parentId) : undefined;
      }
    }
    return visible;
  });

  protected readonly roots = computed(() => this.visibleChildren(''));
  protected readonly totals = computed(() => {
    const all = this.store.topics();
    return { topics: all.filter((t) => !t.archivedAt).length, archived: all.filter((t) => t.archivedAt).length };
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      await this.store.load();
      // Começa com o primeiro nível aberto
      if (!this.expanded().size) this.expanded.set(new Set(this.store.children().get('')?.map((t) => t.id) ?? []));
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected visibleChildren(parentId: string): Topic[] {
    const visible = this.searchVisible();
    return (this.store.children().get(parentId) ?? []).filter(
      (t) => (this.showArchived() || !t.archivedAt) && (!visible || visible.has(t.id)),
    );
  }

  protected isOpen(topic: Topic): boolean {
    return !!this.searchVisible() || this.expanded().has(topic.id);
  }

  protected toggle(topic: Topic): void {
    const next = new Set(this.expanded());
    if (next.has(topic.id)) next.delete(topic.id);
    else next.add(topic.id);
    this.expanded.set(next);
  }

  protected expandAll(open: boolean): void {
    this.expanded.set(open ? new Set(this.store.topics().filter((t) => t.childCount).map((t) => t.id)) : new Set());
  }

  protected select(topic: Topic): void {
    this.selectedId.set(this.selectedId() === topic.id ? null : topic.id);
  }

  protected setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  // ---------------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------------

  async addRoot(): Promise<void> {
    const topic = await this.nameDialog().create(null);
    if (topic) this.done(`Tema "${topic.name}" criado.`, topic);
  }

  async addChild(parent: Topic): Promise<void> {
    const topic = await this.nameDialog().create(parent);
    if (!topic) return;
    this.expanded.set(new Set([...this.expanded(), parent.id]));
    this.done(`Subtema "${topic.name}" criado em ${parent.name}.`, topic);
  }

  async rename(topic: Topic): Promise<void> {
    const updated = await this.nameDialog().rename(topic);
    if (updated) this.done(`Tema renomeado para "${updated.name}".`, updated);
  }

  async move(topic: Topic): Promise<void> {
    const moved = await this.targetDialog().move(topic);
    if (moved) this.afterMove(moved);
  }

  async merge(topic: Topic): Promise<void> {
    const target = await this.targetDialog().merge(topic);
    if (target) this.done(`"${topic.name}" foi mesclado em "${target.name}".`, target);
  }

  async setArchived(topic: Topic, archived: boolean): Promise<void> {
    if (archived) {
      const ok = await this.confirmDialog().ask({
        title: `Arquivar "${topic.name}"?`,
        message: 'O tema e os subtemas somem do seletor de temas (questões novas, filtros). As questões já ligadas continuam como estão.',
        confirmLabel: 'Arquivar',
      });
      if (!ok) return;
    }
    await this.run(async () => {
      const updated = await this.store.setArchived(topic.id, archived);
      this.done(archived ? `"${topic.name}" arquivado.` : `"${topic.name}" restaurado.`, updated);
    });
  }

  async remove(topic: Topic): Promise<void> {
    const ok = await this.confirmDialog().ask({
      title: `Excluir "${topic.name}"?`,
      message: 'A exclusão não tem volta. Tema com subtemas ou questões não é excluído (mescle ou arquive).',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    await this.run(async () => {
      try {
        await this.store.remove(topic.id);
        this.selectedId.set(null);
        this.say('success', `"${topic.name}" excluído.`);
      } catch (err) {
        const error = catalogError(err);
        if (error.code !== 'HAS_DEPENDENTS') throw err;
        this.say('error', `Não dá para excluir "${topic.name}": tem ${dependentsText(error.dependents ?? {})}. Mescle com outro tema ou arquive.`);
      }
    });
  }

  /** Abre a lista de questões filtrada pelo ramo. */
  showQuestions(topic: Topic): void {
    this.questions.filters.set({ ...EMPTY_FILTERS, topicId: topic.id });
    void this.router.navigate(['/admin/questoes']);
  }

  // ---------------------------------------------------------------------------
  // Arrastar e soltar: solta em cima de um tema = vira filho dele; na faixa da raiz = vai para a raiz
  // ---------------------------------------------------------------------------

  onDragStart(event: DragEvent, topic: Topic): void {
    this.dragId.set(topic.id);
    this.dragBranch = this.store.branchIds(topic.id);
    event.dataTransfer?.setData('text/plain', topic.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  onDragOver(event: DragEvent, target: Topic | null): void {
    const dragId = this.dragId();
    if (!dragId) return;
    const dragged = this.store.byId().get(dragId);
    const valid = target ? !this.dragBranch.has(target.id) && dragged?.parentId !== target.id : !!dragged?.parentId;
    if (!valid) return;
    event.preventDefault();
    this.dropId.set(target?.id ?? '');
  }

  async onDrop(event: DragEvent, target: Topic | null): Promise<void> {
    event.preventDefault();
    const dragId = this.dragId();
    this.onDragEnd();
    if (!dragId) return;
    await this.run(async () => {
      const moved = await this.store.move(dragId, target?.id ?? null);
      if (target) this.expanded.set(new Set([...this.expanded(), target.id]));
      this.afterMove(moved);
    });
  }

  onDragEnd(): void {
    this.dragId.set(null);
    this.dropId.set(null);
  }

  // ---------------------------------------------------------------------------

  private afterMove(moved: Topic): void {
    const parent = moved.parentId ? this.store.byId().get(moved.parentId) : null;
    this.done(`"${moved.name}" agora está em ${parent ? this.store.label(parent.id) : 'raiz da árvore'}.`, moved);
  }

  private done(text: string, topic: Topic): void {
    this.say('success', text);
    this.selectedId.set(topic.id);
    this.reveal(topic.id);
  }

  /** Abre o caminho até o tema (ao criar, mover ou mesclar ele pode ter ido para um ramo fechado). */
  private reveal(id: string): void {
    const byId = this.store.byId();
    const next = new Set(this.expanded());
    let node = byId.get(id);
    while (node?.parentId) {
      next.add(node.parentId);
      node = byId.get(node.parentId);
    }
    this.expanded.set(next);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.notice.set(null);
    try {
      await action();
    } catch (err) {
      this.say('error', catalogError(err).text);
    } finally {
      this.busy.set(false);
    }
  }

  private say(kind: Notice['kind'], text: string): void {
    this.notice.set({ kind, text });
  }
}
