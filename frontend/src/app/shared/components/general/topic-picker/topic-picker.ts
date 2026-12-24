import { Component, computed, inject, input, output, signal } from '@angular/core';
import { normalizeSearch } from '../../../../core/services/catalog/catalog-labels';
import { TopicsStore } from '../../../../core/services/topics/topics.store';
import { Topic } from '../../../model/types/topic.model';

let nextId = 0;

interface Result {
  topic: Topic;
  /** Ancestrais ("TI › Banco de Dados") e o nome do tema, separados para destacar o nome. */
  parents: string;
}

/**
 * Seletor de tema reutilizável (questões, filtros, mover/mesclar, importação): busca pelo nome em
 * qualquer parte do caminho, sem acento, e mostra o caminho completo. Combobox ARIA com setas,
 * Enter e Esc. Só oferece temas que podem ser escolhidos (sem arquivado no caminho).
 */
@Component({
  selector: 'app-topic-picker',
  templateUrl: './topic-picker.html',
  styleUrl: './topic-picker.css',
})
export class TopicPicker {
  private readonly store = inject(TopicsStore);

  /** id do <input>, para o <label for> de quem usa. */
  readonly inputId = input(`topic-picker-${++nextId}`);
  readonly placeholder = input('Buscar tema pelo nome');
  /** Temas que não podem ser escolhidos (já escolhidos, ou o próprio ramo ao mover). */
  readonly exclude = input<ReadonlySet<string>>(new Set());
  readonly disabled = input(false);
  readonly picked = output<Topic>();

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  protected readonly listId = computed(() => `${this.inputId()}-list`);

  protected readonly results = computed<Result[]>(() => {
    const words = normalizeSearch(this.query()).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const exclude = this.exclude();
    const labels = this.store.labels();
    return this.store
      .selectable()
      .filter((t) => !exclude.has(t.id))
      .map((t) => ({ topic: t, label: labels.get(t.id) ?? t.name }))
      .filter(({ label }) => {
        const text = normalizeSearch(label);
        return words.every((w) => text.includes(w));
      })
      // Primeiro quem tem a busca no próprio nome; depois pelo caminho
      .sort((a, b) => {
        const an = words.some((w) => normalizeSearch(a.topic.name).includes(w)) ? 0 : 1;
        const bn = words.some((w) => normalizeSearch(b.topic.name).includes(w)) ? 0 : 1;
        return an - bn || a.label.localeCompare(b.label, 'pt-BR');
      })
      .slice(0, 8)
      .map(({ topic, label }) => ({ topic, parents: label.slice(0, Math.max(0, label.length - topic.name.length - 3)) }));
  });

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.active.set(0);
    this.open.set(true);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      this.open.set(true);
      this.active.set((this.active() + 1) % count);
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      this.active.set((this.active() - 1 + count) % count);
    } else if (event.key === 'Enter') {
      const result = this.results()[this.active()];
      if (this.open() && result) {
        event.preventDefault();
        this.pick(result.topic);
      }
    } else if (event.key === 'Escape' && this.open()) {
      // Fecha a lista sem fechar o diálogo em volta
      event.preventDefault();
      event.stopPropagation();
      this.open.set(false);
    }
  }

  protected pick(topic: Topic): void {
    this.picked.emit(topic);
    this.query.set('');
    this.open.set(false);
  }

  protected optionId(index: number): string {
    return `${this.inputId()}-opt-${index}`;
  }
}
