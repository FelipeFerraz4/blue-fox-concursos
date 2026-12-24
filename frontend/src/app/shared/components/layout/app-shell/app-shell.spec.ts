import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../core/services/auth/roles.constants';
import { MeService } from '../../../../core/services/me/me.service';
import { AppShell } from './app-shell';

@Component({ template: '' })
class Blank {}

async function render(roles: string[], url: string) {
  const auth = {
    hasAnyRole: (r: readonly string[]) => r.some((x) => roles.includes(x)),
    currentUser: signal({ name: 'Ana', roles }),
    logout: vi.fn(),
  };
  const me = { me: signal(null), error: signal(false), load: vi.fn().mockResolvedValue(undefined) };
  await TestBed.configureTestingModule({
    imports: [AppShell],
    providers: [
      provideRouter([{ path: '**', component: Blank }]),
      { provide: AuthService, useValue: auth },
      { provide: MeService, useValue: me },
    ],
  }).compileComponents();
  await TestBed.inject(Router).navigateByUrl(url);
  const fixture = TestBed.createComponent(AppShell);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const navLabels = (el: HTMLElement) => [...el.querySelectorAll('.nav a')].map((a) => a.textContent?.trim());

describe('AppShell', () => {
  it('mostra ao usuário os 4 itens, sem Gestão', async () => {
    const el = await render([KeycloakRole.QUIZ_USER], '/inicio');
    expect(navLabels(el)).toEqual(['Início', 'Simulados', 'Desempenho', 'Meus relatos']);
  });

  it('mostra ao admin no máximo 5 itens, com Gestão no lugar das telas de admin', async () => {
    const el = await render([KeycloakRole.QUIZ_ADMIN], '/inicio');
    expect(navLabels(el)).toEqual(['Início', 'Simulados', 'Desempenho', 'Meus relatos', 'Gestão']);
  });

  it('acende Gestão nas telas abertas por ela', async () => {
    const el = await render([KeycloakRole.QUIZ_ADMIN], '/admin/questoes/123');
    const active = el.querySelector('.nav a.active');
    expect(active?.textContent).toContain('Gestão');
    expect(active?.getAttribute('aria-current')).toBe('page');
    expect(el.querySelectorAll('.nav a.active')).toHaveLength(1);
  });
});
