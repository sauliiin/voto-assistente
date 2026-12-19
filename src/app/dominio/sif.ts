/**
 * O que a busca no SIF devolve e como preenche o voto: os autos (seção 2), a data da ciência
 * (admissibilidade) e as considerações fiscais (seção 3).
 */
import { DataIso, ehDataIso } from './datas';

/** Um auto buscado no SIF, como a API devolve. */
export interface AutoDoSifResumo {
  numero: string;
  encontrado: boolean;
  consideracoes_fiscais: string | null;
  data_ciencia: string | null;
  forma_ciencia: string | null;
  /** Fiscal responsável, do Relatório de Vistoria. */
  fiscal?: string | null;
  erro: string | null;
}

/** As considerações de todos os autos, sem repetir a mesma vistoria; com mais de uma, cada uma com o auto. */
export function consideracoesDosAutos(autos: AutoDoSifResumo[]): string {
  const porTexto = new Map<string, string[]>();
  for (const a of autos) {
    const texto = a.consideracoes_fiscais?.trim();
    if (!texto) continue;
    porTexto.set(texto, [...(porTexto.get(texto) ?? []), a.numero]);
  }
  if (porTexto.size <= 1) return [...porTexto.keys()][0] ?? '';
  return [...porTexto]
    .map(
      ([texto, numeros]) =>
        `Auto${numeros.length > 1 ? 's' : ''} nº ${numeros.join(', ')}:\n${texto}`,
    )
    .join('\n\n');
}

/** A data da ciência, quando todos os autos encontrados têm a mesma; senão, null (o relator escolhe). */
export function cienciaComum(autos: AutoDoSifResumo[]): DataIso | null {
  const datas = new Set(
    autos.map((a) => a.data_ciencia).filter((d): d is string => !!d && ehDataIso(d)),
  );
  return datas.size === 1 ? ([...datas][0] as DataIso) : null;
}

/** Os fiscais dos autos, sem repetir: "A" ou "A e B". */
export function fiscaisDosAutos(autos: AutoDoSifResumo[]): string {
  const nomes = [
    ...new Set(autos.map((a) => a.fiscal?.replace(/\s+/g, ' ').trim()).filter(Boolean)),
  ];
  return nomes.length <= 1
    ? (nomes[0] ?? '')
    : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}
