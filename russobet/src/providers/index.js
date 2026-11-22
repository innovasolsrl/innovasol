import { config } from "../config.js";
import { createApiFootballProvider } from "./apiFootball.js";
import { createFootballDataProvider } from "./footballData.js";
import { createDemoProvider } from "./demo.js";

export function createProvider() {
  const p = config.provider;
  if (p === "api-football" || (p === "auto" && config.apiFootballKey)) {
    if (!config.apiFootballKey) throw new Error("API_FOOTBALL_KEY mancante");
    return createApiFootballProvider();
  }
  if (p === "football-data" || (p === "auto" && config.footballDataKey)) {
    if (!config.footballDataKey) throw new Error("FOOTBALL_DATA_KEY mancante");
    return createFootballDataProvider();
  }
  return createDemoProvider();
}
