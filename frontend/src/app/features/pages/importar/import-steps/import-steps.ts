import { Component, input } from '@angular/core';

/** Indicador "1 Arquivo · 2 Conferir · 3 Revisar" das páginas de importação */
@Component({
  selector: 'app-import-steps',
  templateUrl: './import-steps.html',
  styleUrl: './import-steps.css',
})
export class ImportSteps {
  readonly current = input.required<1 | 2 | 3>();
  protected readonly steps = [
    { n: 1, label: 'Arquivo' },
    { n: 2, label: 'Conferir dados' },
    { n: 3, label: 'Revisar e importar' },
  ] as const;
}
