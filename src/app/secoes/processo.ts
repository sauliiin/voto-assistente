import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { PEDIDOS } from '../dominio/cabecalho';
import { valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

const EXEMPLO = `Relator(a): NOME DO RELATOR
Protocolo n°: 31.00000000/2026-00 - DIRF-VN
Solicitante: NOME DO SOLICITANTE
Assunto: Cancelamento do(s) auto(s) n° 20260000000AN`;

@Component({
  selector: 'app-secao-processo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-processo">
      <header>
        <span class="numero" aria-hidden="true">1</span>
        <h2 id="titulo-processo">Dados do processo</h2>
      </header>
      <label class="campo largo">
        Cole relator, protocolo, solicitante e assunto
        <textarea
          rows="5"
          [placeholder]="exemplo"
          [value]="store.dadosDoProcesso()"
          (input)="store.dadosDoProcesso.set(valor($event))"
        ></textarea>
      </label>
      @if (store.dadosDoProcesso().trim()) {
        <dl class="lido" aria-label="Lido dos dados do processo">
          @for (c of campos(); track c.rotulo) {
            <dt>{{ c.rotulo }}</dt>
            <dd>
              @if (c.valor) {
                {{ c.valor }}
              } @else {
                <span class="selo atencao">não encontrado</span>
              }
            </dd>
          }
        </dl>
        <fieldset>
          <legend>Pedido</legend>
          @for (p of pedidos; track p.valor) {
            <label class="opcao">
              <input
                type="radio"
                name="pedido"
                [checked]="store.pedido() === p.valor"
                (change)="store.pedido.set(p.valor)"
              />
              {{ p.rotulo }}
            </label>
          }
        </fieldset>
        <p class="ajuda">
          @if (store.pedido()) {
            O pedido separa os precedentes de cancelamento dos de prazo na análise do mérito.
            Vírgulas, "e" e ponto final do assunto são postos automaticamente.
          } @else {
            Pedido não identificado no assunto: escolha acima para o mérito usar os precedentes
            certos.
          }
        </p>
      }
    </section>
  `,
})
export class SecaoProcesso {
  protected readonly store = inject(VotoStore);
  protected readonly valor = valorDe;
  protected readonly exemplo = EXEMPLO;
  protected readonly pedidos = PEDIDOS;

  protected readonly campos = computed(() => [
    { rotulo: 'Relator(a)', valor: this.store.relator() },
    { rotulo: 'Protocolo', valor: this.store.processo() },
    { rotulo: 'Solicitante', valor: this.store.interessado() },
    { rotulo: 'Assunto no voto', valor: this.store.assunto() },
  ]);
}
