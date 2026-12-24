import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AnalyticsService } from '../../../core/services/analytics/analytics.service';
import type { TopicStatNode, UserAnalytics } from '../../../shared/model/types/analytics.model';

@Component({
  selector: 'app-desempenho-page',
  templateUrl: './desempenho.html',
  styleUrl: './desempenho.css',
})
export class DesempenhoPage implements OnInit {
  private readonly analytics = inject(AnalyticsService);
  private readonly router = inject(Router);

  protected readonly data = signal<UserAnalytics | null>(null);
  protected readonly loading = signal(true);
  protected readonly startingReview = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly expandedIds = signal<ReadonlySet<string>>(new Set());

  protected readonly visibleTopicRows = computed(() => {
    const all = this.data()?.byTopic ?? [];
    const byParent = new Map<string | null, TopicStatNode[]>();
    for (const node of all) {
      const list = byParent.get(node.parentId) ?? [];
      list.push(node);
      byParent.set(node.parentId, list);
    }

    const result: (TopicStatNode & { hasChildren: boolean })[] = [];
    const walk = (parentId: string | null) => {
      for (const node of byParent.get(parentId) ?? []) {
        const hasChildren = (byParent.get(node.id)?.length ?? 0) > 0;
        result.push({ ...node, hasChildren });
        if (hasChildren && this.expandedIds().has(node.id)) {
          walk(node.id);
        }
      }
    };
    walk(null);
    return result;
  });

  async ngOnInit(): Promise<void> {
    try {
      this.data.set(await this.analytics.getMyAnalytics());
    } catch {
      this.error.set('Não foi possível carregar suas estatísticas.');
    } finally {
      this.loading.set(false);
    }
  }

  protected toggleExpand(id: string): void {
    this.expandedIds.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected async startReview(): Promise<void> {
    this.startingReview.set(true);
    try {
      const { practiceId } = await this.analytics.startDueReviews();
      await this.router.navigate(['/simulados', practiceId]);
    } catch {
      this.error.set('Não foi possível iniciar a revisão.');
    } finally {
      this.startingReview.set(false);
    }
  }
}
