import { describe, expect, it } from 'vitest';

import {
  RespostasLegitimidade,
  SEM_RESPOSTAS,
  perguntasVisiveis,
  responder,
  situacaoDaDefesa,
} from './legitimidade';
import {
  AutoDoVoto,
  assuntoPadrao,
  ConclusaoPrazo,
  EntradaDoVoto,
  dadosDoTemplate,
  enumerar,
  fraseDispositivo,
  fraseTempestividade,
  pendencias,
  romano,
} from './voto';

const PRAZO: ConclusaoPrazo = {
  tempestiva: true,
  ciencia: '2026-12-03',
  protocolo: '2026-12-10',
  prazo: { dias: 15, base: 'Decreto 16.881/18, art. 4º' },
  vencimento: '2026-12-18',
  justificativa: null,
};

const AUTOS: AutoDoVoto[] = [
  {
    numero: '20260000001AI',
    infracao: 'DEIXAR DE ROÇAR O LOTE.',
    local: 'RUA A, 10',
    dataLavratura: '2026-11-10',
    cancelar: true,
    prorrogar: null,
  },
  {
    numero: '20260000002AN',
    infracao: 'DEIXAR DE LIMPAR.',
    local: 'RUA A, 10',
    dataLavratura: '2026-11-10',
    cancelar: false,
    prorrogar: null,
  },
];

const ENTRADA: EntradaDoVoto = {
  processo: '31.00000000/2026-00',
  interessado: 'FULANO DE TAL',
  assunto: 'Cancelamento dos autos',
  junta: 'II',
  relator: 'Relatora de Teste',
  autos: AUTOS,
  consideracoes: 'Lote com mato alto.\n\nLavrados os autos.',
  fiscal: ' JOANA  PEREIRA LIMA ',
  argumentos: ['Que já limpou o lote', 'Requer o cancelamento;'],
  prazo: PRAZO,
  legitimidade: 'legitima',
  dispositivo: 'defiro',
  pedido: 'cancelamento',
  fundamentos: ['Quanto à alegação de que limpou o lote,  não assiste razão.', ' '],
  data: '2026-12-18',
};

describe('legitimidade e representação', () => {
  const casos: [Partial<RespostasLegitimidade>, string, number][] = [
    [{}, 'pendente', 1],
    [{ peloAutuado: true }, 'legitima', 1],
    [{ peloAutuado: false }, 'pendente', 2],
    [{ peloAutuado: false, comprovouPoderes: true }, 'regular', 2],
    [{ peloAutuado: false, comprovouPoderes: false }, 'pendente', 3],
    [{ peloAutuado: false, comprovouPoderes: false, comprovouVinculo: true }, 'irregular', 3],
    [{ peloAutuado: false, comprovouPoderes: false, comprovouVinculo: false }, 'ilegitima', 3],
  ];
  it.each(casos)('%o → %s, %i pergunta(s)', (respostas, situacao, visiveis) => {
    const r = { ...SEM_RESPOSTAS, ...respostas };
    expect(situacaoDaDefesa(r)).toBe(situacao);
    expect(perguntasVisiveis(r)).toBe(visiveis);
  });

  it('mudar uma resposta limpa as seguintes', () => {
    const r = { peloAutuado: false, comprovouPoderes: false, comprovouVinculo: true };
    expect(responder(r, 'peloAutuado', true)).toEqual({
      peloAutuado: true,
      comprovouPoderes: null,
      comprovouVinculo: null,
    });
    expect(responder(r, 'comprovouPoderes', true).comprovouVinculo).toBeNull();
  });
});

describe('frases do voto', () => {
  it('números romanos e enumeração', () => {
    expect([1, 4, 9, 14, 40].map(romano)).toEqual(['I', 'IV', 'IX', 'XIV', 'XL']);
    expect(enumerar(['A'])).toBe('A');
    expect(enumerar(['A', 'B', 'C'])).toBe('A, B e C');
  });

  it('tempestividade indica o prazo e o fundamento', () => {
    expect(fraseTempestividade(PRAZO)).toBe(
      'A presente defesa é tempestiva, uma vez que a ciência do interessado acerca do(s) auto(s) em análise ' +
        'ocorreu em 03/12/2026, ao passo que o protocolo da defesa foi realizado em 10/12/2026, portanto, ' +
        'dentro do prazo de 15 dias (Decreto 16.881/18, art. 4º).',
    );
    expect(fraseTempestividade({ ...PRAZO, tempestiva: false, protocolo: '2026-12-21' })).toContain(
      'fora do prazo de 15 dias (Decreto 16.881/18, art. 4º), encerrado em 18/12/2026.',
    );
  });

  it('correção manual usa a justificativa do relator', () => {
    const frase = fraseTempestividade({
      ...PRAZO,
      justificativa: 'Não há prova da ciência; presume-se tempestiva',
    });
    expect(frase).toBe(
      'A presente defesa é tempestiva. Não há prova da ciência; presume-se tempestiva.',
    );
  });

  it('dispositivo lista só os autos cancelados', () => {
    expect(fraseDispositivo('defiro', AUTOS, [])).toBe(
      'Pelo exposto, CONHEÇO DA DEFESA e DEFIRO PARCIALMENTE o pedido, restando cancelado o auto 20260000001AI.',
    );
    const todos = AUTOS.map((a) => ({ ...a, cancelar: true }));
    expect(fraseDispositivo('defiro', todos, [])).toBe(
      'Pelo exposto, CONHEÇO DA DEFESA e DEFIRO o pedido, restando cancelados os autos 20260000001AI e 20260000002AN.',
    );
    expect(fraseDispositivo('nao_conheco', AUTOS, ['intempestividade', 'ilegitimidade'])).toBe(
      'Pelo exposto, NÃO CONHEÇO DA DEFESA, em razão de sua intempestividade e ilegitimidade.',
    );
    expect(fraseDispositivo('nao_conheco_cancelo_de_oficio', AUTOS, ['ilegitimidade'])).toBe(
      'Pelo exposto, NÃO CONHEÇO DA DEFESA, contudo, de ofício, cancelo o auto 20260000001AI.',
    );
  });

  it('prorrogação com o período calculado', () => {
    const [, b] = AUTOS;
    const periodo = { inicio: '2026-10-27', fim: '2027-04-26' };
    expect(fraseDispositivo('defiro', [{ ...b, prorrogar: 180, periodo }], [], 'prazo')).toBe(
      'Pelo exposto, CONHEÇO DA DEFESA e DEFIRO o pedido de prorrogação de prazo, restando ' +
        'prorrogado por 180 dias, de 27/10/2026 a 26/04/2027, o prazo para cumprimento do auto ' +
        '20260000002AN.',
    );
  });

  it('prorrogação sem o período pede a ciência e o prazo do auto', () => {
    const [, b] = AUTOS;
    const faltas = pendencias({
      ...ENTRADA,
      dispositivo: 'defiro',
      autos: [{ ...b, cancelar: false, prorrogar: 180, periodo: null }],
    });
    expect(faltas.join(' ')).toContain('informe a data da ciência e o prazo para cumprimento');
  });

  it('prorrogação de prazo, sozinha, com cancelamento ou no pedido duplo', () => {
    const [a, b] = AUTOS;
    const prorrogados = [
      { ...a, cancelar: false, prorrogar: 90 },
      { ...b, cancelar: false, prorrogar: 90 },
    ];
    expect(fraseDispositivo('defiro', prorrogados, [], 'prazo')).toBe(
      'Pelo exposto, CONHEÇO DA DEFESA e DEFIRO o pedido de prorrogação de prazo, restando prorrogado ' +
        'por 90 dias o prazo para cumprimento dos autos 20260000001AI e 20260000002AN.',
    );
    expect(
      fraseDispositivo('defiro', [prorrogados[0], { ...b, prorrogar: null }], [], 'ambos'),
    ).toBe(
      'Pelo exposto, CONHEÇO DA DEFESA, INDEFIRO o pedido de cancelamento e DEFIRO PARCIALMENTE o ' +
        'pedido de prorrogação de prazo, restando prorrogado por 90 dias o prazo para cumprimento do ' +
        'auto 20260000001AI.',
    );
    expect(
      fraseDispositivo(
        'defiro',
        [
          { ...a, cancelar: true },
          { ...b, prorrogar: 60 },
        ],
        [],
      ),
    ).toBe(
      'Pelo exposto, CONHEÇO DA DEFESA e DEFIRO o pedido, restando cancelado o auto 20260000001AI e ' +
        'prorrogado por 60 dias o prazo para cumprimento do auto 20260000002AN.',
    );
  });
});

describe('dados do template e pendências', () => {
  it('monta os campos do .docx', () => {
    const dados = dadosDoTemplate(ENTRADA);
    expect(dados).toMatchObject({
      junta: 'II',
      local: 'RUA A, 10',
      dataLavratura: '10/11/2026',
      autos: [
        { romano: 'I', numero: '20260000001AI', infracao: 'DEIXAR DE ROÇAR O LOTE.' },
        { romano: 'II', numero: '20260000002AN', infracao: 'DEIXAR DE LIMPAR.' },
      ],
      consideracoes: [{ texto: 'Lote com mato alto.' }, { texto: 'Lavrados os autos.' }],
      fiscal: 'JOANA PEREIRA LIMA',
      argumentos: [
        { n: 1, texto: 'Que já limpou o lote;' },
        { n: 2, texto: 'Requer o cancelamento.' },
      ],
      irregular: false,
      ilegitima: false,
      dataExtenso: '18 de dezembro de 2026',
    });
    expect(dados['merito']).toContain('parcial razão');
    expect(dados['fundamentos']).toEqual([
      { texto: 'Quanto à alegação de que limpou o lote, não assiste razão.' },
    ]);
  });

  it('sem pendências quando está completo', () => {
    expect(pendencias(ENTRADA)).toEqual([]);
  });

  it('aponta o que falta e o dispositivo incoerente', () => {
    const faltas = pendencias({
      ...ENTRADA,
      processo: ' ',
      argumentos: [],
      prazo: { ...PRAZO, tempestiva: false },
      autos: AUTOS.map((a) => ({ ...a, cancelar: false })),
    });
    expect(faltas).toEqual([
      'Falta o protocolo nos dados do processo.',
      'Inclua os argumentos da defesa.',
      'O dispositivo não combina com a admissibilidade da defesa.',
      'Marque, em cada auto deferido, o cancelamento ou os dias de prorrogação.',
    ]);
  });
});

describe('fiscal no voto', () => {
  it('sem o nome, o voto sai com XXXXXX para o relator preencher', () => {
    expect(dadosDoTemplate({ ...ENTRADA, fiscal: '  ' })['fiscal']).toBe('XXXXXX');
  });
});

describe('assuntoPadrao', () => {
  const auto = (numero: string): AutoDoVoto => ({
    numero,
    infracao: 'x',
    local: '',
    dataLavratura: '',
    cancelar: false,
    prorrogar: null,
  });

  it('cita os autos quando o assunto fica em branco', () => {
    expect(assuntoPadrao([auto('20260000001AI')])).toBe('Cancelamento do auto nº 20260000001AI');
    expect(assuntoPadrao([auto('A'), auto('B')])).toBe('Cancelamento dos autos nº A e B');
    expect(assuntoPadrao([])).toBe('Defesa contra auto de infração');
  });

  it('entra nos dados do template e a junta passa a ser exigida', () => {
    const e = { ...ENTRADA, assunto: ' ', junta: '' };
    expect(dadosDoTemplate(e)['assunto']).toBe(assuntoPadrao(e.autos));
    expect(pendencias(e)).toContain('Informe a junta.');
  });
});
