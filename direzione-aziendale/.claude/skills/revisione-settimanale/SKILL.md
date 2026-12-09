---
name: revisione-settimanale
description: Usa quando l'utente chiede la revisione settimanale ("fai la revisione settimanale", "revisione della settimana", "weekly review") della Direzione Aziendale Innovasol. Rilegge commesse, persone e inbox, incrocia i dati del gestionale e segnala cosa è fermo.
---

# Revisione settimanale

Lavora nella cartella `direzione-aziendale/` e rispetta le regole del suo `CLAUDE.md`. Non scrivere nel gestionale e non inviare nulla: questa skill legge, segnala e propone.

## 1. Commesse
Leggi l'intestazione di ogni file in `commesse/` (salta `_modello.md`). Segnala:
- le commesse con `aggiornata_il` più vecchio di **14 giorni**;
- le commesse senza `prossimo_passo`;
- le commesse con data di fine lavori già passata (dal diario o dal gestionale) che non risultano concluse;
- le commesse arrivate al 100% di avanzamento nel gestionale: la DiCo va preparata con la skill dedicata.

Lo `stato` è quello di Edilizia in Cloud: se il gestionale riporta uno stato diverso da quello del file, aggiorna il file e annotalo nel diario.

## 2. Persone
Leggi l'intestazione di ogni file in `persone/` (salta `_modello.md`). Segnala i clienti con almeno una commessa aperta e `ultimo_contatto` più vecchio di **30 giorni** o vuoto. Raggruppa le schede senza telefono o email in un'unica riga "schede da completare".

## 3. Gestionale
Se il connettore Edilizia in Cloud è disponibile, raccogli:
- `cantieri_a_rischio`
- `preventivi_da_ricontattare`
- `pagamenti_in_ritardo` e `rate_da_incassare`
- `scadenze_durc` e `documenti_in_scadenza`

Se il connettore non è disponibile, dillo in una riga e prosegui. Abbina i risultati alle commesse tramite `codice_gestionale` e segnala le commesse del gestionale che non hanno ancora un file in `commesse/`.

## 4. Inbox
Per ogni voce di `inbox.md` proponi dove spostarla. Spostala solo dopo che l'utente ha confermato.

## 5. Resoconto
Scrivi il resoconto in `revisioni/AAAA-Wnn.md` (anno e settimana ISO), con queste sezioni:
1. **Da fare subito**: al massimo 5 punti, i più urgenti per primi.
2. **Commesse ferme**
3. **Persone da ricontattare**
4. **Soldi e scadenze**: solo i dati letti dal gestionale.
5. **Inbox**: le proposte di smistamento.
6. **Decisioni da prendere**: domande aperte emerse dalla revisione.

In chat dai solo il riepilogo di "Da fare subito" e il percorso del resoconto.
