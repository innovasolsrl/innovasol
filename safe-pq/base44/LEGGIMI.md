# Safe PQ su Base44

Tre file, da creare nell'editor del codice di Base44 con **questi percorsi e nomi**:

| File in questa cartella | Dove va in Base44 | Cos'è |
|---|---|---|
| `components/safepq/SafePQEngine.js` | `components/safepq/SafePQEngine.js` | motore e interfaccia dell'app (non modificarlo) |
| `pages/SafePQApp.jsx` | pagina `SafePQApp` | l'app web: Cifra, Decifra, Caveau, Chiavi, Licenza |
| `pages/SafePQ.jsx` | pagina `SafePQ` | la pagina di vendita |

## Passi

1. In Base44 apri l'app e passa all'editor del codice (Dashboard, Code).
2. Crea la cartella `components/safepq` e al suo interno il file `SafePQEngine.js`;
   incolla tutto il contenuto del file omonimo. È lungo (circa 170 KB, quasi tutto su poche righe): incollalo intero.
3. Crea la pagina `SafePQApp` e sostituisci il suo contenuto con `pages/SafePQApp.jsx`.
4. Crea la pagina `SafePQ` e sostituisci il suo contenuto con `pages/SafePQ.jsx`.
5. Se vuoi che la pagina di vendita sia la prima che si vede, impostala come pagina principale.

I pulsanti "Prova gratis" della pagina di vendita aprono `SafePQApp` tramite `createPageUrl("SafePQApp")`:
se dai alla pagina un altro nome, cambialo anche in `SafePQ.jsx`.
Se Base44 non accetta l'import `@/components/safepq/SafePQEngine`, controlla che il file sia
proprio in quella cartella (stesso nome, maiuscole comprese).

## Da sapere

- **Niente server, niente database**: chiavi e Caveau restano nel browser di chi usa l'app
  (`localStorage`, contenuti cifrati). Se l'utente cancella i dati del browser li perde:
  per questo l'app fa salvare il backup del file `.key` e del Caveau.
- Il browser concede a ogni sito circa 5 MB di `localStorage`: nell'app web il Caveau è adatto a
  frasi di recupero, chiavi, password e piccoli documenti. Per archivi grandi c'è l'app desktop.
- I file `.pqc` sono gli stessi dell'app desktop e dello strumento `pq_cifra.py`: si aprono ovunque.
- I pulsanti **Acquista** mostrano per ora "sarà attivo a breve": vanno collegati al sistema di
  pagamento quando sarà scelto.
- La licenza usa ancora la **chiave di sviluppo** (banda arancione in alto nell'app). Dopo aver
  generato la chiave del venditore, rigenera questi file con `npm run base44` nella cartella `safe-pq`.
