import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';

import { formatarData } from '../dominio/datas';
import { ApiRelator, Precedentes } from '../servicos/api-relator.service';
import { mensagemDeErro, valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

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
        Só para consulta: decisões do acervo público das Juntas com as mesmas palavras da infração.
        Nada daqui entra no voto.
      </p>
      @if (infracoes().length > 0) {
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
          <button type="button" class="botao" [disabled]="buscando()" (click)="buscar()">
            {{ buscando() ? 'Buscando…' : 'Buscar precedentes' }}
          </button>
        </div>
      } @else {
        <p class="ajuda">Inclua um auto com a infração para buscar.</p>
      }
      @if (erro(); as mensagem) {
        <p class="aviso erro" role="alert">{{ mensagem }}</p>
      }
      @if (resultado(); as r) {
        <p>
          Busca por <strong>{{ r.consulta }}</strong>:
          <span class="selo ok">{{ r.contagem.deferido }} deferidas</span>
          <span class="selo erro">{{ r.contagem.indeferido }} indeferidas</span>
          <span class="selo">{{ r.contagem.nao_conhecido }} não conhecidas</span>
        </p>
        <ul class="lista">
          @for (caso of r.casos; track caso.file_id) {
            <li class="item-cabecalho">
              @if (caso.drive_view_url) {
                <a [href]="caso.drive_view_url" target="_blank" rel="noopener">{{
                  caso.nome_arquivo
                }}</a>
              } @else {
                <span>{{ caso.nome_arquivo }}</span>
              }
              <span class="ajuda">
                {{ caso.instancia }}{{ caso.data ? ' · ' + formatar(caso.data) : ''
                }}{{ caso.resultado ? ' · ' + caso.resultado : '' }}
              </span>
            </li>
          } @empty {
            <li class="ajuda">Nenhuma decisão com essas palavras.</li>
          }
        </ul>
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
    p .selo {
      margin-left: var(--s-1);
    }
  `,
})
export class SecaoPrecedentes {
  private readonly store = inject(VotoStore);
  private readonly api = inject(ApiRelator);
  protected readonly valor = valorDe;
  protected readonly formatar = formatarData;
  protected readonly buscando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly resultado = signal<Precedentes | null>(null);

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

  protected async buscar(): Promise<void> {
    const infracao = this.escolhida();
    if (!infracao) return;
    this.buscando.set(true);
    this.erro.set(null);
    try {
      this.resultado.set(await this.api.precedentes(infracao));
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.buscando.set(false);
    }
  }
}
