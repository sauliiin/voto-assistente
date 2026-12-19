import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { FORMATO_DO_NUMERO, numeroValido } from '../dominio/cabecalho';
import { formatarData } from '../dominio/datas';
import { AcessoService } from '../servicos/acesso.service';
import { ApiRelator, AutoDoSif, ErroDaApi } from '../servicos/api-relator.service';
import { mensagemDeErro, valorDe } from '../servicos/mensagens';
import { VotoStore } from '../servicos/voto.store';

const EXEMPLO = `Relator(a): NOME DO RELATOR
Protocolo n°: 31.00000000/2026-00 - DIRF-VN
Solicitante: NOME DO SOLICITANTE
Assunto: Cancelamento do(s) auto(s) n° 20260000000AN`;

interface ResultadoDaBusca {
  autos: AutoDoSif[];
  consideracoes: boolean;
  ciencia: string | null;
}

@Component({
  selector: 'app-secao-processo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-processo">
      <header>
        <span class="numero" aria-hidden="true">1</span>
        <h2 id="titulo-processo">Dados do processo</h2>
        <label class="junta">
          Junta nº
          <input
            type="text"
            placeholder="II"
            title="Fica guardada neste navegador para os próximos votos"
            [value]="store.junta()"
            (input)="store.junta.set(valor($event))"
          />
        </label>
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
      }
      @if (invalidos().length > 0) {
        <p class="aviso erro" role="alert">
          Número de auto inválido: {{ invalidos().join(', ') }}. {{ formato }}
        </p>
      }

      @if (acesso.perfil() === 'servidor') {
        <div class="botoes">
          @if (acesso.login()) {
            <button
              type="button"
              class="botao primario"
              [disabled]="!podeBuscar()"
              [attr.aria-busy]="buscando()"
              (click)="buscar()"
            >
              @if (buscando()) {
                <span class="girando" aria-hidden="true"></span>
                Buscando no SIF…
              } @else {
                Buscar no SIF
              }
            </button>
            <span class="ajuda">
              @if (validos().length === 0) {
                Cole o assunto com o número dos autos.
              } @else {
                Preenche os autos (2), a ciência (5) e as considerações fiscais (3) de
                {{ validos().join(', ') }}.
              }
            </span>
          } @else {
            <button type="button" class="botao primario" (click)="acesso.corrigirLogin()">
              Informar o login do SIF
            </button>
          }
        </div>
        @if (buscando()) {
          <div class="carregando" role="status">
            <span class="girando" aria-hidden="true"></span>
            Entrando no SIF e buscando {{ validos().length }}
            {{ validos().length === 1 ? 'auto' : 'autos' }} em paralelo. Leva alguns segundos…
          </div>
        }
        @if (erro(); as mensagem) {
          <p class="aviso erro" role="alert">
            {{ mensagem }}
            @if (loginRecusado()) {
              <button type="button" class="botao pequeno" (click)="acesso.corrigirLogin()">
                Corrigir login
              </button>
            }
          </p>
        }
        @if (resultado(); as r) {
          <ul class="lista resultado-sif" aria-label="Resultado da busca no SIF">
            @for (a of r.autos; track a.numero) {
              <li>
                <strong>{{ a.numero }}</strong>
                @if (a.encontrado && a.auto) {
                  <span class="selo ok">dados do auto</span>
                  @if (a.consideracoes_fiscais) {
                    <span class="selo ok">considerações fiscais</span>
                  } @else {
                    <span class="selo atencao">sem considerações: cole na seção 3</span>
                  }
                  @if (a.data_ciencia) {
                    <span class="selo"
                      >ciência {{ data(a.data_ciencia)
                      }}{{ a.forma_ciencia ? ' (' + a.forma_ciencia + ')' : '' }}</span
                    >
                  }
                } @else {
                  <span class="selo erro">{{ a.erro || 'não encontrado' }}</span>
                }
              </li>
            }
          </ul>
          @if (!r.consideracoes && temConsideracoes(r)) {
            <p class="aviso atencao">
              As considerações que você já tinha digitado foram mantidas. Para usar as do SIF,
              apague o texto da seção 3 e busque de novo.
            </p>
          }
          @if (cienciasDiferentes(r)) {
            <p class="aviso atencao">
              Os autos têm datas de ciência diferentes no SIF: informe a data na seção 5.
            </p>
          } @else if (r.ciencia) {
            <p class="ajuda">
              Data da ciência ({{ data(r.ciencia) }}) preenchida na seção 5, como registrada no SIF.
              Confira com o AR ou a publicação no DOM.
            </p>
          }
        }
      }
    </section>
  `,
  styles: `
    .carregando {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 12px;
      padding: 12px 14px;
      border-radius: var(--r);
      background: var(--info-bg);
      color: var(--info-ink);
    }
    .girando {
      display: inline-block;
      width: 1em;
      height: 1em;
      border: 2px solid currentColor;
      border-right-color: transparent;
      border-radius: 50%;
      animation: girar 0.8s linear infinite;
      vertical-align: -0.15em;
    }
    @keyframes girar {
      to {
        transform: rotate(360deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .girando {
        animation-duration: 2.4s;
      }
    }
    .resultado-sif li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
  `,
})
export class SecaoProcesso {
  protected readonly store = inject(VotoStore);
  protected readonly acesso = inject(AcessoService);
  private readonly api = inject(ApiRelator);
  protected readonly valor = valorDe;
  protected readonly exemplo = EXEMPLO;
  protected readonly formato = FORMATO_DO_NUMERO;
  protected readonly data = formatarData;

  protected readonly buscando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly loginRecusado = signal(false);
  protected readonly resultado = signal<ResultadoDaBusca | null>(null);

  protected readonly campos = computed(() => [
    { rotulo: 'Relator(a)', valor: this.store.relator() },
    { rotulo: 'Protocolo', valor: this.store.processo() },
    { rotulo: 'Solicitante', valor: this.store.interessado() },
    { rotulo: 'Assunto no voto', valor: this.store.assunto() },
  ]);

  /** Os números do assunto: todo auto tem 13 caracteres (11 dígitos e 2 letras). */
  protected readonly invalidos = computed(() =>
    this.store.cabecalho().numeros.filter((n) => !numeroValido(n)),
  );
  protected readonly validos = computed(() =>
    this.store.cabecalho().numeros.filter((n) => numeroValido(n)),
  );
  protected readonly podeBuscar = computed(
    () => !this.buscando() && this.validos().length > 0 && this.invalidos().length === 0,
  );

  protected async buscar(): Promise<void> {
    const login = this.acesso.login();
    if (!login || !this.podeBuscar()) return;
    this.buscando.set(true);
    this.erro.set(null);
    this.loginRecusado.set(false);
    this.resultado.set(null);
    try {
      const resposta = await this.api.buscarNoSif(login.usuario, login.senha, this.validos());
      const preenchido = this.store.preencherDoSif(resposta.autos);
      this.resultado.set({ autos: resposta.autos, ...preenchido });
    } catch (erro) {
      this.loginRecusado.set(erro instanceof ErroDaApi && erro.status === 401);
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.buscando.set(false);
    }
  }

  protected temConsideracoes(r: ResultadoDaBusca): boolean {
    return r.autos.some((a) => !!a.consideracoes_fiscais);
  }

  protected cienciasDiferentes(r: ResultadoDaBusca): boolean {
    return new Set(r.autos.map((a) => a.data_ciencia).filter(Boolean)).size > 1;
  }
}
