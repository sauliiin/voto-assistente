import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { FORMATO_DO_NUMERO, numeroValido } from '../dominio/cabecalho';
import { ehAutoDeNotificacao } from '../dominio/prorrogacao';
import { FormatoDoAuto } from '../dominio/tempestividade';
import { AcessoService } from '../servicos/acesso.service';
import { ApiRelator } from '../servicos/api-relator.service';
import { arquivosDe, mensagemDeErro, valorDe } from '../servicos/mensagens';
import { AutoEditavel, VotoStore } from '../servicos/voto.store';

/** O nome do campo do prazo em cada formato do SIF; é ele que conta, não a tabela. */
const ROTULO_DO_PRAZO: Record<FormatoDoAuto, string> = {
  legado: 'Prazo para recurso contra este documento (dias)',
  novo: 'Prazo para defesa contra este documento (dias)',
  desconhecido: 'Prazo para defesa ou recurso impresso no auto (dias)',
};

@Component({
  selector: 'app-secao-autos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-autos">
      <header>
        <span class="numero" aria-hidden="true">2</span>
        <h2 id="titulo-autos">Autos</h2>
      </header>
      @if (acesso.buscaNoSif()) {
        <p class="ajuda">
          Servidor: use “Buscar no SIF” na seção 1 para preencher os autos do assunto. Se precisar,
          envie o PDF ou inclua um auto à mão.
        </p>
      }
      <p class="ajuda">
        Envie o PDF de cada auto (SIF novo ou legado). O arquivo é lido em memória na API e
        descartado em seguida; o nome do autuado e o do fiscal não voltam. Confira e corrija os
        campos.
      </p>
      <div class="botoes">
        <label class="botao primario botao-arquivo">
          <input
            type="file"
            accept="application/pdf"
            multiple
            [disabled]="lendo() > 0"
            (change)="enviar($event)"
          />
          {{ lendo() > 0 ? 'Lendo ' + lendo() + ' PDF(s)…' : 'Enviar PDF do auto' }}
        </label>
        <button type="button" class="botao" (click)="store.adicionarAuto('', null)">
          Incluir auto sem PDF
        </button>
      </div>
      @for (erro of erros(); track $index) {
        <p class="aviso erro" role="alert">{{ erro }}</p>
      }
      <ol class="lista">
        @for (auto of store.autos(); track auto.id; let i = $index) {
          <li class="item">
            <div class="item-cabecalho">
              <strong>Auto {{ i + 1 }}{{ auto.arquivo ? ' · ' + auto.arquivo : '' }}</strong>
              <span class="botoes">
                @if (auto.arquivo && !auto.reconhecido) {
                  <span class="selo atencao">PDF não reconhecido: preencha à mão</span>
                }
                <button type="button" class="botao pequeno" (click)="store.removerAuto(auto.id)">
                  Remover
                </button>
              </span>
            </div>
            <div class="campos">
              <label class="campo">
                Número
                <input
                  type="text"
                  maxlength="13"
                  placeholder="20260108588AT"
                  [attr.aria-invalid]="numeroErrado(auto.numero)"
                  [value]="auto.numero"
                  (input)="alterar(auto, 'numero', $event)"
                />
                @if (numeroErrado(auto.numero)) {
                  <span class="erro-campo">{{ formato }}</span>
                }
              </label>
              <label class="campo">
                Data da constatação
                <input
                  type="date"
                  [value]="auto.dataLavratura"
                  (input)="alterar(auto, 'dataLavratura', $event)"
                />
              </label>
              <label class="campo">
                Lei
                <input
                  type="text"
                  placeholder="LEI 8616/03"
                  [value]="auto.lei"
                  (input)="alterar(auto, 'lei', $event)"
                />
              </label>
              <label class="campo">
                {{ rotuloDoPrazo[auto.formato] }}
                <input
                  type="number"
                  min="1"
                  max="365"
                  [value]="auto.prazoDias ?? ''"
                  (input)="alterarPrazo(auto, $event)"
                />
              </label>
              @if (ehNotificacao(auto.numero)) {
                <label class="campo">
                  Prazo para cumprimento das exigências (dias; 0 = imediato)
                  <input
                    type="number"
                    min="0"
                    max="3650"
                    [value]="auto.prazoCumprimento ?? ''"
                    (input)="alterarCumprimento(auto, $event)"
                  />
                </label>
              }
              <label class="campo largo">
                Infração
                <textarea
                  rows="2"
                  [value]="auto.infracao"
                  (input)="alterar(auto, 'infracao', $event)"
                ></textarea>
              </label>
              <label class="campo largo">
                Dispositivo legal transgredido
                <input
                  type="text"
                  [value]="auto.dispositivo"
                  (input)="alterar(auto, 'dispositivo', $event)"
                />
              </label>
              <label class="campo largo">
                Local da constatação
                <input type="text" [value]="auto.local" (input)="alterar(auto, 'local', $event)" />
              </label>
            </div>
          </li>
        }
      </ol>
    </section>
  `,
})
export class SecaoAutos {
  protected readonly store = inject(VotoStore);
  protected readonly acesso = inject(AcessoService);
  protected readonly formato = FORMATO_DO_NUMERO;
  protected readonly rotuloDoPrazo = ROTULO_DO_PRAZO;
  private readonly api = inject(ApiRelator);
  protected readonly lendo = signal(0);
  protected readonly erros = signal<string[]>([]);

  protected async enviar(evento: Event): Promise<void> {
    const arquivos = arquivosDe(evento);
    this.erros.set([]);
    this.lendo.set(arquivos.length);
    // Um por vez, na ordem escolhida: a ordem dos autos é a do voto.
    for (const arquivo of arquivos) {
      try {
        this.store.adicionarAuto(arquivo.name, await this.api.lerAuto(arquivo));
      } catch (erro) {
        this.erros.update((lista) => [...lista, `${arquivo.name}: ${mensagemDeErro(erro)}`]);
      } finally {
        this.lendo.update((n) => n - 1);
      }
    }
  }

  protected alterar(
    auto: AutoEditavel,
    campo: 'numero' | 'dataLavratura' | 'lei' | 'infracao' | 'dispositivo' | 'local',
    evento: Event,
  ): void {
    this.store.alterarAuto(auto.id, { [campo]: valorDe(evento) });
  }

  protected readonly ehNotificacao = ehAutoDeNotificacao;

  /** Número digitado fora do formato (13 caracteres: 11 dígitos e 2 letras). */
  protected numeroErrado(numero: string): boolean {
    return numero.trim() !== '' && !numeroValido(numero);
  }

  protected alterarCumprimento(auto: AutoEditavel, evento: Event): void {
    const dias = Number.parseInt(valorDe(evento), 10);
    this.store.alterarAuto(auto.id, {
      prazoCumprimento: Number.isFinite(dias) && dias >= 0 ? dias : null,
    });
  }

  protected alterarPrazo(auto: AutoEditavel, evento: Event): void {
    const dias = Number.parseInt(valorDe(evento), 10);
    this.store.alterarAuto(auto.id, { prazoDias: Number.isFinite(dias) && dias > 0 ? dias : null });
  }
}
