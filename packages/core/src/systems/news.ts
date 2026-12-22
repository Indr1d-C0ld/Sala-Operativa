import type { Report } from "../simulation.js";

/**
 * ◇ Importanza delle notizie per il giocatore (audit di dicembre 2026, punti 3.20 e 7.4). Tre
 * livelli:
 *  - "crisis": ferma l'avanzamento di un mese e conta come notizia significativa nel banco di
 *    taratura: guerre, atomiche, regimi caduti, avvisi CIA, truppe al confine, scandali, elezioni,
 *    la fine della partita, tutto ciò che tocca il paese del giocatore e i disastri con almeno
 *    mille vittime, dove gli aiuti d'emergenza sono una scelta vera;
 *  - "world": si vede fra le ultime notizie: le azioni ostili fra terzi, i disordini dal quinto
 *    stadio in su (se il regime cade arriva anche il cambio di regime, che è di crisi), i
 *    disastri minori, le manovre e gli schieramenti di truppe;
 *  - "noise": resta nell'archivio (tasto N): il calendario, i disordini repressi e quelli fino al
 *    quarto stadio (il 42–51% di tutte le notizie), la diplomazia di routine fra terzi e le
 *    risposte alle proposte, già viste nella finestra di scelta.
 */
export type NewsLevel = "noise" | "world" | "crisis";

/** Notizie sempre di crisi. */
const CRISIS = new Set<Report["key"]>([
  "warStarted", "warWon", "warRepelled", "peaceNegotiated", "warJoined", "troopsSurrendered", "troopsApproaching",
  "nuclearStrike", "nuclearAlert", "nuclearWinter", "nuclearFallout", "regimeChange", "ciaWarning", "covertExposed",
  "mobilization", "surrenderDemandRefused", "electionWon", "electionLost", "termsCompleted", "agendaComplete",
  "playerKilled", "playerOusted", "playerConquered", "allianceInvoked", "allianceEnded", "oilShock",
  "ceasefire", "warTerritory", "warRegime", "liberated", "history",
]);
/** Notizie sempre di contorno. */
const NOISE = new Set<Report["key"]>(["endOfMonth", "endOfYear", "socialSuppressed", "proposalAccepted", "proposalRefused"]);
/** Azioni fra terzi che si vedono: condanne, embargo, operazioni coperte, attacchi. */
const HOSTILE = new Set([6, 11, 12, 14, 15, 16, 20, 24]);

export function newsLevel(r: Report, player: number): NewsLevel {
  if (NOISE.has(r.key)) return "noise";
  if (CRISIS.has(r.key)) return "crisis";
  if (r.key === "socialHappened") {
    const stage = r.stage ?? 0;
    if (r.country === player) return "crisis";
    return stage >= 5 ? "world" : "noise";
  }
  if (r.key === "disaster") return (r.value ?? 0) >= 1000 || r.country === player ? "crisis" : "world";
  if (player >= 0 && (r.actor === player || r.country === player)) return "crisis";
  if (r.key === "aiActionSucceeded" || r.key === "aiActionFailed") return HOSTILE.has(r.action ?? -1) ? "world" : "noise";
  if (r.key === "troopsIncreased") return "noise";
  return "world";
}

/** Notizia significativa: quella che ferma il mese e che il banco di taratura conta. */
export const significant = (r: Report, player: number): boolean => newsLevel(r, player) === "crisis";
