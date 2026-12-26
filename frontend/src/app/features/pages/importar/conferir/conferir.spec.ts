import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { CatalogStore } from '../../../../core/services/catalog/catalog.store';
import { ImportWizardStore } from '../../../../core/services/imports/import-wizard.store';
import { ImportsService } from '../../../../core/services/imports/imports.service';
import { validPreview } from '../import-fixtures';
import { ImportarConferirPage } from './conferir';

describe('ImportarConferirPage', () => {
  async function setup(previewResult = validPreview()) {
    const previewSpy = vi.fn().mockResolvedValue(previewResult);
    const boards = [{ id: 'b1', name: 'Fundação Cesgranrio', acronym: 'Cesgranrio', archivedAt: null }];
    await TestBed.configureTestingModule({
      imports: [ImportarConferirPage],
      providers: [
        provideRouter([]),
        { provide: ImportsService, useValue: { preview: previewSpy } },
        {
          provide: CatalogStore,
          useValue: {
            loaded: () => true,
            boards: () => boards,
            activeBoards: () => boards,
            agencies: () => [],
            activeAgencies: () => [],
          },
        },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const wizard = TestBed.inject(ImportWizardStore);
    wizard.startConference([{ prova: {} }], validPreview());
    const fixture = TestBed.createComponent(ImportarConferirPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, previewSpy, navigate, wizard };
  }

  it('volta para a etapa 1 sem arquivo carregado', async () => {
    await TestBed.configureTestingModule({
      imports: [ImportarConferirPage],
      providers: [provideRouter([]), { provide: ImportsService, useValue: {} }],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.createComponent(ImportarConferirPage).detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/importar']);
  });

  it('mostra os dados deduzidos com as etiquetas de origem', async () => {
    const { el } = await setup();
    expect((el.querySelector('#cf-board') as HTMLSelectElement).value).toBe('new');
    expect((el.querySelector('#cf-board-acr') as HTMLInputElement).value).toBe('AOCP');
    expect((el.querySelector('#cf-code') as HTMLInputElement).value).toBe('01');
    expect(el.textContent).toContain('Nova: será cadastrada');
    expect(el.textContent).toContain('Sem data: preencha se souber');
    expect(el.textContent).toContain('Confira no PDF do gabarito');
    expect(el.textContent).toContain('Inglês, Espanhol');
  });

  it('envia as correções e segue para a revisão', async () => {
    const { fixture, el, previewSpy, navigate, wizard } = await setup();
    const date = el.querySelector('#cf-date') as HTMLInputElement;
    date.value = '2023-10-15';
    date.dispatchEvent(new Event('input'));
    (el.querySelector('input[name="akey"][value="PRELIMINARY"]') as HTMLInputElement).click();
    await fixture.whenStable();

    (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(previewSpy).toHaveBeenCalledWith(
      [{ prova: {} }],
      expect.objectContaining({
        boardId: null,
        boardName: 'Instituto AOCP',
        boardAcronym: 'AOCP',
        agencySphere: 'STATE',
        date: '2023-10-15',
        answerKeyStatus: 'PRELIMINARY',
        durationMin: 300,
      }),
    );
    expect(wizard.finalPreview()).not.toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/importar/revisar']);
  });

  it('escolher uma banca existente manda o id e não pede nome e sigla', async () => {
    const { fixture, el, previewSpy } = await setup();
    const select = el.querySelector('#cf-board') as HTMLSelectElement;
    select.value = 'b1';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(el.querySelector('#cf-board-acr')).toBeNull();

    (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    const sent = previewSpy.mock.calls[0][1] as Record<string, unknown>;
    expect(sent['boardId']).toBe('b1');
    expect(sent).not.toHaveProperty('boardName');
  });

  it('bloqueia campo obrigatório vazio e mostra os erros do servidor', async () => {
    const invalid = { ...validPreview(), valid: false, errors: ['prova: "data" deve estar no formato YYYY-MM-DD ou null.'] };
    const { fixture, el, previewSpy } = await setup(invalid);
    const code = el.querySelector('#cf-code') as HTMLInputElement;
    code.value = '';
    code.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(previewSpy).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Informe o número da prova.');

    code.value = '01';
    code.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.textContent).toContain('"data" deve estar no formato');
  });
});
