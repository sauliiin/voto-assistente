import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Pedido } from '../dominio/cabecalho';
import { AutoDoSifResumo } from '../dominio/sif';
import { environment } from '../../environments/environment';

export interface AutoLido {
  reconhecido: boolean;
  formato: 'legado' | 'novo' | 'desconhecido';
  numero_auto: string;
  infracao: string;
  dispositivo_legal_transgredido: string;
  lei: string;
  local_constatacao: string;
  data_lavratura: string | null;
  prazo_defesa_dias: number | null;
  /** Prazo para cumprimento das exigências; só no auto de notificação (AN). */
  prazo_cumprimento_dias?: number | null;
}

/** Um auto buscado no SIF: os campos do PDF, a ciência e as considerações da vistoria. */
export interface AutoDoSif extends AutoDoSifResumo {
  auto: AutoLido | null;
  trechos_sugeridos: TrechoOcultar[];
}

export interface RespostaSif {
  autos: AutoDoSif[];
}

export type MotivoOcultar = 'denunciante' | 'fiscal' | 'servidor';

export interface TrechoOcultar {
  trecho: string;
  motivo: MotivoOcultar;
}

export interface RespostaAnonimizar {
  texto: string;
  ocultar: TrechoOcultar[];
}

export type TipoArgumento = 'merito' | 'formal' | 'prazo' | 'pessoal' | 'pedido';

export interface RespostaResumo {
  argumentos: { texto: string; tipo: TipoArgumento }[];
  observacao: string | null;
}

export type GrupoResultado = 'deferido' | 'indeferido' | 'nao_conhecido';

/** Um voto citado como fonte: o trecho da análise de mérito e o desfecho do pedido. */
export interface PrecedenteCitado {
  id: string;
  file_id: string;
  protocolo: string;
  data: string | null;
  desfecho: 'cancelado' | 'mantido' | 'prorrogado' | 'prazo negado';
  trecho: string;
  consideracoes: string;
  drive_view_url: string | null;
}

export type Decisao = 'acolher' | 'rejeitar';

/** Um argumento da defesa: a contagem dos precedentes, a decisão sugerida e o parágrafo. */
export type Alvo = 'cancelamento' | 'prazo';

/** Um argumento da defesa comparado com os já julgados; só os com precedente igual vão à IA. */
export interface ArgumentoAnalisado {
  n: number;
  argumento: string;
  alvo: Alvo;
  tipos: string[];
  igual: boolean;
  enviado: boolean;
  precedentes: number;
  acolhidos: number;
  enfrentado: boolean;
}

/** A decisão sugerida para um pedido, pela maioria dos votos com considerações parecidas. */
export interface DecisaoDoPedido {
  alvo: Alvo;
  votos: number;
  acolhidos: number;
  semelhantes: number;
  semelhantes_acolhidos: number;
  tendencia: Decisao;
  decisao: Decisao;
  diverge: boolean;
}

export interface RespostaFundamentos {
  texto: string;
  decisoes: DecisaoDoPedido[];
  motivo_divergencia: string | null;
  argumentos: ArgumentoAnalisado[];
  fontes: PrecedenteCitado[];
  vade_mecum: string[];
  sugestao: { cancelar: boolean; prorrogar: boolean; dias: number | null };
  aviso: string | null;
}

export interface PedidoFundamentos {
  infracao: string;
  pedido: Pedido;
  argumentos: string[];
  consideracoes: string;
}

export interface ArgumentoComum {
  tipo: string;
  rotulo: string;
  votos: number;
  acolhidos: number;
  exemplo: PrecedenteCitado | null;
}

/** Para um alvo do pedido (cancelamento ou prazo): quantos acolheram e os argumentos mais comuns. */
export interface Painel {
  alvo: 'cancelamento' | 'prazo';
  votos: number;
  acolhidos: number;
  dias_mais_comuns: number | null;
  argumentos: ArgumentoComum[];
}

export interface CasoPrecedente {
  file_id: string;
  protocolo: string;
  data: string | null;
  resultado: string | null;
  grupo: GrupoResultado;
  drive_view_url: string | null;
}

/** Votos de 1ª instância com o mesmo pedido e a mesma infração. */
export interface Precedentes {
  contagem: Record<GrupoResultado, number>;
  filtro: GrupoResultado | null;
  /** Votos no filtro escolhido (todos, se nenhum). */
  total: number;
  casos: CasoPrecedente[];
  paineis: Painel[];
}

/** Erro da API com a mensagem do corpo padronizado ({"erro": {"mensagem": ...}}). */
export class ErroDaApi extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

@Injectable({ providedIn: 'root' })
export class ApiRelator {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.api}/api`;

  /** Busca no SIF com o login do servidor; a senha vai só nesta requisição, por HTTPS. */
  buscarNoSif(usuario: string, senha: string, autos: string[]): Promise<RespostaSif> {
    return this.pedir(
      this.http.post<RespostaSif>(`${this.base}/relator/sif/autos`, { usuario, senha, autos }),
    );
  }

  lerAuto(pdf: File): Promise<AutoLido> {
    return this.enviarPdf<AutoLido>('relator/auto', pdf);
  }

  anonimizar(texto: string): Promise<RespostaAnonimizar> {
    return this.pedir(
      this.http.post<RespostaAnonimizar>(`${this.base}/relator/anonimizar`, { texto }),
    );
  }

  resumir(defesa: string, consideracoes: string): Promise<RespostaResumo> {
    return this.pedir(
      this.http.post<RespostaResumo>(`${this.base}/relator/resumo`, { defesa, consideracoes }),
    );
  }

  /** Decisão e parágrafo de cada argumento, a partir dos precedentes (a IA redige). */
  fundamentos(pedido: PedidoFundamentos): Promise<RespostaFundamentos> {
    return this.pedir(
      this.http.post<RespostaFundamentos>(`${this.base}/relator/fundamentos`, pedido),
    );
  }

  /** Uma página dos precedentes com o mesmo pedido e a mesma infração, filtrada pelo resultado. */
  precedentes(
    infracao: string,
    pedido: Pedido,
    filtro: GrupoResultado | null = null,
    inicio = 0,
  ): Promise<Precedentes> {
    const params: Record<string, string | number> = { infracao, pedido, inicio };
    if (filtro) params['resultado'] = filtro;
    return this.pedir(
      this.http.get<Precedentes>(`${this.base}/relator/precedentes`, {
        params: new HttpParams({ fromObject: params }),
      }),
    );
  }

  private enviarPdf<T>(rota: string, pdf: File): Promise<T> {
    return this.pedir(
      this.http.post<T>(`${this.base}/${rota}`, pdf, {
        headers: { 'Content-Type': 'application/pdf' },
      }),
    );
  }

  private async pedir<T>(pedido: import('rxjs').Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(pedido);
    } catch (erro) {
      throw paraErroDaApi(erro);
    }
  }
}

export function paraErroDaApi(erro: unknown): ErroDaApi {
  if (erro instanceof HttpErrorResponse) {
    const corpo: unknown = erro.error;
    const mensagem =
      typeof corpo === 'object' && corpo !== null && 'erro' in corpo
        ? String((corpo as { erro: { mensagem?: string } }).erro.mensagem ?? '')
        : '';
    if (erro.status === 0) {
      return new ErroDaApi('Sem conexão com a API. Confira a internet e tente de novo.', 0);
    }
    if (erro.status === 429) {
      return new ErroDaApi(
        'Muitas requisições seguidas. Aguarde alguns segundos e tente de novo.',
        429,
      );
    }
    return new ErroDaApi(mensagem || `A API respondeu ${erro.status}.`, erro.status);
  }
  return new ErroDaApi(erro instanceof Error ? erro.message : 'Erro inesperado.', -1);
}
