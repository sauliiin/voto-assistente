import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../environments/environment';
import { Fundamento, RespostaFundamentos } from '../servicos/api-relator.service';
import { VotoStore } from '../servicos/voto.store';
import { SecaoMerito, evidencia } from './merito';

const FUNDAMENTO: Fundamento = {
  argumento: 'Alega que limpou o lote',
  alvo: 'cancelamento',
  tipos: ['regularizou_depois'],
  precedentes: 93,
  acolhidos: 11,
  semelhantes: 15,
  semelhantes_acolhidos: 2,
  tendencia: 'rejeitar',
  decisao: 'rejeitar',
  diverge: false,
  motivo_divergencia: null,
  paragrafo: 'Quanto à alegação de que o lote foi limpo, não assiste razão ao interessado.',
  fontes: [],
  vade_mecum: [],
};

describe('evidencia', () => {
  it('resume a contagem e a maioria', () => {
    expect(evidencia(FUNDAMENTO)).toBe(
      'Precedentes com argumento igual: 11 de 93 acolheram; entre os 15 mais parecidos com o caso, 2. ' +
        'Maioria: rejeitar.',
    );
    expect(evidencia({ ...FUNDAMENTO, semelhantes: 0 })).not.toContain('parecidos');
  });
});

describe('SecaoMerito', () => {
  let raiz: HTMLElement;
  let http: HttpTestingController;
  let store: VotoStore;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(VotoStore);
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SecaoMerito);
    raiz = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const botao = () => raiz.querySelector('button.primario') as HTMLButtonElement;

  it('diz o que falta e, completo, pede a fundamentação com o texto mascarado', async () => {
    expect(botao().disabled).toBe(true);
    expect(raiz.textContent).toContain('assunto com o pedido');

    store.dadosDoProcesso.set('Assunto: Cancelamento do(s) auto(s) n° 20260000001AN');
    store.adicionarAuto('auto.pdf', null);
    store.alterarAuto(store.autos()[0].id, { infracao: 'DEIXAR DE ROÇAR O LOTE' });
    store.argumentosTexto.set('1 - Alega que limpou o lote\n2 - ok');
    store.consideracoes.set('Lote com mato alto. Contato: (31) 99999-8888.');
    TestBed.tick();
    expect(botao().disabled).toBe(false);

    botao().click();
    const req = http.expectOne(`${environment.api}/api/relator/fundamentos`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      infracao: 'DEIXAR DE ROÇAR O LOTE',
      pedido: 'cancelamento',
      // "ok" é curto demais para ser argumento.
      argumentos: ['Alega que limpou o lote'],
      consideracoes: 'Lote com mato alto. Contato: [TELEFONE].',
    });
    const resposta: RespostaFundamentos = {
      fundamentos: [FUNDAMENTO],
      sugestao: { cancelar: false, prorrogar: false, dias: null },
      aviso: null,
    };
    req.flush(resposta);
    await new Promise((r) => setTimeout(r));
    TestBed.tick();

    expect(raiz.querySelector('textarea')?.value).toBe(FUNDAMENTO.paragrafo);
    expect(raiz.textContent).toContain('11 de 93 acolheram');
    expect(store.fundamentos()[0].usar).toBe(true);
  });
});
