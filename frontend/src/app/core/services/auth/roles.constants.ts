/**
 * Roles do realm "blue-fox-global-group" (blue-fox-iam/realm-config/realm-export.json).
 * Mantenha em sincronia com backend/src/modules/auth/roles.constants.ts.
 */
export const KeycloakRole = {
  QUIZ_ADMIN: 'ROLE_QUIZ_ADMIN',
  QUIZ_EDITOR: 'ROLE_QUIZ_EDITOR',
  QUIZ_USER: 'ROLE_QUIZ_USER',
} as const;

export type KeycloakRole = (typeof KeycloakRole)[keyof typeof KeycloakRole];

/** Qualquer pessoa com acesso ao app. */
export const QUIZ_ACCESS_ROLES: KeycloakRole[] = [
  KeycloakRole.QUIZ_ADMIN,
  KeycloakRole.QUIZ_EDITOR,
  KeycloakRole.QUIZ_USER,
];

/** Quem importa provas. */
export const QUIZ_IMPORT_ROLES: KeycloakRole[] = [KeycloakRole.QUIZ_ADMIN, KeycloakRole.QUIZ_EDITOR];

/** Nome do papel para exibir (o mais alto que a pessoa tem). */
export function roleLabel(roles: readonly string[]): string {
  if (roles.includes(KeycloakRole.QUIZ_ADMIN)) return 'Admin';
  if (roles.includes(KeycloakRole.QUIZ_EDITOR)) return 'Editor';
  if (roles.includes(KeycloakRole.QUIZ_USER)) return 'Usuário';
  return 'Sem acesso';
}

/** Papéis que o painel de usuários atribui (o admin do app só se define no console do Keycloak). */
export const MANAGEABLE_ROLES = [KeycloakRole.QUIZ_USER, KeycloakRole.QUIZ_EDITOR] as const;
export type ManageableRole = (typeof MANAGEABLE_ROLES)[number];

/** Nome de um papel só. */
export function roleName(role: string | null): string {
  return role ? roleLabel([role]) : 'Sem acesso';
}

/** O que cada papel do painel pode fazer (texto de ajuda do formulário). */
export const ROLE_HINTS: Record<ManageableRole, string> = {
  [KeycloakRole.QUIZ_USER]: 'Faz simulados e vê o banco de questões.',
  [KeycloakRole.QUIZ_EDITOR]: 'Também importa provas (o lote vai para a sua aprovação).',
};

/** Cadastros: editor e admin criam e editam; só o admin arquiva e exclui. */
export const CATALOG_EDIT_ROLES: KeycloakRole[] = [KeycloakRole.QUIZ_ADMIN, KeycloakRole.QUIZ_EDITOR];

/** Quem vê a página Gestão (cada card ainda filtra pelo próprio papel). */
export const MANAGE_ROLES: KeycloakRole[] = [KeycloakRole.QUIZ_ADMIN, KeycloakRole.QUIZ_EDITOR];
