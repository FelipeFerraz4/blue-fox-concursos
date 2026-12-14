import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('formata negrito, código e tabela', () => {
    const html = renderMarkdown('Qual o **termo em destaque**?\n\n`SELECT 1`\n\n| a | b |\n|---|---|\n| 1 | 2 |');
    expect(html).toContain('<strong>termo em destaque</strong>');
    expect(html).toContain('<code>SELECT 1</code>');
    expect(html).toContain('<table>');
  });

  it('HTML cru vira texto (sem tag nem script)', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });

  it('quebra de linha simples vira <br> (I - … II - …)', () => {
    expect(renderMarkdown('I - um\nII - dois')).toContain('<br>');
  });
});
