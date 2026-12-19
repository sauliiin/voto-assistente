import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';

import { mascarar } from '../dominio/mascara';
import { ApiRelator, MotivoOcultar } from '../servicos/api-relator.service';
import { AcessoService } from '../servicos/acesso.service';
import { mensagemDeErro, valorDe } from '../servicos/mensagens';
import { MARCADOR, TrechoEmRevisao, VotoStore } from '../servicos/voto.store';

export const MAX_CONSIDERACOES = 10_000;

const MOTIVOS: Record<MotivoOcultar, string> = {
  denunciante: 'denunciante',
  fiscal: 'fiscal',
  servidor: 'servidor',
};

@Component({
  selector: 'app-secao-consideracoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-consideracoes">
      <header>
        <span class="numero" aria-hidden="true">3</span>
        <h2 id="titulo-consideracoes">Considerações fiscais</h2>
      </header>
      <label class="campo">
        Fiscal responsável pela vistoria (citado no voto)
        <input
          type="text"
          placeholder="Nome do fiscal; vazio, o voto sai com XXXXXX"
          [value]="store.fiscal()"
          (input)="store.fiscal.set(valor($event))"
        />
      </label>
      <label class="campo">
        {{
          acesso.buscaNoSif()
            ? 'Considerações fiscais (vêm do SIF; pode colar ou corrigir)'
            : 'Cole as considerações fiscais'
        }}
        <textarea rows="8" [value]="store.consideracoes()" (input)="digitar($event)"></textarea>
      </label>
      @if (grandeDemais()) {
        <p class="aviso erro">
          {{ store.consideracoes().length }} de {{ limite }} caracteres: encurte o texto.
        </p>
      }
      @if (procurando()) {
        <p class="ajuda" role="status">Procurando dados do denunciante e de servidores…</p>
      }
      @for (aviso of avisos(); track $index) {
        <p class="aviso atencao">{{ aviso }}</p>
      }
      @if (erro(); as mensagem) {
        <p class="aviso erro" role="alert">{{ mensagem }}</p>
      }

      @if (store.trechos().length > 0) {
        <div class="item" role="group" aria-labelledby="titulo-trechos">
          <h3 id="titulo-trechos">Trechos a ocultar</h3>
          <p class="ajuda">
            Aceite, corrija ou descarte cada sugestão. Os aceitos viram {{ marcador }} quando você
            aplicar.
          </p>
          <ul class="lista">
            @for (t of store.trechos(); track t.id) {
              <li class="item-cabecalho">
                <input
                  type="text"
                  [attr.aria-label]="'Trecho sugerido (' + motivos[t.motivo] + ')'"
                  [value]="t.trecho"
                  (change)="store.decidirTrecho(t.id, t.estado, valor($event))"
                />
                <span class="selo">{{ motivos[t.motivo] }}</span>
                @if (!existe(t)) {
                  <span class="selo atencao">não está no texto</span>
                }
                <span class="botoes">
                  <button
                    type="button"
                    class="botao pequeno"
                    [class.primario]="t.estado === 'aceito'"
                    [attr.aria-pressed]="t.estado === 'aceito'"
                    (click)="store.decidirTrecho(t.id, 'aceito')"
                  >
                    Ocultar
                  </button>
                  <button
                    type="button"
                    class="botao pequeno"
                    [class.primario]="t.estado === 'descartado'"
                    [attr.aria-pressed]="t.estado === 'descartado'"
                    (click)="store.decidirTrecho(t.id, 'descartado')"
                  >
                    Manter no texto
                  </button>
                </span>
              </li>
            }
          </ul>
          <div class="botoes">
            <button
              type="button"
              class="botao primario"
              [disabled]="!podeAplicar()"
              (click)="store.aplicarOcultacao()"
            >
              Aplicar
            </button>
            @if (store.trechosPendentes().length > 0) {
              <span class="ajuda"
                >{{ store.trechosPendentes().length }} trecho(s) sem decisão.</span
              >
            }
          </div>
        </div>
      }
      <form class="botoes" (submit)="incluirTrecho($event, novo.value); novo.value = ''">
        <label class="visualmente-oculto" for="novo-trecho">Outro trecho para ocultar</label>
        <input
          #novo
          id="novo-trecho"
          type="text"
          placeholder="Outro trecho para ocultar (nome, endereço…)"
        />
        <button type="submit" class="botao pequeno">Incluir</button>
      </form>
    </section>
  `,
  styles: `
    .item-cabecalho input {
      flex: 1 1 260px;
    }
    form.botoes input {
      flex: 1 1 260px;
      width: auto;
    }
  `,
})
export class SecaoConsideracoes {
  protected readonly store = inject(VotoStore);
  protected readonly acesso = inject(AcessoService);
  private readonly api = inject(ApiRelator);
  protected readonly marcador = MARCADOR;
  protected readonly motivos = MOTIVOS;
  protected readonly limite = MAX_CONSIDERACOES;
  protected readonly valor = valorDe;
  protected readonly procurando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly avisos = signal<string[]>([]);

  protected readonly grandeDemais = computed(
    () => this.store.consideracoes().length > MAX_CONSIDERACOES,
  );
  protected readonly podeAplicar = computed(() =>
    this.store.trechos().some((t) => t.estado !== 'pendente'),
  );

  constructor() {
    // Considerações vindas do SIF: procura os trechos a ocultar, como ao colar.
    effect(() => {
      if (this.store.pedidosDeSugestao() > 0) {
        untracked(() => void this.sugerir());
      }
    });
  }

  protected existe(t: TrechoEmRevisao): boolean {
    return this.store.consideracoes().includes(t.trecho);
  }

  /**
   * Ao colar, CPF, telefone e e-mail viram marcadores aqui mesmo e o texto vai à IA, que só sugere
   * os trechos a ocultar; o relator decide cada um.
   */
  protected digitar(evento: Event): void {
    this.store.consideracoes.set(valorDe(evento));
    const colado = evento instanceof InputEvent && evento.inputType === 'insertFromPaste';
    if (colado && this.store.consideracoes().trim() && !this.grandeDemais()) {
      void this.sugerir();
    }
  }

  private async sugerir(): Promise<void> {
    this.procurando.set(true);
    this.erro.set(null);
    this.avisos.set([]);
    const texto = mascarar(this.store.consideracoes());
    this.store.consideracoes.set(texto);
    try {
      const resposta = await this.api.anonimizar(texto);
      this.store.sugerirTrechos(resposta.ocultar);
      if (resposta.ocultar.length === 0) {
        this.avisos.set(['A IA não sugeriu trechos. Confira o texto mesmo assim.']);
      }
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.procurando.set(false);
    }
  }

  protected incluirTrecho(evento: Event, trecho: string): void {
    evento.preventDefault();
    this.store.sugerirTrechos([{ trecho: trecho.trim(), motivo: 'denunciante' }]);
  }
}
