/**
 * Testi delle notizie e dei rapporti dei consiglieri, nella lingua scelta, e suoni delle notizie.
 */
import type { AdvisorLine, Report } from "@melchior/core";
import type { SoundName } from "./audio.js";
import { plurale } from "./i18n.js";
import { maiuscola } from "./paesi.js";
import { S, money, nome, np, pct } from "./stato.js";
import { fill } from "./testo.js";

/** Nome dell'azione dentro una frase: iniziale minuscola, senza la nota sul costo del giocatore. */
export const aiActionName = (code: number): string => {
  const n = (S.testi.azioni[code] ?? "").replace(/ \(.*\)$/, "");
  return n.charAt(0).toLowerCase() + n.slice(1);
};

/** ◇ Nome di un'alleanza (id delle regole di generazione). */
export const nomeAlleanza = (id?: string): string => (S.testi.alleanze as Record<string, string>)[id ?? ""] ?? "";

/** Data di una notizia: giorno e mese, o con l'anno. */
export const dataNotizia = (r: Report, breve = true): string =>
  (breve ? S.f.giornoMese : S.f.dataBreve).format(new Date(r.day * 86_400_000));

/** Le notizie che contano per il giocatore (la chiusura del mese è solo un segno sul calendario). */
export const notizieVere = (reports: readonly Report[]): Report[] => reports.filter((r) => r.key !== "endOfMonth");

export function reportText(r: Report): string {
  const t = S.testi;
  const country = nome(r.country);
  const actor = nome(r.actor);
  const stage = r.stage ? t.stadi[r.stage - 1] ?? "" : "";
  const ctx = { ...np("paese", r.country), ...np("attore", r.actor), ...np("colpevole", r.actor) };
  /** Frase con i nomi dei paesi (articoli e preposizioni) e la maiuscola iniziale. */
  const f = (s: string, p: Record<string, string> = {}) => maiuscola(fill(s, { ...ctx, ...p }));
  switch (r.key) {
    case "endOfMonth": return t.fineMese;
    case "endOfYear": return t.fineAnno;
    case "socialHappened": return f(t.socialeAvvenuto, { paese: country, stadio: stage });
    case "socialSuppressed": return f(t.socialeRepresso, { paese: country, stadio: stage });
    case "regimeChange": return f(t.cambioRegime, { paese: country });
    case "playerKilled": return t.presidenteUcciso;
    case "playerOusted": return t.presidenteDestituito;
    case "playerConquered": return t.paeseConquistato;
    case "actionSucceeded":
    case "actionFailed":
      return f(r.key === "actionSucceeded" ? t.azioneRiuscita : t.azioneFallita,
        { azione: t.azioni[r.action ?? 0] ?? "", paese: country });
    case "aiActionSucceeded":
    case "aiActionFailed":
      // ◇ contro il presidente: complotto sventato dal controspionaggio, o crisi invece della fine
      if (r.outcome === "foiled") return f(t.operazioneSventata, { attore: actor, azione: aiActionName(r.action ?? 0) });
      if (r.outcome === "crisis") return f(t.crisiPresidente, { attore: actor, azione: aiActionName(r.action ?? 0), v: String(r.value ?? 0) });
      return f(r.key === "aiActionSucceeded" ? t.azioneIaRiuscita : t.azioneIaFallita,
        { attore: actor, azione: aiActionName(r.action ?? 0), paese: country });
    case "reactionPrevented":
    case "reactionFailed":
      return f(r.key === "reactionPrevented" ? t.reazioneRiuscita : t.reazioneFallita,
        { reazione: t.reazioniInFrase[r.reaction ?? 0] ?? "", attore: actor, paese: country });
    case "sanctionsVetoed": return f(t.vetoSanzioni, { attore: actor });
    case "proposalAccepted":
    case "proposalRefused":
      return f(r.key === "proposalAccepted" ? t.propostaAccettata : t.propostaRespinta,
        { attore: actor, azione: aiActionName(r.action ?? 0) });
    case "electionWon": return f(t.rielezione, { n: String(r.stage ?? 2) });
    case "electionLost": return f(t.sconfittaElettorale, { v: String(r.stage ?? 0) });
    case "termsCompleted": return t.mandatiCompleti;
    case "disaster": {
      const p = {
        tipo: t.disastri[r.stage ?? 0] ?? "", dir: t.direzioni[r.action ?? 0] ?? "", paese: country,
        vittime: S.f.num.format(r.value ?? 0), danni: money(r.value2 ?? 0), m: S.f.dec.format(r.value3 ?? 0),
      };
      const base = f(r.stage === 1 ? t.notiziaTerremoto : t.notiziaDisastro, p);
      return r.actor !== undefined ? base + f(t.colpevole, { colpevole: actor }) : base;
    }
    case "troopsApproaching": return f(t.truppeAlConfine, { attore: actor, paese: country });
    case "troopsDeployed": return f(t.truppeSchierate, { attore: actor, paese: country });
    case "troopsIncreased": return f(t.truppeAumentate, { attore: actor, paese: country });
    case "deployRefused": return f(t.schieramentoRifiutato, { attore: actor, paese: country });
    case "warJoined": return f(t.entraInGuerra, { attore: actor, paese: country });
    case "troopsSurrendered": return f(t.truppeArrese, { attore: actor, paese: country });
    case "mobilization": return fill(t.mobilitazione, { n: S.f.num.format(r.value ?? 0) });
    case "surrenderDemandRefused": return f(t.resaRifiutata, { attore: actor });
    case "nuclearStrike": return f(t.attaccoNucleare, { attore: actor, paese: country });
    case "nuclearFallout": return f(plurale(t.ricaduta, r.stage ?? 0), { n: String(r.stage ?? 0), paese: country });
    case "nuclearWinter": return t.invernoNucleare;
    case "nuclearAlert": return f(t.allertaNucleare, { attore: actor, paese: country });
    case "warStarted": return f(t.guerraIniziata, { attore: actor, paese: country });
    case "warWon": return f(t.guerraVinta, { attore: actor, paese: country });
    case "warRepelled": return f(t.guerraRespinta, { attore: actor, paese: country });
    case "peaceNegotiated": return f(t.paceNegoziata, { attore: actor, paese: country });
    case "ciaWarning": return r.action !== undefined
      ? f(t.avvisoCiaOperazione, { attore: actor, paese: country, azione: aiActionName(r.action) })
      : f(t.avvisoCia, { attore: actor, paese: country });
    case "covertExposed": return f(t.scandaloCoperta, { paese: country });
    case "militaryExercises": return f(t.esercitazioni, { attore: actor, paese: country });
    case "alliesLeft": return fill(plurale(t.alleatiPersi, r.value ?? 0), { n: S.f.num.format(r.value ?? 0) });
    case "popularityDanger": return fill(t.pericoloPopolarita, { v: S.f.num.format(r.value ?? 0) });
    case "allianceInvoked": return f(plurale(t.alleanzaChiamata, r.value ?? 0), { alleanza: nomeAlleanza(r.alliance), n: S.f.num.format(r.value ?? 0) });
    case "allianceAnswer": return f(t.alleanzaRisposta[r.stage ?? 0] ?? "", { alleanza: nomeAlleanza(r.alliance), n: S.f.num.format(r.value ?? 0) });
    case "coalitionAnswer": return f(t.coalizioneRisposta[r.stage ?? 0] ?? "", { n: S.f.num.format(r.value ?? 0) });
    case "confidenceWon": return t.fiduciaOttenuta;
    case "orbitAnswer": return f(t.vicinoRisposta[r.stage === 2 && !r.value ? 3 : r.stage ?? 0] ?? "", { attore: actor });
    case "protestAnswer": return fill(t.protestaRisposta[r.stage ?? 0] ?? "", { n: S.f.num.format(r.value ?? 0) });
    // ◇ l'avversario stringe (di uno o due gradini) o allenta
    case "rivalStep": return f(t.avversario[(r.value ?? 0) > 0 ? (r.stage ?? 1) - 1 : r.stage ? 2 : 3] ?? "", { attore: actor, paese: country });
    case "earlyVote": return fill(t.votoAnticipato, { n: S.f.num.format(r.value ?? 0) });
    case "snapVote": return fill(t.votoIndetto, { n: S.f.num.format(r.value ?? 0) });
    case "campaign": {
      const v = r.value ?? 0;
      return fill(t.campagnaVoto[v < 0 ? 0 : v > 0 ? 1 : 2] ?? "", { v: `${v > 0 ? "+" : ""}${S.f.num.format(v)}` });
    }
    case "allianceLeft": return f(t.alleanzaUscita, { alleanza: nomeAlleanza(r.alliance) });
    case "allianceEnded": return f(t.alleanzaFinita, { alleanza: nomeAlleanza(r.alliance) });
    case "oilShock": return fill(t.petrolioCrisi, { v: S.f.num.format(Math.round(100 * (r.value ?? 0))) });
    case "oilCalm": return t.petrolioCalmo;
    case "history": return (t.storia as Record<string, { esiti: Record<string, string> }>)[r.event ?? ""]?.esiti[r.branch ?? ""] ?? t.titoloStoria;
    case "ceasefire": return f(r.value ? t.treguaCeduta : t.tregua, { v: String(r.value ?? 0) });
    case "warTerritory": return f(t.guerraTerritorio, { v: String(r.value ?? 0) });
    case "warRegime": return f(t.guerraRegime);
    case "liberated": return f(r.value === 1 ? t.liberatoDaSe : t.liberato);
    case "withdrawalRefused": return f(t.ritiroRifiutato);
    case "ceasefireRefused": return f(t.treguaRifiutata);
    case "reinforcements": return f(t.rinforziNostri, { n: S.f.num.format(r.value ?? 0) });
    case "refugees": return f(t.rifugiati, { n: S.f.num.format(r.value ?? 0) });
    case "agendaComplete": return fill(t.agendaCompiuta, { v: S.f.num.format(r.value ?? 0) });
  }
}

/** Una riga del rapporto di un consigliere. */
export function advisorText(l: AdvisorLine, news: readonly Report[]): string {
  const t = S.testi;
  if (l.key === "pressNews") {
    const r = l.ref !== undefined ? news[l.ref] : undefined;
    return r ? `${dataNotizia(r)} ${reportText(r)}` : "";
  }
  const v = l.value ?? 0;
  const v2 = l.value2 ?? 0;
  const raw = (t.rapporti as Record<string, string>)[l.key] ?? l.key;
  // "|" separa singolare e plurale: il numero che decide è v2 per i paesi all'estero, v altrove
  const s = plurale(raw, l.key === "defenseAbroad" ? v2 : v);
  return maiuscola(fill(s, {
    paese: nome(l.country), altro: nome(l.other), ...np("paese", l.country), ...np("altro", l.other),
    v: S.f.dec.format(v), v0: S.f.num.format(v), vp: pct(v), v2: S.f.dec.format(v2), pv2: pct(v2), soldi2: money(v2),
    umore: t.umori[v - 1] ?? "", azione: aiActionName(v), alleanza: nomeAlleanza(l.alliance),
    data: l.day !== undefined ? S.f.dataBreve.format(new Date(l.day * 86_400_000)) : "", tipo: (t.disastri[v2] ?? "").toLowerCase(),
    squadra: v ? fill(t.squadraN, { n: String(v) }) : t.nessunaSquadra,
    coalizione: [l.country, l.other].filter((i) => i !== undefined && i >= 0).map(nome).join(" + ") || "-",
  }));
}

/** Suono di ogni tipo di notizia; vince il più importante (SOUND_RANK). */
export const SOUND_OF: Partial<Record<Report["key"], SoundName>> = {
  nuclearStrike: "nucleare", nuclearWinter: "nucleare",
  warStarted: "guerra", warJoined: "guerra", troopsApproaching: "allarme",
  electionLost: "sconfitta", playerKilled: "sconfitta", playerOusted: "sconfitta", playerConquered: "sconfitta",
  troopsSurrendered: "sconfitta", warRepelled: "notizia", warWon: "guerra",
  disaster: "disastro", nuclearFallout: "disastro", electionWon: "vittoria", termsCompleted: "vittoria", agendaComplete: "vittoria", peaceNegotiated: "vittoria",
  ciaWarning: "allarme", popularityDanger: "allarme", alliesLeft: "allarme", allianceInvoked: "allarme", allianceLeft: "allarme", allianceEnded: "allarme", oilShock: "allarme",
  history: "notizia", ceasefire: "vittoria", liberated: "vittoria", warTerritory: "guerra", warRegime: "guerra",
  reinforcements: "truppe", ceasefireRefused: "fallimento", withdrawalRefused: "fallimento",
  allianceAnswer: "conferma", coalitionAnswer: "conferma", confidenceWon: "vittoria", protestAnswer: "disordini", orbitAnswer: "notizia", rivalStep: "allarme", earlyVote: "allarme", snapVote: "squillo", campaign: "notizia", oilCalm: "notizia", refugees: "notizia", nuclearAlert: "allarme", mobilization: "allarme", covertExposed: "fallimento",
  troopsDeployed: "truppe", troopsIncreased: "truppe", militaryExercises: "truppe", deployRefused: "fallimento",
  socialHappened: "disordini", socialSuppressed: "notizia",
  actionSucceeded: "conferma", actionFailed: "fallimento", reactionPrevented: "conferma", reactionFailed: "fallimento",
  proposalAccepted: "conferma", proposalRefused: "fallimento", sanctionsVetoed: "notizia",
  regimeChange: "notizia", aiActionSucceeded: "notizia",
  endOfMonth: "mese", endOfYear: "mese",
};
export const SOUND_RANK: SoundName[] = [
  "nucleare", "guerra", "sconfitta", "disastro", "vittoria", "allarme", "squillo", "disordini", "truppe",
  "conferma", "fallimento", "notizia", "mese",
];
