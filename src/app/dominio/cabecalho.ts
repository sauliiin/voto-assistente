/**
 * Os dados do processo colados de uma vez, como aparecem no sistema:
 *
 *   Relator(a): NOME
 *   Protocolo n°: 31.00000000/2026-00 - DIRF-VN
 *   Solicitante: NOME/OUTRO NOME
 *   Assunto: Cancelamento do(s) auto(s) n° 20260000001AN
 *
 * Os rótulos podem vir em linhas separadas ou na mesma linha (cópia de PDF).
 */
import { enumerar } from './voto';

/** O que a defesa pede; separa os precedentes de cancelamento dos de prazo. */
export type Pedido = 'cancelamento' | 'prazo' | 'ambos';

export const PEDIDOS: { valor: Pedido; rotulo: string }[] = [
  { valor: 'cancelamento', rotulo: 'Cancelamento do(s) auto(s)' },
  { valor: 'prazo', rotulo: 'Prazo para o(s) auto(s)' },
  { valor: 'ambos', rotulo: 'Cancelamento e prazo' },
];

export interface Cabecalho {
  relator: string;
  processo: string;
  interessado: string;
  /** O assunto como foi colado. */
  assunto: string;
  pedido: Pedido | null;
  /** Números dos autos citados no assunto, sem repetição. */
  numeros: string[];
}

type Campo = 'relator' | 'processo' | 'interessado' | 'assunto';

const ROTULO =
  /(relator(?:\(a\)|a)?|protocolo(?:\s+n\s*[º°o.]*)?|processo(?:\s+n\s*[º°o.]*)?|solicitante(?:\s*\/\s*interessad[oa](?:\(a\))?)?|interessad[oa](?:\(a\))?|assunto)\s*:/giu;

function campoDoRotulo(rotulo: string): Campo {
  const r = rotulo.toLowerCase();
  if (r.startsWith('relator')) return 'relator';
  if (r.startsWith('protocolo') || r.startsWith('processo')) return 'processo';
  if (r.startsWith('assunto')) return 'assunto';
  return 'interessado';
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Mesmas regras da API (acervo_merito.pedido_do_assunto), inclusive para os erros de digitação comuns. */
export function pedidoDoAssunto(assunto: string): Pedido | null {
  const texto = semAcento(assunto);
  const prazo = /prorroga|dilac|dilat|\bprazo/.test(texto);
  const cancelamento = /cance?l|canceam|anula|nulidade|insubsist/.test(texto);
  if (prazo && cancelamento) return 'ambos';
  if (prazo) return 'prazo';
  if (cancelamento) return 'cancelamento';
  return null;
}

/** Os números de auto de um texto, em maiúsculas e sem repetição: "2026000001an 2026000002AN". */
export function numerosDeAuto(texto: string): string[] {
  const achados = texto.match(/(?<![\w./-])\d{8,}[a-z]{0,3}(?![\w./-])/giu) ?? [];
  return [...new Set(achados.map((n) => n.toUpperCase()))];
}

/** O número do auto: ano (4), sequência (7) e tipo (2 letras), 13 caracteres: 20260108588AT. */
export const NUMERO_DO_AUTO = /^\d{11}[A-Z]{2}$/;

export function numeroValido(numero: string): boolean {
  return NUMERO_DO_AUTO.test(numero.trim().toUpperCase());
}

export const FORMATO_DO_NUMERO =
  'O número do auto tem 13 caracteres: 11 dígitos e 2 letras (ex.: 20260108588AT).';

export function lerCabecalho(texto: string): Cabecalho {
  const valores: Record<Campo, string> = {
    relator: '',
    processo: '',
    interessado: '',
    assunto: '',
  };
  const rotulos = [...texto.matchAll(ROTULO)];
  rotulos.forEach((achado, i) => {
    const campo = campoDoRotulo(achado[1]);
    const inicio = achado.index + achado[0].length;
    const fim = i + 1 < rotulos.length ? rotulos[i + 1].index : texto.length;
    const valor = texto.slice(inicio, fim).replace(/\s+/g, ' ').trim();
    if (!valores[campo]) valores[campo] = valor;
  });
  return {
    ...valores,
    pedido: pedidoDoAssunto(valores.assunto),
    numeros: numerosDeAuto(valores.assunto),
  };
}

/**
 * O assunto do voto: "Cancelamento do auto nº A." ou "Prazo para os autos nº A, B e C.".
 * Sem pedido reconhecido, fica o assunto colado; sem números no assunto, valem os dos autos enviados.
 */
export function assuntoDoVoto(
  cabecalho: Cabecalho,
  pedido: Pedido | null,
  numerosDosAutos: string[],
): string {
  const numeros =
    cabecalho.numeros.length > 0
      ? cabecalho.numeros
      : [...new Set(numerosDosAutos.map((n) => n.trim().toUpperCase()).filter(Boolean))];
  if (!pedido || numeros.length === 0) {
    const colado = cabecalho.assunto.trim();
    return colado && !/[.!?]$/.test(colado) ? `${colado}.` : colado;
  }
  const um = numeros.length === 1;
  const autos = um ? `auto nº ${numeros[0]}` : `autos nº ${enumerar(numeros)}`;
  switch (pedido) {
    case 'cancelamento':
      return `Cancelamento ${um ? 'do' : 'dos'} ${autos}.`;
    case 'prazo':
      return `Prazo para ${um ? 'o' : 'os'} ${autos}.`;
    case 'ambos':
      return `Cancelamento e prazo para ${um ? 'o' : 'os'} ${autos}.`;
  }
}
