import { CATALOG_EDIT_ROLES, KeycloakRole, QUIZ_ACCESS_ROLES, QUIZ_IMPORT_ROLES } from '../../../../core/services/auth/roles.constants';

export interface NavItem {
  label: string;
  path: string;
  /** Nome do ícone em ICONS (app-shell.html). */
  icon: 'home' | 'practice' | 'analytics' | 'dashboard' | 'catalog' | 'topics' | 'questions' | 'import' | 'batches' | 'suggestions' | 'reports' | 'settings' | 'users';
  /** Só aparece para quem tem um destes papéis. */
  roles: readonly string[];
}

/**
 * Menu da área logada, filtrado pelo papel. Cada fase acrescenta o seu item aqui
 * (ex.: Simulados para todos, Importar para QUIZ_IMPORT_ROLES, Usuários para QUIZ_ADMIN).
 */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Início', path: '/inicio', icon: 'home', roles: QUIZ_ACCESS_ROLES },
  { label: 'Simulados', path: '/simulados', icon: 'practice', roles: QUIZ_ACCESS_ROLES },
  { label: 'Desempenho', path: '/desempenho', icon: 'analytics', roles: QUIZ_ACCESS_ROLES },
  { label: 'Meus relatos', path: '/meus-relatos', icon: 'reports', roles: QUIZ_ACCESS_ROLES },
  { label: 'Painel', path: '/admin/painel', icon: 'dashboard', roles: [KeycloakRole.QUIZ_ADMIN] },
  { label: 'Questões', path: '/admin/questoes', icon: 'questions', roles: CATALOG_EDIT_ROLES },
  { label: 'Importar', path: '/importar', icon: 'import', roles: QUIZ_IMPORT_ROLES },
  { label: 'Lotes', path: '/admin/lotes', icon: 'batches', roles: [KeycloakRole.QUIZ_ADMIN] },
  { label: 'Sugestões', path: '/admin/sugestoes', icon: 'suggestions', roles: [KeycloakRole.QUIZ_ADMIN] },
  { label: 'Relatos', path: '/admin/relatos', icon: 'reports', roles: [KeycloakRole.QUIZ_ADMIN] },
  { label: 'Temas', path: '/admin/temas', icon: 'topics', roles: CATALOG_EDIT_ROLES },
  { label: 'Cadastros', path: '/admin/cadastros', icon: 'catalog', roles: CATALOG_EDIT_ROLES },
  { label: 'Configurações', path: '/admin/configuracoes', icon: 'settings', roles: [KeycloakRole.QUIZ_ADMIN] },
  { label: 'Usuários', path: '/admin/usuarios', icon: 'users', roles: [KeycloakRole.QUIZ_ADMIN] },
];
