import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../core/services/auth/roles.constants';
import { CatalogService } from '../../../../core/services/catalog/catalog.service';
import { Agency, Board, Contest, Exam } from '../../../../shared/model/types/catalog.model';
import { AdminCadastrosPage } from './cadastros';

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

const cebraspe: Board = { id: 'b1', name: 'Cebraspe', acronym: 'Cebraspe', website: null, defaultQuestionType: 'TRUE_FALSE', archivedAt: null, contestCount: 0 };
const cesgranrio: Board = { id: 'b2', name: 'Fundação Cesgranrio', acronym: 'Cesgranrio', website: null, defaultQuestionType: 'MULTIPLE_CHOICE', archivedAt: null, contestCount: 1 };
const oldBoard: Board = { id: 'b3', name: 'Antiga', acronym: 'Antiga', website: null, defaultQuestionType: 'MULTIPLE_CHOICE', archivedAt: '2026-01-01T00:00:00Z', contestCount: 0 };
const transpetro: Agency = { id: 'a1', name: 'Petrobras Transporte S.A.', acronym: 'Transpetro', sphere: 'STATE_COMPANY', archivedAt: null, contestCount: 1 };
const tribunal: Agency = { id: 'a2', name: 'Tribunal Regional', acronym: null, sphere: 'FEDERAL', archivedAt: null, contestCount: 1 };
const contest: Contest = {
  id: 'c1',
  agencyId: 'a1',
  boardId: 'b2',
  agency: { id: 'a1', label: 'Transpetro' },
  board: { id: 'b2', label: 'Cesgranrio' },
  year: 2025,
  name: 'Processo Seletivo Público',
  noticeUrl: null,
  archivedAt: null,
  positions: [{ id: 'p1', contestId: 'c1', name: 'Analista de Sistemas', specialty: null, level: 'HIGHER', area: null, archivedAt: null, examCount: 1 }],
  examCount: 1,
};
const cebraspeContest: Contest = {
  ...contest,
  id: 'c2',
  agencyId: 'a2',
  boardId: 'b1',
  agency: { id: 'a2', label: 'Tribunal Regional' },
  board: { id: 'b1', label: 'Cebraspe' },
  name: 'Concurso TRT',
  positions: [{ id: 'p2', contestId: 'c2', name: 'Técnico', specialty: 'TI', level: 'HIGH_SCHOOL', area: null, archivedAt: null, examCount: 0 }],
  examCount: 0,
};
const exam: Exam = {
  id: 'e1',
  positionId: 'p1',
  contestId: 'c1',
  code: null,
  date: '2025-03-15',
  questionType: 'MULTIPLE_CHOICE',
  durationMin: 240,
  totalQuestions: 70,
  answerKeyStatus: 'FINAL',
  notes: null,
  archivedAt: null,
  positionLabel: 'Analista de Sistemas',
  contestLabel: 'Processo Seletivo Público (2025)',
  boardLabel: 'Cesgranrio',
  agencyLabel: 'Transpetro',
  questionCount: 0,
};

async function render(opts: { admin?: boolean } = {}) {
  const api = {
    boards: vi.fn().mockResolvedValue([cebraspe, cesgranrio, oldBoard]),
    agencies: vi.fn().mockResolvedValue([transpetro, tribunal]),
    contests: vi.fn().mockResolvedValue([contest, cebraspeContest]),
    exams: vi.fn().mockResolvedValue([exam]),
    saveBoard: vi.fn(),
    saveAgency: vi.fn(),
    saveContest: vi.fn(),
    savePosition: vi.fn(),
    saveExam: vi.fn().mockResolvedValue(exam),
    setArchived: vi.fn().mockResolvedValue({}),
    remove: vi.fn().mockResolvedValue(undefined),
  };
  const roles: string[] = opts.admin === false ? [KeycloakRole.QUIZ_EDITOR] : [KeycloakRole.QUIZ_ADMIN];
  const auth = { hasAnyRole: (wanted: readonly string[]) => wanted.some((r) => roles.includes(r)) };
  await TestBed.configureTestingModule({
    imports: [AdminCadastrosPage],
    providers: [provideRouter([]), { provide: CatalogService, useValue: api }, { provide: AuthService, useValue: auth }],
  }).compileComponents();
  const fixture = TestBed.createComponent(AdminCadastrosPage);
  await fixture.whenStable();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const buttons = (scope: ParentNode = el) => Array.from(scope.querySelectorAll('button'));
  const click = async (label: string, scope: ParentNode = el) => {
    const btn = buttons(scope).find((b) => b.textContent?.trim().startsWith(label));
    if (!btn) throw new Error(`botão "${label}" não encontrado`);
    btn.click();
    await settle();
  };
  const openDialog = () => el.querySelector<HTMLDialogElement>('dialog[open]');
  return { fixture, el, api, click, settle, buttons, openDialog };
}

describe('AdminCadastrosPage', () => {
  it('lista as bancas ativas e mostra as arquivadas só quando pedido', async () => {
    const { el, settle } = await render();
    const titles = () => Array.from(el.querySelectorAll('.item-title')).map((t) => t.textContent?.trim());
    expect(titles()).toEqual(['Cebraspe', 'Cesgranrio']);
    // O mesmo formulário existe na página e dentro de outros ("criar na hora"): ids não podem repetir
    const ids = Array.from(el.querySelectorAll('[id]')).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);

    el.querySelector<HTMLInputElement>('.toggle input')!.click();
    await settle();
    expect(titles()).toContain('Antiga');
  });

  it('busca sem acento e troca de aba', async () => {
    const { el, click, settle } = await render();
    await click('Órgãos');
    const search = el.querySelector<HTMLInputElement>('#catalog-search')!;
    search.value = 'petrobras';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(Array.from(el.querySelectorAll('.item-title')).map((t) => t.textContent?.trim())).toEqual(['Transpetro']);
  });

  it('editor não vê arquivar nem excluir', async () => {
    const { el, buttons } = await render({ admin: false });
    const labels = buttons(el.querySelector('.list')!).map((b) => b.textContent?.trim() ?? '');
    expect(labels.some((l) => l.startsWith('Editar'))).toBe(true);
    expect(labels.some((l) => l.startsWith('Arquivar') || l.startsWith('Excluir'))).toBe(false);
  });

  it('excluir banca em uso explica o motivo e oferece arquivar', async () => {
    const { el, api, click, openDialog } = await render();
    api.remove.mockRejectedValueOnce(
      new HttpErrorResponse({ status: 409, error: { code: 'HAS_DEPENDENTS', dependents: { contests: 1 } } }),
    );
    const card = Array.from(el.querySelectorAll('.item')).find((c) => c.textContent?.includes('Cesgranrio'))!;
    await click('Excluir', card);
    await click('Excluir', openDialog()!);
    expect(api.remove).toHaveBeenCalledWith('board', 'b2');

    expect(openDialog()?.textContent).toContain('em uso por 1 concurso');
    await click('Arquivar em vez disso', openDialog()!);
    expect(api.setArchived).toHaveBeenCalledWith('board', 'b2', true);
    expect(el.querySelector('.alert-success')?.textContent).toContain('Banca arquivada.');
  });

  it('nova prova: o concurso escolhido define o tipo da banca e o cargo único', async () => {
    const { fixture, el, api, click, openDialog, settle } = await render();
    await click('Provas');
    await click('Nova prova');
    const dialog = openDialog()!;
    expect(dialog.querySelector('h2')?.textContent).toContain('Nova prova');

    const contestSelect = dialog.querySelector<HTMLSelectElement>('[formcontrolname=contestId]')!;
    contestSelect.value = 'c2';
    contestSelect.dispatchEvent(new Event('change'));
    await settle();
    expect(dialog.querySelector<HTMLSelectElement>('[formcontrolname=positionId]')!.value).toBe('p2');
    const checkedType = Array.from(dialog.querySelectorAll<HTMLInputElement>('input[formControlName="questionType"]')).find((r) => r.checked);
    expect(checkedType?.parentElement?.textContent?.trim()).toBe('Certo ou errado');

    const date = dialog.querySelector<HTMLInputElement>('[formcontrolname=date]')!;
    date.value = '2025-03-15';
    date.dispatchEvent(new Event('input'));
    await click('Salvar', dialog);
    expect(api.saveExam).toHaveBeenCalledWith(
      expect.objectContaining({ positionId: 'p2', date: '2025-03-15', questionType: 'TRUE_FALSE', code: null, totalQuestions: null }),
      undefined,
    );
    fixture.detectChanges();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Prova criada.');
  });

  it('formulário de banca não envia sem os campos obrigatórios', async () => {
    const { api, click, openDialog } = await render();
    await click('Nova banca');
    await click('Salvar', openDialog()!);
    expect(api.saveBoard).not.toHaveBeenCalled();
    expect(openDialog()?.textContent).toContain('Informe a sigla');
  });
});
