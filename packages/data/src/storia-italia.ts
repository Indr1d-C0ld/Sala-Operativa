import type { HistoryEvent } from "@melchior/core";

/**
 * ◇ Gli eventi storici con scelte italiane (docs/PIANO-PAESI.md, tappa 2): avvengono solo a chi
 * guida l'Italia. Molti seguono una scelta americana, che qui è quella storica (`storia.ts`): se
 * gli Stati Uniti non attaccano, nessuno chiede all'Italia di seguirli. `auto` è la scelta vera; i
 * pesi degli esiti sono nostri. I testi stanno nei cataloghi dell'interfaccia (`storia.<id>`).
 */
const uno = (to: string) => ({ to, weight: 1 });
const evento = (e: Omit<HistoryEvent, "decides">): HistoryEvent => ({ ...e, decides: "IT" });

export const storiaItalia: HistoryEvent[] = [
  evento({
    id: "it_golfo", date: "1990-09-21", window: 420, country: "KU", when: [{ happened: "golfo", branch: "guerra" }, { war: "KU" }], auto: 0,
    choices: [
      { id: "navi", cost: 15, outcomes: [uno("partenza")] },
      { id: "basi", cost: 5, outcomes: [uno("basi")] },
      { id: "fuori", outcomes: [uno("fuori")] },
    ],
    effects: {
      partenza: [{ reinforce: "IT", theater: "KU", share: 0.03 }, { opinion: ["US", "IT", 20] }, { opinion: ["SA", "IT", 15] }, { opinion: ["IZ", "IT", -30] }, { popularity: -2 }, { debt: 0.001 }],
      basi: [{ opinion: ["US", "IT", 8] }, { opinion: ["IZ", "IT", -15] }, { popularity: -0.5 }],
      fuori: [{ opinion: ["US", "IT", -20] }, { opinion: ["SA", "IT", -10] }, { popularity: 1.5 }],
    },
  }),
  evento({
    id: "it_lira", date: "1992-09-13", country: "IT", when: [{ alive: "IT" }], auto: 1,
    choices: [
      { id: "difendi", cost: 20, outcomes: [{ to: "tenuta", weight: 25 }, { to: "crollo", weight: 75 }] },
      { id: "svaluta", outcomes: [uno("svalutata")] },
      { id: "manovra", cost: 15, outcomes: [uno("risanata")] },
    ],
    effects: {
      tenuta: [{ popularity: 4 }, { ler: "IT", by: 0.04 }, { economy: ["IT"], growth: -0.003 }, { opinion: ["GM", "IT", 10] }],
      crollo: [{ popularity: -5 }, { debt: 0.03 }, { economy: ["IT"], gdp: -0.01 }, { ler: "IT", by: -0.04 }],
      svalutata: [{ popularity: -3 }, { economy: ["IT"], gdp: -0.01, growth: 0.008 }, { opinion: ["GM", "IT", -8] }],
      risanata: [{ popularity: -4 }, { debt: -0.03 }, { economy: ["IT"], growth: -0.003 }, { opinion: ["GM", "IT", 12] }],
    },
  }),
  evento({
    id: "it_alba", date: "1997-04-15", country: "AL", when: [{ free: "AL" }], auto: 0,
    choices: [
      { id: "missione", cost: 15, outcomes: [{ to: "ordine", weight: 80 }, { to: "stallo", weight: 20 }] },
      { id: "mare", cost: 5, outcomes: [uno("blocco")] },
      { id: "aspetta", outcomes: [uno("caos")] },
    ],
    effects: {
      ordine: [{ unrest: ["AL"], outcry: -25, ler: 0.15 }, { opinion: ["AL", "IT", 40] }, { popularity: 3 }, { ler: "IT", by: 0.04 }, { debt: 0.0005 }],
      stallo: [{ opinion: ["AL", "IT", 15] }, { popularity: -2 }, { debt: 0.001 }],
      blocco: [{ toll: "AL", people: 100 }, { opinion: ["AL", "IT", -20] }, { unrest: ["AL"], outcry: 10 }, { popularity: -1 }],
      caos: [{ unrest: ["AL"], outcry: 25, ler: -0.15 }, { opinion: ["AL", "IT", -25] }, { popularity: -3 }],
    },
  }),
  evento({
    id: "it_kosovo", date: "1999-03-25", window: 60, country: "YI", when: [{ happened: "kosovo", branch: "ritiro" }], auto: 0,
    choices: [
      { id: "raid", cost: 10, outcomes: [uno("raid")] },
      { id: "basi", outcomes: [uno("basi")] },
      { id: "tregua", cost: 10, outcomes: [{ to: "ascoltati", weight: 30 }, { to: "soli", weight: 70 }] },
    ],
    effects: {
      raid: [{ opinion: ["US", "IT", 20] }, { opinion: ["YI", "IT", -40] }, { opinion: ["RS", "IT", -10] }, { popularity: -2 }, { ler: "IT", by: 0.03 }],
      basi: [{ opinion: ["US", "IT", 5] }, { opinion: ["YI", "IT", -20] }, { popularity: -1 }],
      ascoltati: [{ popularity: 4 }, { opinion: ["YI", "IT", 20] }, { opinion: ["RS", "IT", 15] }, { opinion: ["US", "IT", -5] }, { peace: 0.1 }],
      soli: [{ opinion: ["US", "IT", -15] }, { opinion: ["RS", "IT", 10] }, { popularity: -0.5 }],
    },
  }),
  evento({
    id: "it_iraq", date: "2003-03-25", window: 90, country: "IZ", when: [{ happened: "iraq", branch: "guerra" }], auto: 0,
    choices: [
      { id: "truppe", cost: 15, outcomes: [{ to: "missione", weight: 55 }, { to: "attentato", weight: 45 }] },
      { id: "politica", cost: 3, outcomes: [uno("politica")] },
      { id: "contrari", outcomes: [uno("contrari")] },
    ],
    effects: {
      missione: [{ opinion: ["US", "IT", 25] }, { opinion: ["IZ", "IT", 10] }, { popularity: -2 }, { debt: 0.001 }],
      attentato: [{ toll: "IT", people: 20 }, { opinion: ["US", "IT", 25] }, { popularity: -4 }, { debt: 0.001 }],
      politica: [{ opinion: ["US", "IT", 8] }, { opinion: ["FR", "IT", -8] }, { popularity: -1 }],
      contrari: [{ opinion: ["US", "IT", -25] }, { opinion: ["FR", "IT", 15] }, { opinion: ["GM", "IT", 15] }, { popularity: 3 }],
    },
  }),
  evento({
    id: "it_libia", date: "2011-03-16", window: 200, country: "LY", when: [{ happened: "libia" }], auto: 0,
    choices: [
      { id: "raid", cost: 15, outcomes: [uno("raid")] },
      { id: "basi", outcomes: [uno("basi")] },
      { id: "tratta", cost: 15, outcomes: [{ to: "tregua", weight: 25 }, { to: "nulla", weight: 75 }] },
    ],
    effects: {
      raid: [{ opinion: ["US", "IT", 15] }, { opinion: ["FR", "IT", 15] }, { opinion: ["LY", "IT", -20] }, { popularity: -1 }, { debt: 0.001 }],
      basi: [{ opinion: ["US", "IT", 5] }, { opinion: ["LY", "IT", -10] }],
      tregua: [{ unrest: ["LY"], outcry: -20, ler: 0.1 }, { opinion: ["LY", "IT", 25] }, { popularity: 4 }, { ler: "IT", by: 0.04 }],
      nulla: [{ opinion: ["US", "IT", -8] }, { opinion: ["FR", "IT", -8] }, { popularity: -1 }],
    },
  }),
  evento({
    id: "it_spread", date: "2011-11-09", country: "IT", when: [{ alive: "IT" }], auto: 0,
    choices: [
      { id: "rigore", cost: 15, outcomes: [uno("rigore")] },
      { id: "europa", cost: 20, outcomes: [{ to: "sostegno", weight: 55 }, { to: "condizioni", weight: 45 }] },
      { id: "resisti", outcomes: [{ to: "tempesta", weight: 70 }, { to: "passata", weight: 30 }] },
    ],
    effects: {
      rigore: [{ debt: -0.02 }, { economy: ["IT"], gdp: -0.005, growth: -0.005 }, { popularity: -5 }, { ler: "IT", by: 0.03 }, { opinion: ["GM", "IT", 15] }],
      sostegno: [{ popularity: 2 }, { economy: ["IT"], growth: -0.002 }, { opinion: ["GM", "IT", -5] }],
      condizioni: [{ debt: -0.01 }, { economy: ["IT"], growth: -0.005 }, { popularity: -4 }, { opinion: ["GM", "IT", -10] }],
      tempesta: [{ economy: ["IT"], gdp: -0.015, growth: -0.012 }, { debt: 0.03 }, { popularity: -7 }, { ler: "IT", by: -0.06 }],
      passata: [{ debt: 0.01 }, { popularity: 3 }],
    },
  }),
  evento({
    id: "it_mare", date: "2013-10-18", country: "LY", when: [{ alive: "IT" }, { alive: "LY" }], auto: 0,
    choices: [
      { id: "soccorso", cost: 10, outcomes: [uno("soccorso")] },
      { id: "accordo", cost: 15, outcomes: [{ to: "quote", weight: 30 }, { to: "parole", weight: 70 }] },
      { id: "chiudi", outcomes: [uno("chiuso")] },
    ],
    effects: {
      soccorso: [{ popularity: -1 }, { ler: "IT", by: 0.04 }, { debt: 0.0002 }, { opinion: ["LY", "IT", 5] }, { opinion: ["TS", "IT", 10] }],
      quote: [{ popularity: 3 }, { ler: "IT", by: 0.03 }, { opinion: ["GM", "IT", 5] }],
      parole: [{ popularity: -1 }, { toll: "LY", people: 500 }],
      chiuso: [{ toll: "LY", people: 1500 }, { ler: "IT", by: -0.05 }, { opinion: ["TS", "IT", -10] }, { opinion: ["EG", "IT", -10] }, { popularity: -0.5 }],
    },
  }),
  evento({
    id: "it_pandemia", date: "2020-02-21", country: "IT", when: [{ alive: "IT" }], auto: 0,
    choices: [
      { id: "zone", cost: 10, outcomes: [{ to: "contenuta", weight: 30 }, { to: "ondata", weight: 70 }] },
      { id: "tutto", cost: 25, outcomes: [uno("chiuso")] },
      { id: "aspetta", outcomes: [uno("travolti")] },
    ],
    effects: {
      contenuta: [{ toll: "IT", people: 90000 }, { economy: ["IT"], gdp: -0.015 }, { debt: 0.03 }, { popularity: 5 }],
      ondata: [{ toll: "IT", people: 180000 }, { economy: ["IT"], gdp: -0.03 }, { debt: 0.05 }, { popularity: -2 }],
      chiuso: [{ toll: "IT", people: 130000 }, { economy: ["IT"], gdp: -0.035 }, { debt: 0.06 }, { popularity: 3 }],
      travolti: [{ toll: "IT", people: 260000 }, { economy: ["IT"], gdp: -0.025, growth: -0.005 }, { debt: 0.03 }, { popularity: -9 }, { ler: "IT", by: -0.08 }],
    },
  }),
  evento({
    id: "it_ucraina", date: "2022-02-25", window: 120, country: "UP",
    when: [{ any: [{ happened: "ucraina", branch: "invasione" }, { happened: "ucraina", branch: "armata" }] }, { war: "UP" }], auto: 0,
    choices: [
      { id: "armi", cost: 15, outcomes: [uno("armi")] },
      { id: "sanzioni", cost: 5, outcomes: [uno("sanzioni")] },
      { id: "gas", outcomes: [uno("gas")] },
    ],
    effects: {
      armi: [{ army: "UP", factor: 1.05 }, { embargo: ["IT", "RS"] }, { opinion: ["UP", "IT", 35] }, { opinion: ["US", "IT", 15] }, { opinion: ["RS", "IT", -35] }, { debt: 0.001 }, { popularity: -2 }],
      sanzioni: [{ embargo: ["IT", "RS"] }, { opinion: ["UP", "IT", 10] }, { opinion: ["US", "IT", 3] }, { opinion: ["RS", "IT", -20] }, { popularity: -1 }],
      gas: [{ opinion: ["RS", "IT", 10] }, { opinion: ["UP", "IT", -35] }, { opinion: ["US", "IT", -20] }, { opinion: ["GM", "IT", -8] }, { popularity: 0.5 }, { ler: "IT", by: -0.04 }],
    },
  }),
];
