/** Texto do voto: as frases que dependem das escolhas do relator e os dados do template .docx. */
import type { Pedido } from './cabecalho';
import { DataIso, dataPorExtenso, formatarData } from './datas';
import { SituacaoLegitimidade, admitePorLegitimidade } from './legitimidade';

export type OpcaoDispositivo =
  'nao_conheco' | 'nao_conheco_cancelo_de_oficio' | 'defiro' | 'indefiro';

export interface AutoDoVoto {
  numero: string;
  infracao: string;
  local: string;
  dataLavratura: DataIso | '';
  cancelar: boolean;
  /** Dias de prorrogação do prazo para cumprimento; null se não houver. */
  prorrogar: number | null;
  /** O período da prorrogação, calculado da ciência e do prazo do auto; null se faltar dado. */
  periodo?: { inicio: DataIso; fim: DataIso } | null;
}

/** A conclusão sobre o prazo: calculada ou corrigida pelo relator, com justificativa. */
export interface ConclusaoPrazo {
  tempestiva: boolean;
  ciencia: DataIso;
  protocolo: DataIso;
  /** Prazo e fundamento, quando todos os autos têm o mesmo. */
  prazo: { dias: number; base: string } | null;
  vencimento: DataIso | null;
  /** Preenchida quando o relator corrigiu o cálculo. */
  justificativa: string | null;
}

export interface EntradaDoVoto {
  processo: string;
  interessado: string;
  assunto: string;
  junta: string;
  relator: string;
  autos: AutoDoVoto[];
  consideracoes: string;
  /** O fiscal da vistoria; vazio, o voto sai com "XXXXXX" para o relator preencher. */
  fiscal: string;
  argumentos: string[];
  prazo: ConclusaoPrazo;
  legitimidade: SituacaoLegitimidade;
  dispositivo: OpcaoDispositivo;
  data: DataIso;
  pedido: Pedido | null;
  /** Os parágrafos da fundamentação do mérito, na ordem. */
  fundamentos: string[];
}

const ROMANOS: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function romano(n: number): string {
  let resto = n;
  let texto = '';
  for (const [valor, simbolo] of ROMANOS) {
    for (; resto >= valor; resto -= valor) {
      texto += simbolo;
    }
  }
  return texto;
}

/** "A", "A e B", "A, B e C". */
export function enumerar(itens: string[]): string {
  if (itens.length <= 1) {
    return itens.join('');
  }
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

export function admissivel(prazo: ConclusaoPrazo, legitimidade: SituacaoLegitimidade): boolean {
  return prazo.tempestiva && admitePorLegitimidade(legitimidade);
}

/** As opções de dispositivo coerentes com a admissibilidade. */
export function opcoesDeDispositivo(podeConhecer: boolean): OpcaoDispositivo[] {
  return podeConhecer ? ['defiro', 'indefiro'] : ['nao_conheco', 'nao_conheco_cancelo_de_oficio'];
}

export function motivosDoNaoConhecimento(
  prazo: ConclusaoPrazo,
  legitimidade: SituacaoLegitimidade,
): string[] {
  const motivos: string[] = [];
  if (!prazo.tempestiva) {
    motivos.push('intempestividade');
  }
  if (legitimidade === 'irregular') {
    motivos.push('irregularidade');
  }
  if (legitimidade === 'ilegitima') {
    motivos.push('ilegitimidade');
  }
  return motivos;
}

function terminarComPonto(texto: string): string {
  const limpo = texto.trim();
  return /[.!?]$/.test(limpo) ? limpo : `${limpo}.`;
}

export function fraseTempestividade(prazo: ConclusaoPrazo): string {
  const situacao = prazo.tempestiva ? 'tempestiva' : 'intempestiva';
  if (prazo.justificativa) {
    return `A presente defesa é ${situacao}. ${terminarComPonto(prazo.justificativa)}`;
  }
  const fatos =
    `uma vez que a ciência do interessado acerca do(s) auto(s) em análise ocorreu em ${formatarData(prazo.ciencia)}, ` +
    `ao passo que o protocolo da defesa foi realizado em ${formatarData(prazo.protocolo)}`;
  const regra = prazo.prazo
    ? ` de ${prazo.prazo.dias} dias (${prazo.prazo.base})`
    : ' regulamentar';
  if (prazo.tempestiva) {
    return `A presente defesa é tempestiva, ${fatos}, portanto, dentro do prazo${regra}.`;
  }
  const fim = prazo.vencimento ? `, encerrado em ${formatarData(prazo.vencimento)}` : '';
  return `A presente defesa é intempestiva, ${fatos}, portanto, fora do prazo${regra}${fim}.`;
}

export function fraseMerito(dispositivo: OpcaoDispositivo, parcial: boolean): string {
  switch (dispositivo) {
    case 'nao_conheco':
      return 'Quanto ao mérito, deixo de analisar pelos motivos acima.';
    case 'nao_conheco_cancelo_de_oficio':
      return (
        'Quanto ao mérito, deixo de analisar pelos motivos acima, sem prejuízo do exame de ofício da ' +
        'regularidade do(s) auto(s), conforme os fundamentos a seguir expostos.'
      );
    case 'defiro':
      return parcial
        ? 'Quanto ao mérito, assiste parcial razão ao interessado, conforme os fundamentos a seguir expostos.'
        : 'Quanto ao mérito, assiste razão ao interessado, conforme os fundamentos a seguir expostos.';
    case 'indefiro':
      return 'Quanto ao mérito, não assiste razão ao interessado, conforme os fundamentos a seguir expostos.';
  }
}

/** Autos atendidos: cancelados ou com o prazo prorrogado (o cancelamento prevalece). */
function atendidos(autos: AutoDoVoto[]): number {
  return autos.filter((a) => a.cancelar || (a.prorrogar ?? 0) > 0).length;
}

function doAuto(numeros: string[]): string {
  return numeros.length === 1 ? `do auto ${numeros[0]}` : `dos autos ${enumerar(numeros)}`;
}

/**
 * "prorrogado por 90 dias, de 27/10/2026 a 25/01/2027, o prazo para cumprimento do auto A",
 * agrupando os autos com os mesmos dias e o mesmo período.
 */
function prorrogacoes(autos: AutoDoVoto[]): string[] {
  const grupos = new Map<string, { dias: number; periodo: string; numeros: string[] }>();
  for (const a of autos) {
    if (a.cancelar || !a.prorrogar || a.prorrogar <= 0) continue;
    const periodo = a.periodo
      ? `, de ${formatarData(a.periodo.inicio)} a ${formatarData(a.periodo.fim)},`
      : '';
    const chave = `${a.prorrogar}${periodo}`;
    const grupo = grupos.get(chave) ?? { dias: a.prorrogar, periodo, numeros: [] };
    grupo.numeros.push(a.numero);
    grupos.set(chave, grupo);
  }
  return [...grupos.values()].map(
    (g) =>
      `prorrogado por ${g.dias} dias${g.periodo} o prazo para cumprimento ${doAuto(g.numeros)}`,
  );
}

function autosCancelados(numeros: string[]): { artigo: string; lista: string } {
  return numeros.length === 1
    ? { artigo: 'o auto', lista: numeros[0] }
    : { artigo: 'os autos', lista: enumerar(numeros) };
}

export function fraseDispositivo(
  dispositivo: OpcaoDispositivo,
  autos: AutoDoVoto[],
  motivos: string[],
  pedido: Pedido | null = null,
): string {
  const cancelados = autos.filter((a) => a.cancelar).map((a) => a.numero);
  const { artigo, lista } = autosCancelados(cancelados);
  switch (dispositivo) {
    case 'nao_conheco':
      return `Pelo exposto, NÃO CONHEÇO DA DEFESA, em razão de sua ${enumerar(motivos)}.`;
    case 'nao_conheco_cancelo_de_oficio':
      return `Pelo exposto, NÃO CONHEÇO DA DEFESA, contudo, de ofício, cancelo ${artigo} ${lista}.`;
    case 'defiro': {
      const parcial = atendidos(autos) < autos.length ? 'PARCIALMENTE ' : '';
      const partes = [
        ...(cancelados.length === 0
          ? []
          : [
              cancelados.length === 1
                ? `cancelado o auto ${lista}`
                : `cancelados os autos ${lista}`,
            ]),
        ...prorrogacoes(autos),
      ];
      const restando = `restando ${enumerar(partes)}`;
      if (cancelados.length > 0) {
        return `Pelo exposto, CONHEÇO DA DEFESA e DEFIRO ${parcial}o pedido, ${restando}.`;
      }
      if (pedido === 'ambos') {
        return `Pelo exposto, CONHEÇO DA DEFESA, INDEFIRO o pedido de cancelamento e DEFIRO ${parcial}o pedido de prorrogação de prazo, ${restando}.`;
      }
      return `Pelo exposto, CONHEÇO DA DEFESA e DEFIRO ${parcial}o pedido de prorrogação de prazo, ${restando}.`;
    }
    case 'indefiro':
      return 'Pelo exposto, CONHEÇO DA DEFESA e INDEFIRO o pedido.';
  }
}

/** Problemas que impedem gerar o voto, na ordem em que aparecem no formulário. */
export function pendencias(e: EntradaDoVoto): string[] {
  const faltas: string[] = [];
  const motivos = motivosDoNaoConhecimento(e.prazo, e.legitimidade);
  if (!e.processo.trim()) faltas.push('Falta o protocolo nos dados do processo.');
  if (!e.interessado.trim()) faltas.push('Falta o solicitante nos dados do processo.');
  if (e.autos.length === 0) faltas.push('Inclua ao menos um auto.');
  if (e.autos.some((a) => !a.numero.trim() || !a.infracao.trim()))
    faltas.push('Cada auto precisa de número e infração.');
  if (e.argumentos.length === 0) faltas.push('Inclua os argumentos da defesa.');
  if (e.legitimidade === 'pendente')
    faltas.push('Responda às perguntas sobre legitimidade e representação.');
  if (!opcoesDeDispositivo(motivos.length === 0).includes(e.dispositivo)) {
    faltas.push('O dispositivo não combina com a admissibilidade da defesa.');
  }
  if (e.dispositivo === 'defiro' && atendidos(e.autos) === 0)
    faltas.push('Marque, em cada auto deferido, o cancelamento ou os dias de prorrogação.');
  if (e.dispositivo === 'defiro') {
    for (const a of e.autos) {
      if (!a.cancelar && (a.prorrogar ?? 0) > 0 && !a.periodo) {
        faltas.push(
          `Para calcular a prorrogação do auto ${a.numero}, informe a data da ciência e o prazo para cumprimento das exigências.`,
        );
      }
    }
  }
  if (e.dispositivo === 'nao_conheco_cancelo_de_oficio' && !e.autos.some((a) => a.cancelar))
    faltas.push('Marque os autos cancelados.');
  if (!e.junta.trim()) faltas.push('Informe a junta.');
  if (!e.relator.trim()) faltas.push('Falta o relator nos dados do processo.');
  return faltas;
}

/** "Cancelamento do auto nº 20260000001AI" ou "Cancelamento dos autos nº A e B", quando o relator deixa em branco. */
export function assuntoPadrao(autos: AutoDoVoto[]): string {
  const numeros = autos.map((a) => a.numero.trim()).filter(Boolean);
  if (numeros.length === 0) {
    return 'Defesa contra auto de infração';
  }
  return numeros.length === 1
    ? `Cancelamento do auto nº ${numeros[0]}`
    : `Cancelamento dos autos nº ${enumerar(numeros)}`;
}

/** Os dados que o template modelo_voto_1a_instancia.docx espera. */
export function dadosDoTemplate(e: EntradaDoVoto): Record<string, unknown> {
  const motivos = motivosDoNaoConhecimento(e.prazo, e.legitimidade);
  const datas = [
    ...new Set(e.autos.map((a) => a.dataLavratura).filter((d): d is DataIso => d !== '')),
  ];
  return {
    processo: e.processo.trim(),
    interessado: e.interessado.trim(),
    assunto: e.assunto.trim() || assuntoPadrao(e.autos),
    junta: e.junta.trim(),
    local: enumerar([...new Set(e.autos.map((a) => a.local.trim()).filter(Boolean))]),
    autos: e.autos.map((a, i) => ({
      romano: romano(i + 1),
      numero: a.numero.trim(),
      infracao: a.infracao.trim(),
    })),
    dataLavratura: enumerar(datas.sort().map(formatarData)) || '__/__/____',
    fiscal: e.fiscal.replace(/\s+/g, ' ').trim() || 'XXXXXX',
    consideracoes: e.consideracoes
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .map((texto) => ({ texto })),
    argumentos: e.argumentos.map((texto, i, todos) => ({
      n: i + 1,
      texto: texto.trim().replace(/[.;]+$/, '') + (i === todos.length - 1 ? '.' : ';'),
    })),
    tempestividade: fraseTempestividade(e.prazo),
    irregular: e.legitimidade === 'irregular',
    ilegitima: e.legitimidade === 'ilegitima',
    merito: fraseMerito(
      e.dispositivo,
      e.dispositivo === 'defiro' && atendidos(e.autos) < e.autos.length,
    ),
    fundamentos: e.fundamentos
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .map((texto) => ({ texto })),
    dispositivo: fraseDispositivo(e.dispositivo, e.autos, motivos, e.pedido),
    dataExtenso: dataPorExtenso(e.data),
    relator: e.relator.trim(),
  };
}
