import {
  CATALOG_EDIT_ROLES,
  KeycloakRole,
  MANAGE_ROLES,
  QUIZ_ACCESS_ROLES,
  QUIZ_IMPORT_ROLES,
} from '../../../../core/services/auth/roles.constants';
import { NavIconName } from '../nav-icon/nav-icon';

export interface NavItem {
  label: string;
  path: string;
  icon: NavIconName;
  /** Só aparece para quem tem um destes papéis. */
  roles: readonly string[];
  /** Outros caminhos que também acendem o item (ex.: as telas abertas pela Gestão). */
  activeFor?: readonly string[];
}

export interface ManageCard extends NavItem {
  /** Para que serve a tela, em uma linha. */
  description: string;
}

export interface ManageGroup {
  title: string;
  cards: ManageCard[];
}

/**
 * Menu da área logada, filtrado pelo papel: no máximo 5 itens, para caber na barra inferior do celular.
 * As telas de administração ficam como cards na página Gestão (MANAGE_GROUPS), não aqui.
 */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Início', path: '/inicio', icon: 'home', roles: QUIZ_ACCESS_ROLES },
  { label: 'Simulados', path: '/simulados', icon: 'practice', roles: QUIZ_ACCESS_ROLES },
  { label: 'Desempenho', path: '/desempenho', icon: 'analytics', roles: QUIZ_ACCESS_ROLES },
  { label: 'Meus relatos', path: '/meus-relatos', icon: 'reports', roles: QUIZ_ACCESS_ROLES },
  {
    label: 'Gestão',
    path: '/gestao',
    icon: 'manage',
    roles: MANAGE_ROLES,
    activeFor: ['/admin', '/importar', '/importacoes'],
  },
];

/** Cards da página Gestão, por assunto. Tela de administração nova = card aqui, com os papéis da rota. */
export const MANAGE_GROUPS: ManageGroup[] = [
  {
    title: 'Conteúdo',
    cards: [
      { label: 'Questões', path: '/admin/questoes', icon: 'questions', roles: CATALOG_EDIT_ROLES, description: 'Buscar, criar e editar as questões do banco.' },
      { label: 'Temas', path: '/admin/temas', icon: 'topics', roles: CATALOG_EDIT_ROLES, description: 'Organizar a árvore de temas e subtemas.' },
      { label: 'Cadastros', path: '/admin/cadastros', icon: 'catalog', roles: CATALOG_EDIT_ROLES, description: 'Bancas, órgãos, concursos, cargos e provas.' },
    ],
  },
  {
    title: 'Entrada de questões',
    cards: [
      { label: 'Importar', path: '/importar', icon: 'import', roles: QUIZ_IMPORT_ROLES, description: 'Enviar uma prova no formato de importação.' },
      { label: 'Lotes', path: '/admin/lotes', icon: 'batches', roles: [KeycloakRole.QUIZ_ADMIN], description: 'Revisar e aprovar as provas importadas.' },
    ],
  },
  {
    title: 'Retorno dos usuários',
    cards: [
      { label: 'Relatos', path: '/admin/relatos', icon: 'reports', roles: [KeycloakRole.QUIZ_ADMIN], description: 'Problemas apontados nas questões.' },
      { label: 'Sugestões', path: '/admin/sugestoes', icon: 'suggestions', roles: [KeycloakRole.QUIZ_ADMIN], description: 'Temas sugeridos para as questões.' },
    ],
  },
  {
    title: 'Administração',
    cards: [
      { label: 'Painel', path: '/admin/painel', icon: 'dashboard', roles: [KeycloakRole.QUIZ_ADMIN], description: 'Visão geral do banco, dos temas e das filas.' },
      { label: 'Usuários', path: '/admin/usuarios', icon: 'users', roles: [KeycloakRole.QUIZ_ADMIN], description: 'Criar contas e definir os papéis.' },
      { label: 'Configurações', path: '/admin/configuracoes', icon: 'settings', roles: [KeycloakRole.QUIZ_ADMIN], description: 'Moderação automática de sugestões e relatos.' },
    ],
  },
];
