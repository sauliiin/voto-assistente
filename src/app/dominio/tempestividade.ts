/**
 * Tempestividade da defesa em 1ª instância, calculada em código (nunca pelo modelo de linguagem).
 *
 * Regra confirmada pelo relator: dias corridos, excluindo o dia da ciência e incluindo o do
 * vencimento; se o vencimento cair em dia sem expediente, passa para o próximo dia útil.
 * O prazo é o impresso no auto (prática das Juntas); sem ele, o da tabela por lei; sem lei na
 * tabela, o padrão do art. 4º do Decreto 16.881/18.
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
  /** Prazo impresso diferente do que a tabela indica para a lei. */
  aviso: string | null;
}

/** Diz por que não há expediente no dia (feriado, ponto facultativo) ou undefined. */
export type SemExpediente = (data: DataIso) => string | undefined;

export interface AutoParaPrazo {
  numero: string;
  lei: string;
  prazoDias: number | null;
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
  const daLei = tabela.leis[auto.lei.trim().toUpperCase()];
  if (auto.prazoDias !== null && auto.prazoDias > 0) {
    const aviso =
      daLei && daLei.dias !== auto.prazoDias
        ? `O auto imprime ${auto.prazoDias} dias; a tabela indica ${daLei.dias} para a ${auto.lei}.`
        : null;
    return {
      dias: auto.prazoDias,
      base: daLei ? `prazo impresso no auto; ${daLei.base}` : 'prazo impresso no auto',
      origem: 'auto',
      aviso,
    };
  }
  if (daLei) {
    return { ...daLei, origem: 'tabela', aviso: null };
  }
  return { ...tabela.padrao, origem: 'padrao', aviso: null };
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
