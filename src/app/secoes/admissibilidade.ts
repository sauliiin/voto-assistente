import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { DataIso, ehDataIso, formatarData } from '../dominio/datas';
import {
  PERGUNTAS,
  RespostasLegitimidade,
  SituacaoLegitimidade,
  perguntasVisiveis,
  responder,
} from '../dominio/legitimidade';
import { valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

const CHAVES: (keyof RespostasLegitimidade)[] = [
  'peloAutuado',
  'comprovouPoderes',
  'comprovouVinculo',
];

const SITUACOES: Record<SituacaoLegitimidade, { texto: string; classe: string }> = {
  pendente: { texto: 'Responda às perguntas', classe: '' },
  legitima: { texto: 'Defesa legítima', classe: 'ok' },
  regular: { texto: 'Representação regular', classe: 'ok' },
  irregular: { texto: 'Representação irregular: não conhecer', classe: 'erro' },
  ilegitima: { texto: 'Parte ilegítima: não conhecer', classe: 'erro' },
};

@Component({
  selector: 'app-secao-admissibilidade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-admissibilidade">
      <header>
        <span class="numero" aria-hidden="true">5</span>
        <h2 id="titulo-admissibilidade">Admissibilidade</h2>
      </header>

      <h3>Tempestividade</h3>
      <div class="campos">
        <label class="campo">
          Data da ciência
          <input type="date" [value]="store.ciencia()" (input)="definirData('ciencia', $event)" />
        </label>
        <label class="campo">
          Data do protocolo da defesa
          <input
            type="date"
            [value]="store.protocolo()"
            (input)="definirData('protocolo', $event)"
          />
        </label>
      </div>
      <p class="ajuda">
        Conta-se da ciência do auto ou da publicação no Diário Oficial do Município, o que ocorrer
        por último (Decreto 16.881/18, art. 4º, § 1º). Sem aviso de recebimento (AR) nos autos,
        presume-se tempestiva a defesa: nesse caso, corrija o resultado abaixo e registre o motivo.
        O prazo é contado em dias corridos, sem o dia da ciência; vencendo em dia sem expediente,
        passa para o próximo dia útil.
      </p>

      @if (store.tempestividade(); as t) {
        <ul class="lista">
          @for (a of t.porAuto; track $index) {
            <li class="item">
              <div class="item-cabecalho">
                <strong>{{ a.numero || 'Auto ' + ($index + 1) }}</strong>
                <span class="selo" [class.ok]="a.tempestiva" [class.erro]="!a.tempestiva">
                  {{ a.tempestiva ? 'tempestiva' : 'intempestiva' }}
                </span>
              </div>
              <p class="memoria">{{ a.memoria }}</p>
              @if (a.prazo.aviso; as aviso) {
                <p class="aviso atencao">{{ aviso }}</p>
              }
              @if (a.prazo.origem !== 'auto') {
                <p class="ajuda">
                  Prazo não lido do auto: aplicado o da
                  {{ a.prazo.origem === 'tabela' ? 'tabela da lei' : 'regra geral' }}.
                </p>
              }
            </li>
          }
        </ul>
        @if (t.divergente) {
          <p class="aviso atencao">
            Os autos vencem em datas diferentes. Confira o prazo de cada um
            {{ t.tempestiva === null ? 'e corrija o resultado abaixo, com justificativa' : '' }}.
          </p>
        }
      } @else {
        <p class="ajuda">Informe os autos, a ciência e o protocolo para ver o cálculo.</p>
      }

      <label class="opcao">
        <input
          type="checkbox"
          [checked]="store.correcao().ativa"
          (change)="corrigir({ ativa: marcado($event) })"
        />
        Corrigir o resultado do cálculo
      </label>
      @if (store.correcao().ativa) {
        <fieldset class="item">
          <legend>Resultado corrigido</legend>
          <div class="botoes">
            <label class="opcao">
              <input
                type="radio"
                name="correcao"
                [checked]="store.correcao().tempestiva"
                (change)="corrigir({ tempestiva: true })"
              />
              Tempestiva
            </label>
            <label class="opcao">
              <input
                type="radio"
                name="correcao"
                [checked]="!store.correcao().tempestiva"
                (change)="corrigir({ tempestiva: false })"
              />
              Intempestiva
            </label>
          </div>
          <label class="campo">
            Justificativa (entra no voto)
            <textarea
              rows="3"
              placeholder="Ex.: Não consta dos autos o aviso de recebimento, razão pela qual se presume a tempestividade."
              [value]="store.correcao().justificativa"
              (input)="corrigir({ justificativa: valor($event) })"
            ></textarea>
          </label>
        </fieldset>
      }

      <details class="item">
        <summary>Dias sem expediente marcados por você ({{ store.diasMarcados().length }})</summary>
        <p class="ajuda">
          Feriados nacionais, municipais e Carnaval já estão no calendário. Marque aqui pontos
          facultativos e outros dias sem expediente; eles ficam guardados neste navegador.
        </p>
        <form
          class="botoes"
          (submit)="marcarDia($event, dia.value, motivo.value); dia.value = ''; motivo.value = ''"
        >
          <label class="visualmente-oculto" for="dia-marcado">Data</label>
          <input #dia id="dia-marcado" type="date" />
          <label class="visualmente-oculto" for="motivo-dia">Motivo</label>
          <input #motivo id="motivo-dia" type="text" placeholder="Ponto facultativo" />
          <button type="submit" class="botao pequeno">Marcar</button>
        </form>
        <ul class="lista">
          @for (d of store.diasMarcados(); track d.data) {
            <li class="item-cabecalho">
              <span>{{ formatar(d.data) }} · {{ d.descricao }}</span>
              <button type="button" class="botao pequeno" (click)="desmarcarDia(d.data)">
                Remover
              </button>
            </li>
          }
        </ul>
      </details>

      <h3>Legitimidade e representação</h3>
      @for (chave of perguntasMostradas(); track chave; let i = $index) {
        <fieldset>
          <legend>{{ perguntas[i] }}</legend>
          <div class="botoes">
            <label class="opcao">
              <input
                type="radio"
                [name]="chave"
                [checked]="store.respostas()[chave] === true"
                (change)="responder(chave, true)"
              />
              Sim
            </label>
            <label class="opcao">
              <input
                type="radio"
                [name]="chave"
                [checked]="store.respostas()[chave] === false"
                (change)="responder(chave, false)"
              />
              Não
            </label>
          </div>
        </fieldset>
      }
      <p>
        <span [class]="'selo ' + situacao().classe">{{ situacao().texto }}</span>
      </p>
    </section>
  `,
  styles: `
    summary {
      cursor: pointer;
      font-weight: 600;
    }
    form.botoes input {
      width: auto;
    }
    form.botoes input[type='text'] {
      flex: 1 1 200px;
    }
  `,
})
export class SecaoAdmissibilidade {
  protected readonly store = inject(VotoStore);
  protected readonly perguntas = PERGUNTAS;
  protected readonly valor = valorDe;
  protected readonly formatar = formatarData;

  protected readonly perguntasMostradas = computed(() =>
    CHAVES.slice(0, perguntasVisiveis(this.store.respostas())),
  );
  protected readonly situacao = computed(() => SITUACOES[this.store.situacaoLegitimidade()]);

  protected definirData(campo: 'ciencia' | 'protocolo', evento: Event): void {
    const valor = valorDe(evento);
    this.store[campo].set(ehDataIso(valor) ? valor : '');
  }

  protected marcado(evento: Event): boolean {
    return (evento.target as HTMLInputElement).checked;
  }

  protected corrigir(
    mudanca: Partial<{ ativa: boolean; tempestiva: boolean; justificativa: string }>,
  ): void {
    this.store.correcao.update((atual) => ({ ...atual, ...mudanca }));
  }

  protected responder(chave: keyof RespostasLegitimidade, valor: boolean): void {
    this.store.respostas.update((r) => responder(r, chave, valor));
  }

  protected marcarDia(evento: Event, data: DataIso, descricao: string): void {
    evento.preventDefault();
    if (!ehDataIso(data)) return;
    this.store.diasMarcados.update((dias) =>
      [
        ...dias.filter((d) => d.data !== data),
        { data, descricao: descricao.trim() || 'sem expediente' },
      ].sort((a, b) => a.data.localeCompare(b.data)),
    );
  }

  protected desmarcarDia(data: DataIso): void {
    this.store.diasMarcados.update((dias) => dias.filter((d) => d.data !== data));
  }
}
