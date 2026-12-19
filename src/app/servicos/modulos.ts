/**
 * Os módulos pesados (pdf.js, OCR e o gerador de .docx) são carregados sob demanda, para a página
 * abrir rápido. Cada publicação troca os nomes desses arquivos; uma aba aberta antes dela pediria
 * um arquivo que não existe mais. Por isso eles são carregados assim que o navegador fica ocioso:
 * depois disso ficam na memória da aba, e uma nova publicação não a quebra.
 */
export function aquecerModulos(): void {
  const carregar = () => {
    for (const modulo of [
      () => import('pdfjs-dist'),
      () => import('tesseract.js'),
      () => import('pizzip'),
      () => import('docxtemplater'),
    ]) {
      // Falhou agora, tenta de novo quando for usado.
      modulo().catch(() => undefined);
    }
  };
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(carregar, { timeout: 5000 });
  } else {
    setTimeout(carregar, 2000);
  }
}

/** Erro de módulo que não existe mais no servidor: a página é de uma versão anterior do site. */
export function ehVersaoAntiga(erro: unknown): boolean {
  const mensagem = erro instanceof Error ? erro.message : String(erro);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    mensagem,
  );
}
