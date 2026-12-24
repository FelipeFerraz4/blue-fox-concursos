import { Component, input } from '@angular/core';

/** Nomes dos ícones do menu e dos cards da Gestão. */
export type NavIconName =
  | 'home' | 'practice' | 'analytics' | 'dashboard' | 'catalog' | 'topics' | 'questions'
  | 'import' | 'batches' | 'suggestions' | 'reports' | 'settings' | 'users' | 'manage';

/** Ícone de traço (decorativo: o texto ao lado já nomeia o link). Herda a cor do texto. */
@Component({
  selector: 'app-nav-icon',
  templateUrl: './nav-icon.html',
  styleUrl: './nav-icon.css',
})
export class NavIcon {
  readonly name = input.required<NavIconName>();
}
