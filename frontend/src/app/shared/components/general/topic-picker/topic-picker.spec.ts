import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TREE } from '../../../model/types/topic.fixtures';
import { TopicsStore } from '../../../../core/services/topics/topics.store';
import { Topic } from '../../../model/types/topic.model';
import { TopicPicker } from './topic-picker';

async function render(exclude: string[] = []) {
  await TestBed.configureTestingModule({
    imports: [TopicPicker],
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();
  TestBed.inject(TopicsStore).topics.set(TREE);
  const fixture = TestBed.createComponent(TopicPicker);
  fixture.componentRef.setInput('exclude', new Set(exclude));
  const picked: Topic[] = [];
  fixture.componentInstance.picked.subscribe((t) => picked.push(t));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const input = el.querySelector('input')!;
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const options = () => Array.from(el.querySelectorAll('[role=option]')).map((o) => o.textContent?.replace(/\s+/g, ' ').replace(/ ?› ?/g, ' › ').trim());
  return { fixture, input, type, options, picked };
}

describe('TopicPicker', () => {
  it('busca sem acento em qualquer parte do caminho e mostra o caminho', async () => {
    const { type, options } = await render();
    type('informacao sql');
    expect(options()).toEqual(['Tecnologia da Informação › Banco de Dados › SQL']);
  });

  it('não oferece arquivados (nem o que está debaixo deles) nem os excluídos', async () => {
    const { type, options } = await render(['sql']);
    type('a');
    const list = options().join('|');
    expect(list).not.toContain('antigo');
    expect(list).not.toContain('SQL');
    expect(list).toContain('Banco de Dados');
  });

  it('setas + Enter escolhem e limpam a busca', async () => {
    const { type, input, picked, fixture } = await render();
    type('dados');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(picked.map((t) => t.id)).toHaveLength(1);
    expect(input.value).toBe('');
  });
});
