import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../core/services/auth/roles.constants';
import { TopicsStore } from '../../../../core/services/topics/topics.store';
import { TREE } from '../../../../shared/model/types/topic.fixtures';
import { AdminTemasPage } from './temas';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

async function render(admin = true) {
  const store = {
    topics: { set: vi.fn() },
    load: vi.fn().mockResolvedValue(undefined),
    move: vi.fn().mockResolvedValue({ ...TREE[2], parentId: 'ti' }),
    create: vi.fn(),
    rename: vi.fn(),
    merge: vi.fn(),
    setArchived: vi.fn(),
    remove: vi.fn(),
  };
  const roles: string[] = admin ? [KeycloakRole.QUIZ_ADMIN] : [KeycloakRole.QUIZ_EDITOR];
  await TestBed.configureTestingModule({
    imports: [AdminTemasPage],
    providers: [provideRouter([]), { provide: AuthService, useValue: { hasAnyRole: (r: readonly string[]) => r.some((x) => roles.includes(x)) } }],
  }).compileComponents();
  // Store real (rótulos, filhos), só com a API trocada
  const real = TestBed.inject(TopicsStore);
  real.topics.set(TREE);
  real.loaded.set(true);
  Object.assign(real, { load: store.load, move: store.move, remove: store.remove });
  const fixture = TestBed.createComponent(AdminTemasPage);
  await fixture.whenStable();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const names = () => Array.from(el.querySelectorAll('.tree .name')).map((n) => n.textContent?.trim());
  const click = async (label: string, scope: ParentNode = el) => {
    const btn = Array.from(scope.querySelectorAll('button')).find((b) => b.textContent?.trim().startsWith(label));
    if (!btn) throw new Error(`botão "${label}" não encontrado`);
    btn.click();
    await settle();
  };
  return { fixture, el, store, settle, names, click };
}

describe('AdminTemasPage', () => {
  it('mostra o primeiro nível aberto e esconde arquivados', async () => {
    const { names } = await render();
    expect(names()).toEqual(['Tecnologia da Informação', 'Banco de Dados']);
  });

  it('abre um ramo e mostra a contagem de questões dele', async () => {
    const { el, names, settle } = await render();
    el.querySelector<HTMLButtonElement>('.tree .node .node .toggle-btn')!.click();
    await settle();
    expect(names()).toContain('SQL');
    expect(el.querySelector('.tree .node .node .count')?.textContent).toContain('3');
  });

  it('busca abre os ancestrais de quem bate', async () => {
    const { el, names, settle } = await render();
    const input = el.querySelector<HTMLInputElement>('#topic-search')!;
    input.value = 'sql';
    input.dispatchEvent(new Event('input'));
    await settle();
    expect(names()).toEqual(['Tecnologia da Informação', 'Banco de Dados', 'SQL']);
  });

  it('selecionar mostra as ações; editor não vê mesclar/arquivar/excluir', async () => {
    const { el, click } = await render(false);
    await click('Banco de Dados');
    const actions = Array.from(el.querySelectorAll('.actions button')).map((b) => b.textContent?.trim());
    expect(actions).toEqual(['+ Subtema', 'Renomear', 'Mover para…', 'Ver questões']);
  });

  it('admin: excluir tema com questões explica e não exclui', async () => {
    const { el, store, click } = await render();
    const { HttpErrorResponse } = await import('@angular/common/http');
    store.remove.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'HAS_DEPENDENTS', dependents: { topics: 1, questions: 3 } } }));
    await click('Banco de Dados');
    await click('Excluir', el.querySelector('.actions')!);
    await click('Excluir', el.querySelector('dialog[open]')!);
    expect(el.querySelector('.alert-danger')?.textContent).toContain('tem 1 subtema e 3 questões');
  });

  it('depois de mover, abre o caminho até o tema movido', async () => {
    const { fixture, names } = await render();
    // SQL (fechado dentro de Banco de Dados) "movido" — a store devolve o tema e a página revela o caminho
    (fixture.componentInstance as unknown as { done(t: string, topic: unknown): void }).done('ok', TREE[2]);
    fixture.detectChanges();
    expect(names()).toContain('SQL');
  });
});
