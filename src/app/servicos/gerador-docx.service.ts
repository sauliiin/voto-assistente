import { Injectable } from '@angular/core';

const TEMPLATE = 'assets/modelo_voto_1a_instancia.docx';
const TIPO_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** O voto em .docx, montado no navegador a partir da cópia do modelo do relator (docxtemplater). */
@Injectable({ providedIn: 'root' })
export class GeradorDocx {
  async gerar(dados: Record<string, unknown>): Promise<Blob> {
    const [{ default: PizZip }, { default: Docxtemplater }, modelo] = await Promise.all([
      import('pizzip'),
      import('docxtemplater'),
      fetch(new URL(TEMPLATE, document.baseURI)).then((r) => {
        if (!r.ok) {
          throw new Error('Não foi possível carregar o modelo do voto.');
        }
        return r.arrayBuffer();
      }),
    ]);
    const documento = new Docxtemplater(new PizZip(modelo), {
      paragraphLoop: true,
      linebreaks: true,
    });
    documento.render(dados);
    return documento.getZip().generate({ type: 'blob', mimeType: TIPO_DOCX }) as Blob;
  }

  baixar(arquivo: Blob, nome: string): void {
    const url = URL.createObjectURL(arquivo);
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
