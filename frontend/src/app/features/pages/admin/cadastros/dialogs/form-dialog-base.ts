import { Directive, ElementRef, signal, viewChild } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { catalogError } from '../../../../../core/services/catalog/catalog-errors';

/**
 * Base dos formulários de cadastro em <dialog> nativo. Cada diálogo expõe open(...): Promise<T | null>
 * (null = cancelado), o que permite abrir um formulário de dentro de outro ("criar na hora") e
 * já selecionar o item criado. O template precisa de <dialog #dialog (close)="onClosed()">.
 */
let nextId = 0;

@Directive()
export abstract class FormDialogBase<T> {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private resolve: ((value: T | null) => void) | null = null;

  /** Prefixo único dos ids: o mesmo formulário existe em mais de um lugar (página e "criar na hora"). */
  protected readonly uid = `fd${++nextId}`;
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly submitted = signal(false);

  protected show(editing: boolean): Promise<T | null> {
    this.resolve?.(null);
    this.editing.set(editing);
    this.saving.set(false);
    this.error.set(null);
    this.submitted.set(false);
    this.dialog().nativeElement.showModal();
    return new Promise((resolve) => (this.resolve = resolve));
  }

  /** Salva e fecha devolvendo o item; em erro, mostra a mensagem e mantém o formulário aberto. */
  protected async persist(request: () => Promise<T>): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      const value = await request();
      const resolve = this.resolve;
      this.resolve = null;
      this.dialog().nativeElement.close();
      resolve?.(value);
    } catch (err) {
      this.error.set(catalogError(err).text);
    } finally {
      this.saving.set(false);
    }
  }

  cancel(): void {
    this.dialog().nativeElement.close();
  }

  /** Esc, clique fora ou Cancelar: conta como cancelado. */
  onClosed(): void {
    this.resolve?.(null);
    this.resolve = null;
  }

  protected invalid(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.submitted());
  }
}

/** Campo opcional vazio vai como null (a API limpa espaços e grava null). */
export function orNull(value: string | null | undefined): string | null {
  const v = value?.trim();
  return v ? v : null;
}

/** Número opcional de <input type="number">: vazio ou inválido vira null. */
export function numberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
