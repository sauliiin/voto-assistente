import { ErroDaApi } from './api-relator.service';

/** Mensagem para a tela, a partir de um erro da API ou de leitura local. */
export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof ErroDaApi) {
    return erro.message;
  }
  return erro instanceof Error && erro.message
    ? erro.message
    : 'Não foi possível concluir. Tente de novo.';
}

export function valorDe(evento: Event): string {
  return (evento.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
}

/** Os arquivos escolhidos; o campo é limpo para que o mesmo arquivo possa ser escolhido de novo. */
export function arquivosDe(evento: Event): File[] {
  const campo = evento.target as HTMLInputElement;
  const arquivos = Array.from(campo.files ?? []);
  campo.value = '';
  return arquivos;
}
