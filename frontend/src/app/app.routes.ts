import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { QUIZ_ACCESS_ROLES } from './core/services/auth/roles.constants';
import { HomePage } from './features/pages/home/home';

export const routes: Routes = [
  // Home pública mínima (marca + Entrar). Quem já está logado com acesso vai para /inicio.
  { path: '', pathMatch: 'full', component: HomePage, title: 'Blue Fox Concursos' },

  // Área logada: layout com menu (inferior no celular, lateral no computador)
  {
    path: '',
    canActivate: [authGuard],
    data: { roles: QUIZ_ACCESS_ROLES },
    loadComponent: () => import('./shared/components/layout/app-shell/app-shell').then((m) => m.AppShell),
    children: [
      {
        path: 'inicio',
        title: 'Início · Blue Fox Concursos',
        loadComponent: () => import('./features/pages/inicio/inicio').then((m) => m.InicioPage),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
