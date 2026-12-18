import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { VotoStore } from '../servicos/voto.store';
import { SecaoAdmissibilidade } from './admissibilidade';

describe('SecaoAdmissibilidade', () => {
  let raiz: HTMLElement;
  let store: VotoStore;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SecaoAdmissibilidade);
    store = TestBed.inject(VotoStore);
    raiz = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const legendas = () =>
    Array.from(raiz.querySelectorAll('legend')).map((l) => l.textContent?.trim());
  const marcar = async (pergunta: number, resposta: 'Sim' | 'Não') => {
    const grupo = raiz.querySelectorAll('fieldset')[pergunta];
    const opcao = Array.from(grupo.querySelectorAll('label')).find(
      (l) => l.textContent?.trim() === resposta,
    );
    opcao?.querySelector('input')?.dispatchEvent(new Event('change'));
    TestBed.tick();
  };

  it('mostra a pergunta seguinte só depois de um "não"', async () => {
    expect(legendas()).toEqual(['A defesa foi apresentada pelo próprio autuado?']);
    await marcar(0, 'Não');
    expect(legendas()).toHaveLength(2);
    await marcar(1, 'Não');
    expect(legendas()).toHaveLength(3);
    await marcar(2, 'Sim');
    expect(store.situacaoLegitimidade()).toBe('irregular');
    expect(raiz.textContent).toContain('Representação irregular');
  });

  it('um "sim" na primeira pergunta esconde as outras e limpa as respostas delas', async () => {
    await marcar(0, 'Não');
    await marcar(1, 'Não');
    await marcar(0, 'Sim');
    expect(legendas()).toHaveLength(1);
    expect(store.respostas()).toEqual({
      peloAutuado: true,
      comprovouPoderes: null,
      comprovouVinculo: null,
    });
    expect(raiz.textContent).toContain('Defesa legítima');
  });

  it('a correção do resultado abre o campo de justificativa', async () => {
    const caixa = raiz.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(caixa).not.toBeNull();
    if (caixa) {
      caixa.checked = true;
      caixa.dispatchEvent(new Event('change'));
    }
    TestBed.tick();
    expect(store.correcao().ativa).toBe(true);
    expect(raiz.querySelector('textarea')).not.toBeNull();
  });
});
