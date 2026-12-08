import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth/auth.service';

/**
 * Área logada: sem sessão, vai para o login do SSO e volta ao destino.
 * Logado sem o papel exigido em route.data.roles: volta à home, que explica a falta de acesso.
 */
export const authGuard: CanActivateFn = async (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.init();
  if (!auth.isLoggedIn()) {
    await auth.login(window.location.origin + state.url);
    return false;
  }
  return auth.hasAnyRole(route.data?.['roles'] as string[] | undefined) || router.parseUrl('/');
};
