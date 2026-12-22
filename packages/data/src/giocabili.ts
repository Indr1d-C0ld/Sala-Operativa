import type { Nation } from "@melchior/core";

/**
 * ◇ Le schede dei paesi giocabili (docs/PIANO-PAESI.md): anni disponibili, calendario del voto e peso
 * del giudizio. `ready: false`: la scheda serve alle misure, ma il gioco non la offre ancora.
 *
 * Le date sono quelle vere; una partita parte dall'ultima prima del suo inizio e poi segue la cadenza.
 */
export const giocabili: Record<string, Nation> = {
  /*
   * Attese ◇ tarate sulla crescita del modello (docs/MODELLO.md 3.28): più alte nelle espansioni, più basse
   * dopo la bolla del 2001 e nella pandemia. Con il 2% fisso, dal 1994 e dal 2003 chi non faceva nulla restava in carica.
   */
  US: {
    code: "US", ready: true, government: "elections", vote: "november",
    expects: [[1990, 0.02], [1994, 0.0265], [1997, 0.025], [2001, 0.014], [2004, 0.0265], [2008, 0.02], [2012, 0.022], [2020, 0.012], [2026, 0.02]],
  },

  /*
   * Italia: media potenza nella NATO. Elezioni politiche ogni cinque anni, ma un governo impopolare
   * può cadere prima in Parlamento. Cresce poco, e gli elettori ci sono abituati; allargare la
   * propria squadra di alleati non è un obiettivo per chi non la guida.
   */
  IT: {
    code: "IT", ready: true, government: "elections",
    objectives: ["growth", "popularity", "peace", "debt", "rival"], growthGoal: 0.018, expects: [[1990, 0.0235], [1994, 0.018], [2001, 0.017], [2008, 0.014], [2012, 0.009], [2016, 0.015]], burden: 0.75, absorb: 1,
    confidence: { below: 38, chance: 0.2, cost: 25, days: 60, pause: 365 },
    vote: {
      dates: [
        "1987-06-14", "1992-04-05", "1994-03-27", "1996-04-21", "2001-05-13", "2006-04-09", "2008-04-13", "2013-02-24",
        "2018-03-04", "2022-09-25",
      ],
      years: [[1987, 5]],
    },
  },

  /*
   * Regno Unito: potenza nucleare con un seggio permanente al Consiglio di sicurezza. Elezioni
   * generali ogni cinque anni al più, ma le può indire il governo quando gli conviene; sotto il 35%
   * è il suo stesso partito a cercare un altro capo (Thatcher 1990, Johnson 2022).
   */
  UK: {
    code: "UK", ready: true, government: "elections",
    objectives: ["growth", "popularity", "peace", "debt", "rival"], growthGoal: 0.02, expects: [[1990, 0.0265], [1997, 0.029], [2003, 0.0235], [2010, 0.012]], burden: 0.9, absorb: 1,
    confidence: { below: 35, chance: 0.25, cost: 30, days: 40, pause: 365 },
    snap: { after: 730, cost: 20, days: 40, swing: 8 },
    vote: {
      dates: [
        "1987-06-11", "1992-04-09", "1997-05-01", "2001-06-07", "2005-05-05", "2010-05-06", "2015-05-07", "2017-06-08",
        "2019-12-12", "2024-07-04",
      ],
      years: [[1987, 5]],
    },
  },

  /*
   * Cina: niente elettori. Ogni cinque anni giudica il congresso del Partito comunista (dal tredicesimo
   * al ventesimo le date sono vere), che guarda consenso, tenuta del paese e crescita; fra un congresso
   * e l'altro i dirigenti possono chiederne uno straordinario. Il malcontento, senza voto, va in piazza:
   * trattare costa capitale, la forza costa vite, consenso e la fiducia delle democrazie. Washington è
   * l'avversario: più la Cina pesa e più ne diffida.
   */
  CH: {
    code: "CH", ready: true, government: "congress",
    objectives: ["growth", "popularity", "peace", "debt", "rival"], growthGoal: 0.028,
    expects: [[1990, 0.032], [1995, 0.02], [2000, 0.023], [2008, 0.021], [2016, 0.016], [2024, 0.028]], burden: 0.6, absorb: 1,
    confidence: { below: 40, chance: 0.2, cost: 30, days: 90, pause: 540, judged: true },
    protests: {
      outcry: 45, popularity: 45, chance: 0.12, pause: 365,
      talk: { cost: 20, popularity: 3, ler: -0.03, debt: 0.004 },
      wait: { popularity: -2, ler: -0.06 },
      force: { popularity: -6, ler: 0.02, toll: [20, 600], opinion: -12 },
    },
    rival: { code: "US", allies: ["JA", "UK", "GM", "FR", "AS"], fear: 40, steps: [-35, -60], ease: 12, weights: [0.25, 0.4], chance: 0.15, pause: 120 },
    vote: {
      dates: ["1987-10-25", "1992-10-12", "1997-09-12", "2002-11-08", "2007-10-15", "2012-11-08", "2017-10-18", "2022-10-16"],
      years: [[1987, 5]],
    },
    judge: { popularity: 0.4, ler: 0.3, growth: 0.3 },
  },

  /*
   * Russia, dal 1992: un arsenale enorme sopra un'economia fragile. Si vota per il presidente (cinque
   * anni il primo mandato, poi quattro, sei dal 2012), ma alle urne pesa anche quanto il governo tiene
   * in mano il paese. I vicini che stavano nell'URSS sentono il richiamo dell'Occidente: tenerli con le
   * minacce li allontana. Washington stringe quando si fida poco, e finché dura un'invasione non allenta.
   */
  RS: {
    code: "RS", ready: true, from: 1992, government: "elections",
    objectives: ["growth", "popularity", "peace", "debt", "rival"], growthGoal: 0.02,
    expects: [[1992, 0.002], [2000, 0.035], [2008, 0.0395], [2014, 0.031], [2021, 0.018], [2024, 0.0375]], burden: 0.7, absorb: 0.5, glory: 0.2,
    grudges: [
      { from: 2009, to: 2014, opinions: { GG: -55, UP: -10, PL: -12 } },
      { from: 2015, to: 2022, opinions: { UP: -75, GG: -55, MD: -25, US: -30, UK: -30, PL: -40, GM: -25, FR: -20, CA: -25, JA: -15 } },
      { from: 2023, opinions: { UP: -98, GG: -60, MD: -55, KZ: -15, AM: -25, US: -60, UK: -75, PL: -85, GM: -65, FR: -65, CA: -65, JA: -55, IT: -50, FI: -70 } },
    ],
    protests: {
      outcry: 50, popularity: 42, chance: 0.1, pause: 400,
      talk: { cost: 20, popularity: 3, ler: -0.03, debt: 0.004 },
      wait: { popularity: -2, ler: -0.05 },
      force: { popularity: -8, ler: 0, toll: [5, 120], opinion: -10 },
    },
    rival: { code: "US", allies: ["UK", "GM", "FR", "PL", "JA", "CA"], fear: 20, steps: [-35, -60], ease: 12, weights: [0.3, 0.6], chance: 0.15, pause: 120, war: 40 },
    orbit: {
      pulls: { UP: 30, GG: 28, MD: 25, AJ: 18, AM: 12, UZ: 14, KZ: 8, KG: 8, BO: 5, TI: 4 }, below: -15, war: 25, chance: 0.12, pause: 500,
      gift: { cost: 15, debt: 0.004, opinion: 25 },
      release: { popularity: -4, ler: -0.02, opinion: 15, west: 6 },
      press: { hold: 45, popularity: [-1, -6], ler: -0.04, opinion: -35, others: -8, west: -12 },
    },
    vote: {
      dates: ["1991-06-12", "1996-06-16", "2000-03-26", "2004-03-14", "2008-03-02", "2012-03-04", "2018-03-18", "2024-03-17"],
      years: [[1991, 5], [1996, 4], [2012, 6]],
    },
    judge: { popularity: 0.6, ler: 0.4 },
  },
};
