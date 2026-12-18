import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type Tema = 'light' | 'dark' | 'cyberpunk';

const TEMAS: Tema[] = ['light', 'dark', 'cyberpunk'];
export const NOMES_DOS_TEMAS: Record<Tema, string> = {
  light: 'claro',
  dark: 'escuro',
  cyberpunk: 'cyberpunk',
};
/** Mesma chave do site de jurisprudência (mesma origem): o tema escolhido vale nos dois. */
const CHAVE = 'omniai-tema';

/** Tema claro, escuro ou cyberpunk; sem escolha salva, vale o do sistema. */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly raiz = inject(DOCUMENT).documentElement;
  readonly atual = signal<Tema>(this.inicial());

  proximo(): Tema {
    return TEMAS[(TEMAS.indexOf(this.atual()) + 1) % TEMAS.length];
  }

  alternar(): void {
    const tema = this.proximo();
    this.raiz.dataset['theme'] = tema;
    this.atual.set(tema);
    try {
      localStorage.setItem(CHAVE, tema);
    } catch {
      // Sem armazenamento (navegação privada): o tema vale só nesta página.
    }
  }

  private inicial(): Tema {
    const salvo = this.raiz.dataset['theme'];
    if (TEMAS.includes(salvo as Tema)) {
      return salvo as Tema;
    }
    return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
}
