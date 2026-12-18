import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { SecaoGerar, nomeDoArquivo } from './gerar';

describe('nomeDoArquivo', () => {
  it('usa o número do processo, sem caracteres problemáticos', () => {
    expect(nomeDoArquivo(' 01.123456.25.17 ')).toBe('voto-01.123456.25.17.docx');
    expect(nomeDoArquivo('01/2026 (cópia)')).toBe('voto-01-2026-cópia.docx');
    expect(nomeDoArquivo('')).toBe('voto-sem-processo.docx');
    expect(nomeDoArquivo('31.00000000/2026-00 - DIRF-VN')).toBe('voto-31.00000000-2026-00.docx');
  });
});

describe('SecaoGerar', () => {
  it('lista as pendências e não deixa baixar o voto incompleto', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SecaoGerar);
    await fixture.whenStable();
    const raiz = fixture.nativeElement as HTMLElement;
    expect(raiz.querySelectorAll('li').length).toBeGreaterThan(0);
    expect(raiz.querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);
  });
});
