/**
 * Legitimidade e representação, em até três perguntas encadeadas (Vade Mecum, Capítulo VI, 1.2 e 1.3):
 *
 * 1. A defesa foi apresentada pelo próprio autuado? Sim: legítima.
 * 2. Quem apresentou a defesa comprovou poderes para representar o autuado? Sim: representação regular.
 * 3. O recorrente comprovou algum vínculo com o autuado? Sim: representação irregular; não: ilegitimidade.
 */
export type Resposta = boolean | null;

export interface RespostasLegitimidade {
  peloAutuado: Resposta;
  comprovouPoderes: Resposta;
  comprovouVinculo: Resposta;
}

export type SituacaoLegitimidade = 'pendente' | 'legitima' | 'regular' | 'irregular' | 'ilegitima';

export const PERGUNTAS = [
  'A defesa foi apresentada pelo próprio autuado?',
  'Quem apresentou a defesa comprovou poderes para representar o autuado?',
  'O recorrente comprovou algum vínculo com o autuado?',
] as const;

export const SEM_RESPOSTAS: RespostasLegitimidade = {
  peloAutuado: null,
  comprovouPoderes: null,
  comprovouVinculo: null,
};

export function situacaoDaDefesa(r: RespostasLegitimidade): SituacaoLegitimidade {
  if (r.peloAutuado === null) {
    return 'pendente';
  }
  if (r.peloAutuado) {
    return 'legitima';
  }
  if (r.comprovouPoderes === null) {
    return 'pendente';
  }
  if (r.comprovouPoderes) {
    return 'regular';
  }
  if (r.comprovouVinculo === null) {
    return 'pendente';
  }
  return r.comprovouVinculo ? 'irregular' : 'ilegitima';
}

/** Quantas perguntas aparecem: a seguinte só aparece quando a anterior foi respondida com "não". */
export function perguntasVisiveis(r: RespostasLegitimidade): 1 | 2 | 3 {
  if (r.peloAutuado !== false) {
    return 1;
  }
  return r.comprovouPoderes === false ? 3 : 2;
}

/** Resposta nova: as perguntas seguintes, que dependiam da antiga, voltam a ficar sem resposta. */
export function responder(
  r: RespostasLegitimidade,
  pergunta: keyof RespostasLegitimidade,
  valor: boolean,
): RespostasLegitimidade {
  switch (pergunta) {
    case 'peloAutuado':
      return { peloAutuado: valor, comprovouPoderes: null, comprovouVinculo: null };
    case 'comprovouPoderes':
      return { ...r, comprovouPoderes: valor, comprovouVinculo: null };
    case 'comprovouVinculo':
      return { ...r, comprovouVinculo: valor };
  }
}

export function admitePorLegitimidade(situacao: SituacaoLegitimidade): boolean {
  return situacao === 'legitima' || situacao === 'regular';
}
