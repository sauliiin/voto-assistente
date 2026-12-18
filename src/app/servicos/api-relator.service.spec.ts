import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../environments/environment';
import { ApiRelator, ErroDaApi, consultaDaInfracao, paraErroDaApi } from './api-relator.service';

const BASE = `${environment.api}/api`;

describe('consultaDaInfracao', () => {
  it('fica com as primeiras palavras significativas, sem pontuação', () => {
    expect(
      consultaDaInfracao(
        'Exercer atividade, em logradouro público, sem o devido licenciamento da PBH',
      ),
    ).toBe('exercer atividade logradouro público devido licenciamento');
  });
});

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

  it('conta os precedentes por resultado e traz os cinco mais parecidos', async () => {
    const pedido = api.precedentes('Exercer atividade sem licença');
    const reqs = http.match((r) => r.url === `${BASE}/search`);
    expect(reqs).toHaveLength(4);
    for (const req of reqs) {
      expect(req.request.params.get('q')).toBe('exercer atividade licença');
      expect(req.request.params.get('modo')).toBe('words');
      const resultado = req.request.params.get('resultado');
      const total = { todos: 30, deferido: 10, indeferido: 15, nao_conhecido: 5 }[
        resultado ?? 'todos'
      ];
      req.flush({ items: resultado === 'todos' ? [{ file_id: '1' }] : [], total });
    }
    await expect(pedido).resolves.toEqual({
      consulta: 'exercer atividade licença',
      contagem: { deferido: 10, indeferido: 15, nao_conhecido: 5 },
      casos: [{ file_id: '1' }],
    });
  });
});
