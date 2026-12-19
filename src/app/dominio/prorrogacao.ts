/**
 * Prorrogação do prazo para cumprimento das exigências, calculada em código.
 *
 * Só o auto de notificação (número terminado em AN) tem prazo para cumprimento; "Imediato" vale 0
 * dia (o prazo do auto vence no dia da ciência, ou no próximo dia útil). O prazo do auto
 * conta da ciência, em dias corridos, sem o dia da ciência; vencendo em dia sem expediente, passa
 * para o próximo dia útil. A prorrogação começa no dia seguinte a esse vencimento, e o seu último
 * dia também não pode cair em dia sem expediente.
 */
import { DataIso, ehDataIso, somarDias } from './datas';
import { SemExpediente, calcularVencimento } from './tempestividade';

export interface Prorrogacao {
  /** Prazo para cumprimento impresso no auto, em dias; 0 quando é imediato. */
  prazoDoAuto: number;
  /** Início e fim do prazo do auto (o fim já no dia útil). */
  inicioDoAuto: DataIso;
  fimDoAuto: DataIso;
  dias: number;
  inicio: DataIso;
  fim: DataIso;
}

export function ehAutoDeNotificacao(numero: string): boolean {
  return /AN$/i.test(numero.trim());
}

export function calcularProrrogacao(
  ciencia: DataIso | '',
  prazoDoAuto: number | null,
  dias: number | null,
  semExpediente: SemExpediente,
): Prorrogacao | null {
  if (
    !ciencia ||
    !ehDataIso(ciencia) ||
    prazoDoAuto === null ||
    prazoDoAuto < 0 ||
    !dias ||
    dias <= 0
  ) {
    return null;
  }
  const fimDoAuto = calcularVencimento(ciencia, prazoDoAuto, semExpediente).final;
  return {
    prazoDoAuto,
    inicioDoAuto: somarDias(ciencia, 1),
    fimDoAuto,
    dias,
    inicio: somarDias(fimDoAuto, 1),
    fim: calcularVencimento(fimDoAuto, dias, semExpediente).final,
  };
}
