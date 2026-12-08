import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard.js';
import { KeycloakRole, QUIZ_ACCESS_ROLES } from './roles.constants.js';

function contextWith(roles: string[] | undefined): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user: roles ? { sub: 'x', roles } : undefined }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  it('libera rota sem @Roles', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(contextWith(['ROLE_USER']))).toBe(true);
  });

  it('libera quem tem um dos papéis do app', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(QUIZ_ACCESS_ROLES);
    expect(guard.canActivate(contextWith([KeycloakRole.QUIZ_EDITOR]))).toBe(true);
  });

  it('recusa conta do SSO sem papel do app (ex.: só Finance)', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(QUIZ_ACCESS_ROLES);
    expect(guard.canActivate(contextWith(['ROLE_USER', 'ROLE_FINANCE_USER']))).toBe(false);
  });

  it('recusa requisição sem usuário', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(QUIZ_ACCESS_ROLES);
    expect(guard.canActivate(contextWith(undefined))).toBe(false);
  });
});
