import { describe, expect, it } from 'vitest';

import { mensagemDeErro } from './mensagens';
import { ehVersaoAntiga } from './modulos';

describe('versão antiga da página', () => {
  it('reconhece o módulo que não existe mais no servidor', () => {
    const chrome = new TypeError(
      'Failed to fetch dynamically imported module: https://exemplo/chunk-CCjB3Aok.js',
    );
    expect(ehVersaoAntiga(chrome)).toBe(true);
    expect(ehVersaoAntiga(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(ehVersaoAntiga(new Error('Outro erro'))).toBe(false);
  });

  it('pede para recarregar a página em vez da mensagem técnica', () => {
    const erro = new TypeError('Failed to fetch dynamically imported module: x.js');
    expect(mensagemDeErro(erro)).toContain('O site foi atualizado');
    expect(mensagemDeErro(erro)).toContain('Ctrl+Shift+R');
  });
});
