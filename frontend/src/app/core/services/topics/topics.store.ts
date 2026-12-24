import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Topic } from '../../../shared/model/types/topic.model';

/**
 * Árvore de temas em Signals. A API devolve a lista plana; aqui saem os filhos de cada tema,
 * o rótulo com o caminho ("TI › Banco de Dados › SQL") e quais podem ser escolhidos
 * (nem o tema nem um ancestral arquivado). Toda alteração recarrega a lista (contagens por ramo).
 */
@Injectable({ providedIn: 'root' })
export class TopicsStore {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/topics`;

  readonly topics = signal<Topic[]>([]);
  readonly loaded = signal(false);

  readonly byId = computed(() => new Map(this.topics().map((t) => [t.id, t])));

  /** Filhos de cada tema (chave '' = raízes), na ordem do edital (order) e depois pelo nome. */
  readonly children = computed(() => {
    const map = new Map<string, Topic[]>();
    for (const t of this.topics()) {
      const key = t.parentId ?? '';
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    for (const list of map.values()) list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR'));
    return map;
  });

  /** Rótulo com o caminho completo de cada tema. */
  readonly labels = computed(() => {
    const byId = this.byId();
    const labels = new Map<string, string>();
    for (const t of this.topics()) {
      const names: string[] = [];
      let node: Topic | undefined = t;
      while (node && names.length < 50) {
        names.unshift(node.name);
        node = node.parentId ? byId.get(node.parentId) : undefined;
      }
      labels.set(t.id, names.join(' › '));
    }
    return labels;
  });

  /** Temas que podem receber questões e filhos: ativos e sem ancestral arquivado. */
  readonly selectable = computed(() => {
    const byId = this.byId();
    return this.topics().filter((t) => {
      let node: Topic | undefined = t;
      while (node) {
        if (node.archivedAt) return false;
        node = node.parentId ? byId.get(node.parentId) : undefined;
      }
      return true;
    });
  });

  label(id: string): string {
    return this.labels().get(id) ?? '';
  }

  /** O tema e todos os descendentes (para não mover/mesclar um ramo para dentro dele mesmo). */
  branchIds(id: string): Set<string> {
    const topic = this.byId().get(id);
    if (!topic) return new Set();
    return new Set(this.topics().filter((t) => t.path === topic.path || t.path.startsWith(`${topic.path}/`)).map((t) => t.id));
  }

  async load(): Promise<void> {
    this.topics.set(await firstValueFrom(this.http.get<Topic[]>(this.base)));
    this.loaded.set(true);
  }

  create(name: string, parentId: string | null): Promise<Topic> {
    return this.afterSave(firstValueFrom(this.http.post<Topic>(this.base, { name, parentId })));
  }

  rename(id: string, name: string): Promise<Topic> {
    return this.afterSave(firstValueFrom(this.http.patch<Topic>(`${this.base}/${id}`, { name })));
  }

  move(id: string, parentId: string | null): Promise<Topic> {
    return this.afterSave(firstValueFrom(this.http.post<Topic>(`${this.base}/${id}/move`, { parentId })));
  }

  /** Devolve o destino (a origem deixa de existir). */
  merge(id: string, targetId: string): Promise<Topic> {
    return this.afterSave(firstValueFrom(this.http.post<Topic>(`${this.base}/${id}/merge`, { targetId })));
  }

  setArchived(id: string, archived: boolean): Promise<Topic> {
    return this.afterSave(firstValueFrom(this.http.patch<Topic>(`${this.base}/${id}/archive`, { archived })));
  }

  async remove(id: string): Promise<void> {
    await this.afterSave(firstValueFrom(this.http.delete(`${this.base}/${id}`)));
  }

  private async afterSave<T>(request: Promise<T>): Promise<T> {
    const result = await request;
    await this.load().catch(() => undefined);
    return result;
  }
}
