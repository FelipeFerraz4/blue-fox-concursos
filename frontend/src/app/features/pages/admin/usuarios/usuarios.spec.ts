import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AdminUsersService } from '../../../../core/services/admin-users/admin-users.service';
import { AdminUser } from '../../../../shared/model/types/admin-user.model';
import { AdminUsuariosPage } from './usuarios';

// jsdom não implementa showModal/close de <dialog>
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

function user(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: 'p2',
    code: 'BF-0002',
    displayName: 'Ana Souza',
    firstName: 'Ana',
    lastName: 'Souza',
    email: 'ana@example.com',
    role: 'ROLE_QUIZ_USER',
    hasAccess: true,
    enabled: true,
    passwordChangePending: false,
    protected: false,
    inSso: true,
    isSelf: false,
    createdAt: '2026-12-08T10:00:00Z',
    lastSeenAt: null,
    ...overrides,
  };
}

const admin = user({ id: 'p1', code: 'BF-0001', displayName: 'Felipe', role: 'ROLE_QUIZ_ADMIN', protected: true, isSelf: true });

async function render(users: AdminUser[] = [admin, user()]) {
  const api = {
    list: vi.fn().mockResolvedValue({ configured: true, users }),
    create: vi.fn(),
    grant: vi.fn(),
    update: vi.fn(),
    setStatus: vi.fn(),
    resetPassword: vi.fn(),
    removeAccess: vi.fn(),
  };
  await TestBed.configureTestingModule({
    imports: [AdminUsuariosPage],
    providers: [{ provide: AdminUsersService, useValue: api }],
  }).compileComponents();
  const fixture = TestBed.createComponent(AdminUsuariosPage);
  await fixture.whenStable();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = async (label: string, scope: ParentNode = el) => {
    const btn = Array.from(scope.querySelectorAll('button')).find((b) => b.textContent?.includes(label));
    if (!btn) throw new Error(`botão "${label}" não encontrado`);
    btn.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = (id: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(`#${id}`);
    if (!input) throw new Error(`campo ${id} não encontrado`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  return { fixture, el, api, click, type };
}

describe('AdminUsuariosPage', () => {
  it('lista com código, papel e status; conta de admin não tem ações', async () => {
    const { el } = await render();
    const items = el.querySelectorAll('li.user');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('BF-0001');
    expect(items[0].textContent).toContain('(você)');
    expect(items[0].textContent).toContain('alterações só no console do Keycloak');
    expect(items[0].querySelectorAll('.actions button')).toHaveLength(0);
    expect(items[1].textContent).toContain('Usuário');
    expect(items[1].textContent).toContain('nunca entrou');
    expect(items[1].querySelectorAll('.actions button').length).toBe(4);
  });

  it('cria o usuário e mostra a senha temporária uma vez', async () => {
    const { el, api, click, type, fixture } = await render([admin]);
    api.create.mockResolvedValue({ user: user({ id: 'p3', code: 'BF-0003', passwordChangePending: true }), temporaryPassword: 'Ab3$xyzWQ7k!' });

    await click('Novo usuário');
    type('firstName', 'Ana');
    type('email', 'ana@example.com');
    el.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.create).toHaveBeenCalledWith({ firstName: 'Ana', lastName: undefined, email: 'ana@example.com', role: 'ROLE_QUIZ_USER' });
    const passwordDialog = el.querySelector('dialog[aria-labelledby="password-title"]') as HTMLDialogElement;
    expect(passwordDialog.open).toBe(true);
    expect(passwordDialog.textContent).toContain('Ab3$xyzWQ7k!');
    expect(el.querySelectorAll('li.user')).toHaveLength(2);

    await click('Pronto', passwordDialog);
    expect(passwordDialog.open).toBe(false);
    expect(el.textContent).not.toContain('Ab3$xyzWQ7k!');
  });

  it('não envia o formulário sem nome e e-mail válidos', async () => {
    const { el, api, click, fixture } = await render([admin]);
    await click('Novo usuário');
    el.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Informe o nome');
    expect(el.textContent).toContain('Informe um e-mail válido');
  });

  it('e-mail que já existe no SSO: oferece dar acesso à conta existente', async () => {
    const { el, api, click, type, fixture } = await render([admin]);
    api.create.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { code: 'SSO_ACCOUNT_EXISTS' } }));
    api.grant.mockResolvedValue(user());

    await click('Novo usuário');
    type('firstName', 'Ana');
    type('email', 'ana@example.com');
    el.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.textContent).toContain('Já existe uma conta no SSO');
    await click('Dar acesso à conta existente');
    expect(api.grant).toHaveBeenCalledWith('ana@example.com', 'ROLE_QUIZ_USER');
    expect(el.textContent).toContain('ganhou acesso como Usuário');
  });

  it('bloquear pede confirmação; cancelar não chama a API', async () => {
    const { el, api, click } = await render();
    const row = el.querySelectorAll('li.user')[1];
    await click('Bloquear', row);
    const confirm = el.querySelector('dialog[aria-labelledby="confirm-title"]') as HTMLDialogElement;
    expect(confirm.open).toBe(true);
    expect(confirm.textContent).toContain('SSO inteiro');
    await click('Cancelar', confirm);
    expect(api.setStatus).not.toHaveBeenCalled();

    api.setStatus.mockResolvedValue(user({ enabled: false }));
    await click('Bloquear', row);
    await click('Bloquear', confirm);
    expect(api.setStatus).toHaveBeenCalledWith('p2', false);
    expect(el.querySelectorAll('li.user')[1].textContent).toContain('Bloqueado');
  });

  it('sem acesso: só "Devolver acesso"; erro da API aparece traduzido', async () => {
    const { el, api, click, fixture } = await render([admin, user({ hasAccess: false, role: null })]);
    const row = el.querySelectorAll('li.user')[1];
    expect(row.textContent).toContain('Sem acesso');
    expect(row.querySelectorAll('.actions button')).toHaveLength(1);

    api.update.mockRejectedValue(new HttpErrorResponse({ status: 503 }));
    await click('Devolver acesso', row);
    const form = el.querySelector('dialog[aria-labelledby="form-title"]') as HTMLDialogElement;
    form.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.update).toHaveBeenCalledWith('p2', { role: 'ROLE_QUIZ_USER' });
    expect(form.textContent).toContain('O SSO não respondeu');
    expect(form.open).toBe(true);
  });
});
