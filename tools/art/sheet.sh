#!/bin/zsh
# Kontaktbogen: sheet.sh <ausgabe.jpg> <spalten> <dateien...>
out=$1; cols=$2; shift 2
n=$#; rows=$(( (n + cols - 1) / cols ))
tmp=$(mktemp -d)
i=0; for f in "$@"; do cp "$f" "$tmp/$(printf %03d $i).png"; i=$((i+1)); done
ffmpeg -hide_banner -loglevel error -y -framerate 1 -i "$tmp/%03d.png" -vf "scale=256:256,tile=${cols}x${rows}:padding=4" -frames:v 1 -q:v 3 "$out"
rm -rf "$tmp"
