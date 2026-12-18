import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

@Component({
  selector: 'app-secao-processo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-processo">
      <header>
        <span class="numero" aria-hidden="true">1</span>
        <h2 id="titulo-processo">Processo</h2>
      </header>
      <div class="campos">
        <label class="campo">
          Número do processo
          <input
            type="text"
            [value]="store.processo()"
            (input)="store.processo.set(valor($event))"
          />
        </label>
        <label class="campo">
          Interessado
          <input
            type="text"
            [value]="store.interessado()"
            (input)="store.interessado.set(valor($event))"
          />
        </label>
        <label class="campo">
          Assunto
          <input
            type="text"
            placeholder="Em branco: Cancelamento do auto nº …"
            [value]="store.assunto()"
            (input)="store.assunto.set(valor($event))"
          />
        </label>
        <label class="campo">
          Junta
          <input
            type="text"
            placeholder="II"
            [value]="store.junta()"
            (input)="store.junta.set(valor($event))"
          />
        </label>
        <label class="campo">
          Relator
          <input type="text" [value]="store.relator()" (input)="store.relator.set(valor($event))" />
        </label>
      </div>
      <p class="ajuda">
        A junta e o nome do relator ficam guardados neste navegador para os próximos votos.
      </p>
    </section>
  `,
})
export class SecaoProcesso {
  protected readonly store = inject(VotoStore);
  protected readonly valor = valorDe;
}
