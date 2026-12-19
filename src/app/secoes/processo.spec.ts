import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../environments/environment';
import { AcessoService } from '../servicos/acesso.service';
import { AutoDoSif, RespostaSif } from '../servicos/api-relator.service';
import { VotoStore } from '../servicos/voto.store';
import { SecaoProcesso } from './processo';

const ROTA = `${environment.api}/api/relator/sif/autos`;

/** Como a API devolve um auto do SIF novo (dados fictícios). */
const NOVO: AutoDoSif = {
  numero: '20260000001AT',
  encontrado: true,
  auto: {
    reconhecido: true,
    formato: 'novo',
    numero_auto: '20260000001AT',
    infracao: 'Executar obra sem alvará',
    dispositivo_legal_transgredido: 'Art. 13',
    lei: 'LEI 9725/09',
    local_constatacao: 'Rua A, 10',
    data_lavratura: '2026-10-26',
    prazo_defesa_dias: 45,
    prazo_cumprimento_dias: null,
  },
  consideracoes_fiscais: 'Constatou-se obra sem alvará. Contato: (31) 99999-8888.',
  trechos_sugeridos: [],
  fiscal: 'JOAO FICTICIO LIMA',
  data_ciencia: '2026-11-05',
  forma_ciencia: 'Publicado',
  erro: null,
};

/** Um auto migrado do SIF legado: PDF do legado e considerações do Relatório de Vistoria. */
const LEGADO: AutoDoSif = {
  numero: '20260000002AN',
  encontrado: true,
  auto: {
    reconhecido: true,
    formato: 'legado',
    numero_auto: '20260000002AN',
    infracao: 'Construir passeio',
    dispositivo_legal_transgredido: 'Art. 12',
    lei: 'LEI 8616/03',
    local_constatacao: 'Rua B, 20',
    data_lavratura: '2026-04-28',
    prazo_defesa_dias: 45,
    prazo_cumprimento_dias: 90,
  },
  consideracoes_fiscais:
    'Foi realizada diligência no imóvel pela fiscal Maria Ficticia. Denúncia de Fulano.',
  trechos_sugeridos: [
    { trecho: 'Fulano', motivo: 'denunciante' },
    // O fiscal é citado no voto: a sugestão de ocultar o nome dele é descartada.
    { trecho: 'Maria Ficticia', motivo: 'fiscal' },
  ],
  fiscal: 'MARIA FICTICIA SOUZA',
  data_ciencia: '2026-05-21',
  forma_ciencia: 'Publicado',
  erro: null,
};

describe('SecaoProcesso', () => {
  let raiz: HTMLElement;
  let http: HttpTestingController;
  let store: VotoStore;
  let acesso: AcessoService;
  let render: () => Promise<void>;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(VotoStore);
    acesso = TestBed.inject(AcessoService);
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SecaoProcesso);
    raiz = fixture.nativeElement as HTMLElement;
    render = async () => {
      TestBed.tick();
      await fixture.whenStable();
    };
    await render();
  });

  afterEach(() => http.verify());

  const colar = async (assunto: string) => {
    const campo = raiz.querySelector('textarea') as HTMLTextAreaElement;
    campo.value = `Relator(a): NOME\nProtocolo n°: 31.00000000/2026-00\nSolicitante: NOME\nAssunto: ${assunto}`;
    campo.dispatchEvent(new Event('input'));
    await render();
  };
  const botao = () =>
    [...raiz.querySelectorAll('button')].find((b) => b.textContent?.includes('SIF')) as
      HTMLButtonElement | undefined;
  const servidor = () => {
    acesso.escolher('servidor');
    acesso.entrar({ usuario: 'servidor', senha: 'segredo' });
  };
  const responder = async (resposta: RespostaSif | null, status = 200) => {
    const req = http.expectOne(ROTA);
    if (resposta) req.flush(resposta);
    else
      req.flush(
        { erro: { mensagem: 'Login no SIF recusado: usuário ou senha não aceitos.' } },
        { status, statusText: 'erro' },
      );
    await new Promise((r) => setTimeout(r));
    await render();
  };

  it('avisa o número de auto fora do formato, para qualquer usuário', async () => {
    acesso.escolher('externo');
    await colar('cancelamento do(s) auto(s) n° 2026000001AT');
    expect(raiz.querySelector('[role=alert]')?.textContent).toContain(
      'Número de auto inválido: 2026000001AT',
    );
    expect(raiz.textContent).toContain('13 caracteres');
    // Usuário externo não tem busca no SIF.
    expect(botao()).toBeUndefined();
  });

  it('servidor: busca no SIF com loading e preenche autos, ciência e considerações', async () => {
    servidor();
    await colar('cancelamento do(s) auto(s) n° 20260000001at');
    expect(botao()?.disabled).toBe(false);

    botao()!.click();
    await render();
    // O loading aparece enquanto a API busca.
    expect(raiz.querySelector('.carregando')?.textContent).toContain('buscando 1 auto');
    expect(botao()?.disabled).toBe(true);
    expect(botao()?.getAttribute('aria-busy')).toBe('true');

    const req = http.expectOne(ROTA);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      usuario: 'servidor',
      senha: 'segredo',
      autos: ['20260000001AT'],
    });
    req.flush({ autos: [NOVO] });
    await new Promise((r) => setTimeout(r));
    await render();

    expect(raiz.querySelector('.carregando')).toBeNull();
    // Seção 2: o auto com os campos do PDF.
    const [auto] = store.autos();
    expect(auto).toMatchObject({
      arquivo: 'SIF',
      formato: 'novo',
      numero: '20260000001AT',
      infracao: 'Executar obra sem alvará',
      lei: 'LEI 9725/09',
      dataLavratura: '2026-10-26',
      prazoDias: 45,
      prazoCumprimento: null,
    });
    // Seção 3: as considerações, já mascaradas, e o pedido de procurar trechos a ocultar.
    expect(store.consideracoes()).toBe('Constatou-se obra sem alvará. Contato: [TELEFONE].');
    expect(store.pedidosDeSugestao()).toBe(1);
    // O fiscal do Relatório de Vistoria, citado no voto.
    expect(store.fiscal()).toBe('JOAO FICTICIO LIMA');
    // Seção 5: a ciência registrada no SIF.
    expect(store.ciencia()).toBe('2026-11-05');
    expect(raiz.textContent).toContain('ciência 05/11/2026 (Publicado)');
    expect(raiz.textContent).toContain('preenchida na seção 5');
  });

  it('auto do SIF novo e do legado em paralelo: cada um com os seus dados', async () => {
    servidor();
    await colar('cancelamento dos autos n° 20260000001AT e 20260000002AN');
    botao()!.click();
    const req = http.expectOne(ROTA);
    expect(req.request.body.autos).toEqual(['20260000001AT', '20260000002AN']);
    req.flush({ autos: [NOVO, LEGADO] });
    await new Promise((r) => setTimeout(r));
    await render();

    const [novo, legado] = store.autos();
    expect(novo.formato).toBe('novo');
    expect(legado).toMatchObject({
      formato: 'legado',
      numero: '20260000002AN',
      lei: 'LEI 8616/03',
      prazoCumprimento: 90,
    });
    // Vistorias diferentes: as duas, cada uma com o auto.
    expect(store.consideracoes()).toBe(
      'Auto nº 20260000001AT:\nConstatou-se obra sem alvará. Contato: [TELEFONE].\n\n' +
        'Auto nº 20260000002AN:\nFoi realizada diligência no imóvel pela fiscal Maria Ficticia. Denúncia de Fulano.',
    );
    // O contato do denunciante do Relatório de Vistoria vira sugestão para o relator decidir.
    expect(store.trechos().map((t) => [t.trecho, t.estado])).toEqual([['Fulano', 'pendente']]);
    // Fiscais diferentes: os dois.
    expect(store.fiscal()).toBe('JOAO FICTICIO LIMA e MARIA FICTICIA SOUZA');
    // Ciências diferentes: o relator informa.
    expect(store.ciencia()).toBe('');
    expect(raiz.textContent).toContain('datas de ciência diferentes');
  });

  it('nova busca atualiza o auto no lugar e mantém o que o relator digitou', async () => {
    servidor();
    store.adicionarAuto('', null);
    store.alterarAuto(store.autos()[0].id, { numero: '20260000001at', cancelar: true });
    store.consideracoes.set('Texto digitado pelo relator.');
    store.ciencia.set('2026-11-10');
    store.fiscal.set('NOME DIGITADO');
    await colar('cancelamento do auto n° 20260000001AT');
    botao()!.click();
    await responder({ autos: [NOVO] });

    expect(store.autos()).toHaveLength(1);
    expect(store.autos()[0]).toMatchObject({
      arquivo: 'SIF',
      infracao: 'Executar obra sem alvará',
      cancelar: true,
    });
    expect(store.consideracoes()).toBe('Texto digitado pelo relator.');
    expect(store.ciencia()).toBe('2026-11-10');
    expect(store.fiscal()).toBe('NOME DIGITADO');
    expect(raiz.textContent).toContain('foram mantidas');
  });

  it('auto não encontrado aparece com o motivo, sem derrubar os outros', async () => {
    servidor();
    await colar('cancelamento dos autos n° 20260000001AT e 20260000009AN');
    botao()!.click();
    await responder({
      autos: [
        NOVO,
        {
          ...NOVO,
          numero: '20260000009AN',
          encontrado: false,
          auto: null,
          erro: 'auto não encontrado no SIF',
        },
      ],
    });
    expect(store.autos()).toHaveLength(1);
    expect(raiz.querySelector('.resultado-sif')?.textContent).toContain(
      'auto não encontrado no SIF',
    );
  });

  it('login recusado: mensagem e atalho para corrigir', async () => {
    servidor();
    await colar('cancelamento do auto n° 20260000001AT');
    botao()!.click();
    await responder(null, 401);
    expect(raiz.querySelector('[role=alert]')?.textContent).toContain('Login no SIF recusado');
    const corrigir = [...raiz.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Corrigir login'),
    );
    corrigir!.click();
    expect(acesso.janela()).toBe('login');
    expect(store.autos()).toHaveLength(0);
  });

  it('servidor sem login vê o botão para informá-lo', async () => {
    acesso.escolher('servidor');
    await colar('cancelamento do auto n° 20260000001AT');
    expect(raiz.textContent).toContain('Informar o login do SIF');
  });
});
