import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth/auth.service';
import { HomePage } from './home';

function authStub(opts: { logged: boolean; roles: string[] }) {
  const currentUser = signal(opts.logged ? { id: '1', username: 'ana', name: 'Ana', firstName: 'Ana', roles: opts.roles } : null);
  return {
    isAuthenticated: signal(opts.logged),
    currentUser,
    hasAppAccess: computed(() => (currentUser()?.roles ?? []).some((r) => r.startsWith('ROLE_QUIZ_'))),
    login: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
  };
}

async function render(auth: ReturnType<typeof authStub>) {
  await TestBed.configureTestingModule({
    imports: [HomePage],
    providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
  }).compileComponents();
  const fixture = TestBed.createComponent(HomePage);
  await fixture.whenStable();
  return fixture;
}

describe('HomePage', () => {
  it('mostra só a marca e o botão Entrar para quem não está logado', async () => {
    const auth = authStub({ logged: false, roles: [] });
    const el: HTMLElement = (await render(auth)).nativeElement;
    expect(el.querySelector('h1')?.textContent).toContain('Blue Fox');
    const button = el.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toContain('Entrar');
    button.click();
    expect(auth.login).toHaveBeenCalled();
  });

  it('avisa quem está logado no SSO sem papel do app', async () => {
    const el: HTMLElement = (await render(authStub({ logged: true, roles: ['ROLE_FINANCE_USER'] }))).nativeElement;
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('não tem acesso');
  });

  it('leva quem tem acesso direto para /inicio', async () => {
    const auth = authStub({ logged: true, roles: ['ROLE_QUIZ_USER'] });
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/inicio');
  });
});
