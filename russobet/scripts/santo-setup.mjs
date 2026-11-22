// Crea UNA VOLTA l'ambiente e l'agente Santo su Claude Managed Agents e ne salva gli id
// in data/santo.json. Da eseguire dopo aver impostato ANTHROPIC_API_KEY: npm run santo:setup
import Anthropic from "@anthropic-ai/sdk";
import { config } from "../src/config.js";
import { santoAgentParams, santoEnvironmentParams } from "../src/santo/definition.js";
import { santoIds, saveSantoIds } from "../src/santo/agent.js";

if (!config.aiEnabled) {
  console.error("Imposta ANTHROPIC_API_KEY nel file .env prima di eseguire il setup di Santo.");
  process.exit(1);
}
const existing = santoIds();
if (existing) {
  console.log("Santo è già configurato:", existing);
  console.log("Per modificarne il comportamento aggiorna l'agente esistente invece di crearne uno nuovo.");
  process.exit(0);
}
const client = new Anthropic();
const environment = await client.beta.environments.create(santoEnvironmentParams());
const agent = await client.beta.agents.create(santoAgentParams(config.anthropicModel));
saveSantoIds({ agentId: agent.id, agentVersion: agent.version, environmentId: environment.id, createdAt: new Date().toISOString() });
console.log(`Santo creato: agente ${agent.id} (versione ${agent.version}), ambiente ${environment.id}`);
