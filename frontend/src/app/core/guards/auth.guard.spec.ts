import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthService } from '../services/auth/auth.service';
import { QUIZ_ACCESS_ROLES } from '../services/auth/roles.constants';
import { authGuard } from './auth.guard';

function setup(opts: { logged: boolean; roles: string[] }) {
  const auth = {
    init: vi.fn().mockResolvedValue(opts.logged),
    isLoggedIn: () => opts.logged,
    login: vi.fn().mockResolvedValue(undefined),
    hasAnyRole: (roles: readonly string[] | undefined) => !roles?.length || roles.some((r) => opts.roles.includes(r)),
  };
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  const route = { data: { roles: QUIZ_ACCESS_ROLES } } as unknown as ActivatedRouteSnapshot;
  const state = { url: '/inicio' } as RouterStateSnapshot;
  const run = () => TestBed.runInInjectionContext(() => authGuard(route, state)) as Promise<boolean | UrlTree>;
  return { auth, run };
}

describe('authGuard', () => {
  it('manda para o login do SSO quem não tem sessão, voltando ao destino', async () => {
    const { auth, run } = setup({ logged: false, roles: [] });
    await expect(run()).resolves.toBe(false);
    expect(auth.login).toHaveBeenCalledWith(window.location.origin + '/inicio');
  });

  it('deixa entrar quem tem um papel do app', async () => {
    const { run } = setup({ logged: true, roles: ['ROLE_QUIZ_USER'] });
    await expect(run()).resolves.toBe(true);
  });

  it('devolve para a home quem está logado sem papel do app (inclusive ROLE_ADMIN global)', async () => {
    const { run } = setup({ logged: true, roles: ['ROLE_ADMIN', 'ROLE_FINANCE_USER'] });
    const result = await run();
    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/');
  });
});
