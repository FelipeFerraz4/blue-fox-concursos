import { Component, ElementRef, signal, viewChild } from '@angular/core';

export interface ConfirmConfig {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
}

/** Confirmação em <dialog> nativo: ask(...) resolve true (confirmou) ou false (cancelou, Esc, clique fora). */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog class="dialog" aria-labelledby="confirm-title" (close)="onClosed()">
      @if (config(); as c) {
        <h2 id="confirm-title">{{ c.title }}</h2>
        <p>{{ c.message }}</p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" (click)="answer(false)">Cancelar</button>
          <button type="button" class="btn" [class.btn-danger]="c.danger" [class.btn-primary]="!c.danger" (click)="answer(true)">
            {{ c.confirmLabel }}
          </button>
        </div>
      }
    </dialog>
  `,
})
export class ConfirmDialog {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly config = signal<ConfirmConfig | null>(null);
  private resolve: ((ok: boolean) => void) | null = null;

  ask(config: ConfirmConfig): Promise<boolean> {
    this.resolve?.(false);
    this.config.set(config);
    this.dialog().nativeElement.showModal();
    return new Promise((resolve) => (this.resolve = resolve));
  }

  answer(ok: boolean): void {
    this.resolve?.(ok);
    this.resolve = null;
    this.dialog().nativeElement.close();
  }

  onClosed(): void {
    this.resolve?.(false);
    this.resolve = null;
  }
}
