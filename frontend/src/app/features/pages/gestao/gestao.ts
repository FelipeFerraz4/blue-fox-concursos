import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth/auth.service';
import { NavIcon } from '../../../shared/components/layout/nav-icon/nav-icon';
import { MANAGE_GROUPS } from '../../../shared/components/layout/app-shell/nav-items';

/**
 * Gestão: atalhos para as telas de administração, em cards agrupados por assunto.
 * Cada card aparece só para quem tem o papel da rota; grupo sem nenhum card some.
 */
@Component({
  selector: 'app-gestao',
  imports: [RouterLink, NavIcon],
  templateUrl: './gestao.html',
  styleUrl: './gestao.css',
})
export class GestaoPage {
  private readonly auth = inject(AuthService);

  protected readonly groups = computed(() =>
    MANAGE_GROUPS.map((g) => ({ ...g, cards: g.cards.filter((c) => this.auth.hasAnyRole(c.roles)) })).filter(
      (g) => g.cards.length > 0,
    ),
  );
}
