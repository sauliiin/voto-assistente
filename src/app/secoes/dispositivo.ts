import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { OpcaoDispositivo } from '../dominio/voto';
import { VotoStore } from '../servicos/voto.store';

const ROTULOS: Record<OpcaoDispositivo, string> = {
  nao_conheco: 'Não conheço da defesa',
  nao_conheco_cancelo_de_oficio: 'Não conheço da defesa e cancelo auto(s) de ofício',
  defiro: 'Conheço e defiro (total ou parcialmente)',
  indefiro: 'Conheço e indefiro',
};

@Component({
  selector: 'app-secao-dispositivo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-dispositivo">
      <header>
        <span class="numero" aria-hidden="true">7</span>
        <h2 id="titulo-dispositivo">Mérito e dispositivo</h2>
      </header>
      <p class="ajuda">
        O mérito é seu: o site só oferece as opções que combinam com a admissibilidade da seção 5.
        {{
          store.podeConhecer()
            ? 'A defesa pode ser conhecida.'
            : 'Com o que foi informado, a defesa não é conhecida.'
        }}
      </p>
      <fieldset>
        <legend>Dispositivo</legend>
        @for (opcao of store.opcoesDeDispositivo(); track opcao) {
          <label class="opcao">
            <input
              type="radio"
              name="dispositivo"
              [checked]="store.dispositivo() === opcao"
              (change)="store.dispositivo.set(opcao)"
            />
            {{ rotulos[opcao] }}
          </label>
        }
      </fieldset>
      @if (pedeCancelados()) {
        <fieldset>
          <legend>Autos cancelados</legend>
          @for (auto of store.autos(); track auto.id; let i = $index) {
            <label class="opcao">
              <input
                type="checkbox"
                [checked]="auto.cancelar"
                (change)="store.alterarAuto(auto.id, { cancelar: marcado($event) })"
              />
              {{ auto.numero || 'Auto ' + (i + 1) }}
            </label>
          } @empty {
            <p class="ajuda">Nenhum auto informado.</p>
          }
        </fieldset>
      }
    </section>
  `,
})
export class SecaoDispositivo {
  protected readonly store = inject(VotoStore);
  protected readonly rotulos = ROTULOS;

  protected readonly pedeCancelados = computed(() => {
    const d = this.store.dispositivo();
    return d === 'defiro' || d === 'nao_conheco_cancelo_de_oficio';
  });

  protected marcado(evento: Event): boolean {
    return (evento.target as HTMLInputElement).checked;
  }
}
