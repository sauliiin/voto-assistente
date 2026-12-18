import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AutoLido } from './api-relator.service';
import { MARCADOR, VotoStore, ocultarTrechos } from './voto.store';

const TABELA = {
  padrao: { dias: 15, base: 'Decreto 16.881/18, art. 4º' },
  leis: { 'LEI 8616/03': { dias: 45, base: 'Código de Posturas' } },
};
const CALENDARIO = { dias: [{ data: '2026-04-21', descricao: 'Tiradentes' }] };

const AUTO: AutoLido = {
  reconhecido: true,
  formato: 'novo',
  numero_auto: '20260001234AI',
  infracao: 'Exercer atividade sem licença',
  dispositivo_legal_transgredido: 'Art. 1º',
  lei: 'LEI 8616/03',
  local_constatacao: 'Rua A, 10',
  data_lavratura: '2026-03-01',
  prazo_defesa_dias: 15,
};

describe('ocultarTrechos', () => {
  it('troca os trechos pelo marcador, do mais longo para o mais curto', () => {
    expect(ocultarTrechos('Maria Souza e Maria denunciaram.', ['Maria', 'Maria Souza'])).toBe(
      `${MARCADOR} e ${MARCADOR} denunciaram.`,
    );
  });

  it('ignora trechos vazios', () => {
    expect(ocultarTrechos('texto', ['', '  '])).toBe('texto');
  });
});

describe('VotoStore', () => {
  let store: VotoStore;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(VotoStore);
    http = TestBed.inject(HttpTestingController);
    const carga = store.carregarTabelas();
    http.expectOne('assets/prazos_defesa.json').flush(TABELA);
    http.expectOne('assets/calendario_pbh.json').flush(CALENDARIO);
    await carga;
  });

  afterEach(() => http.verify());

  it('calcula a tempestividade com o prazo do auto e o calendário', () => {
    store.adicionarAuto('auto.pdf', AUTO);
    // Ciência 06/04 + 15 dias = 21/04 (Tiradentes) → 22/04.
    store.ciencia.set('2026-04-06');
    store.protocolo.set('2026-04-22');
    const prazo = store.prazo();
    expect(prazo?.tempestiva).toBe(true);
    expect(prazo?.vencimento).toBe('2026-04-22');
    expect(prazo?.prazo?.dias).toBe(15);
  });

  it('usa um dia marcado pelo relator e o guarda no navegador', () => {
    store.adicionarAuto('auto.pdf', AUTO);
    store.diasMarcados.set([{ data: '2026-04-22', descricao: 'ponto facultativo' }]);
    store.ciencia.set('2026-04-06');
    store.protocolo.set('2026-04-23');
    expect(store.prazo()?.vencimento).toBe('2026-04-23');
    TestBed.tick();
    expect(JSON.parse(localStorage.getItem('voto-assistente:dias') ?? '[]')).toHaveLength(1);
  });

  it('sem datas, não conclui; com a correção, exige justificativa', () => {
    store.adicionarAuto('auto.pdf', AUTO);
    expect(store.prazo()).toBeNull();
    store.correcao.set({ ativa: true, tempestiva: true, justificativa: 'curta' });
    expect(store.prazo()).toBeNull();
    store.correcao.set({
      ativa: true,
      tempestiva: true,
      justificativa: 'Não há AR nos autos; presume-se tempestiva.',
    });
    expect(store.prazo()).toMatchObject({
      tempestiva: true,
      justificativa: 'Não há AR nos autos; presume-se tempestiva.',
    });
  });

  it('autos com resultados diferentes pedem a correção', () => {
    store.adicionarAuto('a.pdf', AUTO);
    store.adicionarAuto('b.pdf', { ...AUTO, numero_auto: '20260001235AN', prazo_defesa_dias: 45 });
    store.ciencia.set('2026-03-02');
    store.protocolo.set('2026-04-01');
    expect(store.tempestividade()?.tempestiva).toBeNull();
    expect(store.prazo()).toBeNull();
    expect(store.pendencias()[0]).toContain('corrija o resultado');
  });

  it('o dispositivo que deixa de combinar com a admissibilidade volta a ficar em aberto', () => {
    store.adicionarAuto('auto.pdf', AUTO);
    store.ciencia.set('2026-04-06');
    store.protocolo.set('2026-04-10');
    store.respostas.set({ peloAutuado: true, comprovouPoderes: null, comprovouVinculo: null });
    expect(store.opcoesDeDispositivo()).toEqual(['defiro', 'indefiro']);
    store.dispositivo.set('indefiro');
    TestBed.tick();
    store.protocolo.set('2026-06-10');
    TestBed.tick();
    expect(store.dispositivo()).toBeNull();
    expect(store.opcoesDeDispositivo()).toEqual(['nao_conheco', 'nao_conheco_cancelo_de_oficio']);
  });

  it('aplica só os trechos aceitos e mantém os pendentes na lista', () => {
    store.consideracoes.set('Denúncia de João Pereira, morador do 101.');
    store.sugerirTrechos([
      { trecho: 'João Pereira', motivo: 'denunciante' },
      { trecho: 'morador do 101', motivo: 'denunciante' },
      { trecho: 'João Pereira', motivo: 'denunciante' },
    ]);
    const [nome, endereco] = store.trechos();
    expect(store.trechos()).toHaveLength(2);
    store.decidirTrecho(nome.id, 'aceito');
    store.aplicarOcultacao();
    expect(store.consideracoes()).toBe(`Denúncia de ${MARCADOR}, morador do 101.`);
    expect(store.trechos().map((t) => t.id)).toEqual([endereco.id]);
    expect(store.pendencias()).toContain(
      'Revise os trechos sugeridos para ocultar nas considerações.',
    );
  });

  it('junta o texto colado e o do PDF da defesa', () => {
    store.defesa.set(' colado ');
    expect(store.textoDaDefesa()).toBe('colado');
    store.defesaDoPdf.set('do pdf');
    expect(store.textoDaDefesa()).toBe('colado\n\ndo pdf');
  });

  it('reordena, edita e exclui argumentos', () => {
    store.definirArgumentos(
      [
        { texto: 'A', tipo: 'merito' },
        { texto: 'B', tipo: 'pedido' },
      ],
      null,
    );
    const [a, b] = store.argumentos();
    store.moverArgumento(b.id, -1);
    store.moverArgumento(b.id, -1);
    expect(store.argumentos().map((x) => x.texto)).toEqual(['B', 'A']);
    store.alterarArgumento(a.id, 'A editado');
    store.removerArgumento(b.id);
    store.adicionarArgumento();
    expect(store.argumentos().map((x) => [x.texto, x.tipo])).toEqual([
      ['A editado', 'merito'],
      ['', 'manual'],
    ]);
  });

  it('com tudo preenchido, monta os dados do template', () => {
    store.dadosDoProcesso.set(
      'Relator(a): Relator Exemplo\nProtocolo n°: 31.00000001/2026-94 - DIRF-VN\n' +
        'Solicitante: Empresa Exemplo Ltda.\nAssunto: Prazo para o(s) auto(s) n° 20260000002AN',
    );
    expect(store.pedido()).toBe('prazo');
    store.pedido.set('ambos');
    store.junta.set('II');
    store.adicionarAuto('auto.pdf', AUTO);
    store.ciencia.set('2026-04-06');
    store.protocolo.set('2026-04-10');
    store.respostas.set({ peloAutuado: true, comprovouPoderes: null, comprovouVinculo: null });
    store.definirArgumentos([{ texto: 'Alega que tinha licença', tipo: 'merito' }], null);
    store.dispositivo.set('indefiro');
    expect(store.pendencias()).toEqual([]);
    expect(store.dadosDoTemplate()).toMatchObject({
      processo: '31.00000001/2026-94 - DIRF-VN',
      interessado: 'Empresa Exemplo Ltda.',
      relator: 'Relator Exemplo',
      assunto: 'Cancelamento e prazo para o auto nº 20260000002AN.',
      dispositivo: 'Pelo exposto, CONHEÇO DA DEFESA e INDEFIRO o pedido.',
    });
    TestBed.tick();
    expect(localStorage.getItem('voto-assistente:junta')).toBe('"II"');
  });
});
