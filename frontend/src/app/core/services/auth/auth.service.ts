import { Injectable, computed, signal } from '@angular/core';
import Keycloak from 'keycloak-js';
import { environment } from '../../../../environments/environment';
import { QUIZ_ACCESS_ROLES } from './roles.constants';

export interface UserAuthProfile {
  id: string;
  username: string;
  email?: string;
  name: string;
  firstName: string;
  roles: string[];
}

const SESSION_TOKEN_KEY = 'bf_kc_token';
const SESSION_REFRESH_KEY = 'bf_kc_refresh_token';
const SESSION_ID_TOKEN_KEY = 'bf_kc_id_token';

/**
 * Login pelo SSO Blue Fox (Keycloak, client público com PKCE). Baseado no AuthService do
 * Blue Fox Finance: não usa check-sso no bootstrap (evita redirecionamento de tela inteira);
 * processa o retorno do login e restaura os tokens guardados na sessão da aba.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly keycloak = new Keycloak({
    url: environment.keycloak.url,
    realm: environment.keycloak.realm,
    clientId: environment.keycloak.clientId,
  });
  private initPromise: Promise<boolean> | null = null;

  readonly isAuthenticated = signal(false);
  readonly currentUser = signal<UserAuthProfile | null>(null);
  /** Logado, mas a conta do SSO não tem nenhum papel deste app (ex.: só usa o Finance). */
  readonly hasAppAccess = computed(() => QUIZ_ACCESS_ROLES.some((r) => this.currentUser()?.roles.includes(r)));

  init(): Promise<boolean> {
    this.initPromise ??= this.performInit();
    return this.initPromise;
  }

  private async performInit(): Promise<boolean> {
    try {
      const token = this.readSession(SESSION_TOKEN_KEY);
      const refreshToken = this.readSession(SESSION_REFRESH_KEY);
      const idToken = this.readSession(SESSION_ID_TOKEN_KEY);
      this.keycloak.onTokenExpired = () => void this.getValidToken();

      const initCall = this.keycloak.init({
        checkLoginIframe: false,
        pkceMethod: 'S256',
        ...(token && refreshToken ? { token, refreshToken, idToken: idToken || undefined } : {}),
      });
      const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 6000));
      const authenticated = await Promise.race([initCall, timeout]);

      this.isAuthenticated.set(!!authenticated);
      if (authenticated) {
        this.persistSessionTokens();
        this.updateUserProfile();
      } else {
        this.clearSessionTokens();
      }
      return !!authenticated;
    } catch (error) {
      console.warn('Falha ao iniciar o SSO:', error);
      this.clearSessionTokens();
      this.isAuthenticated.set(false);
      return false;
    }
  }

  async login(redirectUri?: string): Promise<void> {
    await this.init();
    return this.keycloak.login({ redirectUri: redirectUri || window.location.href, locale: 'pt-BR' });
  }

  logout(): Promise<void> {
    this.isAuthenticated.set(false);
    this.currentUser.set(null);
    this.clearSessionTokens();
    return this.keycloak.logout({ redirectUri: window.location.origin });
  }

  isLoggedIn(): boolean {
    return !!this.keycloak.authenticated;
  }

  /** Token válido, renovado se expira em menos de 30 s. */
  async getValidToken(): Promise<string | undefined> {
    try {
      if (await this.keycloak.updateToken(30)) this.persistSessionTokens();
      return this.keycloak.token;
    } catch {
      this.clearSessionTokens();
      this.isAuthenticated.set(false);
      this.currentUser.set(null);
      return undefined;
    }
  }

  hasRole(role: string): boolean {
    return this.currentUser()?.roles.includes(role) ?? false;
  }

  hasAnyRole(roles: readonly string[] | undefined): boolean {
    return !roles?.length || roles.some((r) => this.hasRole(r));
  }

  private updateUserProfile(): void {
    const claims = this.keycloak.tokenParsed;
    if (!claims) return;
    const realmAccess = claims['realm_access'] as { roles?: string[] } | undefined;
    const firstName = (claims['given_name'] as string) || '';
    const username = (claims['preferred_username'] as string) || '';
    this.currentUser.set({
      id: claims.sub || '',
      username,
      email: claims['email'] as string | undefined,
      name: (claims['name'] as string) || firstName || username,
      firstName: firstName || username,
      roles: Array.isArray(realmAccess?.roles) ? realmAccess.roles : [],
    });
  }

  private persistSessionTokens(): void {
    try {
      if (this.keycloak.token) sessionStorage.setItem(SESSION_TOKEN_KEY, this.keycloak.token);
      if (this.keycloak.refreshToken) sessionStorage.setItem(SESSION_REFRESH_KEY, this.keycloak.refreshToken);
      if (this.keycloak.idToken) sessionStorage.setItem(SESSION_ID_TOKEN_KEY, this.keycloak.idToken);
    } catch {
      /* sessionStorage indisponível */
    }
  }

  private clearSessionTokens(): void {
    try {
      [SESSION_TOKEN_KEY, SESSION_REFRESH_KEY, SESSION_ID_TOKEN_KEY].forEach((k) => sessionStorage.removeItem(k));
    } catch {
      /* sessionStorage indisponível */
    }
  }

  private readSession(key: string): string | null {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }
}
