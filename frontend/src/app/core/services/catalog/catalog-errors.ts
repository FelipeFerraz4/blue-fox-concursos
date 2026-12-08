import { HttpErrorResponse } from '@angular/common/http';
import { Dependents } from '../../../shared/model/types/catalog.model';

export interface CatalogError {
  code: 'DUPLICATE' | 'HAS_DEPENDENTS' | 'PARENT_ARCHIVED' | 'OTHER';
  text: string;
  dependents?: Dependents;
}

/** Erros da API de cadastros (mensagens em inglês) em texto para a tela, pelo code do corpo. */
export function catalogError(err: unknown): CatalogError {
  if (!(err instanceof HttpErrorResponse)) return { code: 'OTHER', text: 'Algo deu errado. Tente de novo.' };
  const body = (err.error ?? {}) as { code?: string; message?: unknown; dependents?: Dependents };
  if (body.code === 'DUPLICATE') return { code: 'DUPLICATE', text: 'Já existe um cadastro igual. Confira a lista.' };
  if (body.code === 'HAS_DEPENDENTS') {
    return { code: 'HAS_DEPENDENTS', text: 'Este item está em uso e não pode ser excluído.', dependents: body.dependents ?? {} };
  }
  if (body.code === 'PARENT_ARCHIVED') {
    return { code: 'PARENT_ARCHIVED', text: 'Um item escolhido está arquivado. Restaure-o ou escolha outro.' };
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
