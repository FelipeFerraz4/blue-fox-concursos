import { Component, computed, input } from '@angular/core';
import { Marked } from 'marked';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c]);

/**
 * Markdown simples das questões (negrito, listas, tabelas, código, imagens). HTML cru vira texto:
 * o renderer de html escapa tudo, e o [innerHTML] ainda passa pelo sanitizador do Angular
 * (tira scripts, handlers e URLs javascript:). Quebra de linha simples vira <br> (como na prova).
 */
const markdown = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    link: ({ href, text }) => `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`,
  },
});

export function renderMarkdown(text: string): string {
  return markdown.parse(text ?? '', { async: false });
}

@Component({
  selector: 'app-markdown',
  template: `<div class="md" [innerHTML]="html()"></div>`,
})
export class MarkdownView {
  readonly text = input<string | null>('');
  protected readonly html = computed(() => renderMarkdown(this.text() ?? ''));
}
