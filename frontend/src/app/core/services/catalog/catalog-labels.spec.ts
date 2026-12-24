import { dependentsText, formatDateOnly, normalizeSearch, positionLabel } from './catalog-labels';

describe('catalog-labels', () => {
  it('descreve os dependentes no singular e no plural', () => {
    expect(dependentsText({ contests: 1 })).toBe('1 concurso');
    expect(dependentsText({ contests: 2, exams: 1 })).toBe('2 concursos e 1 prova');
    expect(dependentsText({ positions: 3, exams: 0, questions: 5 })).toBe('3 cargos e 5 questões');
  });

  it('formata a data sem passar pelo fuso', () => {
    expect(formatDateOnly('2025-03-15')).toBe('15/03/2025');
  });

  it('busca sem acento e sem maiúsculas; cargo com ênfase', () => {
    expect(normalizeSearch('  Órgão ')).toBe('orgao');
    expect(positionLabel({ name: 'Analista', specialty: null })).toBe('Analista');
    expect(positionLabel({ name: 'Analista', specialty: 'Infra' })).toBe('Analista · Infra');
  });
});
