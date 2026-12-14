import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth/auth.service';
import { ImportsService } from '../../../core/services/imports/imports.service';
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
        { provide: AuthService, useValue: { hasAnyRole: () => true } },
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
});
