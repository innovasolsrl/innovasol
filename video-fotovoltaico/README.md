# Video Innovasol – Fotovoltaico chiavi in mano

Reel verticale 1080×1920, 30 fps, 26,5 s, realizzato in codice con Remotion.
Logo, colori (#86BB46, #4A7A1E) e caratteri (Montserrat, Source Sans 3) dal Design System Innovasol.

Scene: apertura (3 s) → 5 fasi (Sopralluogo, Progetto, Pratiche, Installazione, Collaudo; 2,5 s ciascuna)
→ riepilogo (5 s) → logo, invito al sopralluogo e contatti (6 s). Testi e contatti si cambiano in
`src/scenes/*.tsx` e `src/theme.ts`.

```bash
npm install
./scripts/audio.sh            # colonna "virale" (dance-pop, drop a 3 s), -14 LUFS
./scripts/audio.sh colonna-calma   # in alternativa: versione calma
./scripts/voce.sh             # aggiunge la voce fuori campo (assets/voce-artlist.mp3) e abbassa la musica sotto
npx remotion studio           # anteprima interattiva
npx remotion render src/index.ts InnovasolFV out/video.mp4 --codec h264 --crf 16
```

La voce fuori campo (maschile, calda) è stata generata con Artlist (Eleven v3) dal testo:
"Il tuo fotovoltaico? Ci pensiamo noi. / Veniamo a vedere il tuo tetto. / Progettiamo l'impianto su misura. /
Le pratiche le seguiamo noi. / Le nostre squadre lo installano. / Collaudo e conformità, tutto in regola. /
Un solo referente, dall'idea all'energia sul tuo tetto. / Innovasol. Richiedi il tuo sopralluogo."
Le posizioni di ogni frase sono in `scripts/voce.sh`.
