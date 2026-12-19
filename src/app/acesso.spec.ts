import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { Acesso } from './acesso';
import { AcessoService } from './servicos/acesso.service';

describe('Acesso', () => {
  let raiz: HTMLElement;
  let render: () => Promise<void>;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    const fixture = TestBed.createComponent(Acesso);
    raiz = fixture.nativeElement as HTMLElement;
    render = async () => {
      TestBed.tick();
      await fixture.whenStable();
    };
    await render();
  });

  it('servidor: o olho mostra e oculta a senha digitada', async () => {
    (raiz.querySelector('.opcao') as HTMLButtonElement).click();
    await render();
    const senha = raiz.querySelector('#senha-sif') as HTMLInputElement;
    const olho = raiz.querySelector('.olho') as HTMLButtonElement;
    expect(senha.type).toBe('password');
    expect(olho.getAttribute('aria-label')).toBe('Mostrar a senha');

    olho.click();
    await render();
    expect(senha.type).toBe('text');
    expect(olho.getAttribute('aria-pressed')).toBe('true');
    expect(olho.getAttribute('aria-label')).toBe('Ocultar a senha');

    olho.click();
    await render();
    expect(senha.type).toBe('password');
  });

  it('salvar guarda o login e fecha a janela', async () => {
    (raiz.querySelector('.opcao') as HTMLButtonElement).click();
    await render();
    (raiz.querySelector('input[name=usuario]') as HTMLInputElement).value = 'servidor';
    (raiz.querySelector('#senha-sif') as HTMLInputElement).value = 'segredo';
    (raiz.querySelector('button[type=submit]') as HTMLButtonElement).click();
    await render();
    expect(TestBed.inject(AcessoService).login()).toEqual({
      usuario: 'servidor',
      senha: 'segredo',
    });
    expect(raiz.querySelector('[role=dialog]')).toBeNull();
  });
});
