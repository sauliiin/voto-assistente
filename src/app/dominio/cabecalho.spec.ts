import { describe, expect, it } from 'vitest';

import { assuntoDoVoto, lerCabecalho, numerosDeAuto, pedidoDoAssunto } from './cabecalho';

const COLADO = `Relator(a): RELATORA DE TESTE
Protocolo n°: 31.00000001/2026-94 - DIRF-VN
Solicitante: FULANA DE TAL/BELTRANO DE TAL
Assunto: Cancelamento do(s) auto(s) n° 20260000001AN`;

describe('lerCabecalho', () => {
  it('aceita o rótulo "Solicitante/Interessado", como vem do sistema', () => {
    const lido = lerCabecalho(
      'Relator(a): RELATOR\n\nProtocolo n°: 31.00000000/2026-00 – DIRF-P\n\n' +
        'Solicitante/Interessado: PESSOA/EMPRESA LTDA\n\nAssunto: cancelamento do(s) auto(s) n° 20260000001AT',
    );
    expect(lido.processo).toBe('31.00000000/2026-00 – DIRF-P');
    expect(lido.interessado).toBe('PESSOA/EMPRESA LTDA');
    expect(lido.numeros).toEqual(['20260000001AT']);
  });

  it('separa cada campo do texto colado', () => {
    expect(lerCabecalho(COLADO)).toEqual({
      relator: 'RELATORA DE TESTE',
      processo: '31.00000001/2026-94 - DIRF-VN',
      interessado: 'FULANA DE TAL/BELTRANO DE TAL',
      assunto: 'Cancelamento do(s) auto(s) n° 20260000001AN',
      pedido: 'cancelamento',
      numeros: ['20260000001AN'],
    });
  });

  it('aceita tudo na mesma linha e variações dos rótulos', () => {
    const c = lerCabecalho(
      'Relator: FULANO  Processo nº: 31.1/2026-1 Interessado(a): EMPRESA LTDA ' +
        'Assunto: prorrogação de prazo autos 20260000001an 20260000002AN',
    );
    expect(c.relator).toBe('FULANO');
    expect(c.processo).toBe('31.1/2026-1');
    expect(c.interessado).toBe('EMPRESA LTDA');
    expect(c.pedido).toBe('prazo');
    expect(c.numeros).toEqual(['20260000001AN', '20260000002AN']);
  });

  it('campo ausente fica vazio', () => {
    const c = lerCabecalho('Solicitante: FULANA');
    expect(c).toMatchObject({ relator: '', processo: '', interessado: 'FULANA', pedido: null });
    expect(lerCabecalho('').numeros).toEqual([]);
  });
});

describe('pedido e números', () => {
  it('reconhece o pedido, com os erros de digitação comuns', () => {
    expect(pedidoDoAssunto('Canceamento do auto')).toBe('cancelamento');
    expect(pedidoDoAssunto('Dilação de prazo')).toBe('prazo');
    expect(pedidoDoAssunto('Cancelamento e prorrogação')).toBe('ambos');
    expect(pedidoDoAssunto('Desinterdição')).toBeNull();
  });

  it('não confunde ano ou protocolo com número de auto', () => {
    expect(numerosDeAuto('em 2026, protocolo 31.00000001/2026-94')).toEqual([]);
    expect(numerosDeAuto('20260000001AN,20260000001an')).toEqual(['20260000001AN']);
  });
});

describe('assuntoDoVoto', () => {
  const c = lerCabecalho(COLADO);

  it('põe vírgulas, "e" e ponto final conforme o pedido', () => {
    expect(assuntoDoVoto(c, 'cancelamento', [])).toBe('Cancelamento do auto nº 20260000001AN.');
    const varios = { ...c, numeros: ['A1', 'B2', 'C3'] };
    expect(assuntoDoVoto(varios, 'prazo', [])).toBe('Prazo para os autos nº A1, B2 e C3.');
    expect(assuntoDoVoto(varios, 'ambos', [])).toBe(
      'Cancelamento e prazo para os autos nº A1, B2 e C3.',
    );
  });

  it('sem números no assunto usa os autos enviados; sem pedido mantém o texto colado', () => {
    const semNumero = { ...c, numeros: [] };
    expect(assuntoDoVoto(semNumero, 'prazo', ['20260000009AI'])).toBe(
      'Prazo para o auto nº 20260000009AI.',
    );
    expect(assuntoDoVoto({ ...c, assunto: 'Desinterdição do imóvel' }, null, [])).toBe(
      'Desinterdição do imóvel.',
    );
  });
});
