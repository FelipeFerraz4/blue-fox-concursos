import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ManageableRole } from '../auth/roles.constants';
import {
  AdminUser,
  AdminUserList,
  CreateUserPayload,
  UpdateUserPayload,
  UserWithPassword,
} from '../../../shared/model/types/admin-user.model';

/** Chamadas do painel de usuários (/api/admin/users, só ROLE_QUIZ_ADMIN). */
@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/admin/users`;

  list(): Promise<AdminUserList> {
    return firstValueFrom(this.http.get<AdminUserList>(this.base));
  }

  create(payload: CreateUserPayload): Promise<UserWithPassword> {
    return firstValueFrom(this.http.post<UserWithPassword>(this.base, payload));
  }

  /** Conta que já existe no SSO: só ganha o papel do app. */
  grant(email: string, role: ManageableRole): Promise<AdminUser> {
    return firstValueFrom(this.http.post<AdminUser>(`${this.base}/grant`, { email, role }));
  }

  update(id: string, payload: UpdateUserPayload): Promise<AdminUser> {
    return firstValueFrom(this.http.patch<AdminUser>(`${this.base}/${id}`, payload));
  }

  setStatus(id: string, enabled: boolean): Promise<AdminUser> {
    return firstValueFrom(this.http.patch<AdminUser>(`${this.base}/${id}/status`, { enabled }));
  }

  resetPassword(id: string): Promise<UserWithPassword> {
    return firstValueFrom(this.http.post<UserWithPassword>(`${this.base}/${id}/reset-password`, {}));
  }

  removeAccess(id: string): Promise<AdminUser> {
    return firstValueFrom(this.http.delete<AdminUser>(`${this.base}/${id}/access`));
  }
}
