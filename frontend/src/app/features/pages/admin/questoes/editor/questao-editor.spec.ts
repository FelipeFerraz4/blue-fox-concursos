import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../../../../core/services/auth/auth.service';
import { KeycloakRole } from '../../../../../core/services/auth/roles.constants';
import { CatalogStore } from '../../../../../core/services/catalog/catalog.store';
import { QuestionsService } from '../../../../../core/services/questions/questions.service';
import { TopicsStore } from '../../../../../core/services/topics/topics.store';
import { Question } from '../../../../../shared/model/types/question.model';
import { TREE } from '../../../../../shared/model/types/topic.fixtures';
import { QuestaoEditorPage } from './questao-editor';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

const saved: Question = {
  id: 'q1', type: 'MULTIPLE_CHOICE', status: 'APPROVED', statement: 'Qual?', baseText: null,
  alternatives: [{ letter: 'A', text: 'x' }, { letter: 'B', text: 'y' }], answer: 'B', annulled: false, explanation: null,
  topics: [{ topicId: 'sql', isPrimary: true, label: 'TI › BD › SQL', archived: false }], exams: [], createdAt: '', updatedAt: '',
};

async function render(id?: string) {
  const api = {
    filters: { set: vi.fn() },
    flash: { set: vi.fn() },
    takeFlash: vi.fn().mockReturnValue(null),
    get: vi.fn().mockResolvedValue(saved),
    save: vi.fn().mockResolvedValue(saved),
    setStatus: vi.fn(),
    remove: vi.fn(),
  };
  await TestBed.configureTestingModule({
    imports: [QuestaoEditorPage],
    providers: [
      provideRouter([]),
      { provide: QuestionsService, useValue: api },
      { provide: AuthService, useValue: { hasAnyRole: (r: readonly string[]) => r.includes(KeycloakRole.QUIZ_ADMIN) } },
    ],
  }).compileComponents();
  const topics = TestBed.inject(TopicsStore);
  topics.topics.set(TREE);
  Object.assign(topics, { load: vi.fn().mockResolvedValue(undefined) });
  Object.assign(TestBed.inject(CatalogStore), { load: vi.fn().mockResolvedValue(undefined) });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

  const fixture = TestBed.createComponent(QuestaoEditorPage);
  if (id) fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  // init() é assíncrono (carrega temas, provas e a questão)
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const typeIn = async (selector: string, value: string) => {
    const field = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  };
  const pickTopic = async (text: string) => {
    await typeIn('#topic-add', text);
    const input = el.querySelector<HTMLInputElement>('#topic-add')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle();
  };
  const submit = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  return { fixture, el, api, navigate, settle, typeIn, pickTopic, submit };
}

describe('QuestaoEditorPage', () => {
  it('não envia sem enunciado, alternativas, gabarito e tema, e diz o que falta', async () => {
    const { el, api, submit } = await render();
    await submit();
    expect(api.save).not.toHaveBeenCalled();
    const text = el.querySelector('.footer .alert-danger')?.textContent ?? '';
    expect(text).toContain('Escreva o enunciado.');
    expect(text).toContain('Preencha a alternativa A.');
    expect(text).toContain('Marque o gabarito');
    expect(text).toContain('Escolha pelo menos um tema.');
  });

  it('cria múltipla escolha com 3 alternativas e dois temas (o primeiro é o principal)', async () => {
    const { el, api, navigate, typeIn, pickTopic, submit, settle } = await render();
    await typeIn('#statement', 'Qual comando remove linhas?');
    const alts = el.querySelectorAll<HTMLTextAreaElement>('.alternative textarea');
    for (const [i, text] of ['DROP', 'DELETE', 'TRUNCATE'].entries()) {
      alts[i].value = text;
      alts[i].dispatchEvent(new Event('input'));
    }
    // ficar com 3: tira a E e a D
    for (const label of ['Tirar a E', 'Tirar a D']) {
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes(label))!.click();
      await settle();
    }
    el.querySelectorAll<HTMLInputElement>('.answer-pick input')[1].click();
    await pickTopic('sql');
    await pickTopic('tecnologia');
    await submit();

    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'MULTIPLE_CHOICE',
        statement: 'Qual comando remove linhas?',
        alternatives: [{ letter: 'A', text: 'DROP' }, { letter: 'B', text: 'DELETE' }, { letter: 'C', text: 'TRUNCATE' }],
        answer: 'B',
        baseText: null,
        topics: [{ topicId: 'sql', isPrimary: true }, { topicId: 'ti', isPrimary: false }],
        exams: [],
      }),
      undefined,
    );
    expect(navigate).toHaveBeenCalledWith(['/admin/questoes', 'q1'], { replaceUrl: true });
  });

  it('certo/errado não envia alternativas; gabarito C', async () => {
    const { el, api, typeIn, pickTopic, submit, settle } = await render();
    Array.from(el.querySelectorAll<HTMLInputElement>('input[name=qtype]'))[1].click();
    await settle();
    expect(el.querySelector('.alternatives')).toBeNull();
    await typeIn('#statement', 'O SQL é uma linguagem declarativa.');
    Array.from(el.querySelectorAll<HTMLInputElement>('input[type=radio]')).find((r) => r.value === 'C')!.click();
    await pickTopic('sql');
    await submit();
    expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ type: 'TRUE_FALSE', alternatives: [], answer: 'C' }), undefined);
  });

  it('editar carrega a questão e mostra o link da duplicata', async () => {
    const { el, api, submit } = await render('q1');
    expect(api.get).toHaveBeenCalledWith('q1');
    expect(el.querySelector<HTMLTextAreaElement>('#statement')!.value).toBe('Qual?');
    api.save.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'DUPLICATE_QUESTION', existingId: 'q-old' } }));
    await submit();
    const link = el.querySelector<HTMLAnchorElement>('.footer a[href="/admin/questoes/q-old"]');
    expect(link?.textContent).toContain('Abrir a questão que já existe');
  });
});
