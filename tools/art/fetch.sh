#!/bin/zsh
# Lädt fertige Higgsfield-Bilder: fetch.sh <key> <url> ...
cd "${0:A:h}/../../assets-src/art"
while [[ $# -ge 2 ]]; do
  key=$1; url=$2; shift 2
  out="${key//\//__}.png"
  [[ -s $out ]] || curl -sf -o "$out" "$url" || echo "Fehler: $key"
done
