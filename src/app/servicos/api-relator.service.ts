import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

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
}

export type MotivoOcultar = 'denunciante' | 'fiscal' | 'servidor';

export interface TrechoOcultar {
  trecho: string;
  motivo: MotivoOcultar;
}

export interface RelatorioLido {
  reconhecido: boolean;
  consideracoes_fiscais: string;
  autos_lavrados: string[];
  trechos_sugeridos: TrechoOcultar[];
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

export interface Precedente {
  file_id: string;
  nome_arquivo: string;
  instancia: string;
  data: string | null;
  resultado: string | null;
  drive_view_url: string | null;
}

export interface Precedentes {
  consulta: string;
  contagem: Record<GrupoResultado, number>;
  casos: Precedente[];
}

interface ResultadoBusca {
  items: Precedente[];
  total: number;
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

const STOPWORDS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'ou',
  'e',
  'a',
  'o',
  'para',
  'com',
  'sem',
  'por',
]);

/** As primeiras palavras significativas da infração, para a busca por todas as palavras. */
export function consultaDaInfracao(infracao: string, maximo = 6): string {
  const palavras = infracao
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((p) => p.length > 2 && !STOPWORDS.has(p));
  return palavras.slice(0, maximo).join(' ');
}

@Injectable({ providedIn: 'root' })
export class ApiRelator {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.api}/api`;

  lerAuto(pdf: File): Promise<AutoLido> {
    return this.enviarPdf<AutoLido>('relator/auto', pdf);
  }

  lerRelatorioDeVistoria(pdf: File): Promise<RelatorioLido> {
    return this.enviarPdf<RelatorioLido>('relator/relatorio-vistoria', pdf);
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

  /** Contagem por resultado e os cinco casos mais parecidos, só para consulta do relator. */
  async precedentes(infracao: string): Promise<Precedentes> {
    const consulta = consultaDaInfracao(infracao);
    const buscar = (resultado: string, limit: number) =>
      this.pedir(
        this.http.get<ResultadoBusca>(`${this.base}/search`, {
          params: new HttpParams({ fromObject: { q: consulta, modo: 'words', resultado, limit } }),
        }),
      );
    const [casos, deferido, indeferido, naoConhecido] = await Promise.all([
      buscar('todos', 5),
      buscar('deferido', 1),
      buscar('indeferido', 1),
      buscar('nao_conhecido', 1),
    ]);
    return {
      consulta,
      contagem: {
        deferido: deferido.total,
        indeferido: indeferido.total,
        nao_conhecido: naoConhecido.total,
      },
      casos: casos.items,
    };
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
