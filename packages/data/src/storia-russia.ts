import type { Effect, HistoryEvent } from "@melchior/core";

/**
 * ◇ Gli eventi storici con scelte russe (docs/PIANO-PAESI.md, tappa 4): avvengono solo a chi guida la
 * Russia. `auto` è la scelta vera; gli effetti e i pesi degli esiti sono nostri. Nessuna guerra parte
 * da sola: la scelta già pronta, quella che non costa capitale, è sempre la meno violenta, e chi invade
 * lo paga in vite, economia e fiducia. I testi stanno nei cataloghi dell'interfaccia (`storia.<id>`).
 */
const uno = (to: string) => ({ to, weight: 1 });
const evento = (e: Omit<HistoryEvent, "decides">): HistoryEvent => ({ ...e, decides: "RS" });
/** Quello che pensano di Mosca i paesi occidentali, tutti insieme. */
const occidente = (d: number): Effect[] => ["US", "UK", "FR", "GM", "PL", "JA"].map((k) => ({ opinion: [k, "RS", d] }) as Effect);
const embarghi = (...codici: string[]): Effect[] => codici.map((k) => ({ embargo: [k, "RS"] }) as Effect);
const casa = { alive: "RS" } as const;

export const storiaRussia: HistoryEvent[] = [
  evento({
    id: "ru_prezzi", date: "1992-01-15", country: "RS", when: [casa], auto: 0,
    choices: [
      { id: "libera", cost: 10, outcomes: [uno("shock")] },
      { id: "gradi", cost: 25, outcomes: [{ to: "gradi", weight: 65 }, { to: "vuoti", weight: 35 }] },
      { id: "fermi", outcomes: [uno("vuoti")] },
    ],
    effects: {
      shock: [{ economy: ["RS"], gdp: -0.04, growth: 0.012 }, { popularity: -6 }, { ler: "RS", by: -0.03 }, { unrest: ["RS"], outcry: 15 }, ...occidente(10)],
      gradi: [{ economy: ["RS"], gdp: -0.015, growth: 0.006 }, { popularity: -1 }, { debt: 0.02 }],
      vuoti: [{ economy: ["RS"], gdp: -0.02, growth: -0.01 }, { popularity: -4 }, { unrest: ["RS"], outcry: 10 }],
    },
  }),
  evento({
    id: "ru_parlamento", date: "1993-09-21", country: "RS", when: [casa], auto: 0,
    choices: [
      { id: "carri", cost: 5, outcomes: [uno("cannonate")] },
      { id: "voto", cost: 25, outcomes: [{ to: "accordo", weight: 65 }, { to: "stallo", weight: 35 }] },
      { id: "cedi", outcomes: [uno("stallo")] },
    ],
    effects: {
      cannonate: [{ toll: "RS", people: 150 }, { popularity: -5 }, { ler: "RS", by: 0.04 }, { capital: 5 }, ...occidente(-5)],
      accordo: [{ popularity: 4 }, { ler: "RS", by: -0.02 }, ...occidente(10)],
      stallo: [{ popularity: -2 }, { ler: "RS", by: -0.06 }, { capital: -10 }],
    },
  }),
  evento({
    id: "ru_cecenia", date: "1994-12-11", country: "RS", when: [casa], auto: 0,
    choices: [
      { id: "attacca", cost: 15, outcomes: [{ to: "guerra", weight: 90 }, { to: "resa", weight: 10 }] },
      { id: "autonomia", cost: 25, outcomes: [{ to: "autonomia", weight: 65 }, { to: "stallo", weight: 35 }] },
      { id: "aspetta", outcomes: [uno("stallo")] },
    ],
    effects: {
      guerra: [{ toll: "RS", people: 45000 }, { army: "RS", factor: 0.97 }, { popularity: -8 }, { ler: "RS", by: -0.05 }, { debt: 0.02 }, { unrest: ["RS"], outcry: 12 }, ...occidente(-12)],
      resa: [{ toll: "RS", people: 3000 }, { popularity: 2 }, { ler: "RS", by: 0.04 }, ...occidente(-5)],
      autonomia: [{ popularity: 1 }, { ler: "RS", by: -0.02 }, ...occidente(12)],
      stallo: [{ popularity: -2 }, { ler: "RS", by: -0.04 }],
    },
  }),
  evento({
    id: "ru_rublo", date: "1998-08-17", country: "RS", when: [casa, { happened: "asia97" }], auto: 0,
    choices: [
      { id: "svaluta", cost: 10, outcomes: [uno("default")] },
      { id: "prestito", cost: 25, outcomes: [{ to: "retto", weight: 35 }, { to: "default", weight: 65 }] },
      { id: "stampa", outcomes: [uno("inflazione")] },
    ],
    effects: {
      default: [{ economy: ["RS"], gdp: -0.05, growth: 0.02 }, { debt: -0.05 }, { popularity: -8 }, { ler: "RS", by: -0.04 }, { opinion: ["GM", "RS", -10] }],
      retto: [{ economy: ["RS"], gdp: -0.015, growth: 0.005 }, { debt: 0.06 }, { popularity: -2 }],
      inflazione: [{ economy: ["RS"], gdp: -0.05, growth: -0.01 }, { popularity: -10 }, { ler: "RS", by: -0.06 }, { unrest: ["RS"], outcry: 20 }],
    },
  }),
  evento({
    id: "ru_cecenia2", date: "1999-10-01", country: "RS", when: [casa, { not: { happened: "ru_cecenia", branch: "autonomia" } }], auto: 0,
    choices: [
      { id: "attacca", cost: 15, outcomes: [uno("guerra")] },
      { id: "confine", cost: 15, outcomes: [{ to: "contenuta", weight: 70 }, { to: "attentati", weight: 30 }] },
      { id: "tratta", outcomes: [{ to: "tregua", weight: 45 }, { to: "attentati", weight: 55 }] },
    ],
    effects: {
      guerra: [{ toll: "RS", people: 35000 }, { army: "RS", factor: 0.98 }, { popularity: 3 }, { debt: 0.02 }, ...occidente(-18)],
      contenuta: [{ toll: "RS", people: 1500 }, { popularity: 1 }, ...occidente(3)],
      tregua: [{ popularity: 1 }, { ler: "RS", by: -0.01 }, ...occidente(12)],
      attentati: [{ toll: "RS", people: 500 }, { popularity: -5 }, { ler: "RS", by: -0.04 }],
    },
  }),
  evento({
    id: "ru_kursk", date: "2000-08-14", country: "RS", when: [casa], auto: 2,
    choices: [
      { id: "aiuti", cost: 10, outcomes: [uno("aiuti")] },
      { id: "verita", cost: 15, outcomes: [uno("verita")] },
      { id: "taci", outcomes: [uno("silenzio")] },
    ],
    effects: {
      aiuti: [{ toll: "RS", people: 118 }, { popularity: 1 }, { opinion: ["NO", "RS", 20] }, { opinion: ["UK", "RS", 15] }],
      verita: [{ toll: "RS", people: 118 }, { popularity: 3 }, { ler: "RS", by: -0.02 }],
      silenzio: [{ toll: "RS", people: 118 }, { popularity: -6 }, { ler: "RS", by: -0.01 }],
    },
  }),
  evento({
    id: "ru_nato", date: "2004-04-02", country: "LH", when: [casa, { happened: "nato04", branch: "si" }], auto: 1,
    choices: [
      { id: "consiglio", cost: 20, outcomes: [uno("consiglio")] },
      { id: "protesta", outcomes: [uno("protesta")] },
      { id: "missili", cost: 10, outcomes: [uno("missili")] },
    ],
    effects: {
      consiglio: [{ popularity: -2 }, ...occidente(15), { opinion: ["LH", "RS", 15] }, { opinion: ["EN", "RS", 15] }, { opinion: ["LG", "RS", 15] }, { peace: 0.1 }],
      protesta: [{ popularity: 0.5 }, { opinion: ["US", "RS", -5] }],
      missili: [{ popularity: 2 }, { debt: 0.006 }, ...occidente(-12), { opinion: ["LH", "RS", -25] }, { opinion: ["UP", "RS", -8] }, { opinion: ["GG", "RS", -8] }, { peace: -0.1 }],
    },
  }),
  evento({
    id: "ru_gas", date: "2006-01-01", country: "UP", when: [casa, { free: "UP" }], auto: 0,
    choices: [
      { id: "chiudi", cost: 5, outcomes: [{ to: "chiuso", weight: 80 }, { to: "piegata", weight: 20 }] },
      { id: "gradi", cost: 15, outcomes: [uno("gradi")] },
      { id: "sconto", outcomes: [uno("sconto")] },
    ],
    effects: {
      chiuso: [{ opinion: ["UP", "RS", -35] }, { opinion: ["GM", "RS", -12] }, { opinion: ["PL", "RS", -15] }, { opinion: ["FR", "RS", -8] }, { opinion: ["GG", "RS", -10] }, { popularity: 1 }, { debt: -0.002 }],
      piegata: [{ opinion: ["UP", "RS", -25] }, { opinion: ["GM", "RS", -8] }, { popularity: 2 }, { debt: -0.006 }],
      gradi: [{ opinion: ["UP", "RS", 8] }, { opinion: ["GM", "RS", 8] }, { debt: -0.003 }],
      sconto: [{ opinion: ["UP", "RS", 18] }, { debt: 0.004 }, { popularity: -1 }],
    },
  }),
  evento({
    id: "ru_georgia", date: "2008-08-08", window: 20, country: "GG", when: [casa, { free: "GG" }, { not: { war: "GG" } }], auto: 0,
    choices: [
      { id: "invadi", cost: 15, outcomes: [uno("guerra")] },
      { id: "respingi", cost: 10, outcomes: [uno("respinti")] },
      { id: "parigi", outcomes: [{ to: "tregua", weight: 70 }, { to: "umiliati", weight: 30 }] },
    ],
    effects: {
      guerra: [{ war: ["RS", "GG"], aim: "territory", front: 12 }, { opinion: ["GG", "RS", -70] }, { opinion: ["UP", "RS", -25] }, { opinion: ["MD", "RS", -15] }, ...occidente(-20), { economy: ["RS"], gdp: -0.01, growth: -0.004 }, { popularity: 2 }],
      respinti: [{ toll: "GG", people: 400 }, { toll: "RS", people: 160 }, { opinion: ["GG", "RS", -40] }, { opinion: ["UP", "RS", -10] }, ...occidente(-8), { popularity: 3 }],
      tregua: [{ opinion: ["GG", "RS", 10] }, ...occidente(12), { popularity: -1 }, { peace: 0.1 }],
      umiliati: [{ popularity: -5 }, { ler: "RS", by: -0.03 }, ...occidente(6)],
    },
  }),
  evento({
    id: "ru_petrolio", date: "2008-11-20", country: "RS", when: [casa, { happened: "crisi08" }], auto: 0,
    choices: [
      { id: "fondo", cost: 10, outcomes: [uno("fondo")] },
      { id: "imprese", cost: 30, outcomes: [{ to: "imprese", weight: 60 }, { to: "sprechi", weight: 40 }] },
      { id: "nulla", outcomes: [uno("crollo")] },
    ],
    effects: {
      fondo: [{ debt: 0.05 }, { economy: ["RS"], growth: 0.006 }, { popularity: 3 }],
      imprese: [{ debt: 0.05 }, { economy: ["RS"], growth: 0.012 }, { popularity: 1 }],
      sprechi: [{ debt: 0.05 }, { economy: ["RS"], growth: 0.001 }, { popularity: -3 }, { ler: "RS", by: -0.02 }],
      crollo: [{ economy: ["RS"], gdp: -0.025, growth: -0.012 }, { popularity: -9 }, { unrest: ["RS"], outcry: 15 }],
    },
  }),
  evento({
    id: "ru_brogli", date: "2011-12-10", country: "RS", when: [casa], auto: 1,
    choices: [
      { id: "ripeti", cost: 25, outcomes: [uno("ripetute")] },
      { id: "arresta", cost: 5, outcomes: [uno("arresti")] },
      { id: "ignora", outcomes: [uno("ignorati")] },
    ],
    effects: {
      ripetute: [{ popularity: 5 }, { ler: "RS", by: -0.07 }, { unrest: ["RS"], outcry: -15 }, ...occidente(15)],
      arresti: [{ popularity: -5 }, { ler: "RS", by: 0.02 }, ...occidente(-12)],
      ignorati: [{ popularity: -6 }, { ler: "RS", by: -0.02 }, { unrest: ["RS"], outcry: 12 }],
    },
  }),
  evento({
    id: "ru_crimea", date: "2014-02-27", country: "UP", when: [casa, { free: "UP" }, { not: { war: "UP" } }, { not: { member: "UP", of: "nato" } }], auto: 0,
    choices: [
      { id: "annetti", cost: 15, outcomes: [uno("annessa")] },
      { id: "base", cost: 20, outcomes: [{ to: "base", weight: 75 }, { to: "persa", weight: 25 }] },
      { id: "accetta", outcomes: [uno("kiev")] },
    ],
    effects: {
      annessa: [
        { cede: ["UP", "RS"], share: 0.05 }, { toll: "UP", people: 4000 }, { unrest: ["UP"], outcry: 20 }, { opinion: ["UP", "RS", -80] }, { opinion: ["GG", "RS", -20] }, { opinion: ["MD", "RS", -20] }, { opinion: ["KZ", "RS", -12] },
        ...occidente(-55), ...embarghi("US", "GM", "UK", "FR"), { economy: ["RS"], gdp: -0.015, growth: -0.01 }, { popularity: 5 }, { peace: -0.2 },
      ],
      base: [{ opinion: ["UP", "RS", 5] }, ...occidente(6), { debt: 0.003 }, { popularity: -1 }],
      persa: [{ opinion: ["UP", "RS", -5] }, { popularity: -4 }, { ler: "RS", by: -0.02 }],
      kiev: [{ opinion: ["UP", "RS", 30] }, ...occidente(18), { popularity: -4 }, { ler: "RS", by: -0.02 }, { peace: 0.1 }],
    },
  }),
  evento({
    id: "ru_siria", date: "2015-09-30", country: "SY", when: [casa, { alive: "SY" }], auto: 0,
    choices: [
      { id: "bombarda", cost: 15, outcomes: [uno("bombe")] },
      { id: "ginevra", cost: 25, outcomes: [{ to: "colloqui", weight: 35 }, { to: "vani", weight: 65 }] },
      { id: "fuori", outcomes: [uno("fuori")] },
    ],
    effects: {
      bombe: [{ toll: "SY", people: 20000 }, { ler: "SY", by: 0.15 }, { opinion: ["SY", "RS", 40] }, { opinion: ["TU", "RS", -30] }, { opinion: ["SA", "RS", -20] }, ...occidente(-12), { debt: 0.004 }, { popularity: 2 }],
      colloqui: [{ unrest: ["SY"], outcry: -30 }, ...occidente(20), { opinion: ["TU", "RS", 15] }, { popularity: 3 }, { peace: 0.2 }],
      vani: [...occidente(4), { popularity: -1 }],
      fuori: [{ opinion: ["SY", "RS", -25] }, { ler: "SY", by: -0.1 }, { popularity: -0.5 }],
    },
  }),
  // la scelta di cui si pagano ancora le conseguenze: chi non invade non perde nulla che non avesse già perso
  evento({
    id: "ru_ucraina", date: "2022-02-21", country: "UP",
    when: [casa, { free: "UP" }, { not: { war: "UP" } }, { not: { member: "UP", of: "nato" } }, { not: { happened: "ru_crimea", branch: "kiev" } }], auto: 0,
    choices: [
      { id: "invadi", cost: 20, outcomes: [uno("invasione")] },
      { id: "tratta", cost: 25, outcomes: [{ to: "accordo", weight: 55 }, { to: "ritiro", weight: 45 }] },
      { id: "ritira", outcomes: [uno("ritiro")] },
    ],
    effects: {
      invasione: [
        { war: ["RS", "UP"], aim: "regime", spending: [1, 7], front: 14 }, ...embarghi("US", "GM", "UK", "FR", "IT", "PL", "JA", "CA"), { opinion: ["UP", "RS", -100] }, ...occidente(-70),
        { opinion: ["FI", "RS", -60] }, { opinion: ["GG", "RS", -30] }, { opinion: ["MD", "RS", -40] }, { opinion: ["KZ", "RS", -25] }, { opinion: ["AM", "RS", -15] },
        { economy: ["RS"], gdp: -0.03, growth: -0.02 }, { popularity: -4 }, { ler: "RS", by: -0.05 }, { peace: -0.5 },
      ],
      accordo: [{ opinion: ["UP", "RS", 20] }, ...occidente(20), { popularity: 3 }, { peace: 0.2 }],
      ritiro: [{ opinion: ["UP", "RS", 5] }, ...occidente(12), { popularity: -3 }, { ler: "RS", by: -0.02 }, { peace: 0.1 }],
    },
  }),
  evento({
    id: "ru_mobilitazione", date: "2022-09-21", window: 200, country: "RS", when: [{ happened: "ru_ucraina", branch: "invasione" }, { war: "UP" }, { war: "RS" }], auto: 0,
    choices: [
      { id: "richiama", cost: 15, outcomes: [uno("richiamati")] },
      { id: "volontari", cost: 5, outcomes: [uno("volontari")] },
      { id: "ritirati", outcomes: [uno("ritirata")] },
    ],
    effects: {
      richiamati: [{ army: "RS", factor: 1.15 }, { toll: "RS", people: 300000 }, { economy: ["RS"], growth: -0.008 }, { popularity: -8 }, { ler: "RS", by: -0.05 }, { unrest: ["RS"], outcry: 20 }],
      volontari: [{ army: "RS", factor: 1.04 }, { debt: 0.015 }, { popularity: -3 }],
      ritirata: [{ withdraw: ["RS", "UP"] }, { opinion: ["UP", "RS", 20] }, ...occidente(25), { popularity: -6 }, { ler: "RS", by: -0.05 }, { peace: 0.4 }],
    },
  }),
  evento({
    id: "ru_fronte", date: "2026-02-24", window: 700, country: "UP", when: [{ war: "UP" }, { war: "RS" }], auto: 1,
    choices: [
      { id: "tregua", cost: 20, outcomes: [{ to: "tregua", weight: 55 }, { to: "rifiuto", weight: 45 }] },
      { id: "avanti", cost: 10, outcomes: [uno("logoramento")] },
      { id: "ritirati", outcomes: [uno("ritirata")] },
    ],
    effects: {
      tregua: [{ truce: ["RS", "UP"] }, ...occidente(12), { popularity: 3 }, { peace: 0.3 }],
      rifiuto: [{ popularity: -1 }, ...occidente(4)],
      logoramento: [{ toll: "RS", people: 60000 }, { toll: "UP", people: 30000 }, { army: "RS", factor: 0.97 }, { debt: 0.03 }, { economy: ["RS"], growth: -0.008 }, { popularity: -5 }, { ler: "RS", by: -0.03 }],
      ritirata: [{ withdraw: ["RS", "UP"] }, { opinion: ["UP", "RS", 25] }, ...occidente(30), { popularity: -5 }, { ler: "RS", by: -0.05 }, { peace: 0.5 }],
    },
  }),
];
