import { Component, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth/auth.service';

/**
 * Home pública e mínima: marca + botão Entrar, sem textos explicativos (o site é privado e
 * fica fora dos buscadores). Logado com acesso → /inicio; logado sem papel do app → aviso.
 */
@Component({
  selector: 'app-home',
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomePage {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly redirecting = signal(false);

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated() && this.auth.hasAppAccess()) {
        this.redirecting.set(true);
        void this.router.navigateByUrl('/inicio');
      }
    });
  }

  protected login(): void {
    this.redirecting.set(true);
    void this.auth.login(`${window.location.origin}/inicio`);
  }

  protected logout(): void {
    void this.auth.logout();
  }
}
