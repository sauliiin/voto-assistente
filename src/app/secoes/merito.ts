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
import { ApiRelator, Decisao, Fundamento } from '../servicos/api-relator.service';
import { mensagemDeErro, valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

/** A API aceita até 8 argumentos e 10 mil caracteres de considerações. */
export const MAX_ARGUMENTOS = 8;
const MAX_CONSIDERACOES = 10_000;

/** "Mesmo tipo de argumento: 12 de 97 acolheram. Entre os 15 mais parecidos: 2. Maioria: rejeitar." */
export function evidencia(f: Fundamento): string {
  const partes = [`Precedentes com argumento igual: ${f.acolhidos} de ${f.precedentes} acolheram`];
  if (f.semelhantes > 0) {
    partes.push(`entre os ${f.semelhantes} mais parecidos com o caso, ${f.semelhantes_acolhidos}`);
  }
  return `${partes.join('; ')}. Maioria: ${f.tendencia === 'acolher' ? 'acolher' : 'rejeitar'}.`;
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
        A IA escreve um parágrafo para cada argumento, acolhendo ou rejeitando conforme a maioria
        dos precedentes com o mesmo pedido e a mesma infração, e compara a defesa e as considerações
        fiscais com as dos casos mais parecidos. A decisão é sua: mude o que precisar.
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
              : store.fundamentos().length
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
        <p class="aviso atencao">Os argumentos mudaram depois da fundamentação: escreva de novo.</p>
      }
      @if (store.avisoDosFundamentos(); as aviso) {
        <p class="aviso atencao">{{ aviso }}</p>
      }
      @if (erro(); as mensagem) {
        <p class="aviso erro" role="alert">{{ mensagem }}</p>
      }

      <ol class="lista">
        @for (f of store.fundamentos(); track $index; let i = $index) {
          <li class="item">
            <div class="item-cabecalho">
              <strong>{{ i + 1 }} - {{ f.argumento }}</strong>
              <span class="selo">{{ f.alvo === 'cancelamento' ? 'cancelamento' : 'prazo' }}</span>
            </div>
            <p class="ajuda">{{ evidencia(f) }}</p>
            <div
              class="botoes"
              role="radiogroup"
              [attr.aria-label]="'Decisão do argumento ' + (i + 1)"
            >
              @for (d of decisoes; track d.valor) {
                <label class="opcao">
                  <input
                    type="radio"
                    [name]="'decisao-' + i"
                    [checked]="f.decisao === d.valor"
                    (change)="decidir(i, d.valor)"
                  />
                  {{ d.rotulo }}
                </label>
              }
            </div>
            @if (f.diverge && f.motivo_divergencia) {
              <p class="aviso atencao">A IA divergiu da maioria: {{ f.motivo_divergencia }}</p>
            }
            @if (f.decisao !== f.decisaoDaIa) {
              <p class="aviso atencao">
                O parágrafo foi escrito para
                {{ f.decisaoDaIa === 'acolher' ? 'acolher' : 'rejeitar' }}: ajuste o texto.
              </p>
            }
            <textarea
              rows="5"
              [attr.aria-label]="'Parágrafo do argumento ' + (i + 1)"
              [value]="f.paragrafo"
              (input)="store.alterarFundamento(i, { paragrafo: valor($event) })"
            ></textarea>
            <div class="item-cabecalho">
              <label class="opcao">
                <input
                  type="checkbox"
                  [checked]="f.usar"
                  (change)="store.alterarFundamento(i, { usar: marcado($event) })"
                />
                Usar no voto
              </label>
              @if (f.fontes.length) {
                <details>
                  <summary>Precedentes usados ({{ f.fontes.length }})</summary>
                  <ul class="fontes">
                    @for (p of f.fontes; track p.id) {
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
            </div>
          </li>
        }
      </ol>
    </section>
  `,
  styles: `
    select {
      width: 100%;
      text-overflow: ellipsis;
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
  protected readonly evidencia = evidencia;
  protected readonly maxArgumentos = MAX_ARGUMENTOS;
  protected readonly decisoes: { valor: Decisao; rotulo: string }[] = [
    { valor: 'acolher', rotulo: 'Acolher' },
    { valor: 'rejeitar', rotulo: 'Rejeitar' },
  ];
  protected readonly escrevendo = signal(false);
  protected readonly erro = signal<string | null>(null);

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

  protected marcado(evento: Event): boolean {
    return (evento.target as HTMLInputElement).checked;
  }

  protected decidir(indice: number, decisao: Decisao): void {
    this.store.alterarFundamento(indice, { decisao });
  }

  protected async escrever(): Promise<void> {
    const pedido = this.store.pedido();
    if (!pedido || this.falta()) return;
    this.escrevendo.set(true);
    this.erro.set(null);
    const argumentos = this.store.argumentos();
    try {
      const resposta = await this.api.fundamentos({
        infracao: this.escolhida(),
        pedido,
        argumentos: argumentos
          .filter((a) => a.length >= 3)
          .slice(0, MAX_ARGUMENTOS)
          .map((a) => mascarar(a).slice(0, 1500)),
        consideracoes: mascarar(this.store.consideracoes()).slice(0, MAX_CONSIDERACOES),
      });
      this.store.definirFundamentos(resposta, argumentos);
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.escrevendo.set(false);
    }
  }
}
