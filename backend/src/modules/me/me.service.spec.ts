import { formatUserCode, MeService } from './me.service.js';

describe('formatUserCode', () => {
  it('usa 4 dígitos com zeros à esquerda', () => {
    expect(formatUserCode(1)).toBe('BF-0001');
    expect(formatUserCode(42)).toBe('BF-0042');
  });

  it('não corta códigos maiores', () => {
    expect(formatUserCode(12345)).toBe('BF-12345');
  });
});

describe('MeService', () => {
  const token = {
    sub: 'abc',
    name: 'Felipe Ferraz',
    email: 'f@example.com',
    preferred_username: 'felipe',
    roles: ['ROLE_QUIZ_ADMIN', 'QUIZ_ADMIN', 'ROLE_FINANCE_USER', 'ROLE_USER'],
  };
  const stored = { id: 'p1', codeNumber: 1, displayName: 'Felipe Ferraz', createdAt: new Date('2026-12-07T12:00:00Z') };

  function setup(existing: typeof stored | null) {
    const userProfile = {
      findUnique: vi.fn().mockResolvedValue(existing),
      create: vi.fn().mockResolvedValue(stored),
      update: vi.fn().mockResolvedValue(stored),
    };
    return { userProfile, service: new MeService({ userProfile } as never) };
  }

  it('cria o perfil no primeiro acesso e devolve só os papéis do app', async () => {
    const { service, userProfile } = setup(null);
    const me = await service.me(token);
    expect(userProfile.create).toHaveBeenCalledWith({
      data: { keycloakId: 'abc', displayName: 'Felipe Ferraz', lastSeenAt: expect.any(Date) as Date },
    });
    expect(me.code).toBe('BF-0001');
    expect(me.roles).toEqual(['ROLE_QUIZ_ADMIN']);
  });

  it('nos acessos seguintes só atualiza o último acesso (não gasta número da sequência)', async () => {
    const { service, userProfile } = setup(stored);
    await service.me(token);
    expect(userProfile.create).not.toHaveBeenCalled();
    expect(userProfile.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { lastSeenAt: expect.any(Date) as Date } });
  });

  it('corrida no primeiro acesso (P2002): lê o perfil que o outro acesso criou', async () => {
    const { service, userProfile } = setup(null);
    userProfile.create.mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));
    userProfile.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(stored);
    const me = await service.me(token);
    expect(me.code).toBe('BF-0001');
  });
});
