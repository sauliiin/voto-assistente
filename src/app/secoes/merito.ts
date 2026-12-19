import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';

import { formatarData } from '../dominio/datas';
import { mascarar } from '../dominio/mascara';
import { ApiRelator, DecisaoDoPedido } from '../servicos/api-relator.service';
import { mensagemDeErro, valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

/** A API aceita até 8 argumentos e 10 mil caracteres de considerações. */
export const MAX_ARGUMENTOS = 8;
const MAX_CONSIDERACOES = 10_000;

const SUGESTAO = {
  cancelamento: { acolher: 'cancelar o auto', rejeitar: 'manter o auto' },
  prazo: { acolher: 'prorrogar o prazo', rejeitar: 'negar a prorrogação' },
} as const;

/** "Cancelamento: 5 dos 15 votos com considerações fiscais mais parecidas acolheram. Sugestão: manter o auto." */
export function resumoDaDecisao(d: DecisaoDoPedido): string {
  const pedido = d.alvo === 'cancelamento' ? 'Cancelamento' : 'Prazo';
  const base =
    d.semelhantes > 0
      ? `${d.semelhantes_acolhidos} dos ${d.semelhantes} votos com considerações fiscais mais parecidas acolheram`
      : `${d.acolhidos} dos ${d.votos} votos com o mesmo pedido e a mesma infração acolheram`;
  return `${pedido}: ${base}. Sugestão: ${SUGESTAO[d.alvo][d.decisao]}.`;
}

/** [1, 2, 6] → "1, 2 e 6". */
export function listar(numeros: number[]): string {
  if (numeros.length <= 1) return numeros.join('');
  return `${numeros.slice(0, -1).join(', ')} e ${numeros[numeros.length - 1]}`;
}

@Component({
  selector: 'app-secao-merito',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-merito">
      <header>
        <span class="numero" aria-hidden="true">7</span>
        <h2 id="titulo-merito">Mérito</h2>
      </header>
      <p class="ajuda">
        Antes da IA, o site compara os argumentos e as considerações fiscais com os precedentes do
        mesmo pedido e da mesma infração. A IA recebe só o que tem precedente igual ou parecido e
        escreve a fundamentação num único texto. A decisão vai para o dispositivo (seção 8), onde
        pode ser mudada.
      </p>
      @if (infracoes().length > 1) {
        <label class="campo">
          Infração
          <select [value]="escolhida()" (change)="escolhida.set(valor($event))">
            @for (infracao of infracoes(); track infracao) {
              <option [value]="infracao">{{ infracao }}</option>
            }
          </select>
        </label>
      }
      <div class="botoes">
        <button
          type="button"
          class="botao primario"
          [disabled]="!!falta() || escrevendo()"
          (click)="escrever()"
        >
          {{
            escrevendo()
              ? 'Escrevendo…'
              : store.analiseDoMerito()
                ? 'Escrever de novo (IA)'
                : 'Escrever fundamentação (IA)'
          }}
        </button>
        @if (falta(); as motivo) {
          <span class="ajuda">{{ motivo }}</span>
        }
      </div>
      @if (store.argumentos().length > maxArgumentos) {
        <p class="aviso atencao">
          Só os {{ maxArgumentos }} primeiros argumentos vão para a IA; junte os parecidos.
        </p>
      }
      @if (store.fundamentosDesatualizados()) {
        <p class="aviso atencao">
          Os argumentos ou as considerações mudaram depois da fundamentação: escreva de novo.
        </p>
      }
      @if (store.avisoDosFundamentos(); as aviso) {
        <p class="aviso atencao">{{ aviso }}</p>
      }
      @if (erro(); as mensagem) {
        <p class="aviso erro" role="alert">{{ mensagem }}</p>
      }

      @if (store.analiseDoMerito(); as analise) {
        <ul class="resumo">
          @for (d of analise.decisoes; track d.alvo) {
            <li>{{ resumo(d) }}</li>
          }
          @if (enfrentados().length) {
            <li>Argumentos enfrentados no texto: {{ listar(enfrentados()) }}.</li>
          }
          @if (semIgual().length) {
            <li>Sem precedente igual (não foram à IA): {{ listar(semIgual()) }}.</li>
          }
        </ul>
        @if (analise.motivo_divergencia) {
          <p class="aviso atencao">A IA divergiu da maioria: {{ analise.motivo_divergencia }}</p>
        }
      }
      @if (store.analiseDoMerito() || store.fundamentacao()) {
        <label class="campo">
          Fundamentação
          <textarea
            [rows]="linhas()"
            [value]="store.fundamentacao()"
            (input)="store.fundamentacao.set(valor($event))"
          ></textarea>
          <span class="ajuda">
            Edite à vontade. Cada parágrafo entra no voto depois de "Quanto ao mérito…".
          </span>
        </label>
      }
      @if (store.analiseDoMerito()?.fontes?.length) {
        <details>
          <summary>Precedentes usados ({{ store.analiseDoMerito()!.fontes.length }})</summary>
          <ul class="fontes">
            @for (p of store.analiseDoMerito()!.fontes; track p.id) {
              <li>
                @if (p.drive_view_url) {
                  <a [href]="p.drive_view_url" target="_blank" rel="noopener">{{
                    p.protocolo || p.file_id
                  }}</a>
                } @else {
                  {{ p.protocolo || p.file_id }}
                }
                · {{ p.data ? formatar(p.data) : '' }} · {{ p.desfecho }}
              </li>
            }
          </ul>
        </details>
      }
    </section>
  `,
  styles: `
    select {
      width: 100%;
      text-overflow: ellipsis;
    }
    .resumo {
      margin: 0;
      padding-left: var(--s-4);
      color: var(--muted);
      font-size: 14px;
    }
    .fontes {
      margin: var(--s-1) 0 0;
      padding-left: var(--s-4);
      font-size: 14px;
    }
    a {
      overflow-wrap: anywhere;
    }
  `,
})
export class SecaoMerito {
  protected readonly store = inject(VotoStore);
  private readonly api = inject(ApiRelator);
  protected readonly valor = valorDe;
  protected readonly formatar = formatarData;
  protected readonly resumo = resumoDaDecisao;
  protected readonly listar = listar;
  protected readonly maxArgumentos = MAX_ARGUMENTOS;
  protected readonly escrevendo = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly enfrentados = computed(() =>
    (this.store.analiseDoMerito()?.argumentos ?? []).filter((a) => a.enfrentado).map((a) => a.n),
  );
  protected readonly semIgual = computed(() =>
    (this.store.analiseDoMerito()?.argumentos ?? []).filter((a) => !a.igual).map((a) => a.n),
  );

  /** Altura do campo: as linhas do texto, contando a quebra das longas (~95 caracteres). */
  protected readonly linhas = computed(() => {
    const total = this.store
      .fundamentacao()
      .split('\n')
      .reduce((soma, linha) => soma + Math.max(1, Math.ceil(linha.length / 95)), 0);
    return Math.min(Math.max(total, 6), 24);
  });

  protected readonly infracoes = computed(() => [
    ...new Set(
      this.store
        .autos()
        .map((a) => a.infracao.trim())
        .filter(Boolean),
    ),
  ]);

  protected readonly escolhida = linkedSignal<string[], string>({
    source: this.infracoes,
    computation: (lista, anterior) =>
      anterior && lista.includes(anterior.value) ? anterior.value : (lista[0] ?? ''),
  });

  /** O que falta para pedir a fundamentação, ou null. */
  protected readonly falta = computed(() => {
    if (!this.store.pedido()) return 'Cole na seção 1 o assunto com o pedido.';
    if (!this.escolhida()) return 'Inclua o auto com a infração.';
    if (this.store.argumentos().length === 0) return 'Inclua os argumentos da defesa.';
    if (this.store.trechosPendentes().length > 0) {
      return 'Revise antes os trechos a ocultar nas considerações.';
    }
    return null;
  });

  protected async escrever(): Promise<void> {
    const pedido = this.store.pedido();
    if (!pedido || this.falta()) return;
    this.escrevendo.set(true);
    this.erro.set(null);
    try {
      const resposta = await this.api.fundamentos({
        infracao: this.escolhida(),
        pedido,
        argumentos: this.store
          .argumentos()
          .filter((a) => a.length >= 3)
          .slice(0, MAX_ARGUMENTOS)
          .map((a) => mascarar(a).slice(0, 1500)),
        consideracoes: mascarar(this.store.consideracoes()).slice(0, MAX_CONSIDERACOES),
      });
      this.store.definirFundamentos(resposta);
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.escrevendo.set(false);
    }
  }
}
