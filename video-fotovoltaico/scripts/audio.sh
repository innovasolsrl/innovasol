#!/usr/bin/env bash
# Uso: scripts/audio.sh [colonna|colonna-calma]. Genera la colonna sonora e la normalizza a -14 LUFS (due passaggi di loudnorm).
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/${1:-colonna}.mjs
rm -f public/audio/musica.wav
IN=public/audio/colonna-grezza.wav OUT=public/audio/colonna.wav
J=$(ffmpeg -hide_banner -i "$IN" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
v() { echo "$J" | grep "\"$1\"" | sed -E 's/.*: "([^"]+)".*/\1/'; }
ffmpeg -hide_banner -loglevel error -y -i "$IN" -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -ar 48000 "$OUT"
rm "$IN"
ffmpeg -hide_banner -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E '^\s+(I|Peak):' 
