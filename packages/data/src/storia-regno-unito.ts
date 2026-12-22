import type { HistoryEvent } from "@melchior/core";

/**
 * ◇ Gli eventi storici con scelte britanniche (docs/PIANO-PAESI.md, tappa 3): avvengono solo a chi
 * guida il Regno Unito. Quelli che seguono una scelta americana arrivano solo se Washington l'ha
 * fatta. `auto` è la scelta vera; gli effetti e i pesi degli esiti sono nostri. I testi stanno nei
 * cataloghi dell'interfaccia (`storia.<id>`).
 */
const uno = (to: string) => ({ to, weight: 1 });
const evento = (e: Omit<HistoryEvent, "decides">): HistoryEvent => ({ ...e, decides: "UK" });

export const storiaRegnoUnito: HistoryEvent[] = [
  evento({
    id: "uk_polltax", date: "1990-03-31", country: "UK", when: [{ alive: "UK" }], auto: 0,
    choices: [
      { id: "mantieni", cost: 10, outcomes: [{ to: "rivolta", weight: 75 }, { to: "placata", weight: 25 }] },
      { id: "sconti", cost: 15, outcomes: [uno("sconti")] },
      { id: "ritira", outcomes: [uno("ritirata")] },
    ],
    effects: {
      rivolta: [{ popularity: -6 }, { ler: "UK", by: -0.04 }, { unrest: ["UK"], outcry: 10 }, { debt: -0.005 }],
      placata: [{ popularity: -1 }, { ler: "UK", by: 0.03 }, { debt: -0.01 }],
      sconti: [{ popularity: 1 }, { debt: 0.012 }],
      ritirata: [{ popularity: -2 }, { ler: "UK", by: -0.03 }, { debt: 0.01 }],
    },
  }),
  evento({
    id: "uk_golfo", date: "1990-09-21", window: 420, country: "KU", when: [{ happened: "golfo", branch: "guerra" }, { war: "KU" }], auto: 0,
    choices: [
      { id: "divisione", cost: 15, outcomes: [uno("divisione")] },
      { id: "aerei", cost: 5, outcomes: [uno("aerei")] },
      { id: "fuori", outcomes: [uno("fuori")] },
    ],
    effects: {
      divisione: [{ reinforce: "UK", theater: "KU", share: 0.12 }, { opinion: ["US", "UK", 25] }, { opinion: ["SA", "UK", 15] }, { opinion: ["IZ", "UK", -35] }, { popularity: 2 }, { debt: 0.002 }],
      aerei: [{ opinion: ["US", "UK", 8] }, { opinion: ["IZ", "UK", -20] }, { popularity: -0.5 }],
      fuori: [{ opinion: ["US", "UK", -30] }, { opinion: ["SA", "UK", -15] }, { popularity: -2 }],
    },
  }),
  evento({
    id: "uk_sterlina", date: "1992-09-16", country: "UK", when: [{ alive: "UK" }], auto: 0,
    choices: [
      { id: "difendi", cost: 15, outcomes: [{ to: "crollo", weight: 85 }, { to: "tenuta", weight: 15 }] },
      { id: "tassi", cost: 10, outcomes: [uno("tassi")] },
      { id: "esci", outcomes: [uno("uscita")] },
    ],
    effects: {
      crollo: [{ popularity: -7 }, { debt: 0.006 }, { economy: ["UK"], gdp: -0.004, growth: 0.007 }, { ler: "UK", by: -0.05 }],
      tenuta: [{ popularity: 4 }, { economy: ["UK"], growth: -0.004 }, { ler: "UK", by: 0.04 }, { opinion: ["GM", "UK", 10] }],
      tassi: [{ popularity: -5 }, { economy: ["UK"], gdp: -0.005, growth: -0.008 }, { opinion: ["GM", "UK", 8] }],
      uscita: [{ popularity: -4 }, { economy: ["UK"], gdp: -0.004, growth: 0.006 }, { opinion: ["GM", "UK", -10] }, { opinion: ["FR", "UK", -5] }],
    },
  }),
  evento({
    id: "uk_ulster", date: "1998-04-10", country: "EI", when: [{ alive: "UK" }, { alive: "EI" }], auto: 0,
    choices: [
      { id: "accordo", cost: 20, outcomes: [{ to: "pace", weight: 75 }, { to: "stallo", weight: 25 }] },
      { id: "sicurezza", cost: 5, outcomes: [uno("guerriglia")] },
      { id: "rinvia", outcomes: [uno("stallo")] },
    ],
    effects: {
      pace: [{ popularity: 4 }, { ler: "UK", by: 0.05 }, { unrest: ["UK"], outcry: -10 }, { opinion: ["EI", "UK", 30] }, { opinion: ["US", "UK", 10] }, { peace: 0.05 }],
      stallo: [{ popularity: -1 }, { opinion: ["EI", "UK", -8] }],
      guerriglia: [{ toll: "UK", people: 150 }, { popularity: -2 }, { opinion: ["EI", "UK", -25] }, { opinion: ["US", "UK", -8] }, { debt: 0.001 }],
    },
  }),
  evento({
    id: "uk_sierra", date: "2000-05-07", country: "SL", when: [{ free: "SL" }], auto: 0,
    choices: [
      { id: "para", cost: 15, outcomes: [{ to: "salva", weight: 80 }, { to: "pantano", weight: 20 }] },
      { id: "onu", cost: 5, outcomes: [uno("onu")] },
      { id: "evacua", outcomes: [uno("evacuata")] },
    ],
    effects: {
      salva: [{ unrest: ["SL"], outcry: -30, ler: 0.2 }, { opinion: ["SL", "UK", 50] }, { popularity: 3 }, { ler: "UK", by: 0.03 }, { debt: 0.0005 }],
      pantano: [{ unrest: ["SL"], outcry: 5 }, { opinion: ["SL", "UK", 10] }, { popularity: -3 }, { debt: 0.001 }],
      onu: [{ toll: "SL", people: 1000 }, { opinion: ["SL", "UK", 8] }],
      evacuata: [{ toll: "SL", people: 5000 }, { unrest: ["SL"], outcry: 25, ler: -0.15 }, { opinion: ["SL", "UK", -20] }, { popularity: -1 }],
    },
  }),
  evento({
    id: "uk_iraq", date: "2003-03-21", window: 90, country: "IZ", when: [{ happened: "iraq", branch: "guerra" }, { war: "IZ" }], auto: 0,
    choices: [
      { id: "truppe", cost: 20, outcomes: [{ to: "dossier", weight: 60 }, { to: "bassora", weight: 40 }] },
      { id: "basi", cost: 5, outcomes: [uno("basi")] },
      { id: "contrari", outcomes: [uno("contrari")] },
    ],
    effects: {
      bassora: [{ reinforce: "UK", theater: "IZ", share: 0.2 }, { opinion: ["US", "UK", 30] }, { opinion: ["FR", "UK", -15] }, { popularity: -2 }, { debt: 0.003 }],
      dossier: [{ reinforce: "UK", theater: "IZ", share: 0.2 }, { opinion: ["US", "UK", 30] }, { opinion: ["FR", "UK", -15] }, { popularity: -6 }, { ler: "UK", by: -0.04 }, { debt: 0.003 }],
      basi: [{ opinion: ["US", "UK", 5] }, { opinion: ["IZ", "UK", -15] }, { popularity: -1 }],
      contrari: [{ opinion: ["US", "UK", -35] }, { opinion: ["FR", "UK", 20] }, { opinion: ["GM", "UK", 15] }, { popularity: 3 }],
    },
  }),
  evento({
    id: "uk_banche", date: "2008-10-08", country: "UK", when: [{ alive: "UK" }, { happened: "crisi08" }], auto: 0,
    choices: [
      { id: "nazionalizza", cost: 20, outcomes: [uno("salvate")] },
      { id: "garanzie", cost: 10, outcomes: [{ to: "tamponate", weight: 45 }, { to: "corsa", weight: 55 }] },
      { id: "lascia", outcomes: [uno("fallite")] },
    ],
    effects: {
      salvate: [{ debt: 0.05 }, { economy: ["UK"], growth: 0.004 }, { popularity: 2 }, { ler: "UK", by: 0.03 }],
      tamponate: [{ debt: 0.02 }, { popularity: -1 }],
      corsa: [{ debt: 0.06 }, { economy: ["UK"], gdp: -0.01 }, { popularity: -5 }],
      fallite: [{ economy: ["UK"], gdp: -0.04, growth: -0.015 }, { popularity: -10 }, { ler: "UK", by: -0.08 }],
    },
  }),
  evento({
    id: "uk_scozia", date: "2014-09-18", country: "UK", when: [{ alive: "UK" }], auto: 0,
    choices: [
      { id: "promessa", cost: 20, outcomes: [{ to: "resta", weight: 85 }, { to: "addio", weight: 15 }] },
      { id: "rischi", cost: 5, outcomes: [{ to: "resta", weight: 65 }, { to: "addio", weight: 35 }] },
      { id: "vieta", outcomes: [uno("negata")] },
    ],
    effects: {
      resta: [{ popularity: 3 }, { ler: "UK", by: 0.03 }, { debt: 0.002 }],
      addio: [{ economy: ["UK"], gdp: -0.05, growth: -0.006 }, { popularity: -10 }, { ler: "UK", by: -0.1 }, { unrest: ["UK"], outcry: 10 }],
      negata: [{ popularity: -2 }, { ler: "UK", by: -0.06 }, { unrest: ["UK"], outcry: 18 }],
    },
  }),
  evento({
    id: "uk_brexit", date: "2016-06-23", country: "UK", when: [{ alive: "UK" }], auto: 0,
    choices: [
      { id: "campagna", cost: 20, outcomes: [{ to: "esce", weight: 52 }, { to: "resta", weight: 48 }] },
      { id: "neutrale", cost: 5, outcomes: [{ to: "esce", weight: 70 }, { to: "resta", weight: 30 }] },
      { id: "rinvia", outcomes: [uno("rinviato")] },
    ],
    effects: {
      resta: [{ popularity: 3 }, { ler: "UK", by: 0.02 }, { economy: ["UK"], growth: 0.002 }, { opinion: ["GM", "UK", 10] }, { opinion: ["FR", "UK", 10] }],
      esce: [{ economy: ["UK"], gdp: -0.01, growth: -0.006 }, { popularity: -5 }, { ler: "UK", by: -0.06 }, { opinion: ["GM", "UK", -15] }, { opinion: ["FR", "UK", -15] }, { opinion: ["EI", "UK", -20] }],
      rinviato: [{ popularity: -5 }, { ler: "UK", by: -0.04 }, { unrest: ["UK"], outcry: 10 }],
    },
  }),
  evento({
    id: "uk_pandemia", date: "2020-03-16", country: "UK", when: [{ alive: "UK" }], auto: 1,
    choices: [
      { id: "chiudi", cost: 20, outcomes: [{ to: "chiuso", weight: 60 }, { to: "vaccino", weight: 40 }] },
      { id: "consiglia", cost: 5, outcomes: [uno("ondata")] },
      { id: "immunita", outcomes: [uno("travolti")] },
    ],
    effects: {
      chiuso: [{ toll: "UK", people: 140000 }, { economy: ["UK"], gdp: -0.035 }, { debt: 0.06 }, { popularity: 2 }],
      vaccino: [{ toll: "UK", people: 110000 }, { economy: ["UK"], gdp: -0.025 }, { debt: 0.06 }, { popularity: 6 }, { ler: "UK", by: 0.04 }],
      ondata: [{ toll: "UK", people: 230000 }, { economy: ["UK"], gdp: -0.035 }, { debt: 0.06 }, { popularity: -3 }],
      travolti: [{ toll: "UK", people: 400000 }, { economy: ["UK"], gdp: -0.025, growth: -0.005 }, { debt: 0.04 }, { popularity: -10 }, { ler: "UK", by: -0.08 }],
    },
  }),
  evento({
    id: "uk_ucraina", date: "2022-02-25", window: 120, country: "UP",
    when: [{ any: [{ happened: "ucraina", branch: "invasione" }, { happened: "ucraina", branch: "armata" }] }, { war: "UP" }], auto: 0,
    choices: [
      { id: "armi", cost: 15, outcomes: [uno("armi")] },
      { id: "sanzioni", cost: 5, outcomes: [uno("sanzioni")] },
      { id: "city", outcomes: [uno("city")] },
    ],
    effects: {
      armi: [{ army: "UP", factor: 1.08 }, { embargo: ["UK", "RS"] }, { opinion: ["UP", "UK", 45] }, { opinion: ["US", "UK", 12] }, { opinion: ["RS", "UK", -45] }, { debt: 0.001 }, { popularity: 2 }],
      sanzioni: [{ embargo: ["UK", "RS"] }, { opinion: ["UP", "UK", 10] }, { opinion: ["RS", "UK", -25] }, { popularity: -1 }],
      city: [{ opinion: ["RS", "UK", 8] }, { opinion: ["UP", "UK", -40] }, { opinion: ["US", "UK", -25] }, { opinion: ["PL", "UK", -20] }, { popularity: -3 }, { ler: "UK", by: -0.04 }],
    },
  }),
  evento({
    id: "uk_bilancio", date: "2022-09-23", country: "UK", when: [{ alive: "UK" }], auto: 0,
    choices: [
      { id: "tagli", cost: 5, outcomes: [{ to: "tempesta", weight: 80 }, { to: "spinta", weight: 20 }] },
      { id: "coperto", cost: 15, outcomes: [uno("coperto")] },
      { id: "rinuncia", outcomes: [uno("rinuncia")] },
    ],
    effects: {
      tempesta: [{ popularity: -9 }, { debt: 0.02 }, { economy: ["UK"], growth: -0.004 }, { ler: "UK", by: -0.06 }],
      spinta: [{ popularity: 4 }, { debt: 0.015 }, { economy: ["UK"], growth: 0.008 }],
      coperto: [{ popularity: 1 }, { debt: 0.003 }, { economy: ["UK"], growth: 0.002 }],
      rinuncia: [{ popularity: -1 }],
    },
  }),
];
