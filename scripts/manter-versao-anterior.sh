#!/usr/bin/env bash
# Copia para o build os arquivos (main, chunks, estilos) da versão publicada e da anterior a ela.
# Uma aba aberta antes da publicação, ou o index.html que o navegador guarda por 10 minutos,
# ainda pede esses arquivos; sem eles, o import dinâmico falha com 404.
set -euo pipefail
site="$1"   # https://usuario.github.io/repositorio
destino="$2"

nomes() { grep -oE '(main|polyfills|styles|chunk)-[A-Za-z0-9_-]{8}\.(js|css)' | sort -u || true; }

pagina=$(curl -fsS "$site/" || true)
[ -n "$pagina" ] || { echo "Site sem versão publicada."; exit 0; }

# Arquivos alcançáveis a partir do index.html publicado.
fila=$(printf '%s' "$pagina" | nomes)
alcancaveis=""
while [ -n "$fila" ]; do
  proximo=""
  for f in $fila; do
    case " $alcancaveis " in *" $f "*) continue ;; esac
    alcancaveis="$alcancaveis $f"
    [ -e "$destino/$f" ] || curl -fsS "$site/$f" -o "$destino/$f" || continue
    proximo="$proximo $(nomes < "$destino/$f" | tr '\n' ' ')"
  done
  fila="$proximo"
done

# A geração anterior à publicada, que ela mesma listou.
for f in $(curl -fsS "$site/versao-anterior.txt" 2>/dev/null | nomes); do
  [ -e "$destino/$f" ] || curl -fsS "$site/$f" -o "$destino/$f" || true
done

printf '%s\n' $alcancaveis > "$destino/versao-anterior.txt"
echo "Mantidos $(wc -l < "$destino/versao-anterior.txt") arquivos da versão publicada."
