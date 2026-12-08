import { KeycloakRole, ManageableRole } from '../../../core/services/auth/roles.constants';

/** Usuário no painel /admin/usuarios (espelho do AdminUserDto do backend). */
export interface AdminUser {
  id: string;
  code: string;
  displayName: string;
  firstName: string;
  lastName: string;
  email: string | null;
  role: KeycloakRole | null;
  hasAccess: boolean;
  enabled: boolean;
  passwordChangePending: boolean;
  /** Conta de admin: o painel não altera (só no console do Keycloak). */
  protected: boolean;
  inSso: boolean;
  isSelf: boolean;
  createdAt: string;
  lastSeenAt: string | null;
}

export interface AdminUserList {
  configured: boolean;
  users: AdminUser[];
}

export interface UserWithPassword {
  user: AdminUser;
  temporaryPassword: string;
}

export interface CreateUserPayload {
  firstName: string;
  lastName?: string;
  email: string;
  role: ManageableRole;
}

export interface UpdateUserPayload {
  firstName?: string;
  lastName?: string;
  role?: ManageableRole;
}
