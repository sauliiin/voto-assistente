import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { formatarData } from '../dominio/datas';
import { ehAutoDeNotificacao } from '../dominio/prorrogacao';
import { OpcaoDispositivo } from '../dominio/voto';
import { AutoEditavel, VotoStore } from '../servicos/voto.store';

type DecisaoDoAuto = 'manter' | 'cancelar' | 'prorrogar';

const ROTULOS: Record<OpcaoDispositivo, string> = {
  nao_conheco: 'Não conheço da defesa',
  nao_conheco_cancelo_de_oficio: 'Não conheço da defesa e cancelo auto(s) de ofício',
  defiro: 'Conheço e defiro (cancelamento ou prazo, total ou parcialmente)',
  indefiro: 'Conheço e indefiro',
};

@Component({
  selector: 'app-secao-dispositivo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-dispositivo">
      <header>
        <span class="numero" aria-hidden="true">8</span>
        <h2 id="titulo-dispositivo">Dispositivo</h2>
      </header>
      <p class="ajuda">
        Vem das decisões da seção 7 e pode ser mudado aqui. Só aparecem as opções que combinam com a
        admissibilidade da seção 5.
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
      @if (store.dispositivo() === 'defiro') {
        <fieldset>
          <legend>Cada auto</legend>
          @for (auto of store.autos(); track auto.id; let i = $index) {
            <div class="auto-decisao" role="radiogroup" [attr.aria-label]="nome(auto.numero, i)">
              <strong>{{ nome(auto.numero, i) }}</strong>
              @for (o of opcoesDoAuto(auto); track o.valor) {
                <label class="opcao">
                  <input
                    type="radio"
                    [name]="'auto-' + auto.id"
                    [checked]="decisaoDoAuto(auto) === o.valor"
                    (change)="decidir(auto, o.valor)"
                  />
                  {{ o.rotulo }}
                </label>
              }
              @if (decisaoDoAuto(auto) === 'prorrogar') {
                <label class="opcao">
                  por
                  <input
                    type="number"
                    min="1"
                    max="365"
                    class="dias"
                    [attr.aria-label]="'Dias de prorrogação do ' + nome(auto.numero, i)"
                    [value]="auto.prorrogar || ''"
                    (input)="dias(auto, $event)"
                  />
                  dias
                </label>
                <p class="ajuda periodo">{{ periodo(auto) }}</p>
              }
            </div>
          }
        </fieldset>
      }
      @if (store.dispositivo() === 'nao_conheco_cancelo_de_oficio') {
        <fieldset>
          <legend>Autos cancelados</legend>
          @for (auto of store.autos(); track auto.id; let i = $index) {
            <label class="opcao">
              <input
                type="checkbox"
                [checked]="auto.cancelar"
                (change)="
                  store.alterarAuto(auto.id, { cancelar: marcado($event), prorrogar: null })
                "
              />
              {{ nome(auto.numero, i) }}
            </label>
          } @empty {
            <p class="ajuda">Nenhum auto informado.</p>
          }
        </fieldset>
      }
    </section>
  `,
  styles: `
    .auto-decisao {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--s-2) var(--s-4);
      padding: var(--s-2) 0;
      border-bottom: 1px solid var(--line);
    }
    .auto-decisao strong {
      flex: 1 1 100%;
    }
    .periodo {
      flex: 1 1 100%;
      margin: 0;
    }
    .opcao input.dias {
      width: 80px;
      margin-top: 0;
    }
  `,
})
export class SecaoDispositivo {
  protected readonly store = inject(VotoStore);
  protected readonly rotulos = ROTULOS;

  protected readonly opcoes: { valor: DecisaoDoAuto; rotulo: string }[] = [
    { valor: 'manter', rotulo: 'Manter' },
    { valor: 'cancelar', rotulo: 'Cancelar' },
    { valor: 'prorrogar', rotulo: 'Prorrogar o prazo' },
  ];

  /** "Prorrogar o prazo" só no auto de notificação (AN): só ele tem prazo para cumprimento. */
  protected opcoesDoAuto(auto: AutoEditavel): { valor: DecisaoDoAuto; rotulo: string }[] {
    return ehAutoDeNotificacao(auto.numero)
      ? this.opcoes
      : this.opcoes.filter((o) => o.valor !== 'prorrogar');
  }

  /** "Prazo do auto: 15 dias, de 11/10/2026 a 26/10/2026. Prorrogação: de 27/10/2026 a 26/04/2027." */
  protected periodo(auto: AutoEditavel): string {
    const p = this.store.prorrogacoes().get(auto.id);
    if (p) {
      const doAuto =
        p.prazoDoAuto === 0
          ? `imediato, vencido em ${formatarData(p.fimDoAuto)}`
          : `${p.prazoDoAuto} dias, de ${formatarData(p.inicioDoAuto)} a ${formatarData(p.fimDoAuto)}`;
      return (
        `Prazo do auto: ${doAuto}. Prorrogação: de ${formatarData(p.inicio)} a ` +
        `${formatarData(p.fim)}.`
      );
    }
    if (!this.store.ciencia())
      return 'Informe a data da ciência (seção 5) para calcular o período.';
    if (auto.prazoCumprimento === null) {
      return 'Informe, na seção 2, o prazo para cumprimento das exigências do auto.';
    }
    return 'Informe os dias de prorrogação.';
  }

  protected nome(numero: string, i: number): string {
    return numero ? `Auto ${numero}` : `Auto ${i + 1}`;
  }

  protected decisaoDoAuto(auto: AutoEditavel): DecisaoDoAuto {
    if (auto.cancelar) return 'cancelar';
    return auto.prorrogar === null ? 'manter' : 'prorrogar';
  }

  protected decidir(auto: AutoEditavel, decisao: DecisaoDoAuto): void {
    this.store.alterarAuto(auto.id, {
      cancelar: decisao === 'cancelar',
      prorrogar: decisao === 'prorrogar' ? (this.store.diasSugeridos() ?? 0) : null,
    });
  }

  protected dias(auto: AutoEditavel, evento: Event): void {
    const n = Number((evento.target as HTMLInputElement).value);
    this.store.alterarAuto(auto.id, { prorrogar: Number.isInteger(n) && n > 0 ? n : 0 });
  }

  protected marcado(evento: Event): boolean {
    return (evento.target as HTMLInputElement).checked;
  }
}
