import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PracticeService } from '../../../../core/services/practice/practice.service';
import { SimuladoPlayPage } from './simulado-play';

describe('SimuladoPlayPage', () => {
  it('renderiza questão em andamento e salva resposta ao clicar na alternativa', async () => {
    const answerSpy = vi.fn().mockResolvedValue({
      selectedAnswer: 'B',
      flaggedForReview: false,
      timeSpentSec: 0,
      revealed: true,
      answer: 'B',
      isCorrect: true,
      explanation: 'Correto.',
    });

    const practiceStub = {
      getById: vi.fn().mockResolvedValue({
        id: 'sim-1',
        mode: 'CUSTOM',
        status: 'IN_PROGRESS',
        correctionMode: 'IMMEDIATE',
        trueFalsePenalty: false,
        durationMin: null,
        examLabel: null,
        totalQuestions: 1,
        answeredCount: 0,
        correctCount: 0,
        wrongCount: 0,
        blankCount: 0,
        annulledCount: 0,
        score: null,
        startedAt: '2026-12-13T10:00:00Z',
        finishedAt: null,
        totalTimeSec: 0,
        topicBreakdown: [],
        questions: [
          {
            questionId: 'q1',
            order: 1,
            examNumber: null,
            type: 'MULTIPLE_CHOICE',
            statement: 'Qual porta padrão do HTTPS?',
            baseText: null,
            alternatives: [
              { letter: 'A', text: '80' },
              { letter: 'B', text: '443' },
            ],
            annulled: false,
            selectedAnswer: null,
            flaggedForReview: false,
            timeSpentSec: 0,
            answeredAt: null,
            revealed: false,
            answer: null,
            isCorrect: null,
            explanation: null,
            primaryTopic: { id: 't1', name: 'Redes', rootName: 'TI' },
          },
        ],
      }),
      answerQuestion: answerSpy,
    };

    await TestBed.configureTestingModule({
      imports: [SimuladoPlayPage],
      providers: [provideRouter([]), { provide: PracticeService, useValue: practiceStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(SimuladoPlayPage);
    fixture.componentRef.setInput('id', 'sim-1');
    await fixture.whenStable();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Qual porta padrão do HTTPS?');

    const buttons = Array.from(el.querySelectorAll('button.option-btn')) as HTMLButtonElement[];
    buttons[1].click();
    await fixture.whenStable();

    expect(answerSpy).toHaveBeenCalledWith('sim-1', 'q1', { selectedAnswer: 'B', timeSpentSec: 0 });
    expect(el.textContent).toContain('Acertou!');
  });
});
