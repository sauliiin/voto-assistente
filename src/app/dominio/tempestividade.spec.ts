import { describe, expect, it } from 'vitest';

import { dataPorExtenso, ehDataIso, hoje, nomeDoDia, somarDias } from './datas';
import {
  TabelaDePrazos,
  avaliarTempestividade,
  calcularVencimento,
  prazoDoAuto,
} from './tempestividade';

const FERIADOS: Record<string, string> = {
  '2026-04-03': 'Sexta-feira da Paixão',
  '2026-04-21': 'Tiradentes',
  '2026-12-25': 'Natal',
  '2027-01-01': 'Confraternização Universal',
};
const semExpediente = (data: string): string | undefined => FERIADOS[data];

const TABELA: TabelaDePrazos = {
  padrao: { dias: 15, base: 'Decreto 16.881/18, art. 4º' },
  leis: { 'LEI 8616/03': { dias: 45, base: 'Código de Posturas, Lei 8.616/03' } },
};

describe('datas', () => {
  it('valida e soma datas sem depender do fuso', () => {
    expect(ehDataIso('2026-02-29')).toBe(false);
    expect(ehDataIso('2028-02-29')).toBe(true);
    expect(somarDias('2026-12-25', 15)).toBe('2027-01-09');
    expect(nomeDoDia('2026-12-18')).toBe('sexta-feira');
    expect(dataPorExtenso('2026-03-01')).toBe('1º de março de 2026');
    expect(hoje(new Date(2026, 11, 18, 23, 30))).toBe('2026-12-18');
  });
});

describe('vencimento: exclui a ciência, inclui o vencimento, passa ao próximo dia útil', () => {
  it('vence numa sexta: fica na sexta', () => {
    // ciência na quinta 03/12/2026 + 15 = sexta 18/12/2026
    expect(calcularVencimento('2026-12-03', 15, semExpediente)).toEqual({
      original: '2026-12-18',
      final: '2026-12-18',
      adiamentos: [],
    });
  });

  it('vence num sábado: passa para a segunda', () => {
    const v = calcularVencimento('2026-12-04', 15, semExpediente);
    expect(v.original).toBe('2026-12-19');
    expect(v.final).toBe('2026-12-21');
    expect(v.adiamentos.map((a) => a.motivo)).toEqual(['sábado', 'domingo']);
  });

  it('feriado emendado no fim de semana: Sexta-feira da Paixão, sábado e domingo', () => {
    // ciência 19/03/2026 + 15 = sexta 03/04/2026 (Paixão) → segunda 06/04
    const v = calcularVencimento('2026-03-19', 15, semExpediente);
    expect(v.final).toBe('2026-04-06');
    expect(v.adiamentos.map((a) => a.motivo)).toEqual([
      'Sexta-feira da Paixão',
      'sábado',
      'domingo',
    ]);
  });

  it('virada de ano: 01/01 é feriado e o prazo conta pelo ano seguinte', () => {
    // ciência 17/12/2026 + 15 = sexta 01/01/2027 (feriado), sábado e domingo → segunda 04/01/2027
    const v = calcularVencimento('2026-12-17', 15, semExpediente);
    expect(v.original).toBe('2027-01-01');
    expect(v.final).toBe('2027-01-04');
  });
});

describe('avaliarTempestividade', () => {
  const auto = { numero: '20260000001AI', lei: 'LEI 10534/12', prazoDias: 15 };

  it('protocolo no dia do vencimento é tempestivo', () => {
    const t = avaliarTempestividade('2026-12-03', '2026-12-18', [auto], TABELA, semExpediente);
    expect(t.tempestiva).toBe(true);
    expect(t.porAuto[0].memoria).toBe(
      '20260000001AI: LEI 10534/12 → prazo 15 dias (prazo impresso no auto) → ciência 03/12/2026 → ' +
        'vence 18/12/2026 (sexta-feira) → protocolo 18/12/2026 → tempestiva',
    );
  });

  it('protocolo no dia seguinte ao vencimento é intempestivo', () => {
    const t = avaliarTempestividade('2026-12-03', '2026-12-19', [auto], TABELA, semExpediente);
    expect(t.tempestiva).toBe(false);
  });

  it('memória mostra o adiamento', () => {
    const t = avaliarTempestividade('2026-12-04', '2026-12-21', [auto], TABELA, semExpediente);
    expect(t.porAuto[0].memoria).toContain(
      'vence 19/12/2026 (sábado), prorrogado para 21/12/2026 (segunda-feira): 19/12/2026 sábado; 20/12/2026 domingo',
    );
  });

  it('autos com prazos diferentes: divergência e resultado em aberto', () => {
    const posturas = { numero: '20260000002AN', lei: 'LEI 8616/03', prazoDias: null };
    const t = avaliarTempestividade(
      '2026-11-02',
      '2026-12-01',
      [auto, posturas],
      TABELA,
      semExpediente,
    );
    expect(t.divergente).toBe(true);
    expect(t.porAuto.map((a) => a.tempestiva)).toEqual([false, true]);
    expect(t.tempestiva).toBeNull();
  });
});

describe('prazoDoAuto', () => {
  it('o impresso no auto prevalece sobre a tabela, com o campo de cada formato', () => {
    const lei = { numero: 'x', lei: 'LEI 8616/03', prazoDias: 10 };
    expect(prazoDoAuto({ ...lei, formato: 'legado' }, TABELA)).toEqual({
      dias: 10,
      base: 'prazo para recurso contra este documento, impresso no auto',
      origem: 'auto',
    });
    expect(prazoDoAuto({ ...lei, formato: 'novo' }, TABELA).base).toBe(
      'prazo para defesa contra este documento, impresso no auto',
    );
    expect(prazoDoAuto(lei, TABELA)).toEqual({
      dias: 10,
      base: 'prazo impresso no auto',
      origem: 'auto',
    });
  });

  it('sem prazo impresso: a tabela pela lei, ou o padrão', () => {
    expect(prazoDoAuto({ numero: 'x', lei: 'lei 8616/03', prazoDias: null }, TABELA)).toMatchObject(
      {
        dias: 45,
        origem: 'tabela',
      },
    );
    expect(prazoDoAuto({ numero: 'x', lei: '', prazoDias: null }, TABELA)).toMatchObject({
      dias: 15,
      origem: 'padrao',
      base: 'Decreto 16.881/18, art. 4º',
    });
  });
});
