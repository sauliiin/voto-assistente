import { describe, expect, it } from 'vitest';

import { FORMATO_DO_NUMERO, numeroValido, numerosDeAuto } from './cabecalho';
import { AutoDoSifResumo, cienciaComum, consideracoesDosAutos, fiscaisDosAutos } from './sif';

const BASE: AutoDoSifResumo = {
  numero: '20260000001AT',
  encontrado: true,
  consideracoes_fiscais: null,
  data_ciencia: null,
  forma_ciencia: null,
  erro: null,
};

describe('número do auto', () => {
  it('tem 13 caracteres: 11 dígitos e 2 letras', () => {
    expect(numeroValido('20260108588AT')).toBe(true);
    expect(numeroValido('20260015182an')).toBe(true);
    expect(numeroValido('2026010858AT')).toBe(false);
    expect(numeroValido('202601085880AT')).toBe(false);
    expect(numeroValido('20260108588A')).toBe(false);
    expect(numeroValido('20260108588ATX')).toBe(false);
    expect(FORMATO_DO_NUMERO).toContain('13 caracteres');
  });

  it('o assunto acha também os números errados, para avisar', () => {
    expect(numerosDeAuto('cancelamento do(s) auto(s) n° 20260108588AT e 2026010858AT')).toEqual([
      '20260108588AT',
      '2026010858AT',
    ]);
  });
});

describe('consideracoesDosAutos', () => {
  it('um texto só, sem repetir a mesma vistoria', () => {
    const texto = 'Constatou-se a obra sem alvará.';
    expect(
      consideracoesDosAutos([
        { ...BASE, consideracoes_fiscais: texto },
        { ...BASE, numero: '20260000002AN', consideracoes_fiscais: ` ${texto} ` },
      ]),
    ).toBe(texto);
  });

  it('vistorias diferentes vêm com o número do auto', () => {
    expect(
      consideracoesDosAutos([
        { ...BASE, consideracoes_fiscais: 'Obra sem alvará.' },
        { ...BASE, numero: '20260000002AN', consideracoes_fiscais: 'Passeio irregular.' },
        { ...BASE, numero: '20260000003AN', consideracoes_fiscais: null },
      ]),
    ).toBe(
      'Auto nº 20260000001AT:\nObra sem alvará.\n\nAuto nº 20260000002AN:\nPasseio irregular.',
    );
  });

  it('sem considerações, vazio', () => {
    expect(consideracoesDosAutos([BASE])).toBe('');
  });
});

describe('cienciaComum', () => {
  it('a data quando todos os autos têm a mesma', () => {
    expect(
      cienciaComum([
        { ...BASE, data_ciencia: '2026-11-05' },
        { ...BASE, data_ciencia: '2026-11-05' },
        { ...BASE, data_ciencia: null },
      ]),
    ).toBe('2026-11-05');
  });

  it('datas diferentes ou nenhuma: null', () => {
    expect(
      cienciaComum([
        { ...BASE, data_ciencia: '2026-11-05' },
        { ...BASE, data_ciencia: '2026-05-21' },
      ]),
    ).toBeNull();
    expect(cienciaComum([BASE])).toBeNull();
  });
});

describe('fiscaisDosAutos', () => {
  it('sem repetir o mesmo fiscal', () => {
    expect(
      fiscaisDosAutos([
        { ...BASE, fiscal: 'JOANA PEREIRA LIMA' },
        { ...BASE, fiscal: 'JOANA  PEREIRA LIMA' },
        { ...BASE, fiscal: null },
      ]),
    ).toBe('JOANA PEREIRA LIMA');
  });

  it('fiscais diferentes, em lista', () => {
    expect(
      fiscaisDosAutos([
        { ...BASE, fiscal: 'JOANA PEREIRA LIMA' },
        { ...BASE, fiscal: 'PAULO MENDES ROCHA' },
        { ...BASE, fiscal: 'ANA SOUZA' },
      ]),
    ).toBe('JOANA PEREIRA LIMA, PAULO MENDES ROCHA e ANA SOUZA');
    expect(fiscaisDosAutos([BASE])).toBe('');
  });
});
