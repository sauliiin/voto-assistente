import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';

import { Acesso } from './acesso';

import { SecaoAdmissibilidade } from './secoes/admissibilidade';
import { SecaoAutos } from './secoes/autos';
import { SecaoConsideracoes } from './secoes/consideracoes';
import { SecaoDefesa } from './secoes/defesa';
import { SecaoDispositivo } from './secoes/dispositivo';
import { SecaoGerar } from './secoes/gerar';
import { SecaoMerito } from './secoes/merito';
import { SecaoPrecedentes } from './secoes/precedentes';
import { SecaoProcesso } from './secoes/processo';
import { AcessoService } from './servicos/acesso.service';
import { VotoStore } from './servicos/voto.store';
import { NOMES_DOS_TEMAS, TemaService } from './tema';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Acesso,
    SecaoProcesso,
    SecaoAutos,
    SecaoConsideracoes,
    SecaoDefesa,
    SecaoAdmissibilidade,
    SecaoPrecedentes,
    SecaoMerito,
    SecaoDispositivo,
    SecaoGerar,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private readonly store = inject(VotoStore);
  protected readonly tema = inject(TemaService);
  protected readonly acesso = inject(AcessoService);
  /** Com a janela de acesso aberta, o resto da página não recebe foco nem cliques. */
  protected readonly bloqueado = computed(() => (this.acesso.janela() ? '' : null));
  protected readonly nomesDosTemas = NOMES_DOS_TEMAS;
  protected readonly erroDeCarga = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      await this.store.carregarTabelas();
    } catch {
      this.erroDeCarga.set(
        'Não consegui carregar a tabela de prazos e o calendário. Recarregue a página para calcular a tempestividade.',
      );
    }
  }
}
