import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import type { KeycloakAccount, KeycloakAdminService } from './keycloak-admin.service.js';
import { UsersService } from './users.service.js';

const ADMIN = 'admin-sub';
const PROFILE_ID = '11111111-1111-4111-8111-111111111111';

function account(id: string, overrides: Partial<KeycloakAccount> = {}): KeycloakAccount {
  return {
    id,
    username: `${id}@example.com`,
    email: `${id}@example.com`,
    firstName: 'Ana',
    lastName: 'Souza',
    enabled: true,
    requiredActions: [],
    ...overrides,
  };
}

function profile(keycloakId: string, codeNumber = 2) {
  return {
    id: PROFILE_ID,
    keycloakId,
    codeNumber,
    displayName: 'Ana Souza',
    createdById: ADMIN,
    createdAt: new Date('2026-12-08T10:00:00Z'),
    lastSeenAt: null,
  };
}

function setup(liveRoles: string[] | null = [KeycloakRole.QUIZ_USER]) {
  const kc = {
    configured: true,
    getAccount: vi.fn().mockResolvedValue(liveRoles ? { account: account('kc-1'), roles: liveRoles } : null),
    findByEmail: vi.fn().mockResolvedValue(account('kc-1')),
    createAccount: vi.fn().mockResolvedValue('kc-new'),
    updateName: vi.fn().mockResolvedValue(undefined),
    setEnabled: vi.fn().mockResolvedValue(undefined),
    resetTemporaryPassword: vi.fn().mockResolvedValue(undefined),
    addRealmRoles: vi.fn().mockResolvedValue(undefined),
    removeRealmRoles: vi.fn().mockResolvedValue(undefined),
    deleteAccount: vi.fn().mockResolvedValue(undefined),
  };
  const prisma = {
    userProfile: {
      findMany: vi.fn().mockResolvedValue([profile('kc-1')]),
      findUnique: vi.fn().mockResolvedValue(profile('kc-1')),
      create: vi.fn().mockImplementation(({ data }: { data: { keycloakId: string } }) =>
        Promise.resolve({ ...profile(data.keycloakId, 3), ...data }),
      ),
      update: vi.fn().mockImplementation(({ data }: { data: object }) => Promise.resolve({ ...profile('kc-1'), ...data })),
    },
  };
  const service = new UsersService(prisma as unknown as PrismaService, kc as unknown as KeycloakAdminService);
  return { service, kc, prisma };
}

describe('UsersService', () => {
  describe('create', () => {
    it('cria a conta com senha temporária e o papel, e o perfil com o próximo código', async () => {
      const { service, kc, prisma } = setup();
      const result = await service.create(ADMIN, {
        firstName: 'Ana',
        lastName: 'Souza',
        email: 'ana@example.com',
        role: KeycloakRole.QUIZ_EDITOR,
      });
      const [data, roles] = kc.createAccount.mock.calls[0] as [{ temporaryPassword: string }, string[]];
      expect(roles).toEqual([KeycloakRole.QUIZ_EDITOR]);
      expect(result.temporaryPassword).toBe(data.temporaryPassword);
      expect(result.temporaryPassword).toHaveLength(12);
      expect(prisma.userProfile.create).toHaveBeenCalledWith({
        data: { keycloakId: 'kc-new', displayName: 'Ana Souza', createdById: ADMIN },
      });
      expect(result.user.code).toBe('BF-0003');
    });

    it('apaga a conta do SSO se o perfil não puder ser gravado', async () => {
      const { service, kc, prisma } = setup();
      prisma.userProfile.create.mockRejectedValueOnce(new Error('db down'));
      await expect(
        service.create(ADMIN, { firstName: 'Ana', email: 'ana@example.com', role: KeycloakRole.QUIZ_USER }),
      ).rejects.toThrow('db down');
      expect(kc.deleteAccount).toHaveBeenCalledWith('kc-new');
    });
  });

  describe('travas', () => {
    it.each([[KeycloakRole.QUIZ_ADMIN], [KeycloakRole.ADMIN]])('nunca altera conta com %s', async (role) => {
      const { service, kc } = setup([role, KeycloakRole.QUIZ_USER]);
      await expect(service.setStatus(ADMIN, PROFILE_ID, false)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.resetPassword(ADMIN, PROFILE_ID)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.removeAccess(ADMIN, PROFILE_ID)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.update(ADMIN, PROFILE_ID, { role: KeycloakRole.QUIZ_USER })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(kc.setEnabled).not.toHaveBeenCalled();
      expect(kc.resetTemporaryPassword).not.toHaveBeenCalled();
      expect(kc.removeRealmRoles).not.toHaveBeenCalled();
      expect(kc.addRealmRoles).not.toHaveBeenCalled();
    });

    it('sem acesso ao app: não bloqueia, não troca senha, não edita nome', async () => {
      const { service, kc } = setup(['ROLE_FINANCE_USER']);
      await expect(service.setStatus(ADMIN, PROFILE_ID, false)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.resetPassword(ADMIN, PROFILE_ID)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.update(ADMIN, PROFILE_ID, { firstName: 'X' })).rejects.toBeInstanceOf(ForbiddenException);
      expect(kc.setEnabled).not.toHaveBeenCalled();
      expect(kc.resetTemporaryPassword).not.toHaveBeenCalled();
      expect(kc.updateName).not.toHaveBeenCalled();
    });

    it('sem acesso ao app: dar um papel devolve o acesso', async () => {
      const { service, kc } = setup(['ROLE_FINANCE_USER']);
      await service.update(ADMIN, PROFILE_ID, { role: KeycloakRole.QUIZ_USER });
      expect(kc.addRealmRoles).toHaveBeenCalledWith('kc-1', [KeycloakRole.QUIZ_USER]);
    });

    it('perfil inexistente ou conta apagada do SSO → 404', async () => {
      const missingProfile = setup();
      missingProfile.prisma.userProfile.findUnique.mockResolvedValueOnce(null);
      await expect(missingProfile.service.setStatus(ADMIN, PROFILE_ID, false)).rejects.toBeInstanceOf(NotFoundException);
      const goneFromSso = setup(null);
      await expect(goneFromSso.service.setStatus(ADMIN, PROFILE_ID, false)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('papéis', () => {
    it('troca de editor para usuário tira só o papel de editor, sem tocar papéis de outros apps', async () => {
      const { service, kc } = setup([KeycloakRole.QUIZ_EDITOR, 'ROLE_FINANCE_ADMIN', 'ROLE_USER']);
      await service.update(ADMIN, PROFILE_ID, { role: KeycloakRole.QUIZ_USER });
      expect(kc.addRealmRoles).toHaveBeenCalledWith('kc-1', [KeycloakRole.QUIZ_USER]);
      expect(kc.removeRealmRoles).toHaveBeenCalledWith('kc-1', [KeycloakRole.QUIZ_EDITOR]);
    });

    it('remover acesso tira só ROLE_QUIZ_USER e ROLE_QUIZ_EDITOR', async () => {
      const { service, kc } = setup([KeycloakRole.QUIZ_USER, 'ROLE_FINANCE_USER']);
      await service.removeAccess(ADMIN, PROFILE_ID);
      expect(kc.removeRealmRoles).toHaveBeenCalledWith('kc-1', [KeycloakRole.QUIZ_USER, KeycloakRole.QUIZ_EDITOR]);
    });
  });

  describe('grantAccess (conta que já existe no SSO)', () => {
    it('dá o papel e cria o perfil, sem senha nova', async () => {
      const { service, kc, prisma } = setup(['ROLE_FINANCE_USER']);
      await service.grantAccess(ADMIN, { email: 'kc-1@example.com', role: KeycloakRole.QUIZ_USER });
      expect(kc.addRealmRoles).toHaveBeenCalledWith('kc-1', [KeycloakRole.QUIZ_USER]);
      expect(kc.resetTemporaryPassword).not.toHaveBeenCalled();
      expect(prisma.userProfile.findUnique).toHaveBeenCalled();
    });

    it('recusa e-mail sem conta, conta que já tem acesso e conta de admin', async () => {
      const notFound = setup();
      notFound.kc.findByEmail.mockResolvedValueOnce(null);
      await expect(
        notFound.service.grantAccess(ADMIN, { email: 'x@example.com', role: KeycloakRole.QUIZ_USER }),
      ).rejects.toBeInstanceOf(NotFoundException);

      await expect(
        setup([KeycloakRole.QUIZ_USER]).service.grantAccess(ADMIN, { email: 'a@example.com', role: KeycloakRole.QUIZ_USER }),
      ).rejects.toBeInstanceOf(ConflictException);

      await expect(
        setup([KeycloakRole.ADMIN]).service.grantAccess(ADMIN, { email: 'a@example.com', role: KeycloakRole.QUIZ_USER }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('list', () => {
    it('mostra papel, acesso, troca de senha pendente e marca a própria conta', async () => {
      const { service, kc, prisma } = setup();
      prisma.userProfile.findMany.mockResolvedValueOnce([profile(ADMIN, 1), profile('kc-1', 2)]);
      kc.getAccount
        .mockResolvedValueOnce({ account: account(ADMIN), roles: [KeycloakRole.QUIZ_ADMIN] })
        .mockResolvedValueOnce({
          account: account('kc-1', { requiredActions: ['UPDATE_PASSWORD'] }),
          roles: [KeycloakRole.QUIZ_EDITOR],
        });
      const { configured, users } = await service.list(ADMIN);
      expect(configured).toBe(true);
      expect(users[0]).toMatchObject({ code: 'BF-0001', role: KeycloakRole.QUIZ_ADMIN, protected: true, isSelf: true });
      expect(users[1]).toMatchObject({
        code: 'BF-0002',
        role: KeycloakRole.QUIZ_EDITOR,
        hasAccess: true,
        passwordChangePending: true,
        protected: false,
        isSelf: false,
      });
    });

    it('sem Keycloak configurado, lista só os perfis', async () => {
      const { service, kc } = setup();
      kc.configured = false;
      const { configured, users } = await service.list(ADMIN);
      expect(configured).toBe(false);
      expect(users).toHaveLength(1);
      expect(kc.getAccount).not.toHaveBeenCalled();
    });
  });
});
