import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminUsersService } from '../../../../core/services/admin-users/admin-users.service';
import {
  KeycloakRole,
  MANAGEABLE_ROLES,
  ManageableRole,
  ROLE_HINTS,
  roleName,
} from '../../../../core/services/auth/roles.constants';
import { AdminUser, UserWithPassword } from '../../../../shared/model/types/admin-user.model';

type FormMode = 'create' | 'edit' | 'restore';

interface Notice {
  kind: 'success' | 'error';
  text: string;
}

interface ConfirmConfig {
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
}

interface PasswordInfo extends UserWithPassword {
  reason: 'created' | 'reset';
}

/**
 * Painel de usuários (só ROLE_QUIZ_ADMIN): cria contas no SSO com senha temporária, troca papel,
 * bloqueia, gera senha nova e remove/devolve o acesso. As regras de segurança ficam no backend;
 * aqui a tela só esconde o que não se aplica (ex.: contas de admin não têm ações).
 */
@Component({
  selector: 'app-admin-usuarios',
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: './usuarios.html',
  styleUrl: './usuarios.css',
})
export class AdminUsuariosPage {
  private readonly api = inject(AdminUsersService);
  private readonly fb = inject(FormBuilder);

  protected readonly roles = MANAGEABLE_ROLES;
  protected readonly roleHints = ROLE_HINTS;
  protected readonly roleName = roleName;
  protected readonly KeycloakRole = KeycloakRole;
  protected readonly loginUrl = typeof window !== 'undefined' ? window.location.origin : '';

  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly configured = signal(true);
  protected readonly users = signal<AdminUser[]>([]);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly busyId = signal<string | null>(null);

  protected readonly activeCount = computed(() => this.users().filter((u) => u.hasAccess && u.enabled).length);

  // Formulário (criar / editar / devolver acesso)
  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  protected readonly formMode = signal<FormMode>('create');
  protected readonly formTarget = signal<AdminUser | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** E-mail já existe no SSO: oferece dar acesso à conta existente. */
  protected readonly ssoExists = signal(false);
  protected readonly submitted = signal(false);
  protected readonly form = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(60)]],
    lastName: ['', [Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    role: [KeycloakRole.QUIZ_USER as ManageableRole, Validators.required],
  });

  // Senha temporária (aparece uma vez)
  private readonly passwordDialog = viewChild.required<ElementRef<HTMLDialogElement>>('passwordDialog');
  protected readonly passwordInfo = signal<PasswordInfo | null>(null);
  protected readonly copied = signal<'password' | 'message' | null>(null);

  // Confirmação
  private readonly confirmDialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  protected readonly confirmConfig = signal<ConfirmConfig | null>(null);
  private confirmResolve: ((ok: boolean) => void) | null = null;

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const { configured, users } = await this.api.list();
      this.configured.set(configured);
      this.users.set(users);
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Formulário
  // ---------------------------------------------------------------------------

  openCreate(): void {
    this.form.reset({ firstName: '', lastName: '', email: '', role: KeycloakRole.QUIZ_USER });
    this.form.controls.email.enable();
    this.openForm('create', null);
  }

  openEdit(user: AdminUser): void {
    this.form.reset({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email ?? '',
      role: user.role === KeycloakRole.QUIZ_EDITOR ? KeycloakRole.QUIZ_EDITOR : KeycloakRole.QUIZ_USER,
    });
    // O e-mail é o usuário do SSO: não muda pelo painel
    this.form.controls.email.disable();
    this.openForm('edit', user);
  }

  openRestore(user: AdminUser): void {
    this.form.reset({ firstName: user.firstName, lastName: user.lastName, email: user.email ?? '', role: KeycloakRole.QUIZ_USER });
    this.form.controls.email.disable();
    this.openForm('restore', user);
  }

  private openForm(mode: FormMode, target: AdminUser | null): void {
    this.formMode.set(mode);
    this.formTarget.set(target);
    this.formError.set(null);
    this.ssoExists.set(false);
    this.submitted.set(false);
    this.formDialog().nativeElement.showModal();
  }

  closeForm(): void {
    this.formDialog().nativeElement.close();
  }

  protected invalid(name: 'firstName' | 'lastName' | 'email'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  async submitForm(): Promise<void> {
    this.submitted.set(true);
    const mode = this.formMode();
    const target = this.formTarget();
    const { firstName, lastName, email, role } = this.form.getRawValue();
    if (mode !== 'restore' && (this.form.controls.firstName.invalid || this.form.controls.lastName.invalid)) return;
    if (mode === 'create' && this.form.controls.email.invalid) return;

    this.saving.set(true);
    this.formError.set(null);
    try {
      if (mode === 'create') {
        const result = await this.api.create({ firstName, lastName: lastName || undefined, email, role });
        this.upsert(result.user);
        this.closeForm();
        this.showPassword(result, 'created');
      } else if (target) {
        const payload = mode === 'restore' ? { role } : { firstName, lastName, role };
        const user = await this.api.update(target.id, payload);
        this.upsert(user);
        this.closeForm();
        this.say('success', mode === 'restore' ? `Acesso de ${user.displayName} devolvido.` : `${user.displayName} atualizado.`);
      }
    } catch (err) {
      if (mode === 'create' && err instanceof HttpErrorResponse && err.status === 409) {
        this.ssoExists.set(true);
      } else {
        this.formError.set(this.errorText(err));
      }
    } finally {
      this.saving.set(false);
    }
  }

  /** O e-mail já tem conta no SSO (ex.: usa outro app Blue Fox): dá o papel a ela, sem senha nova. */
  async grantExisting(): Promise<void> {
    const { email, role } = this.form.getRawValue();
    this.saving.set(true);
    this.formError.set(null);
    try {
      const user = await this.api.grant(email, role);
      this.upsert(user);
      this.closeForm();
      this.say('success', `${user.displayName} ganhou acesso como ${roleName(user.role)}. A pessoa entra com a senha que já usa no SSO.`);
    } catch (err) {
      this.formError.set(this.errorText(err));
    } finally {
      this.saving.set(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Ações da lista
  // ---------------------------------------------------------------------------

  async toggleBlock(user: AdminUser): Promise<void> {
    const block = user.enabled;
    if (block) {
      const ok = await this.confirm({
        title: `Bloquear ${user.displayName}?`,
        message:
          'A conta fica bloqueada no SSO inteiro: a pessoa não entra neste app nem nos outros apps Blue Fox até você desbloquear.',
        confirmLabel: 'Bloquear',
        danger: true,
      });
      if (!ok) return;
    }
    await this.run(user, async () => {
      const updated = await this.api.setStatus(user.id, !block);
      this.upsert(updated);
      this.say('success', block ? `${user.displayName} bloqueado.` : `${user.displayName} desbloqueado.`);
    });
  }

  async resetPassword(user: AdminUser): Promise<void> {
    const ok = await this.confirm({
      title: `Gerar nova senha para ${user.displayName}?`,
      message: 'A senha atual deixa de valer. A nova é temporária: a pessoa cria a própria senha no próximo acesso.',
      confirmLabel: 'Gerar senha',
      danger: false,
    });
    if (!ok) return;
    await this.run(user, async () => {
      const result = await this.api.resetPassword(user.id);
      this.upsert(result.user);
      this.showPassword(result, 'reset');
    });
  }

  async removeAccess(user: AdminUser): Promise<void> {
    const ok = await this.confirm({
      title: `Remover o acesso de ${user.displayName}?`,
      message:
        'A pessoa deixa de entrar no Concursos. A conta do SSO continua (pode ser usada em outros apps) e o código ' +
        `${user.code} fica reservado: dá para devolver o acesso depois.`,
      confirmLabel: 'Remover acesso',
      danger: true,
    });
    if (!ok) return;
    await this.run(user, async () => {
      const updated = await this.api.removeAccess(user.id);
      this.upsert(updated);
      this.say('success', `Acesso de ${user.displayName} removido.`);
    });
  }

  private async run(user: AdminUser, action: () => Promise<void>): Promise<void> {
    this.busyId.set(user.id);
    this.notice.set(null);
    try {
      await action();
    } catch (err) {
      this.say('error', this.errorText(err));
    } finally {
      this.busyId.set(null);
    }
  }

  // ---------------------------------------------------------------------------
  // Senha temporária
  // ---------------------------------------------------------------------------

  private showPassword(result: UserWithPassword, reason: PasswordInfo['reason']): void {
    this.passwordInfo.set({ ...result, reason });
    this.copied.set(null);
    this.passwordDialog().nativeElement.showModal();
  }

  closePassword(): void {
    this.passwordDialog().nativeElement.close();
    // A senha some da memória da tela ao fechar
    this.passwordInfo.set(null);
  }

  protected shareMessage(info: PasswordInfo): string {
    return (
      `Olá, ${info.user.firstName || info.user.displayName}! Seu acesso ao Blue Fox Concursos:\n` +
      `${this.loginUrl}\n` +
      `Usuário: ${info.user.email ?? ''}\n` +
      `Senha temporária: ${info.temporaryPassword}\n` +
      'No primeiro acesso você cria a sua senha.'
    );
  }

  async copy(kind: 'password' | 'message'): Promise<void> {
    const info = this.passwordInfo();
    if (!info) return;
    const text = kind === 'password' ? info.temporaryPassword : this.shareMessage(info);
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(kind);
    } catch {
      this.copied.set(null);
      this.say('error', 'Não deu para copiar automaticamente. Selecione a senha e copie à mão.');
    }
  }

  // ---------------------------------------------------------------------------
  // Confirmação
  // ---------------------------------------------------------------------------

  private confirm(config: ConfirmConfig): Promise<boolean> {
    this.confirmConfig.set(config);
    this.confirmDialog().nativeElement.showModal();
    return new Promise((resolve) => (this.confirmResolve = resolve));
  }

  answerConfirm(ok: boolean): void {
    // Resolve antes de fechar: o evento "close" chamaria onConfirmClosed (= cancelar)
    this.confirmResolve?.(ok);
    this.confirmResolve = null;
    this.confirmDialog().nativeElement.close();
  }

  /** Esc ou clique fora fecham o diálogo: conta como "cancelar". */
  onConfirmClosed(): void {
    this.confirmResolve?.(false);
    this.confirmResolve = null;
  }

  // ---------------------------------------------------------------------------

  private upsert(user: AdminUser): void {
    this.users.update((list) => {
      const i = list.findIndex((u) => u.id === user.id);
      if (i === -1) return [...list, user].sort((a, b) => a.code.localeCompare(b.code));
      const copy = [...list];
      copy[i] = user;
      return copy;
    });
  }

  private say(kind: Notice['kind'], text: string): void {
    this.notice.set({ kind, text });
  }

  /** Mensagens da API são em inglês: a tela traduz pelo status e pelo contexto. */
  private errorText(err: unknown): string {
    if (!(err instanceof HttpErrorResponse)) return 'Algo deu errado. Tente de novo.';
    const message = typeof err.error?.message === 'string' ? (err.error.message as string) : '';
    switch (err.status) {
      case 0:
        return 'Sem conexão com a API. Confira a internet e tente de novo.';
      case 400:
        return message ? `Dados recusados: ${message}` : 'Dados recusados. Confira o formulário.';
      case 403:
        if (message.startsWith('Admin accounts')) return 'Contas de admin só podem ser alteradas no console do Keycloak.';
        if (message.includes('no access')) return 'Esta pessoa está sem acesso ao app. Devolva o acesso primeiro.';
        return 'Você não tem permissão para esta ação.';
      case 404:
        return message.startsWith('No SSO account')
          ? 'Não há conta no SSO com este e-mail.'
          : 'Usuário não encontrado (a conta pode ter sido apagada do SSO).';
      case 409:
        return 'Esta conta já tem acesso ao app.';
      case 503:
        return 'O SSO não respondeu ou o painel não está configurado no servidor. Tente de novo em instantes.';
      default:
        return 'Algo deu errado. Tente de novo.';
    }
  }
}
