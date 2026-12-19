import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../environments/environment';
import { Precedentes } from '../servicos/api-relator.service';
import { VotoStore } from '../servicos/voto.store';
import { SecaoPrecedentes, alternarFiltro, proporcao } from './precedentes';

const URL = `${environment.api}/api/relator/precedentes`;
const INFRACAO = 'DEIXAR DE ROÇAR O LOTE';

function resposta(filtro: Precedentes['filtro'], total: number, ids: string[]): Precedentes {
  return {
    contagem: { deferido: 2, indeferido: 25, nao_conhecido: 3 },
    filtro,
    total,
    casos: ids.map((id) => ({
      file_id: id,
      protocolo: `31.${id}/2026-00`,
      data: '2026-03-10',
      resultado: null,
      grupo: filtro ?? 'indeferido',
      drive_view_url: null,
    })),
    paineis: [
      {
        alvo: 'cancelamento',
        votos: 20,
        acolhidos: 2,
        dias_mais_comuns: null,
        argumentos: [
          {
            tipo: 'regularizou_depois',
            rotulo: 'Regularizou depois',
            votos: 10,
            acolhidos: 1,
            exemplo: null,
          },
        ],
      },
    ],
  };
}

describe('funções da seção', () => {
  it('proporção e filtro que alterna', () => {
    expect(proporcao(3, 12)).toBe('3 de 12 (25%)');
    expect(proporcao(0, 0)).toBe('nenhum voto');
    expect(alternarFiltro(null, 'deferido')).toBe('deferido');
    expect(alternarFiltro('deferido', 'deferido')).toBeNull();
    expect(alternarFiltro('deferido', 'indeferido')).toBe('indeferido');
  });
});

describe('SecaoPrecedentes', () => {
  let raiz: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(VotoStore);
    store.dadosDoProcesso.set('Assunto: Cancelamento do(s) auto(s) n° 20260000001AN');
    store.adicionarAuto('auto.pdf', null);
    store.alterarAuto(store.autos()[0].id, { infracao: INFRACAO });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SecaoPrecedentes);
    raiz = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const botao = (texto: string) =>
    Array.from(raiz.querySelectorAll('button')).find((b) => b.textContent?.includes(texto));
  const responder = async (corpo: Precedentes) => {
    const req = http.expectOne((r) => r.url === URL);
    const params = req.request.params;
    req.flush(corpo);
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
    return params;
  };

  it('busca pelo pedido do assunto, filtra pelos selos e carrega mais', async () => {
    botao('Buscar precedentes')?.click();
    let params = await responder(resposta(null, 30, ['1', '2']));
    expect(params.get('pedido')).toBe('cancelamento');
    expect(params.get('infracao')).toBe(INFRACAO);
    expect(params.has('resultado')).toBe(false);
    expect(raiz.textContent).toContain('2 deferidas');
    expect(raiz.textContent).toContain('Regularizou depois');
    expect(raiz.textContent).toContain('1 de 10 (10%)');

    botao('2 deferidas')?.click();
    params = await responder(resposta('deferido', 2, ['7', '8']));
    expect(params.get('resultado')).toBe('deferido');
    expect(botao('2 deferidas')?.getAttribute('aria-pressed')).toBe('true');
    expect(raiz.textContent).toContain('Deferidas: 2 votos');

    // Clicar de novo no filtro ativo volta a todos.
    botao('2 deferidas')?.click();
    params = await responder(resposta(null, 30, ['1', '2']));
    expect(params.has('resultado')).toBe(false);

    botao('Mostrar mais (28)')?.click();
    params = await responder(resposta(null, 30, ['3', '4']));
    expect(params.get('inicio')).toBe('2');
    expect(raiz.querySelectorAll('li.item-cabecalho')).toHaveLength(4);
  });
});
