import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';

import { Pedido } from '../dominio/cabecalho';
import { formatarData } from '../dominio/datas';
import {
  ApiRelator,
  CasoPrecedente,
  GrupoResultado,
  Painel,
  Precedentes,
} from '../servicos/api-relator.service';
import { mensagemDeErro, valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

export const FILTROS: { grupo: GrupoResultado; rotulo: string; classe: string }[] = [
  { grupo: 'deferido', rotulo: 'deferidas', classe: 'ok' },
  { grupo: 'indeferido', rotulo: 'indeferidas', classe: 'erro' },
  { grupo: 'nao_conhecido', rotulo: 'não conhecidas', classe: '' },
];

const PEDIDOS: Record<Pedido, string> = {
  cancelamento: 'cancelamento',
  prazo: 'prazo',
  ambos: 'cancelamento e prazo',
};

/** "12 de 40 (30%)"; sem votos, "nenhum voto". */
export function proporcao(acolhidos: number, votos: number): string {
  return votos === 0
    ? 'nenhum voto'
    : `${acolhidos} de ${votos} (${Math.round((acolhidos / votos) * 100)}%)`;
}

/** Clicar no filtro ativo volta a mostrar todos. */
export function alternarFiltro(
  atual: GrupoResultado | null,
  clicado: GrupoResultado,
): GrupoResultado | null {
  return atual === clicado ? null : clicado;
}

@Component({
  selector: 'app-secao-precedentes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-precedentes">
      <header>
        <span class="numero" aria-hidden="true">6</span>
        <h2 id="titulo-precedentes">Precedentes</h2>
      </header>
      <p class="ajuda">
        Só votos de 1ª instância com o mesmo pedido e a mesma infração. Nada daqui entra no voto.
      </p>
      @if (!store.pedido()) {
        <p class="ajuda">
          Cole na seção 1 o assunto com o pedido (cancelamento ou prazo) para buscar.
        </p>
      } @else if (infracoes().length === 0) {
        <p class="ajuda">Inclua um auto com a infração para buscar.</p>
      } @else {
        <div class="botoes">
          <label class="visualmente-oculto" for="infracao-precedentes">Infração</label>
          <select
            id="infracao-precedentes"
            [value]="escolhida()"
            (change)="escolhida.set(valor($event))"
          >
            @for (infracao of infracoes(); track infracao) {
              <option [value]="infracao">{{ infracao }}</option>
            }
          </select>
          <button type="button" class="botao" [disabled]="buscando()" (click)="buscar(null)">
            {{ buscando() && !resultado() ? 'Buscando…' : 'Buscar precedentes' }}
          </button>
        </div>
      }
      @if (erro(); as mensagem) {
        <p class="aviso erro" role="alert">{{ mensagem }}</p>
      }
      @if (resultado(); as r) {
        <p class="filtros">
          <span
            >Pedido de <strong>{{ pedidos[pedidoBuscado()] }}</strong>:</span
          >
          @for (f of filtros; track f.grupo) {
            <button
              type="button"
              [class]="'selo ' + f.classe"
              [class.ativo]="r.filtro === f.grupo"
              [attr.aria-pressed]="r.filtro === f.grupo"
              [disabled]="buscando()"
              (click)="filtrar(f.grupo)"
            >
              {{ r.contagem[f.grupo] }} {{ f.rotulo }}
            </button>
          }
        </p>

        @for (painel of r.paineis; track painel.alvo) {
          <div class="item">
            <h3>{{ tituloDoPainel(painel) }}</h3>
            @if (painel.dias_mais_comuns) {
              <p class="ajuda">Prorrogação mais concedida: {{ painel.dias_mais_comuns }} dias.</p>
            }
            @if (painel.argumentos.length > 0) {
              <table>
                <caption class="visualmente-oculto">
                  Argumentos mais comuns e quanto cada um foi acolhido
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Argumento mais comum</th>
                    <th scope="col">Acolhido</th>
                    <th scope="col">Exemplo</th>
                  </tr>
                </thead>
                <tbody>
                  @for (a of painel.argumentos; track a.tipo) {
                    <tr>
                      <td>{{ a.rotulo }}</td>
                      <td>{{ proporcao(a.acolhidos, a.votos) }}</td>
                      <td>
                        @if (a.exemplo?.drive_view_url; as url) {
                          <a [href]="url" target="_blank" rel="noopener">{{
                            a.exemplo?.desfecho
                          }}</a>
                        } @else {
                          {{ a.exemplo?.desfecho ?? '—' }}
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </div>
        }

        <h3>
          {{ r.filtro ? filtroAtivo() + ': ' : '' }}{{ r.total }}
          {{ r.total === 1 ? 'voto' : 'votos' }}, dos mais recentes
        </h3>
        <ul class="lista">
          @for (caso of casos(); track caso.file_id) {
            <li class="item-cabecalho">
              @if (caso.drive_view_url) {
                <a [href]="caso.drive_view_url" target="_blank" rel="noopener">{{
                  caso.protocolo || caso.file_id
                }}</a>
              } @else {
                <span>{{ caso.protocolo || caso.file_id }}</span>
              }
              <span class="ajuda">{{ descricao(caso) }}</span>
            </li>
          } @empty {
            <li class="ajuda">Nenhum voto neste filtro.</li>
          }
        </ul>
        @if (casos().length < r.total) {
          <div class="botoes">
            <button
              type="button"
              class="botao pequeno"
              [disabled]="buscando()"
              (click)="maisCasos()"
            >
              {{ buscando() ? 'Carregando…' : 'Mostrar mais (' + (r.total - casos().length) + ')' }}
            </button>
          </div>
        }
      }
    </section>
  `,
  styles: `
    select {
      flex: 1 1 320px;
      width: auto;
      min-width: 0;
      max-width: 100%;
      text-overflow: ellipsis;
    }
    a {
      overflow-wrap: anywhere;
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--s-2);
    }
    button.selo {
      border: 1px solid transparent;
      cursor: pointer;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
    }
    button.selo:hover:not(:disabled) {
      border-color: currentColor;
    }
    button.selo.ativo {
      border-color: currentColor;
      box-shadow: inset 0 0 0 1px currentColor;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
    }
    th,
    td {
      text-align: left;
      padding: var(--s-1) var(--s-2);
      border-bottom: 1px solid var(--line);
      vertical-align: top;
    }
    th {
      font-weight: 600;
      color: var(--ink-2);
    }
  `,
})
export class SecaoPrecedentes {
  protected readonly store = inject(VotoStore);
  private readonly api = inject(ApiRelator);
  protected readonly valor = valorDe;
  protected readonly filtros = FILTROS;
  protected readonly pedidos = PEDIDOS;
  protected readonly proporcao = proporcao;
  protected readonly buscando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly resultado = signal<Precedentes | null>(null);
  protected readonly casos = signal<CasoPrecedente[]>([]);
  /** Infração e pedido da última busca: o filtro e "mostrar mais" repetem os mesmos. */
  private readonly buscado = signal<{ infracao: string; pedido: Pedido } | null>(null);
  protected readonly pedidoBuscado = computed(() => this.buscado()?.pedido ?? 'cancelamento');

  protected readonly infracoes = computed(() => [
    ...new Set(
      this.store
        .autos()
        .map((a) => a.infracao.trim())
        .filter(Boolean),
    ),
  ]);

  /** A infração escolhida; se ela sair da lista, volta para a primeira. */
  protected readonly escolhida = linkedSignal<string[], string>({
    source: this.infracoes,
    computation: (lista, anterior) =>
      anterior && lista.includes(anterior.value) ? anterior.value : (lista[0] ?? ''),
  });

  protected readonly filtroAtivo = computed(() => {
    const filtro = this.resultado()?.filtro;
    const rotulo = FILTROS.find((f) => f.grupo === filtro)?.rotulo ?? '';
    return rotulo.charAt(0).toUpperCase() + rotulo.slice(1);
  });

  protected tituloDoPainel(painel: Painel): string {
    const alvo = painel.alvo === 'cancelamento' ? 'Cancelamento' : 'Prorrogação de prazo';
    return `${alvo}: acolhido em ${proporcao(painel.acolhidos, painel.votos)} dos votos com mérito analisado`;
  }

  protected descricao(caso: CasoPrecedente): string {
    const resultado = caso.resultado ?? FILTROS.find((f) => f.grupo === caso.grupo)?.rotulo ?? '';
    return [caso.data ? formatarData(caso.data) : '', resultado].filter(Boolean).join(' · ');
  }

  /** Nova busca com a infração escolhida e o pedido do assunto. */
  protected async buscar(filtro: GrupoResultado | null): Promise<void> {
    const pedido = this.store.pedido();
    const infracao = this.escolhida();
    if (!pedido || !infracao) return;
    this.buscado.set({ infracao, pedido });
    await this.carregar(filtro, 0);
  }

  protected async filtrar(grupo: GrupoResultado): Promise<void> {
    await this.carregar(alternarFiltro(this.resultado()?.filtro ?? null, grupo), 0);
  }

  protected async maisCasos(): Promise<void> {
    await this.carregar(this.resultado()?.filtro ?? null, this.casos().length);
  }

  private async carregar(filtro: GrupoResultado | null, inicio: number): Promise<void> {
    const buscado = this.buscado();
    if (!buscado) return;
    this.buscando.set(true);
    this.erro.set(null);
    try {
      const r = await this.api.precedentes(buscado.infracao, buscado.pedido, filtro, inicio);
      this.resultado.set(r);
      this.casos.update((anteriores) => (inicio === 0 ? r.casos : [...anteriores, ...r.casos]));
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.buscando.set(false);
    }
  }
}
