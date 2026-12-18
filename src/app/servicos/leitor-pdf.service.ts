import { Injectable } from '@angular/core';

export interface Progresso {
  pagina: number;
  total: number;
  etapa: 'texto' | 'ocr';
  /** De 0 a 1, dentro da página, durante o OCR. */
  fracao: number;
}

export interface TextoDoPdf {
  texto: string;
  paginas: number;
  paginasComOcr: number;
}

/** Página com menos texto que isso é tratada como imagem (digitalizada) e vai para o OCR. */
const MIN_CARACTERES_POR_PAGINA = 20;
const ESCALA_OCR = 2;

/**
 * Texto de um PDF lido no próprio navegador: pdf.js nas páginas com texto e OCR (tesseract.js,
 * português) nas digitalizadas. O arquivo não é enviado a nenhum servidor; o tesseract baixa só
 * o próprio código e o modelo do idioma.
 */
@Injectable({ providedIn: 'root' })
export class LeitorPdf {
  async extrairTexto(
    arquivo: File,
    aoProgredir: (p: Progresso) => void = () => undefined,
  ): Promise<TextoDoPdf> {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'assets/pdfjs/pdf.worker.min.mjs',
      document.baseURI,
    ).href;
    const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) });
    const documento = await tarefa.promise;
    const partes: string[] = [];
    let paginasComOcr = 0;
    let ocr: Awaited<ReturnType<typeof import('tesseract.js').createWorker>> | null = null;
    try {
      for (let n = 1; n <= documento.numPages; n++) {
        aoProgredir({ pagina: n, total: documento.numPages, etapa: 'texto', fracao: 0 });
        const pagina = await documento.getPage(n);
        const conteudo = await pagina.getTextContent();
        let texto = conteudo.items
          .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
          .join('')
          .trim();
        if (texto.replace(/\s/g, '').length < MIN_CARACTERES_POR_PAGINA) {
          ocr ??= await this.criarOcr((fracao) =>
            aoProgredir({ pagina: n, total: documento.numPages, etapa: 'ocr', fracao }),
          );
          texto = await this.ocrDaPagina(pagina, ocr);
          paginasComOcr++;
        }
        partes.push(texto);
      }
    } finally {
      await ocr?.terminate();
      await tarefa.destroy();
    }
    return { texto: partes.join('\n\n').trim(), paginas: partes.length, paginasComOcr };
  }

  private async criarOcr(aoProgredir: (fracao: number) => void) {
    // tesseract.js é CommonJS: no build de produção, as funções ficam em `default`.
    const modulo = await import('tesseract.js');
    const { createWorker } = modulo.default ?? modulo;
    return createWorker('por', undefined, {
      logger: (m: { status: string; progress: number }) => {
        if (m.status === 'recognizing text') {
          aoProgredir(m.progress);
        }
      },
    });
  }

  private async ocrDaPagina(
    pagina: import('pdfjs-dist').PDFPageProxy,
    ocr: Awaited<ReturnType<typeof import('tesseract.js').createWorker>>,
  ): Promise<string> {
    const viewport = pagina.getViewport({ scale: ESCALA_OCR });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await pagina.render({ canvas, viewport }).promise;
    const { data } = await ocr.recognize(canvas);
    canvas.width = canvas.height = 0;
    return data.text.trim();
  }
}
