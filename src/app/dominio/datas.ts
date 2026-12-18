/** Datas no formato AAAA-MM-DD, calculadas em UTC para não depender do fuso do navegador. */
export type DataIso = string;

const DIAS_DA_SEMANA = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];
const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const DIA_EM_MS = 86_400_000;

export function ehDataIso(valor: string): boolean {
  const achado = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!achado) {
    return false;
  }
  const [, ano, mes, dia] = achado.map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia
  );
}

function emUtc(data: DataIso): Date {
  if (!ehDataIso(data)) {
    throw new RangeError(`Data inválida: ${data}`);
  }
  const [ano, mes, dia] = data.split('-').map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia));
}

export function somarDias(data: DataIso, dias: number): DataIso {
  return new Date(emUtc(data).getTime() + dias * DIA_EM_MS).toISOString().slice(0, 10);
}

/** 0 = domingo ... 6 = sábado. */
export function diaDaSemana(data: DataIso): number {
  return emUtc(data).getUTCDay();
}

export function nomeDoDia(data: DataIso): string {
  return DIAS_DA_SEMANA[diaDaSemana(data)];
}

export function formatarData(data: DataIso): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "1º de março de 2026", "18 de dezembro de 2026". */
export function dataPorExtenso(data: DataIso): string {
  const d = emUtc(data);
  const dia = d.getUTCDate();
  return `${dia === 1 ? '1º' : dia} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

/** Data de hoje no fuso do navegador. */
export function hoje(agora: Date = new Date()): DataIso {
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${agora.getFullYear()}-${mes}-${dia}`;
}
