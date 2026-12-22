/**
 * Posizioni delle finestre sullo schermo 960×540 e colonne di testo disponibili. Stanno qui, senza
 * dipendere dal browser, perché anche il test dei cataloghi le usa per misurare i testi.
 */
import { CELL_H, CELL_W, HEIGHT, WIDTH } from "@melchior/ui";

export interface Rett { x: number; y: number; w: number; h: number }

/** Area interna di una finestra disegnata con drawWindow (sotto la barra del titolo). */
export const interno = (r: Rett): Rett => ({ x: r.x + 4, y: r.y + CELL_H + 6, w: r.w - 8, h: r.h - CELL_H - 10 });
/** Il punto (x, y) sta nel rettangolo. */
export const dentro = (r: Rett, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
/** La finestra accorciata al suo contenuto (altezza interna `alto`), senza spostarne il centro. */
export const adatta = (r: Rett, alto: number): Rett => {
  const h = Math.min(r.h, alto + CELL_H + 10);
  return { ...r, y: r.y + Math.floor((r.h - h) / 2), h };
};
/** Colonne per il testo di una finestra, con `margine` pixel per lato. */
export const colonne = (r: Rett, margine = 4): number => Math.floor((interno(r).w - 2 * margine) / CELL_W);
/** Colonne per il titolo di una finestra. */
export const colonneTitolo = (r: Rett): number => Math.floor((r.w - 12) / CELL_W);

/** Barra in alto (titolo, voto, popolarità, data) e barra d'aiuto in basso. */
export const BARRA_ALTO = CELL_H + 4;
export const BARRA_BASSO: Rett = { x: 0, y: HEIGHT - CELL_H - 8, w: WIDTH, h: CELL_H + 8 };
export const COLONNE_BARRA = Math.floor((WIDTH - 16) / CELL_W);       // 118

/**
 * Carta del mondo (960×481), a tutto schermo. La scheda e le notizie galleggiano sopra gli oceani: il
 * Pacifico del sud a sinistra, l'Atlantico e l'Indiano del sud al centro, dove non coprono paesi.
 */
export const MAP_Y = CELL_H + 6;
export const CARTA_H = 481;
const FONDO = BARRA_BASSO.y - 8;
const LARGO = 720;                       // le finestre grandi, al centro dello schermo
const centrata = (w: number, y: number, h: number): Rett => ({ x: (WIDTH - w) / 2, y, w, h });

export const F = {
  titolo: { x: 444, y: 32, w: 500, h: 472 },
  schedaMappa: { x: 8, y: FONDO - 172, w: 236, h: 172 },
  notizieMappa: { x: 322, y: FONDO - 94, w: 456, h: 94 },
  elenco: { x: 8, y: 30, w: 316, h: FONDO - 30 },
  schedaElenco: { x: 332, y: 30, w: 364, h: 334 },
  cartina: { x: 704, y: 30, w: 248, h: 334 },
  notizieElenco: { x: 332, y: 372, w: 620, h: FONDO - 372 },
  menu: centrata(LARGO, 46, 440),
  bilancio: centrata(LARGO, 120, 272),
  consiglieri: centrata(LARGO + 40, 80, 372),
  dialogo: centrata(496, 0, 0),          // y e h dipendono dal contenuto
  fine: centrata(600, 42, 450),
  rapporto: centrata(616, 88, 340),
  posta: centrata(600, 56, 420),          // queste tre si accorciano, se c'è poco da mostrare (adatta)
  agenda: centrata(600, 72, 384),
  guerre: centrata(LARGO, 40, 456),
  aiuto: centrata(616, 44, 446),
  partite: centrata(LARGO, 50, 432),
  archivio: centrata(LARGO + 80, 34, 470),
  guida: centrata(528, 128, 260),
} satisfies Record<string, Rett>;

/** Colonne per le etichette dei rapporti annuali (rapporto di fine anno e consuntivo). */
export const COLONNE_ETICHETTA_ANNALI = 16;
/** Colonne per il valore di una voce della schermata iniziale (fra ◄ e ►). */
export const COLONNE_VALORE_TITOLO = 14;

/** Colonne della scheda sotto la carta; nella scheda dell'elenco, etichette (con uno spazio) e valori. */
export const COLONNE_SCHEDA = colonne(F.schedaMappa);
export const COLONNE_ETICHETTA_ELENCO = 18;
export const COLONNE_VALORE_ELENCO = Math.floor((interno(F.schedaElenco).w - 8 - CELL_W * COLONNE_ETICHETTA_ELENCO) / CELL_W);
/** Colonne di una riga del menu delle azioni (due colonne affiancate, con la probabilità a destra). */
export const COLONNE_AZIONE = Math.floor((Math.floor(interno(F.menu).w / 2) - 12) / CELL_W) - 5;
/** Colonne per le etichette del bilancio (fino alla colonna dei valori in vigore). */
export const COLONNE_VOCE_BILANCIO = 21;
/** Colonne per il nome nell'elenco dei paesi (il PIL occupa le ultime 12 più uno spazio). */
export const COLONNE_NOME_ELENCO = Math.floor(interno(F.elenco).w / CELL_W) - 13;
/** Colonne dell'elenco delle partite: posto, data di gioco, inizio, difficoltà, popolarità, salvata il. */
export const COLONNE_PARTITE = [10, 13, 9, 13, 13, 17] as const;
