import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../environments/environment';
import { DecisaoDoPedido, RespostaFundamentos } from '../servicos/api-relator.service';
import { VotoStore } from '../servicos/voto.store';
import { SecaoMerito, listar, resumoDaDecisao } from './merito';

const DECISAO: DecisaoDoPedido = {
  alvo: 'cancelamento',
  votos: 295,
  acolhidos: 53,
  semelhantes: 15,
  semelhantes_acolhidos: 5,
  tendencia: 'rejeitar',
  decisao: 'rejeitar',
  diverge: false,
};

const RESPOSTA: RespostaFundamentos = {
  texto: 'A fiscalização constatou mato alto.\n\nA limpeza posterior não afasta a infração.',
  decisoes: [DECISAO],
  motivo_divergencia: null,
  argumentos: [
    {
      n: 1,
      argumento: 'Alega que limpou o lote',
      alvo: 'cancelamento',
      tipos: ['regularizou_depois'],
      igual: true,
      enviado: true,
      precedentes: 93,
      acolhidos: 11,
      enfrentado: true,
    },
    {
      n: 2,
      argumento: 'Alega que o fiscal foi grosseiro',
      alvo: 'cancelamento',
      tipos: [],
      igual: false,
      enviado: false,
      precedentes: 0,
      acolhidos: 0,
      enfrentado: false,
    },
  ],
  fontes: [],
  vade_mecum: [],
  sugestao: { cancelar: false, prorrogar: false, dias: null },
  aviso: null,
};

describe('resumoDaDecisao', () => {
  it('diz a maioria dos parecidos e a sugestão', () => {
    expect(resumoDaDecisao(DECISAO)).toBe(
      'Cancelamento: 5 dos 15 votos com considerações fiscais mais parecidas acolheram. ' +
        'Sugestão: manter o auto.',
    );
    expect(resumoDaDecisao({ ...DECISAO, alvo: 'prazo', semelhantes: 0, decisao: 'acolher' })).toBe(
      'Prazo: 53 dos 295 votos com o mesmo pedido e a mesma infração acolheram. ' +
        'Sugestão: prorrogar o prazo.',
    );
  });

  it('lista números em português', () => {
    expect(listar([1])).toBe('1');
    expect(listar([1, 2, 6])).toBe('1, 2 e 6');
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
    expect(raiz.querySelector('textarea')).toBeNull();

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
    req.flush(RESPOSTA);
    await new Promise((r) => setTimeout(r));
    TestBed.tick();

    // Um só bloco editável, sem escolha de acolher ou rejeitar.
    const campos = raiz.querySelectorAll('textarea');
    expect(campos).toHaveLength(1);
    expect(campos[0].value).toBe(RESPOSTA.texto);
    expect(raiz.querySelectorAll('input[type=radio]')).toHaveLength(0);
    expect(raiz.textContent).toContain('Sugestão: manter o auto');
    expect(raiz.textContent).toContain('Argumentos enfrentados no texto: 1.');
    expect(raiz.textContent).toContain('Sem precedente igual (não foram à IA): 2.');

    campos[0].value = 'Texto do relator.';
    campos[0].dispatchEvent(new Event('input'));
    expect(store.fundamentacao()).toBe('Texto do relator.');
  });
});
