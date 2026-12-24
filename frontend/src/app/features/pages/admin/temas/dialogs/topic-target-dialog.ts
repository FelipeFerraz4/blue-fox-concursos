import { Component, computed, inject, signal } from '@angular/core';
import { TopicsStore } from '../../../../../core/services/topics/topics.store';
import { FormDialogBase } from '../../../../../shared/components/general/form-dialog/form-dialog-base';
import { TopicPicker } from '../../../../../shared/components/general/topic-picker/topic-picker';
import { Topic } from '../../../../../shared/model/types/topic.model';

type Mode = 'move' | 'merge';

/**
 * "Mover para…" (alternativa ao arrastar, e o jeito no celular) e "Mesclar com…". O seletor não
 * oferece o próprio ramo; mover aceita também a raiz.
 */
@Component({
  selector: 'app-topic-target-dialog',
  imports: [TopicPicker],
  template: `
    <dialog #dialog class="dialog" [attr.aria-labelledby]="uid + '-title'" (close)="onClosed()">
      <h2 [id]="uid + '-title'">{{ mode() === 'move' ? 'Mover tema' : 'Mesclar tema' }}</h2>
      <p>
        <strong>{{ sourceLabel() }}</strong>
        @if (mode() === 'merge') {
          <span class="hint"> · {{ source()?.branchQuestionCount ?? 0 }} questões no ramo</span>
        }
      </p>
      @if (mode() === 'merge') {
        <p class="alert alert-warning">
          As questões e os subtemas passam para o destino e este tema é excluído. Não dá para desfazer.
        </p>
      }

      <div class="field">
        <label [for]="uid + '-picker'">{{ mode() === 'move' ? 'Mover para dentro de' : 'Mesclar com' }}</label>
        <app-topic-picker [inputId]="uid + '-picker'" [exclude]="excluded()" (picked)="target.set($event); toRoot.set(false)" />
      </div>

      @if (target(); as t) {
        <p class="chosen">Destino: <strong>{{ label(t) }}</strong></p>
      } @else if (mode() === 'move' && toRoot()) {
        <p class="chosen">Destino: <strong>raiz da árvore</strong></p>
      }
      @if (mode() === 'move' && source()?.parentId) {
        <button type="button" class="btn btn-ghost btn-sm" (click)="target.set(null); toRoot.set(true)">Mover para a raiz</button>
      }

      @if (error(); as e) { <p class="alert alert-danger" role="alert">{{ e }}</p> }
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" (click)="cancel()">Cancelar</button>
        <button type="button" class="btn" [class.btn-primary]="mode() === 'move'" [class.btn-danger]="mode() === 'merge'" [disabled]="saving() || !ready()" (click)="submit()">
          {{ saving() ? 'Salvando…' : mode() === 'move' ? 'Mover' : 'Mesclar' }}
        </button>
      </div>
    </dialog>
  `,
  styles: `.chosen { margin-top: 0.75rem; } .field { margin-top: 0.75rem; }`,
})
export class TopicTargetDialog extends FormDialogBase<Topic> {
  private readonly store = inject(TopicsStore);

  protected readonly mode = signal<Mode>('move');
  protected readonly source = signal<Topic | null>(null);
  protected readonly target = signal<Topic | null>(null);
  protected readonly toRoot = signal(false);

  protected readonly sourceLabel = computed(() => (this.source() ? this.store.label(this.source()!.id) : ''));
  /** O próprio ramo, e o pai atual ao mover (já está lá). */
  protected readonly excluded = computed(() => {
    const source = this.source();
    if (!source) return new Set<string>();
    const ids = this.store.branchIds(source.id);
    if (this.mode() === 'move' && source.parentId) ids.add(source.parentId);
    return ids;
  });
  protected readonly ready = computed(() => !!this.target() || (this.mode() === 'move' && this.toRoot()));

  move(topic: Topic): Promise<Topic | null> {
    return this.start('move', topic);
  }

  merge(topic: Topic): Promise<Topic | null> {
    return this.start('merge', topic);
  }

  protected label(topic: Topic): string {
    return this.store.label(topic.id);
  }

  submit(): void {
    const source = this.source();
    if (!source || !this.ready()) return;
    const target = this.target();
    void this.persist(() =>
      this.mode() === 'move' ? this.store.move(source.id, target?.id ?? null) : this.store.merge(source.id, target!.id),
    );
  }

  private start(mode: Mode, topic: Topic): Promise<Topic | null> {
    this.mode.set(mode);
    this.source.set(topic);
    this.target.set(null);
    this.toRoot.set(false);
    return this.show(true);
  }
}
