/**
 * Tempestividade da defesa em 1ª instância, calculada em código (nunca pelo modelo de linguagem).
 *
 * Regra confirmada pelo relator: dias corridos, excluindo o dia da ciência e incluindo o do
 * vencimento; se o vencimento cair em dia sem expediente, passa para o próximo dia útil.
 * O prazo é sempre o impresso no auto, qualquer que seja a orientação em contrário: no SIF legado, o
 * campo "PRAZO PARA RECURSO CONTRA ESTE DOCUMENTO"; no SIF novo, "PRAZO PARA DEFESA CONTRA ESTE
 * DOCUMENTO". Só sem ele vale, subsidiariamente, o da tabela por lei e, sem lei na tabela, o padrão
 * do art. 4º do Decreto 16.881/18.
 */
import { DataIso, diaDaSemana, formatarData, nomeDoDia, somarDias } from './datas';

export interface PrazoDaTabela {
  dias: number;
  base: string;
}

export interface TabelaDePrazos {
  padrao: PrazoDaTabela;
  leis: Record<string, PrazoDaTabela>;
}

export interface PrazoAplicado extends PrazoDaTabela {
  origem: 'auto' | 'tabela' | 'padrao';
}

export type FormatoDoAuto = 'legado' | 'novo' | 'desconhecido';

/** O campo do auto de onde sai o prazo, como aparece na fundamentação. */
const CAMPO_DO_PRAZO: Record<FormatoDoAuto, string> = {
  legado: 'prazo para recurso contra este documento, impresso no auto',
  novo: 'prazo para defesa contra este documento, impresso no auto',
  desconhecido: 'prazo impresso no auto',
};

/** Diz por que não há expediente no dia (feriado, ponto facultativo) ou undefined. */
export type SemExpediente = (data: DataIso) => string | undefined;

export interface AutoParaPrazo {
  numero: string;
  lei: string;
  prazoDias: number | null;
  /** SIF legado ou novo; diz o nome do campo do prazo. */
  formato?: FormatoDoAuto;
}

export interface Adiamento {
  data: DataIso;
  motivo: string;
}

export interface Vencimento {
  original: DataIso;
  final: DataIso;
  adiamentos: Adiamento[];
}

export interface TempestividadeDoAuto {
  numero: string;
  prazo: PrazoAplicado;
  vencimento: Vencimento;
  tempestiva: boolean;
  memoria: string;
}

export interface Tempestividade {
  porAuto: TempestividadeDoAuto[];
  /** Os autos vencem em datas diferentes: o relator confere. */
  divergente: boolean;
  /** null quando uns autos dão tempestiva e outros não. */
  tempestiva: boolean | null;
}

export function prazoDoAuto(auto: AutoParaPrazo, tabela: TabelaDePrazos): PrazoAplicado {
  if (auto.prazoDias !== null && auto.prazoDias > 0) {
    // O impresso prevalece sobre a tabela, mesmo quando ela diz outra coisa.
    return {
      dias: auto.prazoDias,
      base: CAMPO_DO_PRAZO[auto.formato ?? 'desconhecido'],
      origem: 'auto',
    };
  }
  const daLei = tabela.leis[auto.lei.trim().toUpperCase()];
  if (daLei) {
    return { ...daLei, origem: 'tabela' };
  }
  return { ...tabela.padrao, origem: 'padrao' };
}

function motivoSemExpediente(data: DataIso, semExpediente: SemExpediente): string | undefined {
  const dia = diaDaSemana(data);
  if (dia === 0 || dia === 6) {
    return nomeDoDia(data);
  }
  return semExpediente(data);
}

export function calcularVencimento(
  ciencia: DataIso,
  dias: number,
  semExpediente: SemExpediente,
): Vencimento {
  const original = somarDias(ciencia, dias);
  const adiamentos: Adiamento[] = [];
  let final = original;
  for (
    let motivo = motivoSemExpediente(final, semExpediente);
    motivo;
    motivo = motivoSemExpediente(final, semExpediente)
  ) {
    adiamentos.push({ data: final, motivo });
    final = somarDias(final, 1);
  }
  return { original, final, adiamentos };
}

function memoria(
  auto: AutoParaPrazo,
  prazo: PrazoAplicado,
  ciencia: DataIso,
  vencimento: Vencimento,
  protocolo: DataIso,
  tempestiva: boolean,
): string {
  const vence = `vence ${formatarData(vencimento.original)} (${nomeDoDia(vencimento.original)})`;
  const prorrogado =
    vencimento.final === vencimento.original
      ? ''
      : `, prorrogado para ${formatarData(vencimento.final)} (${nomeDoDia(vencimento.final)}): ` +
        vencimento.adiamentos.map((a) => `${formatarData(a.data)} ${a.motivo}`).join('; ');
  return [
    `${auto.numero || 'Auto'}: ${auto.lei || 'lei não informada'}`,
    `prazo ${prazo.dias} dias (${prazo.base})`,
    `ciência ${formatarData(ciencia)}`,
    vence + prorrogado,
    `protocolo ${formatarData(protocolo)}`,
    tempestiva ? 'tempestiva' : 'intempestiva',
  ].join(' → ');
}

export function avaliarTempestividade(
  ciencia: DataIso,
  protocolo: DataIso,
  autos: AutoParaPrazo[],
  tabela: TabelaDePrazos,
  semExpediente: SemExpediente,
): Tempestividade {
  const porAuto = autos.map((auto) => {
    const prazo = prazoDoAuto(auto, tabela);
    const vencimento = calcularVencimento(ciencia, prazo.dias, semExpediente);
    // Datas ISO comparam como texto.
    const tempestiva = protocolo <= vencimento.final;
    return {
      numero: auto.numero,
      prazo,
      vencimento,
      tempestiva,
      memoria: memoria(auto, prazo, ciencia, vencimento, protocolo, tempestiva),
    };
  });
  const resultados = new Set(porAuto.map((a) => a.tempestiva));
  return {
    porAuto,
    divergente: new Set(porAuto.map((a) => a.vencimento.final)).size > 1,
    tempestiva: resultados.size === 1 ? [...resultados][0] : null,
  };
}
