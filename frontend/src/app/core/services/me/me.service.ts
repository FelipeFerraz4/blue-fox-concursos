import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Me } from '../../../shared/model/types/me.model';

/** Perfil do usuário logado (código BF-0001 e papéis do app), carregado uma vez por sessão. */
@Injectable({ providedIn: 'root' })
export class MeService {
  private readonly http = inject(HttpClient);
  readonly me = signal<Me | null>(null);
  readonly error = signal(false);
  private loading: Promise<void> | null = null;

  load(): Promise<void> {
    this.loading ??= firstValueFrom(this.http.get<Me>(`${environment.apiUrl}/me`))
      .then((me) => this.me.set(me))
      .catch(() => {
        this.error.set(true);
        this.loading = null;
      });
    return this.loading;
  }
}
