import { HttpErrorResponse } from '@angular/common/http';
import { Dependents } from '../../../shared/model/types/catalog.model';

export interface CatalogError {
  code: 'DUPLICATE' | 'DUPLICATE_QUESTION' | 'HAS_DEPENDENTS' | 'PARENT_ARCHIVED' | 'INVALID' | 'OTHER';
  text: string;
  dependents?: Dependents;
  /** DUPLICATE_QUESTION: id da questão igual que já existe. */
  existingId?: string;
}

/** Erros da API (cadastros, temas, questões; mensagens em inglês) em texto para a tela, pelo code do corpo. */
export function catalogError(err: unknown): CatalogError {
  if (!(err instanceof HttpErrorResponse)) return { code: 'OTHER', text: 'Algo deu errado. Tente de novo.' };
  const body = (err.error ?? {}) as { code?: string; message?: unknown; dependents?: Dependents; existingId?: string };
  if (body.code === 'DUPLICATE') {
    const number = typeof body.message === 'string' ? /^Question number (\d+) in (.+) already exists/.exec(body.message) : null;
    return number
      ? { code: 'DUPLICATE', text: `A prova ${number[2]} já tem uma questão de número ${number[1]}.` }
      : { code: 'DUPLICATE', text: 'Já existe um cadastro igual. Confira a lista.' };
  }
  if (body.code === 'DUPLICATE_QUESTION') {
    return { code: 'DUPLICATE_QUESTION', text: 'Esta questão já está no banco.', existingId: body.existingId };
  }
  if (body.code === 'INVALID_MOVE') return { code: 'INVALID', text: 'Um tema não pode ir para dentro do próprio ramo.' };
  if (body.code === 'INVALID_MERGE') return { code: 'INVALID', text: 'Um tema não pode ser mesclado nele mesmo nem num tema abaixo dele.' };
  if (body.code === 'HAS_DEPENDENTS') {
    return { code: 'HAS_DEPENDENTS', text: 'Este item está em uso e não pode ser excluído.', dependents: body.dependents ?? {} };
  }
  if (body.code === 'PARENT_ARCHIVED') {
    return { code: 'PARENT_ARCHIVED', text: 'Um item escolhido está arquivado. Restaure ou escolha outro.' };
  }
  const message = Array.isArray(body.message) ? body.message.join('; ') : typeof body.message === 'string' ? body.message : '';
  switch (err.status) {
    case 0:
      return { code: 'OTHER', text: 'Sem conexão com a API. Confira a internet e tente de novo.' };
    case 400:
      return { code: 'OTHER', text: message ? `Dados recusados: ${message}` : 'Dados recusados. Confira o formulário.' };
    case 403:
      return { code: 'OTHER', text: 'Você não tem permissão para esta ação.' };
    case 404:
      return { code: 'OTHER', text: 'Item não encontrado (pode ter sido excluído). Recarregue a página.' };
    default:
      return { code: 'OTHER', text: 'Algo deu errado. Tente de novo.' };
  }
}
