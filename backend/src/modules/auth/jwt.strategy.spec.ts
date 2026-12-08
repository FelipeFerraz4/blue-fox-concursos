import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy.validate', () => {
  const strategy = new JwtStrategy(new ConfigService({ KEYCLOAK_ISSUER_URI: 'http://kc/auth/realms/test' }));

  it('rejeita token sem subject', () => {
    expect(() => strategy.validate(undefined)).toThrow(UnauthorizedException);
    expect(() => strategy.validate({ email: 'a@b.c' })).toThrow(UnauthorizedException);
  });

  it('copia os dados do token e normaliza as roles com e sem prefixo ROLE_', () => {
    const user = strategy.validate({
      sub: 'abc',
      email: 'ana@example.com',
      preferred_username: 'ana',
      name: 'Ana',
      realm_access: { roles: ['ROLE_QUIZ_USER', 'offline_access'] },
    });
    expect(user).toMatchObject({ sub: 'abc', email: 'ana@example.com', preferred_username: 'ana', name: 'Ana' });
    expect(user.roles).toEqual(
      expect.arrayContaining(['ROLE_QUIZ_USER', 'QUIZ_USER', 'offline_access', 'ROLE_offline_access']),
    );
  });

  it('ignora realm_access ausente ou com valores que não são texto', () => {
    expect(strategy.validate({ sub: 'x' }).roles).toEqual([]);
    expect(strategy.validate({ sub: 'x', realm_access: { roles: 'ROLE_QUIZ_ADMIN' } }).roles).toEqual([]);
    expect(strategy.validate({ sub: 'x', realm_access: { roles: [42, 'ROLE_QUIZ_ADMIN'] } }).roles).toEqual([
      'ROLE_QUIZ_ADMIN',
      'QUIZ_ADMIN',
    ]);
  });
});
