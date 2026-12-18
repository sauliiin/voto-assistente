import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { mascarar } from '../dominio/mascara';
import { ApiRelator, TipoArgumento } from '../servicos/api-relator.service';
import { LeitorPdf, Progresso } from '../servicos/leitor-pdf.service';
import { arquivosDe, mensagemDeErro, valorDe } from '../servicos/mensagens';
import { ArgumentoEditavel, VotoStore } from '../servicos/voto.store';

export const MAX_DEFESA = 20_000;

const TIPOS: Record<TipoArgumento | 'manual', string> = {
  merito: 'mérito',
  formal: 'formal',
  prazo: 'prazo',
  pessoal: 'pessoal',
  pedido: 'pedido',
  manual: 'incluído à mão',
};

@Component({
  selector: 'app-secao-defesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-defesa">
      <header>
        <span class="numero" aria-hidden="true">4</span>
        <h2 id="titulo-defesa">Defesa</h2>
      </header>
      <p class="ajuda">
        Cole os argumentos ou escolha o PDF da defesa. O PDF é lido aqui mesmo, no navegador (com
        OCR nas páginas digitalizadas), e não é enviado. Para o resumo vai só o texto, com CPF,
        CNPJ, telefone e e-mail já trocados por marcadores.
      </p>
      <label class="campo">
        Argumentos colados
        <textarea
          rows="6"
          [value]="store.defesa()"
          (input)="store.defesa.set(valor($event))"
        ></textarea>
      </label>
      <div class="botoes">
        <label class="botao botao-arquivo">
          <input
            type="file"
            accept="application/pdf"
            [disabled]="!!progresso()"
            (change)="lerPdf($event)"
          />
          {{ progresso() ? textoDoProgresso() : 'Ler PDF da defesa' }}
        </label>
        @if (info(); as texto) {
          <span class="ajuda">{{ texto }}</span>
        }
      </div>
      @if (store.defesaDoPdf()) {
        <label class="campo">
          Texto extraído do PDF (confira e corrija o OCR, se preciso)
          <textarea
            rows="6"
            [value]="store.defesaDoPdf()"
            (input)="store.defesaDoPdf.set(valor($event))"
          ></textarea>
        </label>
      }
      @if (store.defesa().trim() && store.defesaDoPdf().trim()) {
        <p class="aviso">O resumo vai considerar os dois textos juntos: o colado e o do PDF.</p>
      }
      <div class="botoes">
        <button
          type="button"
          class="botao primario"
          [disabled]="resumindo() || !store.textoDaDefesa() || grandeDemais()"
          (click)="resumir()"
        >
          {{ resumindo() ? 'Resumindo…' : 'Resumir argumentos (IA)' }}
        </button>
        <span class="ajuda" [class.aviso]="grandeDemais()" [class.erro]="grandeDemais()">
          {{ tamanho() }} de {{ limite }} caracteres.
        </span>
      </div>
      @if (erro(); as mensagem) {
        <p class="aviso erro" role="alert">{{ mensagem }}</p>
      }
      @if (store.observacaoDoResumo(); as observacao) {
        <p class="aviso atencao">{{ observacao }}</p>
      }

      <h3>Argumentos para o voto</h3>
      <p class="ajuda">
        A IA só lista o que a defesa alega. Edite, reordene, exclua ou inclua itens.
      </p>
      <ol class="lista">
        @for (
          a of store.argumentos();
          track a.id;
          let i = $index, primeiro = $first, ultimo = $last
        ) {
          <li class="item">
            <div class="item-cabecalho">
              <span class="botoes">
                <strong>{{ i + 1 }}</strong>
                <span class="selo">{{ tipos[a.tipo] }}</span>
              </span>
              <span class="botoes">
                <button
                  type="button"
                  class="botao pequeno"
                  [disabled]="primeiro"
                  [attr.aria-label]="'Subir o argumento ' + (i + 1)"
                  (click)="store.moverArgumento(a.id, -1)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="botao pequeno"
                  [disabled]="ultimo"
                  [attr.aria-label]="'Descer o argumento ' + (i + 1)"
                  (click)="store.moverArgumento(a.id, 1)"
                >
                  ↓
                </button>
                <button type="button" class="botao pequeno" (click)="store.removerArgumento(a.id)">
                  Excluir
                </button>
              </span>
            </div>
            <textarea
              rows="2"
              [attr.aria-label]="'Argumento ' + (i + 1)"
              [value]="a.texto"
              (input)="alterar(a, $event)"
            ></textarea>
          </li>
        }
      </ol>
      <div class="botoes">
        <button type="button" class="botao" (click)="store.adicionarArgumento()">
          Incluir argumento
        </button>
      </div>
    </section>
  `,
})
export class SecaoDefesa {
  protected readonly store = inject(VotoStore);
  private readonly api = inject(ApiRelator);
  private readonly leitor = inject(LeitorPdf);
  protected readonly tipos = TIPOS;
  protected readonly limite = MAX_DEFESA;
  protected readonly valor = valorDe;
  protected readonly progresso = signal<Progresso | null>(null);
  protected readonly info = signal<string | null>(null);
  protected readonly resumindo = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly tamanho = computed(() => this.store.textoDaDefesa().length);
  protected readonly grandeDemais = computed(() => this.tamanho() > MAX_DEFESA);

  protected textoDoProgresso(): string {
    const p = this.progresso();
    if (!p) return '';
    return p.etapa === 'ocr'
      ? `OCR da página ${p.pagina} de ${p.total} (${Math.round(p.fracao * 100)}%)…`
      : `Lendo a página ${p.pagina} de ${p.total}…`;
  }

  protected async lerPdf(evento: Event): Promise<void> {
    const [arquivo] = arquivosDe(evento);
    if (!arquivo) return;
    this.erro.set(null);
    this.info.set(null);
    this.progresso.set({ pagina: 0, total: 0, etapa: 'texto', fracao: 0 });
    try {
      const lido = await this.leitor.extrairTexto(arquivo, (p) => this.progresso.set(p));
      this.store.defesaDoPdf.set(lido.texto);
      const ocr = lido.paginasComOcr > 0 ? `, ${lido.paginasComOcr} por OCR` : '';
      this.info.set(
        lido.texto
          ? `${arquivo.name}: ${lido.paginas} página(s)${ocr}.`
          : `${arquivo.name}: nenhum texto encontrado.`,
      );
    } catch (erro) {
      this.erro.set(`Não consegui ler o PDF: ${mensagemDeErro(erro)}`);
    } finally {
      this.progresso.set(null);
    }
  }

  protected async resumir(): Promise<void> {
    this.resumindo.set(true);
    this.erro.set(null);
    try {
      const resposta = await this.api.resumir(
        mascarar(this.store.textoDaDefesa()),
        mascarar(this.store.consideracoes()).slice(0, 10_000),
      );
      this.store.definirArgumentos(resposta.argumentos, resposta.observacao);
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.resumindo.set(false);
    }
  }

  protected alterar(a: ArgumentoEditavel, evento: Event): void {
    this.store.alterarArgumento(a.id, valorDe(evento));
  }
}
