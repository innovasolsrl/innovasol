#!/usr/bin/env bash
# Mette la voce fuori campo (assets/voce-artlist.mp3, generata con Artlist) a tempo sulle scene,
# abbassa la musica quando la voce parla e normalizza il mix a -14 LUFS.
# Uso: scripts/voce.sh   (dopo scripts/audio.sh) -> public/audio/colonna.wav con voce
set -euo pipefail
cd "$(dirname "$0")/.."
VO=assets/voce-artlist.mp3 MUS=public/audio/colonna.wav TMP=public/audio/mix-grezzo.wav
[ -f public/audio/musica.wav ] || cp "$MUS" public/audio/musica.wav
MUS=public/audio/musica.wav
# frase: inizio e fine nel file della voce, secondi nel video, velocità
SEG=(
  "0.08 2.80 0.15 1.00"    # Il tuo fotovoltaico? Ci pensiamo noi.
  "3.22 4.78 3.20 1.00"    # Veniamo a vedere il tuo tetto.
  "5.10 6.95 5.70 1.00"    # Progettiamo l'impianto su misura.
  "7.22 9.15 8.20 1.00"    # Le pratiche le seguiamo noi.
  "9.44 11.35 10.70 1.00"  # Le nostre squadre lo installano.
  "11.70 14.28 13.15 1.06" # Collaudo e conformità, tutto in regola.
  "14.55 18.04 15.75 1.00" # Un solo referente, dall'idea all'energia sul tuo tetto.
  "18.32 19.24 20.75 1.00" # Innovasol.
  "19.42 21.00 21.65 1.00" # Richiedi il tuo sopralluogo.
)
F="[0:a]aresample=48000,aformat=channel_layouts=mono,highpass=f=90,equalizer=f=3000:t=q:w=1:g=2,acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2,asplit=${#SEG[@]}"
for i in "${!SEG[@]}"; do F+="[v$i]"; done; F+=";"
MIX=""
for i in "${!SEG[@]}"; do
  read -r a b d t <<<"${SEG[$i]}"
  ms=$(awk "BEGIN{printf \"%d\", $d*1000}")
  F+="[v$i]atrim=$a:$b,asetpts=PTS-STARTPTS,atempo=$t,afade=t=in:d=0.03,afade=t=out:st=$(awk "BEGIN{print ($b-$a)/$t-0.06}"):d=0.06,adelay=$ms:all=1[s$i];"
  MIX+="[s$i]"
done
F+="${MIX}amix=inputs=${#SEG[@]}:normalize=0,apad,atrim=0:26.5,pan=stereo|c0=c0|c1=c0,asplit[voce][chiave];"
F+="[1:a]volume=-8dB[mus];[mus][chiave]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=350:makeup=1[musd];"
F+="[voce]volume=3dB[voc];[musd][voc]amix=inputs=2:normalize=0,atrim=0:26.5[out]"
ffmpeg -hide_banner -loglevel error -y -i "$VO" -i "$MUS" -filter_complex "$F" -map "[out]" -ar 48000 "$TMP"
J=$(ffmpeg -hide_banner -i "$TMP" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
v() { echo "$J" | grep "\"$1\"" | sed -E 's/.*: "([^"]+)".*/\1/'; }
ffmpeg -hide_banner -loglevel error -y -i "$TMP" -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -ar 48000 public/audio/colonna.wav
rm "$TMP"
ffmpeg -hide_banner -i public/audio/colonna.wav -af ebur128=peak=true -f null - 2>&1 | grep -E '^\s+(I|Peak):'
