import type { Nation } from "@melchior/core";

/**
 * ◇ Le schede dei paesi giocabili (docs/PIANO-PAESI.md): anni disponibili, calendario del voto e peso
 * del giudizio. `ready: false`: la scheda serve alle misure, ma il gioco non la offre ancora.
 *
 * Le date sono quelle vere; una partita parte dall'ultima prima del suo inizio e poi segue la cadenza.
 * Il giudizio della Cina e della Russia è provvisorio: si tara nella tappa 4.
 */
export const giocabili: Record<string, Nation> = {
  US: { code: "US", ready: true, government: "elections", vote: "november" },

  /*
   * Italia: media potenza nella NATO. Elezioni politiche ogni cinque anni, ma un governo impopolare
   * può cadere prima in Parlamento. Cresce poco, e gli elettori ci sono abituati; allargare la
   * propria squadra di alleati non è un obiettivo per chi non la guida.
   */
  IT: {
    code: "IT", ready: true, government: "elections",
    objectives: ["growth", "popularity", "peace", "debt", "rival"], growthGoal: 0.018, expects: 0.016, burden: 0.75,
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
    objectives: ["growth", "popularity", "peace", "debt", "rival"], growthGoal: 0.02, expects: [[1990, 0.0265], [2010, 0.013]], burden: 0.9,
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

  // congressi del Partito comunista, dal tredicesimo al ventesimo
  CH: {
    code: "CH", ready: false, government: "congress",
    vote: {
      dates: ["1987-10-25", "1992-10-12", "1997-09-12", "2002-11-08", "2007-10-15", "2012-11-08", "2017-10-18", "2022-10-16"],
      years: [[1987, 5]],
    },
    judge: { popularity: 0.5, ler: 0.5 },
  },

  // elezioni presidenziali: cinque anni il primo mandato, poi quattro, sei dal 2012
  RS: {
    code: "RS", ready: false, from: 1992, government: "elections",
    vote: {
      dates: ["1991-06-12", "1996-06-16", "2000-03-26", "2004-03-14", "2008-03-02", "2012-03-04", "2018-03-18", "2024-03-17"],
      years: [[1991, 5], [1996, 4], [2012, 6]],
    },
    judge: { popularity: 0.7, ler: 0.3 },
  },
};
