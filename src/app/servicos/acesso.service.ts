import { Injectable, computed, signal } from '@angular/core';

/** Servidor da PBH busca os autos no SIF com o próprio login; usuário externo cola e envia os PDFs. */
export type Perfil = 'servidor' | 'externo';

export interface LoginSif {
  usuario: string;
  senha: string;
}

const CHAVES = {
  perfil: 'voto-assistente:perfil',
  login: 'voto-assistente:login-sif',
};

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string | null): void {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento (navegação privada): vale só nesta página.
  }
}

function loginSalvo(): LoginSif | null {
  try {
    const valor = JSON.parse(ler(CHAVES.login) ?? 'null') as Partial<LoginSif> | null;
    return valor?.usuario && valor.senha ? { usuario: valor.usuario, senha: valor.senha } : null;
  } catch {
    return null;
  }
}

/**
 * Como a pessoa usa o site, escolhido uma vez por navegador. O login do SIF fica só neste navegador
 * (localStorage) e vai à API apenas na busca dos autos, que o usa e descarta.
 */
@Injectable({ providedIn: 'root' })
export class AcessoService {
  readonly perfil = signal<Perfil | null>(this.perfilSalvo());
  readonly login = signal<LoginSif | null>(loginSalvo());
  /** A janela de acesso aberta: na primeira visita, ao trocar o acesso ou ao corrigir o login. */
  readonly janela = signal<'perfil' | 'login' | null>(this.janelaInicial());

  /** Servidor com login: os autos do assunto são buscados no SIF. */
  readonly buscaNoSif = computed(() => this.perfil() === 'servidor' && this.login() !== null);

  escolher(perfil: Perfil): void {
    this.perfil.set(perfil);
    gravar(CHAVES.perfil, perfil);
    if (perfil === 'externo') {
      this.esquecerLogin();
      this.janela.set(null);
    } else {
      this.janela.set('login');
    }
  }

  entrar(login: LoginSif): void {
    const limpo = { usuario: login.usuario.trim(), senha: login.senha };
    this.login.set(limpo);
    gravar(CHAVES.login, JSON.stringify(limpo));
    this.janela.set(null);
  }

  /** Volta à primeira pergunta e apaga o login guardado. */
  trocar(): void {
    this.esquecerLogin();
    this.janela.set('perfil');
  }

  corrigirLogin(): void {
    this.janela.set('login');
  }

  fechar(): void {
    // Sem escolha, não fecha: o site precisa saber como a pessoa vai usar.
    if (this.perfil() === 'externo' || (this.perfil() === 'servidor' && this.login())) {
      this.janela.set(null);
    }
  }

  private esquecerLogin(): void {
    this.login.set(null);
    gravar(CHAVES.login, null);
  }

  private perfilSalvo(): Perfil | null {
    const salvo = ler(CHAVES.perfil);
    return salvo === 'servidor' || salvo === 'externo' ? salvo : null;
  }

  private janelaInicial(): 'perfil' | 'login' | null {
    const perfil = this.perfilSalvo();
    if (perfil === null) return 'perfil';
    if (perfil === 'servidor' && loginSalvo() === null) return 'login';
    return null;
  }
}
