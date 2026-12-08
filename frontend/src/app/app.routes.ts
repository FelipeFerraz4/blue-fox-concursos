import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { CATALOG_EDIT_ROLES, KeycloakRole, QUIZ_ACCESS_ROLES } from './core/services/auth/roles.constants';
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
      {
        // Editor e admin (arquivar/excluir só o admin, controlado na tela e no backend)
        path: 'admin/cadastros',
        title: 'Cadastros · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: CATALOG_EDIT_ROLES },
        loadComponent: () => import('./features/pages/admin/cadastros/cadastros').then((m) => m.AdminCadastrosPage),
      },
      {
        // Só o admin do app (a rota repete o guard com o papel próprio; o backend também recusa)
        path: 'admin/usuarios',
        title: 'Usuários · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: [KeycloakRole.QUIZ_ADMIN] },
        loadComponent: () => import('./features/pages/admin/usuarios/usuarios').then((m) => m.AdminUsuariosPage),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
