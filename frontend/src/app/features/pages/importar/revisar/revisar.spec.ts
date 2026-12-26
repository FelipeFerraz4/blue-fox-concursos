import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ImportWizardStore } from '../../../../core/services/imports/import-wizard.store';
import { ImportsService } from '../../../../core/services/imports/imports.service';
import { validPreview } from '../import-fixtures';
import { ImportarRevisarPage } from './revisar';

describe('ImportarRevisarPage', () => {
  it('mostra o resumo sem campos editáveis e confirma com as correções', async () => {
    const createSpy = vi.fn().mockResolvedValue({ id: 'lote-1' });
    await TestBed.configureTestingModule({
      imports: [ImportarRevisarPage],
      providers: [
        provideRouter([]),
        { provide: ImportsService, useValue: { createImport: createSpy } },
        { provide: AuthService, useValue: { hasAnyRole: () => true } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const wizard = TestBed.inject(ImportWizardStore);
    wizard.startConference([{ prova: {} }], validPreview());
    wizard.patch('code', '02');
    wizard.finalPreview.set(validPreview({ code: '02' }));

    const fixture = TestBed.createComponent(ImportarRevisarPage);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('input, select, textarea')).toBeNull();
    expect(el.textContent).toContain('Nº 02');
    expect(el.textContent).toContain('Estadual');
    expect(el.textContent).toContain('Inglês, Espanhol');
    expect(el.querySelector('a[href="/importar/conferir"]')?.textContent).toContain('Voltar e editar');

    (el.querySelector('button.btn-primary') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(createSpy).toHaveBeenCalledWith([{ prova: {} }], expect.objectContaining({ code: '02', boardAcronym: 'AOCP' }));
    expect(navigate).toHaveBeenCalledWith(['/admin/lotes'], { queryParams: { lote: 'lote-1' } });
    expect(wizard.parts()).toBeNull();
  });

  it('sem conferência feita, volta para a etapa certa', async () => {
    await TestBed.configureTestingModule({
      imports: [ImportarRevisarPage],
      providers: [provideRouter([]), { provide: ImportsService, useValue: {} }, { provide: AuthService, useValue: {} }],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(ImportWizardStore).startConference([{}], validPreview());
    TestBed.createComponent(ImportarRevisarPage).detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/importar/conferir']);
  });
});
