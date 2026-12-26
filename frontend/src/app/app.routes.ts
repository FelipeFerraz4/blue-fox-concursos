import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { CATALOG_EDIT_ROLES, KeycloakRole, MANAGE_ROLES, QUIZ_ACCESS_ROLES, QUIZ_IMPORT_ROLES } from './core/services/auth/roles.constants';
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
        path: 'simulados',
        title: 'Simulados · Blue Fox Concursos',
        loadComponent: () => import('./features/pages/simulados/simulados').then((m) => m.SimuladosPage),
      },
      {
        path: 'simulados/:id',
        title: 'Simulado · Blue Fox Concursos',
        loadComponent: () => import('./features/pages/simulados/play/simulado-play').then((m) => m.SimuladoPlayPage),
      },
      {
        path: 'desempenho',
        title: 'Desempenho · Blue Fox Concursos',
        loadComponent: () => import('./features/pages/desempenho/desempenho').then((m) => m.DesempenhoPage),
      },
      {
        // Atalhos para as telas de administração (cada card filtra pelo papel da rota)
        path: 'gestao',
        title: 'Gestão · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: MANAGE_ROLES },
        loadComponent: () => import('./features/pages/gestao/gestao').then((m) => m.GestaoPage),
      },
      {
        path: 'admin/painel',
        title: 'Painel · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: [KeycloakRole.QUIZ_ADMIN] },
        loadComponent: () => import('./features/pages/admin/painel/painel').then((m) => m.AdminPainelPage),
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
        path: 'admin/temas',
        title: 'Temas · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: CATALOG_EDIT_ROLES },
        loadComponent: () => import('./features/pages/admin/temas/temas').then((m) => m.AdminTemasPage),
      },
      {
        path: 'admin/questoes',
        title: 'Questões · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: CATALOG_EDIT_ROLES },
        loadComponent: () => import('./features/pages/admin/questoes/questoes').then((m) => m.AdminQuestoesPage),
      },
      {
        path: 'admin/questoes/nova',
        title: 'Nova questão · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: CATALOG_EDIT_ROLES },
        loadComponent: () => import('./features/pages/admin/questoes/editor/questao-editor').then((m) => m.QuestaoEditorPage),
      },
      {
        path: 'admin/questoes/:id',
        title: 'Questão · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: CATALOG_EDIT_ROLES },
        loadComponent: () => import('./features/pages/admin/questoes/editor/questao-editor').then((m) => m.QuestaoEditorPage),
      },
      {
        path: 'importar',
        title: 'Importar prova · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: QUIZ_IMPORT_ROLES },
        loadComponent: () => import('./features/pages/importar/importar').then((m) => m.ImportarPage),
      },
      {
        path: 'importar/conferir',
        title: 'Conferir dados da prova · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: QUIZ_IMPORT_ROLES },
        loadComponent: () => import('./features/pages/importar/conferir/conferir').then((m) => m.ImportarConferirPage),
      },
      {
        path: 'importar/revisar',
        title: 'Revisar importação · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: QUIZ_IMPORT_ROLES },
        loadComponent: () => import('./features/pages/importar/revisar/revisar').then((m) => m.ImportarRevisarPage),
      },
      {
        path: 'importar/como-funciona',
        title: 'Como importar · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: QUIZ_IMPORT_ROLES },
        loadComponent: () => import('./features/pages/importar/como-funciona/como-funciona').then((m) => m.ComoImportarPage),
      },
      {
        path: 'importacoes',
        title: 'Meus lotes · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: QUIZ_IMPORT_ROLES },
        loadComponent: () => import('./features/pages/importacoes/importacoes').then((m) => m.ImportacoesPage),
      },
      {
        path: 'admin/lotes',
        title: 'Lotes · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: [KeycloakRole.QUIZ_ADMIN] },
        loadComponent: () => import('./features/pages/admin/lotes/lotes').then((m) => m.AdminLotesPage),
      },
      {
        path: 'meus-relatos',
        title: 'Meus relatos · Blue Fox Concursos',
        loadComponent: () => import('./features/pages/meus-relatos/meus-relatos').then((m) => m.MeusRelatosPage),
      },
      {
        path: 'admin/sugestoes',
        title: 'Sugestões · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: [KeycloakRole.QUIZ_ADMIN] },
        loadComponent: () => import('./features/pages/admin/sugestoes/sugestoes').then((m) => m.AdminSugestoesPage),
      },
      {
        path: 'admin/relatos',
        title: 'Relatos · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: [KeycloakRole.QUIZ_ADMIN] },
        loadComponent: () => import('./features/pages/admin/relatos/relatos').then((m) => m.AdminRelatosPage),
      },
      {
        path: 'admin/configuracoes',
        title: 'Configurações · Blue Fox Concursos',
        canActivate: [authGuard],
        data: { roles: [KeycloakRole.QUIZ_ADMIN] },
        loadComponent: () => import('./features/pages/admin/configuracoes/configuracoes').then((m) => m.AdminConfiguracoesPage),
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
