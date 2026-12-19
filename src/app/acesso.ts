import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  inject,
  viewChild,
} from '@angular/core';

import { AcessoService } from './servicos/acesso.service';

/**
 * Na primeira visita (e ao trocar o acesso): servidor da PBH ou usuário externo, sobre a página
 * desfocada. O servidor informa o login do SIF, guardado só neste navegador.
 */
@Component({
  selector: 'app-acesso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'acesso.fechar()' },
  template: `
    @if (acesso.janela(); as janela) {
      <div class="fundo">
        <div
          #caixa
          class="caixa"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-acesso"
          tabindex="-1"
        >
          @if (janela === 'perfil') {
            <h2 id="titulo-acesso">Como você vai usar o Voto assistente?</h2>
            <div class="opcoes">
              <button type="button" class="opcao" (click)="acesso.escolher('servidor')">
                <strong>Servidor da PBH</strong>
                <span>Os autos do assunto são buscados no SIF com o seu login.</span>
              </button>
              <button type="button" class="opcao" (click)="acesso.escolher('externo')">
                <strong>Usuário externo</strong>
                <span>Você envia o PDF dos autos e cola as considerações fiscais.</span>
              </button>
            </div>
          } @else {
            <h2 id="titulo-acesso">Login do SIF</h2>
            <p class="ajuda">
              O mesmo usuário e senha de servidor que você usa no SIF. Ficam guardados só neste
              navegador e vão à API apenas para buscar os autos: lá são usados no login e
              descartados, sem registro. Em computador compartilhado, use “Trocar acesso” no topo ao
              terminar.
            </p>
            <form (submit)="entrar($event, usuario.value, senha.value)">
              <label class="campo">
                Usuário
                <input
                  #usuario
                  name="usuario"
                  type="text"
                  autocomplete="username"
                  required
                  [value]="acesso.login()?.usuario ?? ''"
                />
              </label>
              <label class="campo">
                Senha
                <input
                  #senha
                  name="senha"
                  type="password"
                  autocomplete="current-password"
                  required
                />
              </label>
              <div class="botoes">
                <button type="submit" class="botao primario">Salvar e continuar</button>
                <button type="button" class="botao" (click)="acesso.trocar()">Voltar</button>
              </div>
            </form>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .fundo {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: grid;
      place-items: center;
      padding: 16px;
      background: color-mix(in srgb, var(--bg) 45%, transparent);
      backdrop-filter: blur(12px) saturate(1.2);
      -webkit-backdrop-filter: blur(12px) saturate(1.2);
    }
    .caixa {
      width: min(560px, 100%);
      padding: 28px;
      border: 1px solid var(--line);
      border-radius: var(--r-lg);
      background: var(--surface);
      box-shadow: var(--shadow-menu);
      outline: none;
    }
    h2 {
      margin: 0 0 16px;
      font-size: 1.25rem;
    }
    .opcoes {
      display: grid;
      gap: 12px;
    }
    .opcao {
      display: grid;
      gap: 4px;
      padding: 16px;
      text-align: left;
      font: inherit;
      color: var(--ink);
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: var(--r);
      cursor: pointer;
      transition:
        border-color var(--t),
        box-shadow var(--t),
        background var(--t);
    }
    .opcao:hover {
      background: var(--surface-hover);
      border-color: var(--accent);
      box-shadow: var(--shadow-hover);
    }
    .opcao:focus-visible {
      box-shadow: var(--focus);
      outline: none;
    }
    .opcao span {
      color: var(--muted);
      font-size: 0.925rem;
    }
    form {
      display: grid;
      gap: 12px;
    }
  `,
})
export class Acesso {
  protected readonly acesso = inject(AcessoService);
  private readonly caixa = viewChild<ElementRef<HTMLElement>>('caixa');

  constructor() {
    // Ao abrir (ou trocar de passo), o foco vai para a janela, para teclado e leitor de tela.
    afterRenderEffect(() => {
      this.acesso.janela();
      const caixa = this.caixa()?.nativeElement;
      (caixa?.querySelector<HTMLElement>('input, .opcao') ?? caixa)?.focus();
    });
  }

  protected entrar(evento: Event, usuario: string, senha: string): void {
    evento.preventDefault();
    if (usuario.trim() && senha) {
      this.acesso.entrar({ usuario, senha });
    }
  }
}
