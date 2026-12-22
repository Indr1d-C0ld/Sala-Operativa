import type { Script } from "@melchior/core";

/**
 * ◇ Sceneggiature storiche per anno di partenza (audit di dicembre 2026, sezione 7.2), con i
 * codici dei paesi del Factbook. Si applicano con l'opzione "storia scritta" della schermata
 * iniziale (o con i livelli di difficoltà storico e turbolento).
 *
 * Codici d'azione: 6 condanna, 11 embargo, 12 armi ai ribelli, 14 sabotaggio, 16 assassinio,
 * 17 negoziato di pace, 20 attacco chirurgico, 21 invasione. "cia" è l'avviso CIA (con 14–16
 * nomina l'operazione), "troops" le truppe al confine.
 *
 * 1990: la coda dello scenario 1990 dell'originale (QUEUE.0, 31 eventi iracheni in 17 mesi,
 * `tools/sp_events.py`), con le stesse date: condanne, avvisi CIA e invasione del Kuwait il
 * 3 agosto, poi Arabia Saudita, Giordania e Israele (che ha l'atomica: restano le manovre). In
 * più (nostro): le condanne e gli embarghi dopo l'invasione, e un avviso CIA dieci giorni prima
 * delle operazioni irachene contro gli Stati Uniti, che aprono la scelta di controspionaggio. La
 * guerra fra Somalia ed Etiopia è in CONFLICT.0, già in corso.
 *
 * 2008: la guerra in Georgia (agosto), dalle condanne di aprile all'invasione dell'8 agosto e
 * al negoziato francese; a dicembre l'attacco israeliano su Gaza.
 *
 * 2026: la guerra fra Russia e Ucraina, cominciata il 24 febbraio 2022, è in corso all'avvio.
 */
export const sceneggiature: Record<number, Script> = {
  1990: {
    year: 1990,
    wars: [{ attacker: "SO", defender: "ET", since: "1990-01-01" }],
    events: [
      { date: "1990-06-20T16", kind: "action", actor: "IZ", target: "KU", code: 6 },
      { date: "1990-07-05T16", kind: "action", actor: "IZ", target: "IS", code: 6 },
      { date: "1990-07-18T16", kind: "action", actor: "IZ", target: "KU", code: 6 },
      { date: "1990-07-25T16", kind: "action", actor: "IZ", target: "KU", code: 6 },
      { date: "1990-07-28T16", kind: "cia", actor: "IZ", target: "KU", code: 21 },
      { date: "1990-08-01T10", kind: "troops", actor: "IZ", target: "KU" },
      { date: "1990-08-03T00", kind: "action", actor: "IZ", target: "KU", code: 21 },
      // le condanne e gli embarghi dopo l'invasione (nostri)
      { date: "1990-08-03T12", kind: "action", actor: "UK", target: "IZ", code: 6 },
      { date: "1990-08-03T15", kind: "action", actor: "SUHH", target: "IZ", code: 6 },
      { date: "1990-08-04T10", kind: "action", actor: "FR", target: "IZ", code: 6 },
      { date: "1990-08-04T18", kind: "action", actor: "EG", target: "IZ", code: 6 },
      { date: "1990-08-05T09", kind: "action", actor: "SA", target: "IZ", code: 6 },
      { date: "1990-08-06T10", kind: "action", actor: "UK", target: "IZ", code: 11 },
      { date: "1990-08-06T11", kind: "action", actor: "FR", target: "IZ", code: 11 },
      { date: "1990-08-06T12", kind: "action", actor: "JA", target: "IZ", code: 11 },
      { date: "1990-08-06T13", kind: "action", actor: "GM", target: "IZ", code: 11 },
      { date: "1990-10-25T17", kind: "action", actor: "IZ", target: "EG", code: 16 },
      { date: "1990-11-23T16", kind: "cia", actor: "IZ", target: "SA", code: 21 },
      { date: "1990-11-29T10", kind: "troops", actor: "IZ", target: "SA" },
      { date: "1990-12-03T02", kind: "action", actor: "IZ", target: "SA", code: 21 },
      { date: "1990-12-23T02", kind: "action", actor: "IZ", target: "IS", code: 12 },
      { date: "1991-01-15T19", kind: "action", actor: "IZ", target: "IS", code: 20 },
      { date: "1991-03-05T18", kind: "cia", actor: "IZ", target: "JO", code: 21 },
      { date: "1991-03-14T14", kind: "troops", actor: "IZ", target: "JO" },
      { date: "1991-03-17T13", kind: "action", actor: "IZ", target: "JO", code: 21 },
      { date: "1991-06-04T16", kind: "action", actor: "IZ", target: "IS", code: 6 },
      { date: "1991-06-13T11", kind: "action", actor: "IZ", target: "IS", code: 12 },
      { date: "1991-06-22T15", kind: "action", actor: "IZ", target: "IS", code: 12 },
      { date: "1991-06-26T22", kind: "action", actor: "IZ", target: "IS", code: 6 },
      { date: "1991-07-15T09", kind: "action", actor: "IZ", target: "IS", code: 6 },
      { date: "1991-07-18T21", kind: "action", actor: "IZ", target: "IS", code: 16 },
      { date: "1991-07-20T16", kind: "action", actor: "IZ", target: "IS", code: 12 },
      { date: "1991-07-22T04", kind: "action", actor: "IZ", target: "IS", code: 6 },
      { date: "1991-07-25T15", kind: "cia", actor: "IZ", target: "IS", code: 21 },
      { date: "1991-07-30T08", kind: "troops", actor: "IZ", target: "IS" },
      { date: "1991-08-02T23", kind: "action", actor: "IZ", target: "IS", code: 21 },
      // contro gli Stati Uniti: l'avviso CIA (nostro) dieci giorni prima apre il controspionaggio
      { date: "1991-08-04T21", kind: "cia", actor: "IZ", target: "US", code: 16 },
      { date: "1991-08-14T23", kind: "action", actor: "IZ", target: "US", code: 16 },
      { date: "1991-08-08T21", kind: "cia", actor: "IZ", target: "US", code: 14 },
      { date: "1991-08-18T21", kind: "action", actor: "IZ", target: "US", code: 14 },
      { date: "1991-08-25T21", kind: "cia", actor: "IZ", target: "US", code: 14 },
      { date: "1991-09-04T21", kind: "action", actor: "IZ", target: "US", code: 14 },
      { date: "1991-10-22T00", kind: "cia", actor: "IZ", target: "US", code: 16 },
      { date: "1991-11-01T00", kind: "action", actor: "IZ", target: "US", code: 16 },
    ],
  },
  2008: {
    year: 2008,
    wars: [],
    events: [
      { date: "2008-04-21T10", kind: "action", actor: "RS", target: "GG", code: 6 },
      { date: "2008-05-06T12", kind: "action", actor: "RS", target: "GG", code: 12 },
      { date: "2008-07-10T09", kind: "action", actor: "RS", target: "GG", code: 6 },
      { date: "2008-07-15T16", kind: "cia", actor: "RS", target: "GG", code: 21 },
      { date: "2008-08-03T10", kind: "troops", actor: "RS", target: "GG" },
      { date: "2008-08-08T02", kind: "action", actor: "RS", target: "GG", code: 21 },
      { date: "2008-08-08T14", kind: "action", actor: "UK", target: "RS", code: 6, because: "RS" },
      { date: "2008-08-09T10", kind: "action", actor: "PL", target: "RS", code: 6, because: "RS" },
      // la mediazione francese (il 12 agosto): qui la guerra corre più in fretta, e arriva la sera stessa
      { date: "2008-08-08T20", kind: "action", actor: "FR", target: "GG", code: 17, because: "RS" },
      { date: "2008-12-27T11", kind: "action", actor: "IS", target: "GZ", code: 20 },
      { date: "2008-12-28T09", kind: "action", actor: "TU", target: "IS", code: 6 },
    ],
  },
  2026: {
    year: 2026,
    // la spesa ucraina del Factbook (7,6 mld $) non conta gli aiuti militari esteri: ×8 la porta
    // vicino a quella vera con gli aiuti, e la guerra resta di logoramento
    wars: [{ attacker: "RS", defender: "UP", since: "2022-02-24", spending: [1, 8], front: 20, aim: "territory" }],
    events: [],
  },
};
