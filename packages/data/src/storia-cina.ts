import type { HistoryEvent } from "@melchior/core";

/**
 * ◇ Gli eventi storici con scelte cinesi (docs/PIANO-PAESI.md, tappa 4): avvengono solo a chi guida la
 * Cina. `auto` è la scelta vera; gli effetti e i pesi degli esiti sono nostri. Dove la scelta vera è
 * costata vite, o la libertà di qualcuno, il conto si vede: nei morti, nel consenso, nel LER e nella
 * fiducia degli altri paesi. I testi stanno nei cataloghi dell'interfaccia (`storia.<id>`).
 */
const uno = (to: string) => ({ to, weight: 1 });
const evento = (e: Omit<HistoryEvent, "decides">): HistoryEvent => ({ ...e, decides: "CH" });

export const storiaCina: HistoryEvent[] = [
  // le condanne per il 4 giugno 1989, e il rinnovo dello scambio commerciale con gli Stati Uniti
  evento({
    id: "ch_giugno", date: "1990-05-10", country: "CH", when: [{ alive: "CH" }], auto: 1,
    choices: [
      { id: "verita", cost: 30, outcomes: [{ to: "ascolto", weight: 60 }, { to: "scontro", weight: 40 }] },
      { id: "rilascia", cost: 10, outcomes: [uno("rilasci")] },
      { id: "silenzio", outcomes: [uno("silenzio")] },
    ],
    effects: {
      ascolto: [{ popularity: 5 }, { ler: "CH", by: -0.05 }, { opinion: ["US", "CH", 30] }, { opinion: ["UK", "CH", 20] }, { opinion: ["FR", "CH", 20] }, { economy: ["CH"], growth: 0.003 }],
      scontro: [{ popularity: 3 }, { ler: "CH", by: -0.12 }, { capital: -10 }, { opinion: ["US", "CH", 20] }],
      rilasci: [{ opinion: ["US", "CH", 8] }, { opinion: ["JA", "CH", 10] }, { popularity: 1 }],
      silenzio: [{ opinion: ["US", "CH", -20] }, { opinion: ["UK", "CH", -15] }, { opinion: ["FR", "CH", -15] }, { economy: ["CH"], growth: -0.004 }, { popularity: -3 }],
    },
  }),
  evento({
    id: "ch_sud", date: "1992-01-18", country: "CH", when: [{ alive: "CH" }], auto: 0,
    choices: [
      { id: "accelera", cost: 20, outcomes: [{ to: "boom", weight: 70 }, { to: "inflazione", weight: 30 }] },
      { id: "gradi", cost: 10, outcomes: [uno("gradi")] },
      { id: "piano", outcomes: [uno("piano")] },
    ],
    effects: {
      boom: [{ economy: ["CH"], gdp: 0.01, growth: 0.015 }, { popularity: 3 }, { opinion: ["US", "CH", 8] }, { opinion: ["JA", "CH", 8] }],
      inflazione: [{ economy: ["CH"], growth: 0.012 }, { popularity: -4 }, { ler: "CH", by: -0.03 }, { unrest: ["CH"], outcry: 12 }],
      gradi: [{ economy: ["CH"], growth: 0.006 }, { popularity: 1 }],
      piano: [{ economy: ["CH"], growth: -0.006 }, { popularity: -3 }, { ler: "CH", by: 0.02 }],
    },
  }),
  evento({
    id: "ch_stretto", date: "1996-03-08", country: "TW", when: [{ free: "TW" }, { alive: "CH" }], auto: 0,
    choices: [
      { id: "missili", cost: 15, outcomes: [{ to: "portaerei", weight: 85 }, { to: "timore", weight: 15 }] },
      { id: "parole", outcomes: [uno("parole")] },
      { id: "dialogo", cost: 10, outcomes: [{ to: "dialogo", weight: 60 }, { to: "parole", weight: 40 }] },
    ],
    effects: {
      portaerei: [{ opinion: ["TW", "CH", -40] }, { opinion: ["US", "CH", -25] }, { opinion: ["JA", "CH", -20] }, { popularity: 1 }, { ler: "CH", by: -0.03 }, { peace: -0.1 }],
      timore: [{ opinion: ["TW", "CH", -30] }, { opinion: ["US", "CH", -20] }, { opinion: ["JA", "CH", -15] }, { popularity: 3 }, { peace: -0.1 }],
      parole: [{ opinion: ["TW", "CH", -10] }, { opinion: ["US", "CH", -4] }, { popularity: -2 }],
      dialogo: [{ opinion: ["TW", "CH", 25] }, { opinion: ["US", "CH", 12] }, { popularity: -1 }, { economy: ["CH", "TW"], growth: 0.002 }, { peace: 0.1 }],
    },
  }),
  evento({
    id: "ch_hongkong", date: "1997-07-02", country: "HK", when: [{ happened: "hongkong" }], auto: 1,
    choices: [
      { id: "voto", cost: 25, outcomes: [uno("voto")] },
      { id: "patto", cost: 10, outcomes: [uno("patto")] },
      { id: "stringi", outcomes: [uno("stretta")] },
    ],
    effects: {
      voto: [{ opinion: ["UK", "CH", 30] }, { opinion: ["US", "CH", 18] }, { opinion: ["TW", "CH", 15] }, { popularity: 2 }, { ler: "CH", by: -0.05 }],
      patto: [{ opinion: ["UK", "CH", 10] }, { opinion: ["US", "CH", 5] }, { popularity: 3 }, { economy: ["CH"], growth: 0.002 }],
      stretta: [{ opinion: ["UK", "CH", -35] }, { opinion: ["US", "CH", -18] }, { opinion: ["TW", "CH", -20] }, { economy: ["CH"], gdp: -0.005, growth: -0.003 }, { unrest: ["HK"], outcry: 30 }, { ler: "CH", by: 0.02 }],
    },
  }),
  evento({
    id: "ch_belgrado", date: "1999-05-08", country: "YI", when: [{ happened: "kosovo", branch: "ritiro" }], auto: 0,
    choices: [
      { id: "cortei", cost: 5, outcomes: [{ to: "scuse", weight: 65 }, { to: "assalto", weight: 35 }] },
      { id: "calma", cost: 15, outcomes: [uno("calma")] },
      { id: "rompi", outcomes: [uno("rottura")] },
    ],
    effects: {
      scuse: [{ popularity: 4 }, { opinion: ["US", "CH", -8] }],
      assalto: [{ popularity: 3 }, { ler: "CH", by: -0.03 }, { opinion: ["US", "CH", -20] }, { opinion: ["UK", "CH", -10] }],
      calma: [{ popularity: -4 }, { opinion: ["US", "CH", 12] }],
      rottura: [{ popularity: 3 }, { opinion: ["US", "CH", -28] }, { economy: ["CH"], growth: -0.003 }],
    },
  }),
  evento({
    id: "ch_omc", date: "2001-11-10", country: "CH", when: [{ alive: "CH" }], auto: 0,
    choices: [
      { id: "entra", cost: 20, outcomes: [uno("dentro")] },
      { id: "tutele", cost: 25, outcomes: [{ to: "tutele", weight: 60 }, { to: "rinvio", weight: 40 }] },
      { id: "fuori", outcomes: [uno("rinvio")] },
    ],
    effects: {
      dentro: [{ economy: ["CH"], gdp: 0.01, growth: 0.014 }, { unrest: ["CH"], outcry: 10 }, { popularity: 1 }, { opinion: ["US", "CH", 12] }],
      tutele: [{ economy: ["CH"], growth: 0.01 }, { popularity: 3 }, { debt: 0.01 }, { opinion: ["US", "CH", 5] }],
      rinvio: [{ economy: ["CH"], growth: -0.004 }, { popularity: -2 }, { opinion: ["US", "CH", -6] }],
    },
  }),
  evento({
    id: "ch_sars", date: "2003-04-03", country: "CH", when: [{ alive: "CH" }], auto: 1,
    choices: [
      { id: "subito", cost: 15, outcomes: [uno("fermata")] },
      { id: "tardi", cost: 5, outcomes: [uno("tardi")] },
      { id: "nega", outcomes: [uno("negata")] },
    ],
    effects: {
      fermata: [{ toll: "CH", people: 200 }, { popularity: 3 }, { ler: "CH", by: 0.02 }, { opinion: ["US", "CH", 6] }, { economy: ["CH"], gdp: -0.003 }],
      tardi: [{ toll: "CH", people: 350 }, { popularity: -1 }, { economy: ["CH"], gdp: -0.006 }],
      negata: [{ toll: "CH", people: 4000 }, { popularity: -7 }, { ler: "CH", by: -0.06 }, { economy: ["CH"], gdp: -0.015 }, { opinion: ["US", "CH", -10] }, { opinion: ["VM", "CH", -10] }],
    },
  }),
  evento({
    id: "ch_stimolo", date: "2008-11-09", country: "CH", when: [{ happened: "crisi08" }, { alive: "CH" }], auto: 0,
    choices: [
      { id: "cantieri", cost: 20, outcomes: [uno("cantieri")] },
      { id: "famiglie", cost: 30, outcomes: [{ to: "famiglie", weight: 70 }, { to: "lento", weight: 30 }] },
      { id: "attendi", outcomes: [uno("fermo")] },
    ],
    effects: {
      cantieri: [{ economy: ["CH"], gdp: 0.015, growth: 0.015 }, { debt: 0.12 }, { popularity: 3 }],
      famiglie: [{ economy: ["CH"], growth: 0.012 }, { debt: 0.07 }, { popularity: 5 }, { unrest: ["CH"], outcry: -15 }],
      lento: [{ economy: ["CH"], growth: 0.004 }, { debt: 0.07 }, { popularity: 2 }],
      fermo: [{ economy: ["CH"], gdp: -0.02, growth: -0.008 }, { unrest: ["CH"], outcry: 20 }, { popularity: -6 }, { ler: "CH", by: -0.05 }],
    },
  }),
  evento({
    id: "ch_isole", date: "2013-12-20", country: "RP", when: [{ alive: "CH" }, { free: "RP" }, { free: "VM" }], auto: 0,
    choices: [
      { id: "costruisci", cost: 15, outcomes: [uno("isole")] },
      { id: "codice", cost: 20, outcomes: [{ to: "codice", weight: 65 }, { to: "stallo", weight: 35 }] },
      { id: "lascia", outcomes: [uno("stallo")] },
    ],
    effects: {
      isole: [{ opinion: ["RP", "CH", -40] }, { opinion: ["VM", "CH", -35] }, { opinion: ["US", "CH", -22] }, { opinion: ["JA", "CH", -15] }, { popularity: 3 }, { debt: 0.002 }, { peace: -0.1 }],
      codice: [{ opinion: ["RP", "CH", 25] }, { opinion: ["VM", "CH", 25] }, { opinion: ["US", "CH", 10] }, { popularity: -1 }, { peace: 0.1 }],
      stallo: [{ popularity: -2 }, { opinion: ["RP", "CH", -4] }, { opinion: ["VM", "CH", -4] }],
    },
  }),
  evento({
    id: "ch_dazi", date: "2018-07-06", country: "US", when: [{ alive: "US" }, { alive: "CH" }], auto: 0,
    choices: [
      { id: "rispondi", cost: 10, outcomes: [uno("dazi")] },
      { id: "tratta", cost: 20, outcomes: [{ to: "accordo", weight: 50 }, { to: "dazi", weight: 50 }] },
      { id: "mercati", cost: 15, outcomes: [uno("mercati")] },
      { id: "incassa", outcomes: [uno("incassa")] },
    ],
    effects: {
      dazi: [{ economy: ["CH"], growth: -0.005 }, { economy: ["US"], growth: -0.002 }, { opinion: ["US", "CH", -15] }, { popularity: 2 }],
      accordo: [{ opinion: ["US", "CH", 15] }, { economy: ["CH"], growth: -0.001 }, { popularity: -1 }],
      mercati: [{ economy: ["CH"], growth: -0.003 }, { debt: 0.01 }, { opinion: ["GM", "CH", 8] }, { opinion: ["BR", "CH", 12] }, { opinion: ["VM", "CH", 8] }, { opinion: ["US", "CH", -6] }],
      incassa: [{ economy: ["CH"], growth: -0.006 }, { popularity: -5 }, { ler: "CH", by: -0.03 }],
    },
  }),
  evento({
    id: "ch_piazza", date: "2019-06-12", country: "HK", when: [{ alive: "CH" }, { alive: "HK" }, { not: { happened: "ch_hongkong", branch: "voto" } }], auto: 1,
    choices: [
      { id: "ritira", cost: 25, outcomes: [uno("ritirata")] },
      { id: "sicurezza", cost: 10, outcomes: [uno("legge")] },
      { id: "esercito", outcomes: [uno("esercito")] },
    ],
    effects: {
      ritirata: [{ opinion: ["UK", "CH", 25] }, { opinion: ["US", "CH", 20] }, { opinion: ["TW", "CH", 20] }, { popularity: -1 }, { ler: "CH", by: -0.05 }],
      legge: [{ opinion: ["UK", "CH", -35] }, { opinion: ["US", "CH", -25] }, { opinion: ["TW", "CH", -35] }, { opinion: ["AS", "CH", -20] }, { economy: ["CH"], growth: -0.002 }, { ler: "CH", by: 0.02 }],
      esercito: [
        { toll: "HK", people: 900 }, { opinion: ["UK", "CH", -60] }, { opinion: ["US", "CH", -55] }, { opinion: ["TW", "CH", -60] }, { opinion: ["JA", "CH", -40] }, { opinion: ["GM", "CH", -40] },
        { economy: ["CH"], gdp: -0.015, growth: -0.008 }, { popularity: -8 }, { ler: "CH", by: -0.04 }, { peace: -0.2 },
      ],
    },
  }),
  // prima della pandemia vera e propria: le settimane in cui il mondo poteva sapere
  evento({
    id: "ch_virus", date: "2020-01-02", window: 30, country: "CH", when: [{ alive: "CH" }], auto: 1,
    choices: [
      { id: "avverti", cost: 25, outcomes: [{ to: "avvertiti", weight: 100 }] },
      { id: "chiudi", cost: 15, outcomes: [uno("wuhan")] },
      { id: "taci", outcomes: [uno("taciuto")] },
    ],
    effects: {
      avvertiti: [{ toll: "CH", people: 3000 }, { economy: ["CH"], gdp: -0.015 }, { opinion: ["US", "CH", 20] }, { opinion: ["GM", "CH", 20] }, { opinion: ["JA", "CH", 20] }, { popularity: 4 }],
      wuhan: [{ toll: "CH", people: 5000 }, { economy: ["CH"], gdp: -0.025 }, { opinion: ["US", "CH", -20] }, { opinion: ["AS", "CH", -20] }, { popularity: 1 }, { ler: "CH", by: 0.02 }],
      taciuto: [{ toll: "CH", people: 300000 }, { economy: ["CH"], gdp: -0.04, growth: -0.006 }, { opinion: ["US", "CH", -40] }, { opinion: ["GM", "CH", -30] }, { opinion: ["JA", "CH", -30] }, { popularity: -10 }, { ler: "CH", by: -0.08 }],
    },
  }),
  evento({
    id: "ch_ucraina", date: "2022-02-25", window: 120, country: "UP",
    when: [{ any: [{ happened: "ucraina", branch: "invasione" }, { happened: "ucraina", branch: "armata" }] }, { war: "UP" }], auto: 0,
    choices: [
      { id: "ambigua", cost: 5, outcomes: [uno("ambigua")] },
      { id: "media", cost: 25, outcomes: [{ to: "corridoi", weight: 45 }, { to: "vana", weight: 55 }] },
      { id: "condanna", cost: 15, outcomes: [uno("condanna")] },
      { id: "sostieni", outcomes: [uno("sostegno")] },
    ],
    effects: {
      ambigua: [{ opinion: ["RS", "CH", 10] }, { opinion: ["US", "CH", -10] }, { opinion: ["UP", "CH", -10] }],
      corridoi: [{ opinion: ["UP", "CH", 25] }, { opinion: ["GM", "CH", 20] }, { opinion: ["FR", "CH", 20] }, { opinion: ["US", "CH", 10] }, { popularity: 3 }, { peace: 0.1 }],
      vana: [{ opinion: ["UP", "CH", 8] }, { opinion: ["GM", "CH", 8] }, { popularity: -1 }],
      condanna: [{ opinion: ["RS", "CH", -45] }, { opinion: ["UP", "CH", 35] }, { opinion: ["US", "CH", 18] }, { opinion: ["GM", "CH", 18] }, { popularity: -2 }],
      sostegno: [{ army: "RS", factor: 1.05 }, { opinion: ["RS", "CH", 40] }, { opinion: ["UP", "CH", -50] }, { opinion: ["US", "CH", -40] }, { opinion: ["GM", "CH", -35] }, { opinion: ["JA", "CH", -30] }, { economy: ["CH"], growth: -0.004 }],
    },
  }),
  evento({
    id: "ch_case", date: "2021-12-09", country: "CH", when: [{ alive: "CH" }], auto: 1,
    choices: [
      { id: "acquirenti", cost: 25, outcomes: [uno("consegnate")] },
      { id: "sgonfia", cost: 10, outcomes: [{ to: "lenta", weight: 70 }, { to: "crollo", weight: 30 }] },
      { id: "fallisca", outcomes: [uno("crollo")] },
    ],
    effects: {
      consegnate: [{ debt: 0.05 }, { economy: ["CH"], growth: -0.002 }, { popularity: 3 }],
      lenta: [{ debt: 0.02 }, { economy: ["CH"], growth: -0.005 }, { popularity: -2 }],
      crollo: [{ economy: ["CH"], gdp: -0.02, growth: -0.01 }, { unrest: ["CH"], outcry: 20 }, { popularity: -7 }, { ler: "CH", by: -0.05 }],
    },
  }),
];
