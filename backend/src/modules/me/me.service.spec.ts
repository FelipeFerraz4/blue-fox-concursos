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
  it('cria o perfil no primeiro acesso e devolve só os papéis do app', async () => {
    const upsert = vi.fn().mockResolvedValue({
      codeNumber: 1,
      displayName: 'Felipe Ferraz',
      createdAt: new Date('2026-12-07T12:00:00Z'),
    });
    const service = new MeService({ userProfile: { upsert } } as never);

    const me = await service.me({
      sub: 'abc',
      name: 'Felipe Ferraz',
      email: 'f@example.com',
      preferred_username: 'felipe',
      roles: ['ROLE_QUIZ_ADMIN', 'QUIZ_ADMIN', 'ROLE_FINANCE_USER', 'ROLE_USER'],
    });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { keycloakId: 'abc' }, create: { keycloakId: 'abc', displayName: 'Felipe Ferraz' } }),
    );
    expect(me.code).toBe('BF-0001');
    expect(me.roles).toEqual(['ROLE_QUIZ_ADMIN']);
  });
});
