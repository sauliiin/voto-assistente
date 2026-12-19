import { describe, expect, it } from 'vitest';

import { calcularProrrogacao, ehAutoDeNotificacao } from './prorrogacao';

const semFeriados = () => undefined;

describe('ehAutoDeNotificacao', () => {
  it('só o número terminado em AN', () => {
    expect(ehAutoDeNotificacao('20260107475AN')).toBe(true);
    expect(ehAutoDeNotificacao(' 20260107475an ')).toBe(true);
    expect(ehAutoDeNotificacao('20260107475AI')).toBe(false);
    expect(ehAutoDeNotificacao('')).toBe(false);
  });
});

describe('calcularProrrogacao', () => {
  it('começa depois do prazo do auto e não termina em dia sem expediente', () => {
    // Ciência 10/10/2026 e 15 dias: vence 25/10 (domingo), passa para 26/10.
    // A prorrogação começa em 27/10; 180 dias depois de 26/10 é 24/04/2027 (sábado): 26/04.
    expect(calcularProrrogacao('2026-10-10', 15, 180, semFeriados)).toEqual({
      prazoDoAuto: 15,
      inicioDoAuto: '2026-10-11',
      fimDoAuto: '2026-10-26',
      dias: 180,
      inicio: '2026-10-27',
      fim: '2027-04-26',
    });
  });

  it('confere com um voto do acervo: 180 + 180 dias', () => {
    // Prazo do auto de 31/07/2024 a 27/01/2025; dilatado de 28/01/2025 a 28/07/2025.
    const p = calcularProrrogacao('2024-07-30', 180, 180, semFeriados);
    expect([p?.inicioDoAuto, p?.fimDoAuto, p?.inicio, p?.fim]).toEqual([
      '2024-07-31',
      '2025-01-27',
      '2025-01-28',
      '2025-07-28',
    ]);
  });

  it('prazo imediato: o do auto vence na ciência e a prorrogação começa no dia seguinte', () => {
    // Ciência numa sexta (09/10/2026); 30 dias depois é domingo (08/11): passa para 09/11.
    const p = calcularProrrogacao('2026-10-09', 0, 30, semFeriados);
    expect([p?.fimDoAuto, p?.inicio, p?.fim]).toEqual(['2026-10-09', '2026-10-10', '2026-11-09']);
    // Ciência num sábado: o prazo imediato vence na segunda.
    expect(calcularProrrogacao('2026-10-10', 0, 30, semFeriados)?.fimDoAuto).toBe('2026-10-12');
  });

  it('pula feriados no fim', () => {
    const feriado = (d: string) => (d === '2026-10-26' ? 'feriado' : undefined);
    expect(calcularProrrogacao('2026-10-10', 15, 10, feriado)?.fimDoAuto).toBe('2026-10-27');
  });

  it('sem ciência, prazo do auto ou dias, não calcula', () => {
    expect(calcularProrrogacao('', 15, 180, semFeriados)).toBeNull();
    expect(calcularProrrogacao('2026-10-10', null, 180, semFeriados)).toBeNull();
    expect(calcularProrrogacao('2026-10-10', 15, 0, semFeriados)).toBeNull();
  });
});
