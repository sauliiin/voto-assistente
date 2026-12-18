import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { GeradorDocx } from '../servicos/gerador-docx.service';
import { mensagemDeErro, valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

/**
 * "31.00000000/2026-00 - DIRF-VN" → "voto-31.00000000-2026-00.docx": só o número do protocolo, sem
 * caracteres que os sistemas de arquivo recusam.
 */
export function nomeDoArquivo(processo: string): string {
  const limpo = processo
    .split(' - ')[0]
    .trim()
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return `voto-${limpo || 'sem-processo'}.docx`;
}

@Component({
  selector: 'app-secao-gerar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-gerar">
      <header>
        <span class="numero" aria-hidden="true">8</span>
        <h2 id="titulo-gerar">Voto</h2>
      </header>
      <label class="campo junta">
        Junta
        <input
          type="text"
          placeholder="II"
          [value]="store.junta()"
          (input)="store.junta.set(valor($event))"
        />
      </label>
      <p class="ajuda">A junta fica guardada neste navegador para os próximos votos.</p>
      @if (store.pendencias().length > 0) {
        <div class="aviso atencao" role="status">
          Antes de gerar:
          <ul>
            @for (p of store.pendencias(); track p) {
              <li>{{ p }}</li>
            }
          </ul>
        </div>
      } @else {
        <p class="aviso ok" role="status">
          Tudo pronto. Revise o documento no Word antes de assinar.
        </p>
      }
      <div class="botoes">
        <button
          type="button"
          class="botao primario"
          [disabled]="!store.dadosDoTemplate() || gerando()"
          (click)="baixar()"
        >
          {{ gerando() ? 'Gerando…' : 'Baixar voto (.docx)' }}
        </button>
      </div>
      @if (erro(); as mensagem) {
        <p class="aviso erro" role="alert">{{ mensagem }}</p>
      }
    </section>
  `,
})
export class SecaoGerar {
  protected readonly store = inject(VotoStore);
  protected readonly valor = valorDe;
  private readonly gerador = inject(GeradorDocx);
  protected readonly gerando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected async baixar(): Promise<void> {
    const dados = this.store.dadosDoTemplate();
    if (!dados) return;
    this.gerando.set(true);
    this.erro.set(null);
    try {
      this.gerador.baixar(await this.gerador.gerar(dados), nomeDoArquivo(this.store.processo()));
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.gerando.set(false);
    }
  }
}
