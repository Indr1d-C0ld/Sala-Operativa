import type { Effect, HistoryEvent } from "@melchior/core";

/**
 * ◇ Storia con condizioni dal 1990 al 2023 (fase 3 della revisione del 22 dicembre 2026), con i
 * codici dei paesi del Factbook. Ogni evento avviene solo se il mondo della partita lo permette;
 * dove il presidente può cambiarne l'esito, la scelta storica è `auto`. I pesi degli esiti sono
 * nostri: la storia vera è l'esito più probabile della scelta vera, mai l'unico. I testi stanno
 * nei cataloghi dell'interfaccia (`storia.<id>`).
 */
const uno = (to: string) => ({ to, weight: 1 });
/** Un evento che avviene da sé, con un solo esito. */
const sempre = (to = "si") => ({ choices: [{ id: "auto", outcomes: [uno(to)] }], auto: 0 });

const attacco: Effect[] = [
  { toll: "US", people: 3000 }, { popularity: 12 }, { economy: ["US"], gdp: -0.005, growth: -0.01 }, { peace: -0.4 },
];
const NATO99 = ["PL", "EZ", "HU"];
const NATO04 = ["EN", "LG", "LH", "RO", "BU", "LO", "SI"];

export const storia: HistoryEvent[] = [
  {
    id: "yemen", date: "1990-05-22", country: "YDYE", when: [{ alive: "YEYE" }, { alive: "YDYE" }], ...sempre(),
    effects: { si: [{ merge: "YDYE", into: "YEYE", as: "YM" }] },
  },
  {
    id: "germania", date: "1990-10-03", country: "GM", when: [{ free: "GM" }, { alive: "DDDE" }], auto: 0,
    choices: [
      { id: "nato", cost: 10, outcomes: [{ to: "unita", weight: 85 }, { to: "rinvio", weight: 15 }] },
      { id: "neutrale", cost: 5, outcomes: [{ to: "neutrale", weight: 70 }, { to: "rinvio", weight: 30 }] },
      { id: "frena", outcomes: [{ to: "unita", weight: 45 }, { to: "rinvio", weight: 55 }] },
    ],
    effects: {
      unita: [
        { merge: "DDDE", into: "GM" }, { economy: ["GM"], growth: 0.01 }, { popularity: 3 },
        { opinion: ["GM", "US", 30] }, { opinion: ["SUHH", "US", -8] }, { peace: 0.1 },
      ],
      neutrale: [{ merge: "DDDE", into: "GM" }, { ally: "nato", leave: ["GM"] }, { opinion: ["SUHH", "US", 25] }, { popularity: -2 }, { peace: 0.2 }],
      rinvio: [{ unrest: ["DDDE"], outcry: 30, ler: -0.15 }, { opinion: ["GM", "US", -20] }, { schedule: "germania", days: 300 }],
    },
  },
  {
    id: "golfo", date: "1990-09-20", window: 400, country: "KU", when: [{ occupied: "KU" }, { not: { occupied: "KU", by: "US" } }, { not: { war: "KU" } }], auto: 0,
    choices: [
      { id: "coalizione", cost: 20, outcomes: [uno("guerra")] },
      { id: "sanzioni", cost: 5, outcomes: [{ to: "ritiro", weight: 25 }, { to: "stallo", weight: 75 }] },
      { id: "accetta", outcomes: [uno("fatto")] },
    ],
    effects: {
      guerra: [{ calm: "IZ" }, { war: ["US", "KU"], aim: "liberation", with: ["UK", "FR", "SA", "EG"] }, { popularity: 6 }, { opinion: ["SA", "US", 25] }, { opinion: ["IZ", "US", -50] }, { debt: 0.004 }],
      ritiro: [{ calm: "IZ" }, { schedule: "ritiro_kuwait", days: 90 }, { embargo: ["US", "IZ"] }, { embargo: ["UK", "IZ"] }, { embargo: ["FR", "IZ"] }],
      stallo: [{ embargo: ["US", "IZ"] }, { embargo: ["UK", "IZ"] }, { popularity: -2 }, { opinion: ["SA", "US", -10] }],
      fatto: [{ popularity: -6 }, { opinion: ["SA", "US", -30] }, { opinion: ["IS", "US", -15] }, { ler: "IZ", by: 0.1 }],
    },
  },
  {
    id: "ritiro_kuwait", country: "KU", when: [{ occupied: "KU", by: "IZ" }], ...sempre(),
    effects: { si: [{ free: "KU" }, { popularity: 5 }, { ler: "IZ", by: -0.15 }, { opinion: ["KU", "US", 40] }] },
  },
  {
    id: "jugoslavia", date: "1991-06-25", jitter: 20, country: "YUCS", when: [{ alive: "YUCS" }], auto: 2,
    choices: [
      { id: "conferenza", cost: 20, outcomes: [{ to: "pacifica", weight: 45 }, { to: "guerra", weight: 55 }] },
      { id: "unita", cost: 10, outcomes: [{ to: "federazione", weight: 35 }, { to: "guerra", weight: 65 }] },
      { id: "attesa", outcomes: [{ to: "guerra", weight: 90 }, { to: "pacifica", weight: 10 }] },
    ],
    effects: {
      pacifica: [{ breakup: "YUCS", heir: "YI", parts: ["HR", "SI", "BK", "MK"] }, { popularity: 4 }, { opinion: ["HR", "US", 25] }, { opinion: ["SI", "US", 25] }],
      federazione: [{ ler: "YUCS", by: 0.15 }, { unrest: ["YUCS"], outcry: -10 }, { popularity: 2 }],
      guerra: [
        { breakup: "YUCS", heir: "YI", parts: ["HR", "SI", "BK", "MK"] }, { war: ["YI", "HR"], aim: "territory" }, { peace: -0.2 },
        { unrest: ["BK"], outcry: 30 }, { schedule: "bosnia", days: 285 },
      ],
    },
  },
  {
    id: "varsavia", date: "1991-07-01", country: "SUHH", when: [{ member: "SUHH", of: "varsavia" }], ...sempre(),
    effects: { si: [{ endAlliance: "varsavia" }, { peace: 0.2 }] },
  },
  {
    id: "urss", date: "1991-08-19", jitter: 100, country: "SUHH", when: [{ alive: "SUHH" }], auto: 1,
    choices: [
      {
        id: "gorbaciov", cost: 20,
        outcomes: [{ to: "unione", weight: 40, if: [{ ler: "SUHH", above: 0.45 }] }, { to: "unione", weight: 15 }, { to: "fine", weight: 50 }, { to: "golpe", weight: 8 }],
      },
      { id: "repubbliche", cost: 10, outcomes: [{ to: "fine", weight: 92 }, { to: "golpe", weight: 8 }] },
      { id: "attesa", outcomes: [{ to: "fine", weight: 78 }, { to: "golpe", weight: 14 }, { to: "unione", weight: 8 }] },
    ],
    effects: {
      fine: [
        { breakup: "SUHH", heir: "RS", parts: ["UP", "BO", "MD", "EN", "LG", "LH", "GG", "AM", "AJ", "KZ", "UZ", "TX", "KG", "TI"] },
        { endAlliance: "varsavia" }, { economy: ["RS", "UP", "BO", "MD", "GG", "AM", "AJ", "KZ", "KG", "TI"], gdp: -0.1, growth: -0.06 },
        { army: "RS", factor: 0.65 }, { popularity: 5 }, { peace: 0.5 }, { opinion: ["RS", "US", 15] },
      ],
      unione: [{ endAlliance: "varsavia" }, { ler: "SUHH", by: 0.1 }, { economy: ["SUHH"], growth: -0.02 }, { opinion: ["SUHH", "US", 40] }, { popularity: 3 }, { peace: 0.4 }],
      golpe: [{ regime: "SUHH", ideology: "B", ethic: 1, ler: 0.6 }, { peace: -0.6 }, { popularity: -5 }, { opinion: ["SUHH", "US", -40] }],
    },
  },
  {
    id: "bosnia", country: "BK", when: [{ free: "BK" }, { free: "YI" }], window: 700, auto: 2,
    choices: [
      { id: "raid", cost: 20, outcomes: [{ to: "dayton", weight: 60 }, { to: "assedio", weight: 40 }] },
      { id: "armi", cost: 10, outcomes: [{ to: "resiste", weight: 60 }, { to: "assedio", weight: 40 }] },
      { id: "osserva", outcomes: [{ to: "assedio", weight: 85 }, { to: "dayton", weight: 15 }] },
    ],
    effects: {
      dayton: [{ army: "YI", factor: 0.85 }, { opinion: ["BK", "US", 40] }, { opinion: ["YI", "US", -30] }, { popularity: 3 }, { peace: 0.1 }],
      resiste: [{ army: "BK", factor: 1.5 }, { war: ["YI", "BK"], aim: "territory" }, { opinion: ["BK", "US", 30] }],
      assedio: [{ war: ["YI", "BK"], aim: "territory" }, { toll: "BK", people: 60000 }, { popularity: -3 }, { peace: -0.2 }],
    },
  },
  {
    id: "csi", date: "1992-05-15", country: "RS", when: [{ happened: "urss", branch: "fine" }, { alive: "RS" }], ...sempre(),
    effects: { si: [{ ally: "otsc", found: "RS", join: ["BO", "KZ", "KG", "TI", "AM", "UZ"] }] },
  },
  {
    id: "cecoslovacchia", date: "1993-01-01", country: "CSHH", when: [{ free: "CSHH" }], ...sempre(),
    effects: { si: [{ breakup: "CSHH", heir: "EZ", parts: ["LO"] }] },
  },
  {
    id: "eritrea", date: "1993-05-24", country: "ET", when: [{ free: "ET" }], ...sempre(),
    effects: { si: [{ secede: "ER", from: "ET" }] },
  },
  {
    id: "ruanda", date: "1994-04-07", country: "RW", when: [{ free: "RW" }], auto: 2,
    choices: [
      { id: "truppe", cost: 25, outcomes: [{ to: "fermato", weight: 75 }, { to: "tardi", weight: 25 }] },
      { id: "onu", cost: 10, outcomes: [{ to: "fermato", weight: 25 }, { to: "tardi", weight: 75 }] },
      { id: "nulla", outcomes: [uno("genocidio")] },
    ],
    effects: {
      fermato: [{ toll: "RW", people: 60000 }, { popularity: 3 }, { debt: 0.0005 }, { opinion: ["RW", "US", 60] }, { ler: "US", by: 0.05 }],
      tardi: [{ toll: "RW", people: 400000 }, { popularity: -1 }, { debt: 0.0005 }, { unrest: ["RW", "CG", "BY"], outcry: 20 }],
      genocidio: [{ toll: "RW", people: 800000 }, { popularity: -4 }, { ler: "US", by: -0.05 }, { unrest: ["RW", "CG", "BY"], outcry: 35 }, { opinion: ["RW", "US", -40] }],
    },
  },
  {
    id: "hongkong", date: "1997-07-01", country: "HK", when: [{ alive: "HK" }, { alive: "CH" }], ...sempre(),
    effects: { si: [{ controlled: "HK", by: "CH" }] },
  },
  {
    id: "asia97", date: "1997-07-02", jitter: 30, country: "TH", when: [{ alive: "TH" }], auto: 0,
    choices: [
      { id: "prestiti", cost: 10, outcomes: [{ to: "contenuta", weight: 65 }, { to: "contagio", weight: 35 }] },
      { id: "mercato", outcomes: [{ to: "contagio", weight: 80 }, { to: "contenuta", weight: 20 }] },
    ],
    effects: {
      contenuta: [{ economy: ["TH", "ID", "KS", "MY", "RP"], gdp: -0.04, growth: -0.04 }, { debt: 0.002 }, { opinion: ["KS", "US", 15] }, { opinion: ["TH", "US", 15] }],
      contagio: [
        { economy: ["TH", "ID", "KS", "MY", "RP"], gdp: -0.1, growth: -0.08 }, { economy: ["RS"], gdp: -0.05, growth: -0.04 },
        { unrest: ["ID", "TH"], outcry: 35, ler: -0.15 }, { opinion: ["ID", "US", -15] },
      ],
    },
  },
  {
    id: "atomica98", date: "1998-05-28", country: "PK", when: [{ free: "PK" }, { free: "IN" }], ...sempre(),
    effects: { si: [{ nukes: "PK", level: 4, warheads: 10 }, { nukes: "IN", level: 4, warheads: 15 }, { peace: -0.2 }] },
  },
  {
    id: "kosovo", date: "1999-03-24", country: "YI", when: [{ free: "YI" }], auto: 0,
    choices: [
      { id: "raid", cost: 15, outcomes: [{ to: "ritiro", weight: 80 }, { to: "stallo", weight: 20 }] },
      { id: "tratta", cost: 10, outcomes: [{ to: "accordo", weight: 35 }, { to: "stallo", weight: 65 }] },
      { id: "fuori", outcomes: [uno("stallo")] },
    ],
    effects: {
      ritiro: [{ army: "YI", factor: 0.75 }, { economy: ["YI"], gdp: -0.15 }, { ler: "YI", by: -0.2 }, { opinion: ["YI", "US", -50] }, { opinion: ["RS", "US", -20] }, { popularity: 2 }, { debt: 0.001 }],
      accordo: [{ unrest: ["YI"], outcry: -10 }, { popularity: 4 }, { opinion: ["RS", "US", 10] }, { peace: 0.1 }],
      stallo: [{ unrest: ["YI", "AL", "MK"], outcry: 25 }, { popularity: -3 }, { toll: "YI", people: 10000 }],
    },
  },
  {
    id: "nato99", date: "1999-03-12", country: "PL",
    when: [{ member: "US", of: "nato" }, { not: { member: "PL", of: "nato" } }, { not: { alive: "SUHH" } }, { free: "PL" }], auto: 0,
    choices: [{ id: "allarga", cost: 10, outcomes: [uno("si")] }, { id: "aspetta", outcomes: [uno("no")] }],
    effects: {
      si: [{ ally: "nato", join: NATO99 }, { opinion: ["RS", "US", -15] }, { opinion: ["PL", "US", 25] }, { opinion: ["EZ", "US", 25] }, { opinion: ["HU", "US", 20] }],
      no: [{ opinion: ["RS", "US", 20] }, { opinion: ["PL", "US", -20] }, { opinion: ["EZ", "US", -15] }],
    },
  },
  {
    id: "allarme2001", date: "2001-08-06", country: "AF", when: [{ alive: "AF" }], auto: 1,
    choices: [
      { id: "mobilita", cost: 20, outcomes: [{ to: "sventato", weight: 45 }, { to: "traccia", weight: 55 }] },
      { id: "archivia", outcomes: [uno("nulla")] },
    ],
    effects: { sventato: [{ popularity: 2 }, { ler: "US", by: 0.05 }], traccia: [], nulla: [] },
  },
  {
    id: "undici", date: "2001-09-11", window: 0, country: "AF", when: [{ alive: "AF" }, { not: { happened: "allarme2001", branch: "sventato" } }], auto: 0,
    choices: [
      { id: "invasione", cost: 15, outcomes: [uno("guerra")] },
      { id: "mirata", cost: 10, outcomes: [{ to: "colpiti", weight: 50 }, { to: "fuga", weight: 50 }] },
      { id: "diritto", outcomes: [{ to: "consegna", weight: 15 }, { to: "fuga", weight: 85 }] },
    ],
    effects: {
      guerra: [...attacco, { war: ["US", "AF"], aim: "regime", with: ["UK", "CA"] }, { debt: 0.01 }],
      colpiti: [...attacco, { army: "AF", factor: 0.7 }, { popularity: 4 }, { ler: "US", by: 0.05 }],
      fuga: [...attacco, { popularity: -8 }],
      consegna: [...attacco, { popularity: 6 }, { ler: "US", by: 0.1 }, { peace: 0.4 }],
    },
  },
  {
    id: "timor", date: "2002-05-20", country: "ID", when: [{ free: "ID" }, { not: { alive: "TT" } }], ...sempre(),
    effects: { si: [{ secede: "TT", from: "ID" }] },
  },
  {
    id: "iraq", date: "2003-03-20", country: "IZ", when: [{ free: "IZ" }, { not: { war: "IZ" } }, { not: { ideology: "IZ", in: "AEJK" } }], auto: 0,
    choices: [
      { id: "invasione", cost: 25, outcomes: [uno("guerra")] },
      { id: "ispezioni", cost: 10, outcomes: [{ to: "vuoto", weight: 80 }, { to: "crisi", weight: 20 }] },
      { id: "contieni", outcomes: [uno("contenuto")] },
    ],
    effects: {
      guerra: [
        { war: ["US", "IZ"], aim: "regime", with: ["UK", "AS", "PL"] }, { debt: 0.02 }, { popularity: 3 }, { opinion: ["FR", "US", -20] }, { opinion: ["GM", "US", -20] },
        { opinion: ["RS", "US", -15] }, { opinion: ["TU", "US", -15] }, { peace: -0.3 },
      ],
      vuoto: [{ popularity: 1 }, { opinion: ["FR", "US", 15] }, { opinion: ["GM", "US", 15] }, { ler: "US", by: 0.04 }],
      crisi: [{ popularity: -3 }, { ler: "IZ", by: 0.1 }],
      contenuto: [{ popularity: -1 }],
    },
  },
  {
    id: "nato04", date: "2004-03-29", country: "LH",
    when: [{ member: "US", of: "nato" }, { not: { member: "LH", of: "nato" } }, { free: "LH" }], auto: 0,
    choices: [{ id: "allarga", cost: 10, outcomes: [uno("si")] }, { id: "aspetta", outcomes: [uno("no")] }],
    effects: {
      si: [{ ally: "nato", join: NATO04 }, { opinion: ["RS", "US", -25] }, { opinion: ["EN", "US", 25] }, { opinion: ["LG", "US", 25] }, { opinion: ["LH", "US", 25] }, { opinion: ["RO", "US", 20] }],
      no: [{ opinion: ["RS", "US", 25] }, { opinion: ["EN", "US", -25] }, { opinion: ["LG", "US", -25] }, { opinion: ["LH", "US", -25] }],
    },
  },
  {
    id: "montenegro", date: "2006-06-03", country: "YI", when: [{ free: "YI" }], ...sempre(),
    effects: { si: [{ breakup: "YI", heir: "RI", parts: ["MJ"] }] },
  },
  {
    id: "corea06", date: "2006-10-09", country: "KN", when: [{ free: "KN" }], auto: 1,
    choices: [
      { id: "accordo", cost: 20, outcomes: [{ to: "congelato", weight: 40 }, { to: "test", weight: 60 }] },
      { id: "sanzioni", outcomes: [{ to: "test", weight: 90 }, { to: "congelato", weight: 10 }] },
    ],
    effects: {
      congelato: [{ popularity: 3 }, { opinion: ["KN", "US", 25] }, { debt: 0.0005 }, { peace: 0.1 }],
      test: [{ nukes: "KN", level: 3, warheads: 2 }, { embargo: ["US", "KN"] }, { embargo: ["JA", "KN"] }, { peace: -0.2 }, { popularity: -2 }],
    },
  },
  {
    id: "mutui", date: "2007-08-09", country: "US", when: [{ alive: "US" }], auto: 1,
    choices: [
      { id: "regole", cost: 25, outcomes: [uno("regole")] },
      { id: "fiducia", outcomes: [uno("nulla")] },
    ],
    effects: { regole: [{ economy: ["US"], growth: -0.005 }, { popularity: -2 }], nulla: [{ economy: ["US"], growth: 0.003 }] },
  },
  {
    id: "kosovo08", date: "2008-02-17", country: "RI", when: [{ free: "RI" }, { not: { alive: "KV" } }], auto: 0,
    choices: [
      { id: "riconosci", cost: 5, outcomes: [uno("si")] },
      { id: "nega", outcomes: [{ to: "no", weight: 70 }, { to: "si", weight: 30 }] },
    ],
    effects: {
      si: [{ secede: "KV", from: "RI" }, { opinion: ["KV", "US", 60] }, { opinion: ["RI", "US", -25] }, { opinion: ["RS", "US", -10] }],
      no: [{ unrest: ["RI", "AL"], outcry: 20 }, { opinion: ["RI", "US", 20] }],
    },
  },
  {
    id: "crisi08", date: "2008-09-15", country: "US", when: [{ alive: "US" }], auto: 0,
    choices: [
      { id: "salva", cost: 15, outcomes: [{ to: "frenata", weight: 60, if: [{ happened: "mutui", branch: "regole" }] }, { to: "recessione", weight: 80 }, { to: "depressione", weight: 5 }] },
      { id: "stimolo", cost: 25, outcomes: [{ to: "frenata", weight: 70, if: [{ happened: "mutui", branch: "regole" }] }, { to: "ripresa", weight: 60 }, { to: "recessione", weight: 30 }] },
      { id: "falliscano", outcomes: [{ to: "depressione", weight: 65 }, { to: "recessione", weight: 35 }] },
    ],
    effects: {
      frenata: [{ economy: "world", gdp: -0.005, growth: -0.003 }, { debt: 0.02 }, { popularity: 3 }],
      ripresa: [{ economy: "world", gdp: -0.015, growth: -0.006 }, { debt: 0.06 }, { popularity: 1 }],
      recessione: [{ economy: "world", gdp: -0.02, growth: -0.012 }, { debt: 0.04 }, { popularity: -3 }, { unrest: ["GR", "SP", "IT", "IC"], outcry: 20 }],
      depressione: [{ economy: "world", gdp: -0.05, growth: -0.035 }, { popularity: -10 }, { ler: "US", by: -0.1 }, { peace: -0.3 }, { unrest: ["US", "GR", "SP", "IT", "IC"], outcry: 25 }],
    },
  },
  {
    id: "primavera", date: "2011-01-14", jitter: 20, country: "TS", when: [{ alive: "TS" }, { alive: "EG" }], auto: 0,
    choices: [
      { id: "proteste", cost: 15, outcomes: [{ to: "onda", weight: 65 }, { to: "riforme", weight: 25 }, { to: "repressione", weight: 10 }] },
      { id: "alleati", outcomes: [{ to: "repressione", weight: 60 }, { to: "onda", weight: 40 }] },
      { id: "riforme", cost: 20, outcomes: [{ to: "riforme", weight: 55 }, { to: "onda", weight: 45 }] },
    ],
    effects: {
      onda: [
        { regime: "TS", ideology: "E", ethic: 4 }, { regime: "EG", ideology: "E", ethic: 3 }, { unrest: ["LY", "SY", "YM", "BA"], outcry: 45, ler: -0.2 },
        { opinion: ["TS", "US", 25] }, { opinion: ["SA", "US", -20] }, { schedule: "libia", days: 60 },
      ],
      riforme: [{ regime: "TS", ideology: "E", ethic: 4 }, { unrest: ["EG", "LY", "SY", "YM"], outcry: 15 }, { ler: "EG", by: 0.1 }, { opinion: ["EG", "US", 15] }, { popularity: 3 }],
      repressione: [{ unrest: ["TS", "EG", "SY", "LY", "BA"], outcry: 25 }, { opinion: ["SA", "US", 15] }, { popularity: -4 }, { ler: "US", by: -0.04 }, { toll: "EG", people: 5000 }],
    },
  },
  {
    id: "libia", country: "LY", when: [{ free: "LY" }], auto: 0,
    choices: [
      { id: "cielo", cost: 15, outcomes: [{ to: "caduta", weight: 80 }, { to: "stallo", weight: 20 }] },
      { id: "guerra", cost: 25, outcomes: [uno("sbarco")] },
      { id: "fuori", outcomes: [{ to: "stallo", weight: 70 }, { to: "caduta", weight: 30 }] },
    ],
    effects: {
      caduta: [{ regime: "LY", ideology: "L", ethic: 3, ler: 0.2 }, { economy: ["LY"], gdp: -0.3 }, { army: "LY", factor: 0.5 }, { unrest: ["LY", "ML"], outcry: 30 }],
      sbarco: [{ war: ["US", "LY"], aim: "regime", with: ["UK", "FR"] }, { debt: 0.005 }, { opinion: ["RS", "US", -15] }],
      stallo: [{ economy: ["LY"], gdp: -0.2 }, { toll: "LY", people: 20000 }, { popularity: -2 }],
    },
  },
  {
    id: "sudsudan", date: "2011-07-09", country: "SU", when: [{ free: "SU" }, { not: { alive: "OD" } }], ...sempre(),
    effects: { si: [{ secede: "OD", from: "SU" }] },
  },
  {
    id: "crimea", date: "2014-02-27", country: "UP", except: "RS", when: [{ free: "UP" }, { free: "RS" }, { not: { war: "UP" } }, { not: { member: "UP", of: "nato" } }], auto: 1,
    choices: [
      { id: "truppe", cost: 25, outcomes: [{ to: "ferma", weight: 45 }, { to: "presa", weight: 55 }] },
      { id: "sanzioni", cost: 10, outcomes: [{ to: "presa", weight: 85 }, { to: "ferma", weight: 15 }] },
      { id: "nulla", outcomes: [uno("silenzio")] },
    ],
    effects: {
      ferma: [{ popularity: 5 }, { opinion: ["UP", "US", 40] }, { opinion: ["RS", "US", -25] }, { ler: "RS", by: -0.1 }],
      presa: [{ cede: ["UP", "RS"], share: 0.05 }, { embargo: ["US", "RS"], days: 1095 }, { embargo: ["GM", "RS"], days: 1095 }, { opinion: ["UP", "RS", -70] }, { opinion: ["UP", "US", 15] }, { opinion: ["RS", "US", -25] }, { peace: -0.2 }],
      silenzio: [{ cede: ["UP", "RS"], share: 0.05 }, { opinion: ["UP", "RS", -70] }, { opinion: ["UP", "US", -25] }, { popularity: -5 }, { ler: "RS", by: 0.1 }],
    },
  },
  {
    id: "pandemia", date: "2020-03-11", country: "CH", when: [{ alive: "US" }], auto: 0,
    choices: [
      { id: "chiudi", cost: 20, outcomes: [uno("chiuso")] },
      { id: "convivi", outcomes: [uno("aperto")] },
      { id: "ricerca", cost: 30, outcomes: [{ to: "vaccino", weight: 60 }, { to: "chiuso", weight: 40 }] },
    ],
    effects: {
      chiuso: [{ economy: "world", gdp: -0.03, growth: -0.01 }, { toll: "US", people: 700000 }, { debt: 0.08 }, { popularity: -3 }],
      aperto: [{ economy: "world", gdp: -0.02, growth: -0.015 }, { toll: "US", people: 1400000 }, { popularity: -9 }, { ler: "US", by: -0.06 }],
      vaccino: [{ economy: "world", gdp: -0.02, growth: 0.005 }, { toll: "US", people: 400000 }, { debt: 0.09 }, { popularity: 5 }, { ler: "US", by: 0.06 }],
    },
  },
  {
    id: "ucraina", date: "2021-12-17", jitter: 20, country: "UP", except: "RS",
    when: [{ free: "UP" }, { free: "RS" }, { not: { war: "UP" } }, { not: { member: "UP", of: "nato" } }, { not: { ideology: "UP", in: "B" } }], auto: 3,
    choices: [
      { id: "armi", cost: 20, outcomes: [{ to: "dissuasa", weight: 30 }, { to: "armata", weight: 70 }] },
      { id: "neutralita", cost: 20, outcomes: [{ to: "neutrale", weight: 40 }, { to: "invasione", weight: 60 }, { to: "neutrale", weight: 40, if: [{ opinion: ["RS", "US"], above: 0 }] }] },
      { id: "sanzioni", cost: 10, outcomes: [{ to: "dissuasa", weight: 15 }, { to: "invasione", weight: 85 }] },
      { id: "nulla", outcomes: [{ to: "invasione", weight: 95 }, { to: "dissuasa", weight: 5 }] },
    ],
    effects: {
      dissuasa: [{ popularity: 5 }, { ler: "RS", by: -0.1 }, { opinion: ["UP", "US", 40] }, { opinion: ["RS", "US", -20] }],
      neutrale: [{ popularity: 1 }, { opinion: ["UP", "US", -10] }, { opinion: ["RS", "US", 25] }, { peace: 0.2 }],
      invasione: [{ war: ["RS", "UP"], aim: "regime", spending: [1, 5], front: 18 }, { embargo: ["US", "RS"] }, { embargo: ["GM", "RS"] }, { opinion: ["UP", "US", 10] }, { opinion: ["RS", "US", -30] }, { peace: -0.5 }],
      armata: [{ army: "UP", factor: 1.3 }, { war: ["RS", "UP"], aim: "regime", spending: [1, 7], front: 14 }, { embargo: ["US", "RS"] }, { embargo: ["GM", "RS"] }, { opinion: ["UP", "US", 40] }, { opinion: ["RS", "US", -35] }, { debt: 0.003 }, { peace: -0.5 }],
    },
  },
  {
    id: "nordici", date: "2023-04-04", country: "FI",
    when: [{ any: [{ happened: "ru_ucraina", branch: "invasione" }, { happened: "ucraina", branch: "invasione" }, { happened: "ucraina", branch: "armata" }] }, { member: "US", of: "nato" }, { free: "FI" }], ...sempre(),
    effects: { si: [{ ally: "nato", join: ["FI", "SW"] }, { opinion: ["RS", "US", -10] }] },
  },
];
