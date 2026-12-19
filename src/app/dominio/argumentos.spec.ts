import { describe, expect, it } from 'vitest';

import { escreverArgumentos, lerArgumentos } from './argumentos';

describe('argumentos num só bloco', () => {
  it('separa pela numeração e junta as linhas que continuam o item', () => {
    const bloco = [
      '1 - Alega nulidade do auto por ausência de materialidade,',
      'destacando a omissão da placa.',
      '',
      '2 – Alega ilegitimidade passiva.',
      '3. Requer o cancelamento.',
      '10) Pede mais prazo.',
    ].join('\n');
    expect(lerArgumentos(bloco)).toEqual([
      'Alega nulidade do auto por ausência de materialidade, destacando a omissão da placa.',
      'Alega ilegitimidade passiva.',
      'Requer o cancelamento.',
      'Pede mais prazo.',
    ]);
  });

  it('texto sem numeração vira um argumento só; vazio, nenhum', () => {
    expect(lerArgumentos('Alega que limpou o lote.')).toEqual(['Alega que limpou o lote.']);
    expect(lerArgumentos('  \n ')).toEqual([]);
  });

  it('numera de novo, um por linha, e a leitura devolve os mesmos itens', () => {
    const itens = ['Alega que limpou', ' Requer prazo \n de 90 dias ', ''];
    const bloco = escreverArgumentos(itens);
    expect(bloco).toBe('1 - Alega que limpou\n2 - Requer prazo de 90 dias');
    expect(lerArgumentos(bloco)).toEqual(['Alega que limpou', 'Requer prazo de 90 dias']);
  });
});
