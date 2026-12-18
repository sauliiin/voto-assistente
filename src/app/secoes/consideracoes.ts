import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { mascarar } from '../dominio/mascara';
import { ApiRelator, MotivoOcultar } from '../servicos/api-relator.service';
import { arquivosDe, mensagemDeErro, valorDe } from '../servicos/mensagens';
import { MARCADOR, TrechoEmRevisao, VotoStore } from '../servicos/voto.store';

export const MAX_CONSIDERACOES = 10_000;

const MOTIVOS: Record<MotivoOcultar, string> = {
  denunciante: 'denunciante',
  fiscal: 'fiscal',
  servidor: 'servidor',
};

@Component({
  selector: 'app-secao-consideracoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="secao" aria-labelledby="titulo-consideracoes">
      <header>
        <span class="numero" aria-hidden="true">3</span>
        <h2 id="titulo-consideracoes">Considerações fiscais</h2>
      </header>
      <p class="ajuda">
        Digite, cole ou extraia do PDF do Relatório de Vistoria. Nomes de fiscais e servidores viram
        {{ marcador }}; os dados do denunciante são ocultados depois que você confere cada trecho.
      </p>
      <div class="botoes">
        <label class="botao botao-arquivo">
          <input
            type="file"
            accept="application/pdf"
            [disabled]="ocupado()"
            (change)="lerRelatorio($event)"
          />
          {{
            ocupado() === 'pdf' ? 'Lendo o relatório…' : 'Extrair do Relatório de Vistoria (PDF)'
          }}
        </label>
        <button
          type="button"
          class="botao"
          [disabled]="!!ocupado() || !store.consideracoes().trim() || grandeDemais()"
          (click)="sugerir()"
        >
          {{ ocupado() === 'ia' ? 'Procurando…' : 'Procurar dados a ocultar (IA)' }}
        </button>
      </div>
      <label class="campo">
        Texto das considerações
        <textarea
          rows="8"
          [value]="store.consideracoes()"
          (input)="store.consideracoes.set(valor($event))"
        ></textarea>
      </label>
      <p class="ajuda" [class.aviso]="grandeDemais()" [class.erro]="grandeDemais()">
        {{ store.consideracoes().length }} de {{ limite }} caracteres.
      </p>
      @for (aviso of avisos(); track $index) {
        <p class="aviso atencao">{{ aviso }}</p>
      }
      @if (erro(); as mensagem) {
        <p class="aviso erro" role="alert">{{ mensagem }}</p>
      }

      @if (store.trechos().length > 0) {
        <div class="item" role="group" aria-labelledby="titulo-trechos">
          <h3 id="titulo-trechos">Trechos a ocultar</h3>
          <p class="ajuda">
            Aceite, corrija ou descarte cada sugestão. Os aceitos viram {{ marcador }} quando você
            aplicar.
          </p>
          <ul class="lista">
            @for (t of store.trechos(); track t.id) {
              <li class="item-cabecalho">
                <input
                  type="text"
                  [attr.aria-label]="'Trecho sugerido (' + motivos[t.motivo] + ')'"
                  [value]="t.trecho"
                  (change)="store.decidirTrecho(t.id, t.estado, valor($event))"
                />
                <span class="selo">{{ motivos[t.motivo] }}</span>
                @if (!existe(t)) {
                  <span class="selo atencao">não está no texto</span>
                }
                <span class="botoes">
                  <button
                    type="button"
                    class="botao pequeno"
                    [class.primario]="t.estado === 'aceito'"
                    [attr.aria-pressed]="t.estado === 'aceito'"
                    (click)="store.decidirTrecho(t.id, 'aceito')"
                  >
                    Ocultar
                  </button>
                  <button
                    type="button"
                    class="botao pequeno"
                    [class.primario]="t.estado === 'descartado'"
                    [attr.aria-pressed]="t.estado === 'descartado'"
                    (click)="store.decidirTrecho(t.id, 'descartado')"
                  >
                    Manter no texto
                  </button>
                </span>
              </li>
            }
          </ul>
          <div class="botoes">
            <button
              type="button"
              class="botao primario"
              [disabled]="!podeAplicar()"
              (click)="store.aplicarOcultacao()"
            >
              Aplicar
            </button>
            @if (store.trechosPendentes().length > 0) {
              <span class="ajuda"
                >{{ store.trechosPendentes().length }} trecho(s) sem decisão.</span
              >
            }
          </div>
        </div>
      }
      <form class="botoes" (submit)="incluirTrecho($event, novo.value); novo.value = ''">
        <label class="visualmente-oculto" for="novo-trecho">Outro trecho para ocultar</label>
        <input
          #novo
          id="novo-trecho"
          type="text"
          placeholder="Outro trecho para ocultar (nome, endereço…)"
        />
        <button type="submit" class="botao pequeno">Incluir</button>
      </form>
    </section>
  `,
  styles: `
    .item-cabecalho input {
      flex: 1 1 260px;
    }
    form.botoes input {
      flex: 1 1 260px;
      width: auto;
    }
  `,
})
export class SecaoConsideracoes {
  protected readonly store = inject(VotoStore);
  private readonly api = inject(ApiRelator);
  protected readonly marcador = MARCADOR;
  protected readonly motivos = MOTIVOS;
  protected readonly limite = MAX_CONSIDERACOES;
  protected readonly valor = valorDe;
  protected readonly ocupado = signal<'pdf' | 'ia' | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly avisos = signal<string[]>([]);

  protected readonly grandeDemais = computed(
    () => this.store.consideracoes().length > MAX_CONSIDERACOES,
  );
  protected readonly podeAplicar = computed(() =>
    this.store.trechos().some((t) => t.estado !== 'pendente'),
  );

  protected existe(t: TrechoEmRevisao): boolean {
    return this.store.consideracoes().includes(t.trecho);
  }

  protected async lerRelatorio(evento: Event): Promise<void> {
    const [arquivo] = arquivosDe(evento);
    if (!arquivo) return;
    this.iniciar('pdf');
    try {
      const lido = await this.api.lerRelatorioDeVistoria(arquivo);
      if (!lido.reconhecido || !lido.consideracoes_fiscais.trim()) {
        this.avisos.set([
          'Não encontrei a seção "Considerações Fiscais" neste PDF. Cole o texto à mão.',
        ]);
        return;
      }
      this.store.consideracoes.set(mascarar(lido.consideracoes_fiscais));
      this.store.sugerirTrechos(lido.trechos_sugeridos);
      this.avisos.set(this.conferirAutos(lido.autos_lavrados));
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.ocupado.set(null);
    }
  }

  /** CPF, telefone e e-mail viram marcadores aqui mesmo; o resto vai à IA, que só sugere. */
  protected async sugerir(): Promise<void> {
    this.iniciar('ia');
    const texto = mascarar(this.store.consideracoes());
    this.store.consideracoes.set(texto);
    try {
      const resposta = await this.api.anonimizar(texto);
      this.store.sugerirTrechos(resposta.ocultar);
      if (resposta.ocultar.length === 0) {
        this.avisos.set(['A IA não sugeriu trechos. Confira o texto mesmo assim.']);
      }
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.ocupado.set(null);
    }
  }

  protected incluirTrecho(evento: Event, trecho: string): void {
    evento.preventDefault();
    this.store.sugerirTrechos([{ trecho: trecho.trim(), motivo: 'denunciante' }]);
  }

  private iniciar(tarefa: 'pdf' | 'ia'): void {
    this.ocupado.set(tarefa);
    this.erro.set(null);
    this.avisos.set([]);
  }

  private conferirAutos(lavrados: string[]): string[] {
    const informados = new Set(this.store.autos().map((a) => a.numero.trim()));
    const faltando = lavrados.filter((n) => !informados.has(n));
    return faltando.length > 0 && informados.size > 0
      ? [`O relatório cita autos que não estão na seção 2: ${faltando.join(', ')}.`]
      : [];
  }
}
