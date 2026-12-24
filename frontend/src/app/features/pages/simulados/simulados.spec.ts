import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PracticeService } from '../../../core/services/practice/practice.service';
import { TopicsStore } from '../../../core/services/topics/topics.store';
import { SimuladosPage } from './simulados';

describe('SimuladosPage', () => {
  async function setup() {
    const create = vi.fn().mockResolvedValue({ id: 'sim-1' });
    const practiceStub = {
      getOptions: vi.fn().mockResolvedValue({
        exams: [
          {
            id: 'exam-1',
            label: 'Instituto AOCP · CBMPE 2023 · Prova 01',
            questionType: 'MULTIPLE_CHOICE',
            durationMin: 300,
            answerKeyStatus: 'FINAL',
            questionCount: 70,
            variants: ['Espanhol', 'Inglês'],
          },
        ],
        boards: [],
        agencies: [],
        years: [],
      }),
      list: vi.fn().mockResolvedValue([]),
      countCustom: vi.fn().mockResolvedValue({ count: 0 }),
      create,
    };

    await TestBed.configureTestingModule({
      imports: [SimuladosPage],
      providers: [
        provideRouter([]),
        { provide: PracticeService, useValue: practiceStub },
        { provide: TopicsStore, useValue: { load: vi.fn().mockResolvedValue(undefined), labels: () => new Map() } },
      ],
    }).compileComponents();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(SimuladosPage);
    await fixture.whenStable();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, fixture, create };
  }

  function startButton(el: HTMLElement): HTMLButtonElement {
    const button = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Iniciar'));
    if (!button) throw new Error('botão Iniciar não encontrado');
    return button;
  }

  it('prova com versões pede a língua antes de começar e envia a escolhida', async () => {
    const { el, fixture, create } = await setup();

    const radios = Array.from(el.querySelectorAll<HTMLInputElement>('input[name="exam-variant"]'));
    expect(radios.map((r) => r.value)).toEqual(['Espanhol', 'Inglês']);
    expect(startButton(el).disabled).toBe(true);

    radios[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(startButton(el).disabled).toBe(false);

    startButton(el).click();
    await fixture.whenStable();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ mode: 'EXAM', examId: 'exam-1', examVariant: 'Inglês' }));
  });
});
