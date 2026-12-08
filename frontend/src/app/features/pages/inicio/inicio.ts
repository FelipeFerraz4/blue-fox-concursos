import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../../../core/services/auth/auth.service';
import { roleLabel } from '../../../core/services/auth/roles.constants';
import { MeService } from '../../../core/services/me/me.service';

/** Início da área logada. Por enquanto só a saudação e a conta; as próximas fases enchem a página. */
@Component({
  selector: 'app-inicio',
  imports: [DatePipe],
  templateUrl: './inicio.html',
  styleUrl: './inicio.css',
})
export class InicioPage {
  private readonly auth = inject(AuthService);
  protected readonly meService = inject(MeService);
  protected readonly firstName = computed(() => this.auth.currentUser()?.firstName ?? '');
  protected readonly role = computed(() => roleLabel(this.auth.currentUser()?.roles ?? []));
}
