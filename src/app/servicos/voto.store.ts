import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { assuntoDoVoto, lerCabecalho } from '../dominio/cabecalho';
import { DataIso, ehDataIso, hoje } from '../dominio/datas';
import {
  RespostasLegitimidade,
  SEM_RESPOSTAS,
  admitePorLegitimidade,
  situacaoDaDefesa,
} from '../dominio/legitimidade';
import {
  FormatoDoAuto,
  TabelaDePrazos,
  Tempestividade,
  avaliarTempestividade,
} from '../dominio/tempestividade';
import {
  ConclusaoPrazo,
  EntradaDoVoto,
  OpcaoDispositivo,
  dadosDoTemplate,
  opcoesDeDispositivo,
  pendencias,
} from '../dominio/voto';
import { escreverArgumentos, lerArgumentos } from '../dominio/argumentos';
import { Prorrogacao, calcularProrrogacao, ehAutoDeNotificacao } from '../dominio/prorrogacao';
import { mascarar } from '../dominio/mascara';
import { cienciaComum, consideracoesDosAutos, fiscaisDosAutos } from '../dominio/sif';
import {
  AutoDoSif,
  AutoLido,
  MotivoOcultar,
  RespostaFundamentos,
  TipoArgumento,
} from './api-relator.service';

export interface AutoEditavel {
  id: number;
  arquivo: string;
  reconhecido: boolean;
  formato: FormatoDoAuto;
  numero: string;
  infracao: string;
  dispositivo: string;
  lei: string;
  local: string;
  dataLavratura: DataIso | '';
  prazoDias: number | null;
  /** Prazo para cumprimento das exigências, em dias; só no auto de notificação (AN). */
  prazoCumprimento: number | null;
  cancelar: boolean;
  /** Dias de prorrogação; 0 quando escolhida sem os dias, null quando não há. */
  prorrogar: number | null;
}

export interface TrechoEmRevisao {
  id: number;
  trecho: string;
  motivo: MotivoOcultar;
  estado: 'pendente' | 'aceito' | 'descartado';
}

export interface CorrecaoDoPrazo {
  ativa: boolean;
  tempestiva: boolean;
  justificativa: string;
}

interface Calendario {
  dias: { data: DataIso; descricao: string }[];
}

export const MARCADOR = 'XXXXXX';
const MIN_JUSTIFICATIVA = 15;
const CHAVES = {
  junta: 'voto-assistente:junta',
};

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const valor = localStorage.getItem(chave);
    return valor === null ? padrao : (JSON.parse(valor) as T);
  } catch {
    return padrao;
  }
}

function gravarLocal(chave: string, valor: unknown): void {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // Sem armazenamento (navegação privada): vale só nesta página.
  }
}

/** Troca cada trecho aceito pelo marcador, do mais longo para o mais curto. */
export function ocultarTrechos(texto: string, trechos: string[]): string {
  return [...new Set(trechos.filter((t) => t.trim()))]
    .sort((a, b) => b.length - a.length)
    .reduce((resultado, trecho) => resultado.split(trecho).join(MARCADOR), texto);
}

/**
 * Estado do formulário. Só a junta fica no
 * navegador (localStorage); defesa, considerações e autos ficam só na memória da página.
 */
@Injectable({ providedIn: 'root' })
export class VotoStore {
  private readonly http = inject(HttpClient);
  private proximoId = 1;

  /** Relator, protocolo, solicitante e assunto, colados de uma vez. */
  readonly dadosDoProcesso = signal('');
  readonly cabecalho = computed(() => lerCabecalho(this.dadosDoProcesso()));
  readonly processo = computed(() => this.cabecalho().processo);
  readonly interessado = computed(() => this.cabecalho().interessado);
  readonly relator = computed(() => this.cabecalho().relator);
  /** Lido do assunto colado. Separa os precedentes de prazo dos de cancelamento. */
  readonly pedido = computed(() => this.cabecalho().pedido);
  readonly junta = signal(lerLocal(CHAVES.junta, ''));

  readonly autos = signal<AutoEditavel[]>([]);
  readonly assunto = computed(() =>
    assuntoDoVoto(
      this.cabecalho(),
      this.pedido(),
      this.autos().map((a) => a.numero),
    ),
  );
  readonly consideracoes = signal('');
  /** Conta os pedidos de procurar trechos a ocultar nas considerações (ao colar ou ao vir do SIF). */
  readonly pedidosDeSugestao = signal(0);
  /** O que veio do SIF na última busca: só isso é substituído numa nova busca, nunca o digitado. */
  private ultimoDoSif = { consideracoes: '', ciencia: '', fiscal: '' };
  /** O fiscal da vistoria, citado no voto ("após ação realizada pelo(a) fiscal ..."). */
  readonly fiscal = signal('');
  readonly trechos = signal<TrechoEmRevisao[]>([]);
  readonly defesa = signal('');
  readonly defesaDoPdf = signal('');
  /** Os argumentos num só bloco ("1 - ..."), editável. */
  readonly argumentosTexto = signal('');
  readonly argumentos = computed(() => lerArgumentos(this.argumentosTexto()));
  readonly observacaoDoResumo = signal<string | null>(null);

  /** A fundamentação do mérito num só bloco, editável; cada linha vira um parágrafo do voto. */
  readonly fundamentacao = signal('');
  /** O que a IA comparou: a decisão sugerida por pedido, os argumentos e os precedentes. */
  readonly analiseDoMerito = signal<RespostaFundamentos | null>(null);
  readonly avisoDosFundamentos = signal<string | null>(null);
  /** Os dias de prorrogação mais concedidos nos precedentes. */
  readonly diasSugeridos = computed(() => this.analiseDoMerito()?.sugestao.dias ?? null);
  /** Os argumentos e as considerações como estavam quando a fundamentação foi pedida. */
  private readonly casoFundamentado = signal<string | null>(null);
  private readonly caso = computed(() =>
    [...this.argumentos(), this.consideracoes().trim()].join('\n'),
  );
  /** Os argumentos ou as considerações mudaram depois da fundamentação. */
  readonly fundamentosDesatualizados = computed(() => {
    const feito = this.casoFundamentado();
    return feito !== null && feito !== this.caso();
  });

  readonly ciencia = signal<DataIso | ''>('');
  readonly protocolo = signal<DataIso | ''>('');
  readonly correcao = signal<CorrecaoDoPrazo>({
    ativa: false,
    tempestiva: true,
    justificativa: '',
  });
  readonly respostas = signal<RespostasLegitimidade>(SEM_RESPOSTAS);
  readonly dispositivo = signal<OpcaoDispositivo | null>(null);

  readonly tabelaDePrazos = signal<TabelaDePrazos | null>(null);
  readonly calendario = signal<Calendario>({ dias: [] });

  /** O período de cada prorrogação, por auto: começa depois do prazo do auto, nunca em dia sem expediente. */
  readonly prorrogacoes = computed(() => {
    const periodos = new Map<number, Prorrogacao>();
    for (const a of this.autos()) {
      if (a.cancelar || !ehAutoDeNotificacao(a.numero)) continue;
      const p = calcularProrrogacao(
        this.ciencia(),
        a.prazoCumprimento,
        a.prorrogar,
        this.semExpediente(),
      );
      if (p) periodos.set(a.id, p);
    }
    return periodos;
  });

  readonly semExpediente = computed(() => {
    const dias = new Map<string, string>();
    for (const d of this.calendario().dias) dias.set(d.data, d.descricao);
    return (data: DataIso) => dias.get(data);
  });

  readonly tempestividade = computed<Tempestividade | null>(() => {
    const ciencia = this.ciencia();
    const protocolo = this.protocolo();
    const tabela = this.tabelaDePrazos();
    if (!ehDataIso(ciencia) || !ehDataIso(protocolo) || !tabela || this.autos().length === 0) {
      return null;
    }
    const autos = this.autos().map((a) => ({
      numero: a.numero,
      lei: a.lei,
      prazoDias: a.prazoDias,
      formato: a.formato,
    }));
    return avaliarTempestividade(ciencia, protocolo, autos, tabela, this.semExpediente());
  });

  readonly justificativaValida = computed(
    () => this.correcao().justificativa.trim().length >= MIN_JUSTIFICATIVA,
  );

  /** Conclusão sobre o prazo: a calculada ou, se o relator corrigiu, a dele (com justificativa). */
  readonly prazo = computed<ConclusaoPrazo | null>(() => {
    const t = this.tempestividade();
    const correcao = this.correcao();
    const ciencia = this.ciencia();
    const protocolo = this.protocolo();
    if (correcao.ativa) {
      return this.justificativaValida()
        ? {
            tempestiva: correcao.tempestiva,
            ciencia: ehDataIso(ciencia) ? ciencia : '',
            protocolo: ehDataIso(protocolo) ? protocolo : '',
            prazo: null,
            vencimento: null,
            justificativa: correcao.justificativa.trim(),
          }
        : null;
    }
    if (!t || t.tempestiva === null || !ehDataIso(ciencia) || !ehDataIso(protocolo)) {
      return null;
    }
    const prazos = new Set(t.porAuto.map((a) => `${a.prazo.dias}|${a.prazo.base}`));
    const primeiro = t.porAuto[0];
    return {
      tempestiva: t.tempestiva,
      ciencia,
      protocolo,
      prazo: prazos.size === 1 ? { dias: primeiro.prazo.dias, base: primeiro.prazo.base } : null,
      vencimento: t.divergente ? null : primeiro.vencimento.final,
      justificativa: null,
    };
  });

  readonly situacaoLegitimidade = computed(() => situacaoDaDefesa(this.respostas()));

  readonly podeConhecer = computed(() => {
    const prazo = this.prazo();
    return prazo !== null && prazo.tempestiva && admitePorLegitimidade(this.situacaoLegitimidade());
  });

  readonly opcoesDeDispositivo = computed(() => opcoesDeDispositivo(this.podeConhecer()));

  /** O texto que vai para o resumo: o colado, o do PDF ou os dois juntos. */
  readonly textoDaDefesa = computed(() =>
    [this.defesa(), this.defesaDoPdf()]
      .map((t) => t.trim())
      .filter(Boolean)
      .join('\n\n'),
  );

  readonly trechosPendentes = computed(() => this.trechos().filter((t) => t.estado === 'pendente'));

  readonly entrada = computed<EntradaDoVoto | null>(() => {
    const prazo = this.prazo();
    const dispositivo = this.dispositivo();
    if (!prazo || !dispositivo) {
      return null;
    }
    return {
      processo: this.processo(),
      interessado: this.interessado(),
      assunto: this.assunto(),
      junta: this.junta(),
      relator: this.relator(),
      autos: this.autos().map((a) => ({
        numero: a.numero,
        infracao: a.infracao,
        local: a.local,
        dataLavratura: a.dataLavratura,
        cancelar: a.cancelar,
        prorrogar: a.prorrogar,
        periodo: this.prorrogacoes().get(a.id) ?? null,
      })),
      consideracoes: this.consideracoes(),
      fiscal: this.fiscal(),
      argumentos: this.argumentos(),
      prazo,
      legitimidade: this.situacaoLegitimidade(),
      dispositivo,
      data: hoje(),
      pedido: this.pedido(),
      fundamentos: this.fundamentacao()
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean),
    };
  });

  readonly pendencias = computed(() => {
    const faltas: string[] = [];
    if (!this.prazo()) {
      faltas.push(
        this.correcao().ativa
          ? `Escreva a justificativa da correção (ao menos ${MIN_JUSTIFICATIVA} caracteres).`
          : 'Informe a ciência e o protocolo; se os autos divergirem, corrija o resultado com justificativa.',
      );
    }
    if (this.trechosPendentes().length > 0) {
      faltas.push('Revise os trechos sugeridos para ocultar nas considerações.');
    }
    if (!this.dispositivo()) {
      faltas.push('Escolha o dispositivo.');
    }
    const entrada = this.entrada();
    return entrada ? [...faltas, ...pendencias(entrada)] : faltas;
  });

  readonly dadosDoTemplate = computed(() => {
    const entrada = this.entrada();
    return entrada && this.pendencias().length === 0 ? dadosDoTemplate(entrada) : null;
  });

  constructor() {
    effect(() => gravarLocal(CHAVES.junta, this.junta()));
    // Dispositivo que deixou de combinar com a admissibilidade volta a ficar em aberto.
    effect(() => {
      const atual = this.dispositivo();
      if (atual && !this.opcoesDeDispositivo().includes(atual)) {
        this.dispositivo.set(null);
      }
    });
  }

  async carregarTabelas(): Promise<void> {
    const [prazos, calendario] = await Promise.all([
      firstValueFrom(this.http.get<TabelaDePrazos>('assets/prazos_defesa.json')),
      firstValueFrom(this.http.get<Calendario>('assets/calendario_pbh.json')),
    ]);
    this.tabelaDePrazos.set(prazos);
    this.calendario.set(calendario);
  }

  novoId(): number {
    return this.proximoId++;
  }

  adicionarAuto(arquivo: string, lido: AutoLido | null): void {
    const auto = this.autoDoLido(arquivo, lido);
    this.autos.update((autos) => [...autos, auto]);
  }

  private autoDoLido(arquivo: string, lido: AutoLido | null): AutoEditavel {
    return {
      id: this.novoId(),
      arquivo,
      reconhecido: lido?.reconhecido ?? false,
      formato: lido?.formato ?? 'desconhecido',
      numero: lido?.numero_auto ?? '',
      infracao: lido?.infracao ?? '',
      dispositivo: lido?.dispositivo_legal_transgredido ?? '',
      lei: lido?.lei ?? '',
      local: lido?.local_constatacao ?? '',
      dataLavratura: lido?.data_lavratura ?? '',
      prazoDias: lido?.prazo_defesa_dias ?? null,
      prazoCumprimento: lido?.prazo_cumprimento_dias ?? null,
      cancelar: false,
      prorrogar: null,
    };
  }

  alterarAuto(id: number, mudanca: Partial<AutoEditavel>): void {
    this.autos.update((autos) => autos.map((a) => (a.id === id ? { ...a, ...mudanca } : a)));
  }

  removerAuto(id: number): void {
    this.autos.update((autos) => autos.filter((a) => a.id !== id));
  }

  /** Sugestões novas entram como pendentes; as que já estão na lista não se repetem. */
  /**
   * Preenche o voto com o que veio do SIF: cada auto encontrado (o de mesmo número é atualizado,
   * mantendo a decisão), a ciência quando todos os autos têm a mesma, e as considerações fiscais.
   * Considerações e ciência digitadas pelo relator não são trocadas.
   */
  preencherDoSif(resultados: AutoDoSif[]): { consideracoes: boolean; ciencia: DataIso | null } {
    for (const r of resultados) {
      if (!r.encontrado || !r.auto) continue;
      const existente = this.autos().find((a) => a.numero.trim().toUpperCase() === r.numero);
      if (existente) {
        // Mesmo lugar e mesma decisão; os campos passam a ser os do SIF.
        const atualizado = {
          ...this.autoDoLido('SIF', r.auto),
          id: existente.id,
          cancelar: existente.cancelar,
          prorrogar: existente.prorrogar,
        };
        this.autos.update((autos) => autos.map((a) => (a.id === existente.id ? atualizado : a)));
      } else {
        this.adicionarAuto('SIF', r.auto);
      }
    }

    // Antes das considerações: o nome do fiscal não entra nas sugestões de ocultar.
    const fiscal = fiscaisDosAutos(resultados);
    if (fiscal && (!this.fiscal().trim() || this.fiscal() === this.ultimoDoSif.fiscal)) {
      this.fiscal.set(fiscal);
      this.ultimoDoSif.fiscal = fiscal;
    }

    // Já mascaradas (CPF, telefone, e-mail), como ao colar.
    const consideracoes = mascarar(consideracoesDosAutos(resultados));
    const atual = this.consideracoes().trim();
    const trocaConsideracoes =
      !!consideracoes && (!atual || atual === this.ultimoDoSif.consideracoes);
    if (trocaConsideracoes) {
      this.consideracoes.set(consideracoes);
      this.trechos.set([]);
      this.ultimoDoSif.consideracoes = consideracoes;
      this.sugerirTrechos(resultados.flatMap((r) => r.trechos_sugeridos));
      this.pedidosDeSugestao.update((n) => n + 1);
    }

    const ciencia = cienciaComum(resultados);
    if (ciencia && (!this.ciencia() || this.ciencia() === this.ultimoDoSif.ciencia)) {
      this.ciencia.set(ciencia);
      this.ultimoDoSif.ciencia = ciencia;
    }
    return {
      consideracoes: trocaConsideracoes,
      ciencia: this.ciencia() === ciencia ? ciencia : null,
    };
  }

  sugerirTrechos(sugestoes: { trecho: string; motivo: MotivoOcultar }[]): void {
    this.trechos.update((atuais) => {
      const vistos = new Set(atuais.map((t) => t.trecho));
      const novos: TrechoEmRevisao[] = [];
      for (const { trecho, motivo } of sugestoes) {
        // O fiscal é citado no voto: o nome dele não é sugerido para ocultar.
        if (motivo === 'fiscal' && this.ehOFiscal(trecho)) continue;
        if (trecho.trim() && !vistos.has(trecho)) {
          vistos.add(trecho);
          novos.push({ id: this.novoId(), trecho, motivo, estado: 'pendente' });
        }
      }
      return [...atuais, ...novos];
    });
  }

  private ehOFiscal(trecho: string): boolean {
    const normal = (t: string) =>
      t
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/\b(a|o)?\s*fiscal\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const fiscal = normal(this.fiscal());
    const nome = normal(trecho);
    return fiscal !== '' && nome !== '' && fiscal.includes(nome);
  }

  decidirTrecho(id: number, estado: TrechoEmRevisao['estado'], trecho?: string): void {
    this.trechos.update((todos) =>
      todos.map((t) => (t.id === id ? { ...t, estado, trecho: trecho ?? t.trecho } : t)),
    );
  }

  /** Aplica os trechos aceitos nas considerações; os descartados saem da lista. */
  aplicarOcultacao(): void {
    const aceitos = this.trechos()
      .filter((t) => t.estado === 'aceito')
      .map((t) => t.trecho);
    this.consideracoes.update((texto) => ocultarTrechos(texto, aceitos));
    this.trechos.update((todos) => todos.filter((t) => t.estado === 'pendente'));
  }

  definirArgumentos(
    argumentos: { texto: string; tipo: TipoArgumento }[],
    observacao: string | null,
  ): void {
    this.argumentosTexto.set(escreverArgumentos(argumentos.map((a) => a.texto)));
    this.observacaoDoResumo.set(observacao);
  }

  /** A fundamentação sugerida; a decisão de cada pedido já vai para o dispositivo. */
  definirFundamentos(resposta: RespostaFundamentos): void {
    this.casoFundamentado.set(this.caso());
    this.analiseDoMerito.set(resposta);
    this.fundamentacao.set(resposta.texto);
    this.avisoDosFundamentos.set(resposta.aviso);
    this.aplicarDecisoes();
  }

  /**
   * Leva a decisão sugerida ao dispositivo: acolhido o cancelamento, os autos são cancelados;
   * acolhido o prazo (e não o cancelamento), o prazo é prorrogado pelos dias mais concedidos nos
   * precedentes. Nada acolhido: indefiro. Defesa não conhecida não muda.
   */
  aplicarDecisoes(): void {
    const analise = this.analiseDoMerito();
    if (!analise || !this.podeConhecer()) return;
    const acolhe = (alvo: string) =>
      analise.decisoes.some((d) => d.alvo === alvo && d.decisao === 'acolher');
    const cancelar = acolhe('cancelamento');
    // Só o auto de notificação (AN) tem prazo para cumprimento a prorrogar.
    const prorrogar =
      !cancelar && acolhe('prazo') && this.autos().some((a) => ehAutoDeNotificacao(a.numero));
    this.dispositivo.set(cancelar || prorrogar ? 'defiro' : 'indefiro');
    this.autos.update((autos) =>
      autos.map((a) => ({
        ...a,
        cancelar,
        prorrogar: prorrogar && ehAutoDeNotificacao(a.numero) ? (analise.sugestao.dias ?? 0) : null,
      })),
    );
  }
}
