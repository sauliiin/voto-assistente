import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../environments/environment';
import { ApiRelator, ErroDaApi, paraErroDaApi } from './api-relator.service';

const BASE = `${environment.api}/api`;

describe('paraErroDaApi', () => {
  it('usa a mensagem do corpo padronizado', () => {
    const erro = paraErroDaApi(
      new HttpErrorResponse({
        status: 413,
        error: { erro: { codigo: 'arquivo_grande_demais', mensagem: 'PDF grande.' } },
      }),
    );
    expect(erro).toEqual(new ErroDaApi('PDF grande.', 413));
  });

  it('traduz falta de conexão e excesso de requisições', () => {
    expect(paraErroDaApi(new HttpErrorResponse({ status: 0 })).message).toContain('Sem conexão');
    expect(paraErroDaApi(new HttpErrorResponse({ status: 429 })).message).toContain(
      'Muitas requisições',
    );
  });

  it('aceita erros que não vêm do HTTP', () => {
    expect(paraErroDaApi(new Error('falhou')).message).toBe('falhou');
  });
});

describe('ApiRelator', () => {
  let api: ApiRelator;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApiRelator);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('envia o PDF do auto como application/pdf', async () => {
    const pdf = new File(['%PDF-1.7'], 'auto.pdf', { type: 'application/pdf' });
    const pedido = api.lerAuto(pdf);
    const req = http.expectOne(`${BASE}/relator/auto`);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Content-Type')).toBe('application/pdf');
    expect(req.request.body).toBe(pdf);
    req.flush({ reconhecido: true });
    await expect(pedido).resolves.toEqual({ reconhecido: true });
  });

  it('converte a resposta de erro em ErroDaApi', async () => {
    const pedido = api.resumir('defesa', '');
    http
      .expectOne(`${BASE}/relator/resumo`)
      .flush(
        { erro: { mensagem: 'O serviço de IA não respondeu.' } },
        { status: 503, statusText: 'Unavailable' },
      );
    await expect(pedido).rejects.toEqual(new ErroDaApi('O serviço de IA não respondeu.', 503));
  });

  it('pede os precedentes do mesmo pedido e infração, com filtro e página', async () => {
    const corpo = {
      contagem: { deferido: 1, indeferido: 2, nao_conhecido: 0 },
      filtro: 'indeferido',
      total: 2,
      casos: [],
      paineis: [],
    };
    const pedido = api.precedentes('DEIXAR DE ROÇAR', 'cancelamento', 'indeferido', 20);
    const req = http.expectOne((r) => r.url === `${BASE}/relator/precedentes`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('infracao')).toBe('DEIXAR DE ROÇAR');
    expect(req.request.params.get('pedido')).toBe('cancelamento');
    expect(req.request.params.get('resultado')).toBe('indeferido');
    expect(req.request.params.get('inicio')).toBe('20');
    req.flush(corpo);
    await expect(pedido).resolves.toEqual(corpo);

    void api.precedentes('X', 'prazo');
    const semFiltro = http.expectOne((r) => r.url === `${BASE}/relator/precedentes`);
    expect(semFiltro.request.params.has('resultado')).toBe(false);
    semFiltro.flush(corpo);
  });
});
