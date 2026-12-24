import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TREE } from '../../../shared/model/types/topic.fixtures';
import { TopicsStore } from './topics.store';

describe('TopicsStore', () => {
  it('monta rótulos, filhos e o que pode ser escolhido', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const store = TestBed.inject(TopicsStore);
    store.topics.set(TREE);
    expect(store.label('sql')).toBe('Tecnologia da Informação › Banco de Dados › SQL');
    // mesma ordem (order 0): pelo nome
    expect(store.children().get('ti')?.map((t) => t.id)).toEqual(['old', 'bd']);
    // arquivado e tudo abaixo dele ficam fora do seletor
    expect(store.selectable().map((t) => t.id)).toEqual(['ti', 'bd', 'sql']);
    expect([...store.branchIds('bd')].sort()).toEqual(['bd', 'sql']);
  });

  it('mover chama a API e recarrega a lista', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const store = TestBed.inject(TopicsStore);
    const http = TestBed.inject(HttpTestingController);
    const done = store.move('sql', 'ti');
    const req = http.expectOne((r) => r.url.endsWith('/topics/sql/move'));
    expect(req.request.body).toEqual({ parentId: 'ti' });
    req.flush(TREE[2]);
    await Promise.resolve();
    http.expectOne((r) => r.url.endsWith('/topics') && r.method === 'GET').flush(TREE);
    await done;
    expect(store.topics().length).toBe(5);
  });
});
