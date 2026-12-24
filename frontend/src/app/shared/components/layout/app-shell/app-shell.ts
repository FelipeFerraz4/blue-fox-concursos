import { DOCUMENT } from '@angular/common';
import { Component, OnDestroy, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { MeService } from '../../../../core/services/me/me.service';
import { roleLabel } from '../../../../core/services/auth/roles.constants';
import { NavIcon } from '../nav-icon/nav-icon';
import { NAV_ITEMS, NavItem } from './nav-items';

/**
 * Layout da área logada (mobile first): barra superior com marca e conta; navegação
 * inferior no celular e lateral a partir de 960px.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, NavIcon],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
})
export class AppShell implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  protected readonly meService = inject(MeService);

  /** URL atual sem query nem fragmento. */
  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url.split(/[?#]/)[0]),
    ),
    { initialValue: this.router.url.split(/[?#]/)[0] },
  );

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

  /** O item acende na própria rota, nas filhas dela e nos caminhos de `activeFor` (Gestão → telas de admin). */
  protected isActive(item: NavItem): boolean {
    const url = this.path();
    return [item.path, ...(item.activeFor ?? [])].some((p) => url === p || url.startsWith(p + '/'));
  }

  protected logout(): void {
    void this.auth.logout();
  }
}
