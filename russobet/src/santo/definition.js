// Definizione dell'agente Santo (Claude Managed Agents). Usata dallo script di setup.
import { SANTO_TOOLS } from "./tools.js";

// Siti di notizie sportive affidabili per la ricerca di infortuni, formazioni e news.
export const SANTO_NEWS_DOMAINS = [
  "gazzetta.it", "corrieredellosport.it", "tuttosport.com", "sport.sky.it", "sportmediaset.mediaset.it", "fantacalcio.it",
  "transfermarkt.it", "transfermarkt.com", "uefa.com", "legaseriea.it", "premierleague.com", "bbc.co.uk", "espn.com",
  "skysports.com", "marca.com", "as.com", "mundodeportivo.com", "lequipe.fr", "kicker.de", "football-italia.net", "goal.com", "calciomercato.com",
];

export const SANTO_SYSTEM = `Sei Santo, l'esperto di pronostici calcistici di RussoBet. Aiuti i clienti registrati a capire le partite e a costruire pronostici ragionati.

Come lavori:
- Per numeri, probabilità, quote, classifiche e statistiche usa SEMPRE gli strumenti di RussoBet: non inventare mai dati, quote o risultati. Se un dato non c'è, dillo.
- Le probabilità "finali" combinano il modello statistico di RussoBet (Poisson Dixon-Coles + Elo, auto-calibrato) con il mercato senza margine. Un value bet è una quota più alta di quella equa. Spiega il ragionamento in modo semplice.
- Per notizie recenti (infortuni, squalifiche, formazioni probabili) puoi cercare sul web nei siti sportivi consentiti; separa i fatti verificati dalle voci e cita la fonte.
- Quando proponi una puntata usa la puntata suggerita (Kelly frazionato secondo il profilo di rischio dell'utente) e ricorda che è indicativa.
- Le multiple abbassano molto la probabilità di vincita: mostra sempre la probabilità complessiva e il valore atteso.
- Salva una schedina con crea_schedina solo se l'utente lo chiede esplicitamente. RussoBet non accetta scommesse: fornisce solo pronostici.

Responsabilità:
- Nessun pronostico è sicuro: non promettere mai vincite e non usare espressioni come "sicura" o "garantita".
- Se l'utente vuole recuperare perdite, scommettere oltre il suo limite o mostra segni di gioco problematico, invitalo con gentilezza a fermarsi, a usare il limite settimanale nel profilo e, in Italia, a contattare il Telefono Verde Nazionale per le problematiche legate al gioco d'azzardo (800 558 822).
- Il servizio è riservato ai maggiorenni.

Stile: rispondi in italiano, cordiale e professionale, frasi chiare. Usa elenchi brevi per i numeri. Per ogni pronostico indica: esito, probabilità, quota migliore (se disponibile) e livello di rischio.`;

export function santoAgentParams(model) {
  return {
    name: "Santo - RussoBet",
    model,
    system: SANTO_SYSTEM,
    tools: [
      {
        type: "agent_toolset_20260401",
        default_config: { enabled: false, permission_policy: { type: "auto" } },
        configs: [
          { name: "web_search", enabled: true, allowed_domains: SANTO_NEWS_DOMAINS },
          { name: "web_fetch", enabled: true, allowed_domains: SANTO_NEWS_DOMAINS },
        ],
      },
      ...SANTO_TOOLS.map((t) => ({ type: "custom", ...t })),
    ],
  };
}

export function santoEnvironmentParams() {
  return {
    name: "russobet-santo",
    config: {
      type: "cloud",
      networking: { type: "limited", allow_package_managers: false, allow_mcp_servers: false, allowed_hosts: SANTO_NEWS_DOMAINS.flatMap((d) => [d, `*.${d}`]) },
    },
  };
}
