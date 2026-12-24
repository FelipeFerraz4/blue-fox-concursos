import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../core/services/auth/roles.constants';
import { GestaoPage } from './gestao';

async function render(roles: string[]) {
  const auth = { hasAnyRole: (r: readonly string[]) => r.some((x) => roles.includes(x)) };
  await TestBed.configureTestingModule({
    imports: [GestaoPage],
    providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
  }).compileComponents();
  const fixture = TestBed.createComponent(GestaoPage);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const titles = (el: HTMLElement, sel: string) => [...el.querySelectorAll(sel)].map((e) => e.textContent?.trim());

describe('GestaoPage', () => {
  it('mostra ao admin todos os grupos e cards, cada um com um link só', async () => {
    const el = await render([KeycloakRole.QUIZ_ADMIN]);
    expect(titles(el, 'h2')).toEqual(['Conteúdo', 'Entrada de questões', 'Retorno dos usuários', 'Administração']);
    expect(el.querySelectorAll('.manage-card')).toHaveLength(10);
    expect(el.querySelectorAll('.manage-card a')).toHaveLength(10);
    expect(el.querySelector('a[href="/admin/lotes"]')?.textContent).toContain('Lotes');
  });

  it('mostra ao editor só o que o papel dele permite e esconde os grupos vazios', async () => {
    const el = await render([KeycloakRole.QUIZ_EDITOR]);
    expect(titles(el, 'h2')).toEqual(['Conteúdo', 'Entrada de questões']);
    expect(titles(el, 'h3')).toEqual(['Questões', 'Temas', 'Cadastros', 'Importar']);
    expect(el.querySelector('a[href="/admin/usuarios"]')).toBeNull();
  });
});
