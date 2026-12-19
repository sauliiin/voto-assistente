/**
 * Os argumentos da defesa num só bloco de texto, como o relator escreve:
 *
 *   1 - Alega que o lote já foi limpo.
 *   2 - Requer mais prazo.
 *
 * Linha que não começa com número continua o argumento anterior.
 */

const INICIO = /^\s*\d{1,2}\s*[-–—.)]\s*/;

/** Os argumentos do bloco, sem a numeração. */
export function lerArgumentos(texto: string): string[] {
  const itens: string[] = [];
  for (const linha of texto.split('\n')) {
    if (!linha.trim()) continue;
    if (INICIO.test(linha) || itens.length === 0) {
      itens.push(linha.replace(INICIO, '').trim());
    } else {
      itens[itens.length - 1] = `${itens[itens.length - 1]} ${linha.trim()}`;
    }
  }
  return itens.filter(Boolean);
}

/** O bloco numerado: "1 - …", um argumento por linha. */
export function escreverArgumentos(itens: string[]): string {
  return itens
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((t, i) => `${i + 1} - ${t}`)
    .join('\n');
}
