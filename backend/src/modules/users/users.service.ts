import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { UserProfile } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  KeycloakRole,
  MANAGEABLE_ROLES,
  type ManageableRole,
  PROTECTED_ROLES,
  QUIZ_ACCESS_ROLES,
} from '../auth/roles.constants.js';
import { formatUserCode } from '../me/me.service.js';
import { type KeycloakAccount, KeycloakAdminService } from './keycloak-admin.service.js';
import { generateTemporaryPassword } from './temporary-password.js';
import type {
  AdminUserDto,
  AdminUserListDto,
  CreateUserDto,
  GrantAccessDto,
  UpdateUserDto,
  UserWithPasswordDto,
} from './users.dto.js';

interface LiveAccount {
  account: KeycloakAccount;
  roles: string[];
}

interface Target {
  profile: UserProfile;
  live: LiveAccount;
}

/** Do maior para o menor: é o que aparece como "papel" na lista. */
const ROLE_ORDER: KeycloakRole[] = [KeycloakRole.QUIZ_ADMIN, KeycloakRole.QUIZ_EDITOR, KeycloakRole.QUIZ_USER];

/**
 * Painel de usuários: o Keycloak é a fonte da verdade (conta, senha, papéis); o banco guarda o perfil
 * com o código BF-0001. A service account tem `manage-users` no realm inteiro, então as travas daqui
 * limitam o painel ao app:
 * - só age sobre quem tem perfil no app (criado pelo painel ou no primeiro acesso), nunca sobre
 *   contas quaisquer do realm (a exceção é "dar acesso" a uma conta existente, pelo e-mail);
 * - só atribui/remove `ROLE_QUIZ_USER` e `ROLE_QUIZ_EDITOR`; nunca toca papéis de outros apps;
 * - nunca altera contas com `ROLE_QUIZ_ADMIN` ou `ROLE_ADMIN` (inclusive a sua): isso é no console;
 * - bloquear, trocar senha, editar nome e remover acesso exigem que a pessoa tenha acesso ao app.
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly keycloak: KeycloakAdminService,
  ) {}

  async list(adminSub: string): Promise<AdminUserListDto> {
    const profiles = await this.prisma.userProfile.findMany({ orderBy: { codeNumber: 'asc' } });
    if (!this.keycloak.configured) {
      return { configured: false, users: profiles.map((p) => this.toView(p, undefined, adminSub)) };
    }
    const lives = await Promise.all(profiles.map((p) => this.keycloak.getAccount(p.keycloakId)));
    return { configured: true, users: profiles.map((p, i) => this.toView(p, lives[i], adminSub)) };
  }

  /** Cria a conta no SSO com senha temporária e o papel escolhido, e o perfil com o próximo código. */
  async create(adminSub: string, dto: CreateUserDto): Promise<UserWithPasswordDto> {
    const temporaryPassword = generateTemporaryPassword();
    const keycloakId = await this.keycloak.createAccount(
      { email: dto.email, firstName: dto.firstName, lastName: dto.lastName, temporaryPassword },
      [dto.role],
    );
    try {
      const profile = await this.prisma.userProfile.create({
        data: { keycloakId, displayName: fullName(dto.firstName, dto.lastName), createdById: adminSub },
      });
      this.logger.log(`Usuário ${formatUserCode(profile.codeNumber)} (${dto.role}) criado por ${adminSub}`);
      const live = await this.keycloak.getAccount(keycloakId);
      return { user: this.toView(profile, live, adminSub), temporaryPassword };
    } catch (err) {
      await this.keycloak
        .deleteAccount(keycloakId)
        .catch((e: Error) => this.logger.error(`Falha ao desfazer usuário ${keycloakId}: ${e.message}`));
      throw err;
    }
  }

  /** Conta que já existe no SSO (ex.: usa outro app Blue Fox): só ganha o papel e o perfil, sem senha nova. */
  async grantAccess(adminSub: string, dto: GrantAccessDto): Promise<AdminUserDto> {
    const account = await this.keycloak.findByEmail(dto.email);
    if (!account) throw new NotFoundException('No SSO account with this e-mail.');
    const live = await this.keycloak.getAccount(account.id);
    if (!live) throw new NotFoundException('No SSO account with this e-mail.');
    this.assertNotProtected(live);
    if (hasAccess(live.roles)) throw new ConflictException('This account already has access to the app.');

    await this.setAppRole(account.id, live.roles, dto.role);
    // Sem upsert (consumiria um número da sequência mesmo quando o perfil já existe)
    const profile =
      (await this.prisma.userProfile.findUnique({ where: { keycloakId: account.id } })) ??
      (await this.prisma.userProfile.create({
        data: {
          keycloakId: account.id,
          displayName: fullName(account.firstName, account.lastName) || account.email || account.username,
          createdById: adminSub,
        },
      }));
    this.logger.log(`Acesso (${dto.role}) dado a ${formatUserCode(profile.codeNumber)} por ${adminSub}`);
    return this.toView(profile, await this.keycloak.getAccount(account.id), adminSub);
  }

  /** Nome e/ou papel. Trocar o papel de quem perdeu o acesso devolve o acesso. */
  async update(adminSub: string, id: string, dto: UpdateUserDto): Promise<AdminUserDto> {
    const { profile, live } = await this.loadTarget(id);
    this.assertNotProtected(live);
    const nameChanged = dto.firstName !== undefined || dto.lastName !== undefined;
    if (nameChanged) this.assertHasAccess(live);
    if (!nameChanged && !dto.role) throw new BadRequestException('Nothing to update.');

    let updated = profile;
    if (nameChanged) {
      const firstName = dto.firstName ?? live.account.firstName;
      const lastName = dto.lastName ?? live.account.lastName;
      if (!firstName) throw new BadRequestException('First name is required.');
      await this.keycloak.updateName(profile.keycloakId, firstName, lastName);
      updated = await this.prisma.userProfile.update({
        where: { id },
        data: { displayName: fullName(firstName, lastName) },
      });
    }
    if (dto.role) await this.setAppRole(profile.keycloakId, live.roles, dto.role);
    this.logger.log(`Usuário ${formatUserCode(profile.codeNumber)} atualizado por ${adminSub}`);
    return this.toView(updated, await this.keycloak.getAccount(profile.keycloakId), adminSub);
  }

  /** Bloqueio vale para o SSO inteiro (o Keycloak não bloqueia por app). */
  async setStatus(adminSub: string, id: string, enabled: boolean): Promise<AdminUserDto> {
    const { profile, live } = await this.loadTarget(id);
    this.assertNotProtected(live);
    this.assertHasAccess(live);
    await this.keycloak.setEnabled(profile.keycloakId, enabled);
    this.logger.log(`Usuário ${formatUserCode(profile.codeNumber)} ${enabled ? 'desbloqueado' : 'bloqueado'} por ${adminSub}`);
    return this.toView(profile, await this.keycloak.getAccount(profile.keycloakId), adminSub);
  }

  async resetPassword(adminSub: string, id: string): Promise<UserWithPasswordDto> {
    const { profile, live } = await this.loadTarget(id);
    this.assertNotProtected(live);
    this.assertHasAccess(live);
    const temporaryPassword = generateTemporaryPassword();
    await this.keycloak.resetTemporaryPassword(profile.keycloakId, temporaryPassword);
    this.logger.log(`Senha temporária de ${formatUserCode(profile.codeNumber)} redefinida por ${adminSub}`);
    return { user: this.toView(profile, await this.keycloak.getAccount(profile.keycloakId), adminSub), temporaryPassword };
  }

  /** Tira os papéis do app; a conta do SSO e o perfil (com o código) continuam. */
  async removeAccess(adminSub: string, id: string): Promise<AdminUserDto> {
    const { profile, live } = await this.loadTarget(id);
    this.assertNotProtected(live);
    this.assertHasAccess(live);
    await this.keycloak.removeRealmRoles(profile.keycloakId, [...MANAGEABLE_ROLES]);
    this.logger.log(`Acesso de ${formatUserCode(profile.codeNumber)} removido por ${adminSub}`);
    return this.toView(profile, await this.keycloak.getAccount(profile.keycloakId), adminSub);
  }

  // ---------------------------------------------------------------------------

  /** Um único papel do app por vez: adiciona o novo e tira o outro gerenciável. */
  private async setAppRole(keycloakId: string, currentRoles: string[], role: ManageableRole): Promise<void> {
    await this.keycloak.addRealmRoles(keycloakId, [role]);
    const others = MANAGEABLE_ROLES.filter((r) => r !== role && currentRoles.includes(r));
    await this.keycloak.removeRealmRoles(keycloakId, others);
  }

  private async loadTarget(id: string): Promise<Target> {
    const profile = await this.prisma.userProfile.findUnique({ where: { id } });
    if (!profile) throw new NotFoundException('User not found.');
    const live = await this.keycloak.getAccount(profile.keycloakId);
    if (!live) throw new NotFoundException('This account no longer exists in the SSO.');
    return { profile, live };
  }

  private assertNotProtected(live: LiveAccount): void {
    if (live.roles.some((r) => PROTECTED_ROLES.includes(r as KeycloakRole))) {
      throw new ForbiddenException('Admin accounts can only be changed in the Keycloak console.');
    }
  }

  private assertHasAccess(live: LiveAccount): void {
    if (!hasAccess(live.roles)) {
      throw new ForbiddenException('This user has no access to the app. Restore the access first.');
    }
  }

  private toView(profile: UserProfile, live: LiveAccount | null | undefined, adminSub: string): AdminUserDto {
    const roles = live?.roles ?? [];
    return {
      id: profile.id,
      code: formatUserCode(profile.codeNumber),
      displayName: profile.displayName,
      firstName: live?.account.firstName ?? '',
      lastName: live?.account.lastName ?? '',
      email: live?.account.email ?? null,
      role: ROLE_ORDER.find((r) => roles.includes(r)) ?? null,
      hasAccess: hasAccess(roles),
      enabled: live?.account.enabled ?? false,
      passwordChangePending: live?.account.requiredActions.includes('UPDATE_PASSWORD') ?? false,
      protected: roles.some((r) => PROTECTED_ROLES.includes(r as KeycloakRole)),
      // undefined = Keycloak não configurado (não dá para saber); null = conta apagada do SSO
      inSso: live !== null,
      isSelf: profile.keycloakId === adminSub,
      createdAt: profile.createdAt.toISOString(),
      lastSeenAt: profile.lastSeenAt?.toISOString() ?? null,
    };
  }
}

function hasAccess(roles: string[]): boolean {
  return QUIZ_ACCESS_ROLES.some((r) => roles.includes(r));
}

function fullName(firstName: string, lastName?: string): string {
  return [firstName, lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
