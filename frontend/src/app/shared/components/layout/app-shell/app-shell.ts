import { DOCUMENT } from '@angular/common';
import { Component, OnDestroy, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { MeService } from '../../../../core/services/me/me.service';
import { roleLabel } from '../../../../core/services/auth/roles.constants';
import { NAV_ITEMS } from './nav-items';

/**
 * Layout da área logada (mobile first): barra superior com marca e conta; navegação
 * inferior no celular e lateral a partir de 960px.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
})
export class AppShell implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  protected readonly meService = inject(MeService);

  protected readonly items = computed(() => NAV_ITEMS.filter((i) => this.auth.hasAnyRole(i.roles)));
  protected readonly name = computed(() => this.meService.me()?.name ?? this.auth.currentUser()?.name ?? '');
  protected readonly role = computed(() => roleLabel(this.auth.currentUser()?.roles ?? []));

  constructor() {
    void this.meService.load();
    // A barra de acessibilidade sobe para não cobrir a navegação inferior
    this.document.documentElement.classList.add('has-bottom-nav');
  }

  ngOnDestroy(): void {
    this.document.documentElement.classList.remove('has-bottom-nav');
  }

  protected logout(): void {
    void this.auth.logout();
  }
}
