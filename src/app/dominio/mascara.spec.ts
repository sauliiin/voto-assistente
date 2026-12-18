import { describe, expect, it } from 'vitest';

import { mascarar } from './mascara';

describe('mascarar', () => {
  it('troca e-mail, CNPJ, CPF e telefone por marcadores', () => {
    const texto =
      'Contato: ana.silva+obra@exemplo.com.br, CPF 123.456.789-09, CNPJ 12.345.678/0001-90, ' +
      'telefones (31) 99999-8888 e 3333-4444.';
    expect(mascarar(texto)).toBe(
      'Contato: [E-MAIL], CPF [CPF], CNPJ [CNPJ], telefones [TELEFONE] e [TELEFONE].',
    );
  });

  it('aceita CPF e CNPJ sem pontuação', () => {
    expect(mascarar('CPF 12345678909 e CNPJ 12345678000190')).toBe('CPF [CPF] e CNPJ [CNPJ]');
  });

  it('não confunde número do auto, processo e índice cadastral com dado pessoal', () => {
    const texto = 'Auto 20260012345AI, processo 01.123456.25.17, índice 123.456.7890-12/01.';
    expect(mascarar(texto)).toBe(texto);
  });

  it('não mexe em datas nem em valores', () => {
    const texto = 'Protocolo em 12/03/2026, multa de R$ 1.234,56, Lei 8.616/03.';
    expect(mascarar(texto)).toBe(texto);
  });
});
