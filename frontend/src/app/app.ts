import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { A11yToolbarComponent } from './shared/components/general/a11y-toolbar/a11y-toolbar.component';
import { ThemeService } from './core/services/theme/theme.service';
import { AccessibilityService } from './core/services/accessibility/accessibility.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, A11yToolbarComponent],
  template: `
    <router-outlet />
    <!-- Barra de acessibilidade em todas as páginas -->
    <app-a11y-toolbar />
  `,
})
export class App {
  // Instanciados no início para aplicar tema, fonte e contraste e ouvir o tema do sistema
  private readonly theme = inject(ThemeService);
  private readonly a11y = inject(AccessibilityService);
}
