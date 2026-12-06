# Safe PQ

App per cifrare e firmare documenti con algoritmi **resistenti ai computer quantistici**
(standard NIST FIPS 203 e 204). Prima versione: **desktop** per Windows, macOS e Linux.

| Funzione | Algoritmo |
|---|---|
| Scambio di chiavi (ibrido) | X25519 + ML-KEM-768 |
| Cifratura del contenuto | AES-256-GCM |
| Firma digitale | ML-DSA-65 |
| Protezione chiave privata | scrypt (N=2^17) + AES-256-GCM |
| Licenze | firmate ML-DSA-65, verificate offline |

Tutto avviene sul dispositivo: l'app non fa connessioni di rete (CSP `connect-src 'none'`).
I file `.pqc` sono compatibili con lo strumento a riga di comando `tools/pq_cifra.py`.

## Caveau

La scheda **Caveau** custodisce ciò che ha valore: frasi di recupero dei wallet crypto
(con verifica BIP39 in inglese e italiano), chiavi private, password, codici e PIN,
documenti (atti, polizze, certificati) e note riservate, con un valore stimato facoltativo.

- Ogni elemento è sigillato con la propria identità: stesso formato `.pqc` (X25519 + ML-KEM-768,
  AES-256-GCM, firma ML-DSA-65). L'archivio `caveau.json` non contiene nulla in chiaro, nemmeno i titoli.
- Si apre con la password della chiave privata, si chiude da solo dopo 5 minuti di inattività,
  i segreti copiati vengono tolti dagli appunti dopo 30 secondi.
- **Consegna a un contatto** (ad esempio un erede): l'elemento viene sigillato per la sua chiave
  pubblica; lui lo apre dalla scheda Decifra e lo aggiunge al proprio Caveau.
- **Backup**: file `.safepq` con gli elementi già cifrati.
- Le criptovalute restano sulla blockchain: il Caveau protegge l'accesso ai fondi (frase e chiavi),
  non è un wallet e non firma transazioni.
- Piano Prova: fino a 10 elementi; piani a pagamento: senza limite.

## Avvio per sviluppo

```bash
npm install
npm test          # motore, compatibilità con Python, licenze
npm start         # apre l'app
npm run dist      # crea l'installer per il sistema in uso, in release/
```

Gli installer per **Windows (.exe), macOS (.dmg) e Linux (.AppImage)** vengono creati
automaticamente da GitHub Actions (`.github/workflows/safe-pq.yml`) a ogni modifica
di questa cartella: si scaricano dalla pagina della singola esecuzione, sezione *Artifacts*.

## Struttura

```
core/        motore crittografico, Caveau e licenze (JavaScript puro, riusabile su mobile e web)
renderer/    interfaccia (HTML, CSS, JS) + platform.js, unico file che cambia tra piattaforme
desktop/     processo principale Electron e preload (ponte minimo verso il sistema)
config/      chiave PUBBLICA del venditore per le licenze
tools/       licenze.mjs (strumento del venditore), pq_cifra.py (riga di comando)
test/        test automatici e file di prova generati dallo strumento Python
```

Sicurezza della finestra: `contextIsolation`, `sandbox`, niente `nodeIntegration`,
navigazione e nuove finestre bloccate, permessi (fotocamera, microfono...) negati,
strumenti di sviluppo disattivati nella versione installata, archivio scritto in modo atomico
con permessi 0600.

## Piani e licenze

| Piano | Uso | File cifrabili |
|---|---|---|
| Prova gratuita (senza licenza) | valutazione | fino a 5 MB |
| Privato | personale | fino a 250 MB |
| Professionista | professionale e commerciale | fino a 250 MB |
| Azienda | più postazioni | fino a 250 MB |

**Aprire i file ricevuti è sempre gratuito**: chi riceve un documento non deve comprare nulla,
e scopre il prodotto.

### Prima di vendere: chiave del venditore

Il repository contiene una chiave pubblica **di sviluppo** (`"sviluppo": true`, l'app mostra
una banda arancione). Sul tuo computer, una volta sola:

```bash
node tools/licenze.mjs chiavi ~/segreti/safepq-venditore.json
```

- `~/segreti/safepq-venditore.json` è la chiave privata: **mai nel repository**, con un
  backup cifrato (ad esempio cifrato con Safe PQ stessa e copiato su una chiavetta custodita in cassaforte).
  Chi la possiede può emettere licenze valide.
- `config/licenza-pubblica.json` viene riscritto con `"sviluppo": false`: fai commit e ricompila.

Emettere una licenza dopo il pagamento:

```bash
node tools/licenze.mjs emetti ~/segreti/safepq-venditore.json \
  --cliente "Studio Tecnico Rossi" --piano professionista --postazioni 2 --scadenza 2027-12-31
```

Il testo stampato si invia al cliente, che lo incolla nella scheda **Licenza**.
Ogni modifica alla licenza (piano, postazioni, scadenza) ne invalida la firma.
Limite noto: il numero di postazioni non è controllabile offline: è un vincolo contrattuale.

## Percorso verso la vendita

### Tecnico
- [ ] **Firma del codice**: senza, Windows mostra "Autore sconosciuto" e macOS blocca l'app.
  - Windows: certificato di firma del codice (meglio EV o Azure Trusted Signing).
  - macOS: Apple Developer Program (99 $/anno), firma "Developer ID" e notarizzazione.
  - Nel workflow si aggiungono come segreti `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`.
- [ ] **Audit di sicurezza indipendente** del motore e dell'app prima di promettere protezione a clienti paganti.
- [ ] Aggiornamenti automatici con electron-updater (la destinazione di pubblicazione, release GitHub in bozza, è già configurata).
- [ ] Cifratura a blocchi in un Web Worker per file oltre 250 MB senza bloccare la finestra.
- [ ] Recupero delle chiavi per le aziende (chiave di recupero aziendale, gestione centralizzata).

### Mobile e web (stesso motore `core/`)
- [ ] **Mobile**: Capacitor su iOS e Android; serve un nuovo `platform.js` (archivio sicuro del sistema, condivisione file).
  Account Apple (99 $/anno) e Google Play (25 $ una tantum). Gli acquisti dentro le app degli store passano per i loro sistemi di pagamento.
- [ ] **Web**: `platform.js` ha già il ramo browser (localStorage e download). Per un abbonamento servono account, pagamenti e GDPR.

### Commerciale e legale (da verificare con un consulente)
- [ ] **Contratto di licenza (EULA)** e **condizioni di vendita** con limitazione di responsabilità: se un cliente perde la chiave o la password, i dati non sono recuperabili.
- [ ] **Pagamenti e IVA**: per vendere in tutta l'UE conviene un *merchant of record* (es. Paddle, Lemon Squeezy, FastSpring) che gestisce IVA OSS e fatture; in alternativa e-commerce proprio con fatturazione elettronica.
- [ ] **Esportazione**: il software di cifratura è un bene a duplice uso (Reg. UE 2021/821, categoria 5 parte 2). Il software per il mercato di massa venduto al pubblico gode in genere di una deroga, ma per vendite fuori UE va verificato.
- [ ] **Privacy (GDPR)**: l'app non raccoglie dati; servono comunque informativa del sito e gestione dei dati dei clienti per la vendita.
- [ ] **Marchio**: verifica della disponibilità di "Safe PQ" (UIBM/EUIPO) prima di investire nel nome.
- [ ] **Componenti open source**: licenze MIT (librerie @noble) e OFL (caratteri Inter e Outfit), compatibili con la vendita;
  gli avvisi sono inclusi in `THIRD_PARTY_NOTICES.txt` dentro l'app.
