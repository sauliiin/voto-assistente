import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { AcessoService } from './acesso.service';

describe('AcessoService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  const novo = () => TestBed.inject(AcessoService);

  it('na primeira visita pergunta como a pessoa vai usar', () => {
    const acesso = novo();
    expect(acesso.janela()).toBe('perfil');
    // Sem escolha, não fecha.
    acesso.fechar();
    expect(acesso.janela()).toBe('perfil');
  });

  it('usuário externo segue como hoje, sem busca no SIF', () => {
    const acesso = novo();
    acesso.escolher('externo');
    expect(acesso.janela()).toBeNull();
    expect(acesso.buscaNoSif()).toBe(false);
    TestBed.resetTestingModule();
    expect(novo().janela()).toBeNull();
  });

  it('servidor informa o login, que fica guardado neste navegador', () => {
    const acesso = novo();
    acesso.escolher('servidor');
    expect(acesso.janela()).toBe('login');
    acesso.entrar({ usuario: ' servidor ', senha: 'segredo' });
    expect(acesso.janela()).toBeNull();
    expect(acesso.buscaNoSif()).toBe(true);

    TestBed.resetTestingModule();
    const depois = novo();
    expect(depois.janela()).toBeNull();
    expect(depois.login()).toEqual({ usuario: 'servidor', senha: 'segredo' });
  });

  it('servidor sem login volta à tela de login', () => {
    novo().escolher('servidor');
    TestBed.resetTestingModule();
    expect(novo().janela()).toBe('login');
  });

  it('trocar o acesso apaga o login guardado', () => {
    const acesso = novo();
    acesso.escolher('servidor');
    acesso.entrar({ usuario: 'servidor', senha: 'segredo' });
    acesso.trocar();
    expect(acesso.janela()).toBe('perfil');
    expect(acesso.login()).toBeNull();
    expect(localStorage.getItem('voto-assistente:login-sif')).toBeNull();
  });
});
