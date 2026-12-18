/**
 * Dados pessoais da defesa mascarados no navegador, antes de qualquer envio: só o texto já
 * mascarado vai à API (que mascara de novo, com as mesmas regras, antes do modelo de linguagem).
 */
const L = String.raw`[\p{L}\p{N}_]`;

const EMAIL = new RegExp(
  String.raw`${L}[\p{L}\p{N}_.+-]*@[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+`,
  'gu',
);
// Colados em letra, ponto ou barra, são outra coisa: número do auto (20260000001AI), processo.
const CNPJ = new RegExp(
  String.raw`(?<!${L}|[./-])\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}(?!${L}|[/-])`,
  'gu',
);
const CPF = new RegExp(String.raw`(?<!${L}|[./-])\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!${L}|[/-])`, 'gu');
// (31) 99999-9999, 31 3333-4444, 99999 9999, 3333-4444.
const TELEFONE = new RegExp(
  String.raw`(?<!${L}|[./-])(?:\(?\d{2}\)?\s?)?(?:9\s?)?\d{4}[-\s]\d{4}(?!${L}|[/-])`,
  'gu',
);

const MASCARAS: [RegExp, string][] = [
  [EMAIL, '[E-MAIL]'],
  [CNPJ, '[CNPJ]'],
  [CPF, '[CPF]'],
  [TELEFONE, '[TELEFONE]'],
];

/** Troca e-mail, CNPJ, CPF e telefone por marcadores ([CPF]...), nessa ordem. */
export function mascarar(texto: string): string {
  return MASCARAS.reduce(
    (resultado, [padrao, marcador]) => resultado.replace(padrao, marcador),
    texto,
  );
}
