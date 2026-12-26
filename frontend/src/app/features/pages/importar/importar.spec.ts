import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ImportWizardStore } from '../../../core/services/imports/import-wizard.store';
import { ImportsService } from '../../../core/services/imports/imports.service';
import { validPreview } from './import-fixtures';
import { ImportarPage } from './importar';

describe('ImportarPage', () => {
  it('mostra erros de validação retornados pela prévia', async () => {
    const previewSpy = vi.fn().mockResolvedValue({
      valid: false,
      errors: ['"formato" deve ser "blue-fox-concursos/v1".'],
      warnings: [],
      exam: null,
      isAnswerKeyUpdate: false,
      answerKeyDiffs: [],
      topics: [],
      questions: [],
      summary: {
        total: 0,
        newCount: 0,
        linkedCount: 0,
        updatedCount: 0,
        unchangedCount: 0,
        needsImageCount: 0,
        lowConfidenceCount: 0,
        newTopicsCount: 0,
      },
    });

    await TestBed.configureTestingModule({
      imports: [ImportarPage],
      providers: [
        provideRouter([]),
        { provide: ImportsService, useValue: { preview: previewSpy, getPrompt: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ImportarPage);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    const textarea = el.querySelector('#json-paste') as HTMLTextAreaElement;
    textarea.value = '{"formato":"errado"}';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const validateBtn = el.querySelector('button.btn-primary') as HTMLButtonElement;
    validateBtn.click();
    await fixture.whenStable();

    expect(previewSpy).toHaveBeenCalledWith([{ formato: 'errado' }]);
    expect(el.textContent).toContain('Erros encontrados (1)');
    expect(el.textContent).toContain('"formato" deve ser "blue-fox-concursos/v1"');
  });

  it('com o arquivo válido, monta a conferência e vai para a etapa 2', async () => {
    const preview = validPreview();
    await TestBed.configureTestingModule({
      imports: [ImportarPage],
      providers: [provideRouter([]), { provide: ImportsService, useValue: { preview: vi.fn().mockResolvedValue(preview), getPrompt: vi.fn() } }],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const wizard = TestBed.inject(ImportWizardStore);

    const fixture = TestBed.createComponent(ImportarPage);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const textarea = el.querySelector('#json-paste') as HTMLTextAreaElement;
    textarea.value = '{"prova":{}}';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (el.querySelector('button.btn-primary') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(['/importar/conferir']);
    expect(wizard.parts()).toEqual([{ prova: {} }]);
    expect(wizard.form()).toMatchObject({ boardChoice: 'new', boardAcronym: 'AOCP', agencySphere: 'STATE', durationMin: 300 });
  });
});
