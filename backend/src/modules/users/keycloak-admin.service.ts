import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Conta como o Keycloak devolve (só os campos que o app usa). */
export interface KeycloakAccount {
  id: string;
  username: string;
  email: string | null;
  firstName: string;
  lastName: string;
  enabled: boolean;
  requiredActions: string[];
}

export interface NewKeycloakAccount {
  email: string;
  firstName: string;
  lastName?: string;
  temporaryPassword: string;
}

/** Código no corpo do 409 para o front oferecer "dar acesso à conta que já existe no SSO". */
export const SSO_ACCOUNT_EXISTS = 'SSO_ACCOUNT_EXISTS';

interface RoleRep {
  id: string;
  name: string;
}

interface UserRep {
  id?: string;
  username?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  enabled?: boolean;
  requiredActions?: string[];
}

interface KeycloakErrorBody {
  errorMessage?: string;
  error_description?: string;
}

/**
 * Cliente da Admin REST API do Keycloak (base: Blue Fox Finance), autenticado com a service account
 * do client confidencial blue-fox-concursos-backend (client_credentials).
 * A service account precisa de realm-management `manage-users` e `view-users`.
 * Aqui não há regra de negócio: as travas (quem pode ser alterado, quais papéis) ficam no UsersService.
 */
@Injectable()
export class KeycloakAdminService {
  private readonly logger = new Logger(KeycloakAdminService.name);
  private token: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return !!this.clientId && !!this.clientSecret && !!this.urls;
  }

  /** Conta e papéis de realm; null se a conta não existe mais no Keycloak. */
  async getAccount(id: string): Promise<{ account: KeycloakAccount; roles: string[] } | null> {
    const encoded = encodeURIComponent(id);
    const [userRes, rolesRes] = await Promise.all([
      this.request('GET', `/users/${encoded}`),
      this.request('GET', `/users/${encoded}/role-mappings/realm`),
    ]);
    if (userRes.status === 404) return null;
    await this.ensureOk(userRes, 'consultar usuário');
    await this.ensureOk(rolesRes, 'listar papéis do usuário');
    const roles = (await rolesRes.json()) as RoleRep[];
    return { account: toAccount((await userRes.json()) as UserRep), roles: roles.map((r) => r.name) };
  }

  /** Busca exata por e-mail (o realm não permite e-mail repetido). */
  async findByEmail(email: string): Promise<KeycloakAccount | null> {
    const res = await this.request('GET', `/users?exact=true&email=${encodeURIComponent(email)}`);
    await this.ensureOk(res, 'buscar usuário por e-mail');
    const list = (await res.json()) as UserRep[];
    return list.length ? toAccount(list[0]) : null;
  }

  /**
   * Cria a conta com senha temporária (troca obrigatória no primeiro login) e os papéis de realm.
   * Se a atribuição de papéis falhar, apaga a conta para não deixar cadastro pela metade.
   * E-mail já usado no SSO → 409 com `code: SSO_ACCOUNT_EXISTS`.
   */
  async createAccount(data: NewKeycloakAccount, realmRoles: string[]): Promise<string> {
    const res = await this.request('POST', '/users', {
      username: data.email,
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName ?? '',
      enabled: true,
      emailVerified: false,
      requiredActions: ['UPDATE_PASSWORD'],
      credentials: [{ type: 'password', value: data.temporaryPassword, temporary: true }],
    });
    if (res.status === 409) {
      throw new ConflictException({
        statusCode: 409,
        code: SSO_ACCOUNT_EXISTS,
        message: 'There is already an SSO account with this e-mail.',
      });
    }
    await this.throwIfBadRequest(res, 'Data rejected by Keycloak.');
    await this.ensureOk(res, 'criar usuário');

    const id = res.headers.get('location')?.split('/').pop();
    if (!id) throw new ServiceUnavailableException('Keycloak did not return the new user id.');

    try {
      await this.addRealmRoles(id, realmRoles);
    } catch (err) {
      await this.deleteAccount(id).catch((e: Error) => this.logger.error(`Falha ao desfazer usuário ${id}: ${e.message}`));
      throw err;
    }
    return id;
  }

  async updateName(id: string, firstName: string, lastName: string): Promise<void> {
    await this.patchUser(id, { firstName, lastName }, 'atualizar nome');
  }

  /** enabled=false bloqueia a conta no SSO inteiro (vale também para os outros apps Blue Fox). */
  async setEnabled(id: string, enabled: boolean): Promise<void> {
    await this.patchUser(id, { enabled }, enabled ? 'desbloquear usuário' : 'bloquear usuário');
  }

  async resetTemporaryPassword(id: string, temporaryPassword: string): Promise<void> {
    const res = await this.request('PUT', `/users/${encodeURIComponent(id)}/reset-password`, {
      type: 'password',
      value: temporaryPassword,
      temporary: true,
    });
    if (res.status === 404) throw new NotFoundException('User not found in Keycloak.');
    await this.throwIfBadRequest(res, 'Password rejected by the Keycloak password policy.');
    await this.ensureOk(res, 'redefinir senha temporária');
  }

  /**
   * Usa a lista de papéis "disponíveis para o usuário" (exige só view-users),
   * em vez de /roles/{nome}, que exigiria view-realm.
   */
  async addRealmRoles(id: string, names: string[]): Promise<void> {
    if (!names.length) return;
    const path = `/users/${encodeURIComponent(id)}/role-mappings/realm`;
    const res = await this.request('GET', `${path}/available`);
    await this.ensureOk(res, 'listar papéis disponíveis');
    const available = (await res.json()) as RoleRep[];
    const toAdd = available.filter((r) => names.includes(r.name));
    // Papel ausente da lista "available" ou já está com o usuário, ou não existe no realm
    if (!toAdd.length) return;
    const post = await this.request('POST', path, toAdd.map(({ id: roleId, name }) => ({ id: roleId, name })));
    await this.ensureOk(post, 'atribuir papéis');
  }

  async removeRealmRoles(id: string, names: string[]): Promise<void> {
    if (!names.length) return;
    const path = `/users/${encodeURIComponent(id)}/role-mappings/realm`;
    const res = await this.request('GET', path);
    await this.ensureOk(res, 'listar papéis atuais');
    const assigned = ((await res.json()) as RoleRep[]).filter((r) => names.includes(r.name));
    if (!assigned.length) return;
    const del = await this.request('DELETE', path, assigned.map(({ id: roleId, name }) => ({ id: roleId, name })));
    await this.ensureOk(del, 'remover papéis');
  }

  /** Só para desfazer uma criação que falhou no meio; o painel nunca apaga contas do SSO. */
  async deleteAccount(id: string): Promise<void> {
    const res = await this.request('DELETE', `/users/${encodeURIComponent(id)}`);
    if (res.status !== 404) await this.ensureOk(res, 'apagar usuário');
  }

  // ---------------------------------------------------------------------------
  // HTTP
  // ---------------------------------------------------------------------------

  /**
   * GET + PUT com a representação completa: com o user profile do Keycloak 24+, um PUT parcial
   * pode apagar atributos que não foram enviados (mesmo cuidado do Finance).
   */
  private async patchUser(id: string, changes: UserRep, action: string): Promise<void> {
    const encoded = encodeURIComponent(id);
    const current = await this.request('GET', `/users/${encoded}`);
    if (current.status === 404) throw new NotFoundException('User not found in Keycloak.');
    await this.ensureOk(current, 'consultar usuário');
    const rep = (await current.json()) as Record<string, unknown>;
    const res = await this.request('PUT', `/users/${encoded}`, { ...rep, ...changes });
    if (res.status === 404) throw new NotFoundException('User not found in Keycloak.');
    await this.throwIfBadRequest(res, 'Data rejected by Keycloak.');
    await this.ensureOk(res, action);
  }

  private async request(method: string, path: string, body?: unknown, retry = true): Promise<Response> {
    const urls = this.requireConfig();
    const res = await fetch(`${urls.admin}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${await this.accessToken()}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 && retry) {
      this.token = null;
      return this.request(method, path, body, false);
    }
    return res;
  }

  private async accessToken(): Promise<string> {
    if (this.token && Date.now() < this.token.expiresAt) return this.token.value;
    const urls = this.requireConfig();
    const res = await fetch(urls.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.clientId ?? '',
        client_secret: this.clientSecret ?? '',
      }),
    });
    if (!res.ok) {
      this.logger.error(`Keycloak recusou o client_credentials (${res.status}): ${await res.text()}`);
      throw new ServiceUnavailableException('Could not authenticate the backend in Keycloak.');
    }
    const json = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: json.access_token, expiresAt: Date.now() + (json.expires_in - 30) * 1000 };
    return json.access_token;
  }

  private async throwIfBadRequest(res: Response, fallback: string): Promise<void> {
    if (res.status !== 400) return;
    const body = (await res.json().catch(() => ({}))) as KeycloakErrorBody;
    throw new BadRequestException(body.errorMessage ?? body.error_description ?? fallback);
  }

  private async ensureOk(res: Response, action: string): Promise<void> {
    if (res.ok) return;
    const detail = await res.text().catch(() => '');
    this.logger.error(`Keycloak falhou ao ${action} (${res.status}): ${detail}`);
    if (res.status === 403) {
      throw new ServiceUnavailableException(
        'The backend is not allowed to manage users in Keycloak (manage-users / view-users).',
      );
    }
    throw new ServiceUnavailableException(`Keycloak failed to ${action}.`);
  }

  private requireConfig(): { token: string; admin: string } {
    const urls = this.urls;
    if (!this.clientId || !this.clientSecret || !urls) {
      throw new ServiceUnavailableException(
        'User management is not configured (KEYCLOAK_ADMIN_CLIENT_ID / KEYCLOAK_ADMIN_CLIENT_SECRET).',
      );
    }
    return urls;
  }

  private get clientId(): string | undefined {
    return this.config.get<string>('KEYCLOAK_ADMIN_CLIENT_ID') || undefined;
  }

  private get clientSecret(): string | undefined {
    return this.config.get<string>('KEYCLOAK_ADMIN_CLIENT_SECRET') || undefined;
  }

  /** Deriva as URLs do issuer: http://host/auth/realms/<realm> → /auth/admin/realms/<realm>. */
  private get urls(): { token: string; admin: string } | null {
    const issuer = this.config.get<string>('KEYCLOAK_ISSUER_URI', '').replace(/\/$/, '');
    const match = /^(.*)\/realms\/([^/]+)$/.exec(issuer);
    if (!match) return null;
    const [, base, realm] = match;
    return { token: `${issuer}/protocol/openid-connect/token`, admin: `${base}/admin/realms/${realm}` };
  }
}

function toAccount(u: UserRep): KeycloakAccount {
  return {
    id: u.id ?? '',
    username: u.username ?? '',
    email: u.email ?? null,
    firstName: u.firstName ?? '',
    lastName: u.lastName ?? '',
    enabled: u.enabled ?? true,
    requiredActions: Array.isArray(u.requiredActions) ? u.requiredActions : [],
  };
}
