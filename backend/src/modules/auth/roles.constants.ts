/**
 * Roles do realm "blue-fox-global-group" (blue-fox-iam/realm-config/realm-export.json).
 * Use sempre estas constantes no @Roles() para manter o backend alinhado com o Keycloak.
 * Espelho no frontend: frontend/src/app/core/services/auth/roles.constants.ts.
 */
export const KeycloakRole = {
  QUIZ_ADMIN: 'ROLE_QUIZ_ADMIN',
  QUIZ_EDITOR: 'ROLE_QUIZ_EDITOR',
  QUIZ_USER: 'ROLE_QUIZ_USER',
} as const;

export type KeycloakRole = (typeof KeycloakRole)[keyof typeof KeycloakRole];

/** Qualquer pessoa com acesso ao app (o site é privado: sem um destes papéis, nada abre). */
export const QUIZ_ACCESS_ROLES: KeycloakRole[] = [
  KeycloakRole.QUIZ_ADMIN,
  KeycloakRole.QUIZ_EDITOR,
  KeycloakRole.QUIZ_USER,
];

/** Quem importa provas (o lote do editor vai para aprovação; o do admin entra aprovado). */
export const QUIZ_IMPORT_ROLES: KeycloakRole[] = [KeycloakRole.QUIZ_ADMIN, KeycloakRole.QUIZ_EDITOR];
