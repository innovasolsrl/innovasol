# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Questa cartella è la **Direzione Aziendale di Innovasol**: il posto dove trovare tutto ciò che si fa in azienda. Innovasol installa impianti fotovoltaici, sistemi di accumulo, climatizzatori, pompe di calore e wallbox, e fa pulizia dei moduli. Rispondi e scrivi sempre in **italiano**.

## Dove si trova cosa

| Percorso | Contenuto |
|---|---|
| `inbox.md` | Appunti veloci da smistare. Ogni voce inizia con la data. |
| `commesse/` | Un file per ogni cantiere o lavoro, nato da `commesse/_modello.md`. |
| `persone/` | Un file per ogni cliente, fornitore, collaboratore o tecnico, nato da `persone/_modello.md`. |
| `decisioni.md` | Registro delle decisioni: data, decisione, motivo, chi l'ha presa. La voce più recente va in cima. |
| `memoria.md` | Fatti stabili che devi ricordare tra una sessione e l'altra (preferenze, abitudini, regole aziendali). |
| `regole/scrittura.md` | Come scrivere email, messaggi e documenti per Innovasol. Leggilo prima di scrivere qualsiasi testo da inviare. |
| `revisioni/` | I resoconti della revisione settimanale (`AAAA-Wnn.md`). |

## Regole di lavoro

- **Il gestionale è la fonte dei numeri.** Importi, fatture, incassi, preventivi, ore e scadenze stanno in Edilizia in Cloud: leggili da lì con il connettore e non ricopiarli qui, dove invecchierebbero. Qui vanno note, contesto, accordi presi a voce e decisioni. Collega una commessa al gestionale con il suo codice nel campo `codice_gestionale`.
- **Mai scrivere nel gestionale, né inviare email o messaggi, senza conferma esplicita.** Mostra prima destinatario e testo.
- **Collegamenti tra file.** Usa la forma `[[persone/nome-cognome]]` e `[[commesse/codice-o-nome]]`, così la cartella si apre anche come vault di Obsidian con la vista a grafo.
- **Nomi dei file** in minuscolo, con trattini e senza accenti: `persone/mario-rossi.md`, `commesse/2026-031-rossi-fv-6kw.md`.
- **Date** sempre nel formato `AAAA-MM-GG`. Quando aggiorni una commessa o registri un contatto con una persona, aggiorna anche `aggiornata_il` o `ultimo_contatto` nell'intestazione del file: la revisione settimanale li usa per trovare ciò che è fermo.
- **Smistamento dell'inbox.** Quando sposti una voce di `inbox.md` nel file giusto, cancellala dall'inbox. Se non sai dove va, lasciala e chiedi.
- **Memoria.** Quando l'utente ti dice qualcosa da ricordare ("d'ora in poi…", "ricorda che…"), aggiungilo a `memoria.md`.
- **Dati personali.** Questa cartella contiene dati di clienti e collaboratori: non inviarli a servizi esterni se non è necessario per il compito richiesto.

## Skill collegate

- `revisione-settimanale` (in `.claude/skills/`): si avvia con "fai la revisione settimanale".
- Le skill aziendali già attive vanno usate per i rispettivi documenti: preventivi, DiCo DM 37/08, programma lavori giornaliero e studio di fattibilità FV. Quando ne produci uno, annotalo nella commessa collegata.
