/**
 * Posizioni delle finestre sullo schermo 640×480 e colonne di testo disponibili. Stanno qui, senza
 * dipendere dal browser, perché anche il test dei cataloghi le usa per misurare i testi.
 */
import { CELL_H, CELL_W, HEIGHT, WIDTH } from "@melchior/ui";

export interface Rett { x: number; y: number; w: number; h: number }

/** Area interna di una finestra disegnata con drawWindow (sotto la barra del titolo). */
export const interno = (r: Rett): Rett => ({ x: r.x + 4, y: r.y + CELL_H + 6, w: r.w - 8, h: r.h - CELL_H - 10 });
/** Colonne per il testo di una finestra, con `margine` pixel per lato. */
export const colonne = (r: Rett, margine = 4): number => Math.floor((interno(r).w - 2 * margine) / CELL_W);
/** Colonne per il titolo di una finestra. */
export const colonneTitolo = (r: Rett): number => Math.floor((r.w - 12) / CELL_W);

/** Barra in alto (titolo, voto, popolarità, data) e barra d'aiuto in basso. */
export const BARRA_ALTO = CELL_H + 4;
export const BARRA_BASSO: Rett = { x: 0, y: HEIGHT - CELL_H - 8, w: WIDTH, h: CELL_H + 8 };
export const COLONNE_BARRA = Math.floor((WIDTH - 16) / CELL_W);       // 78

/** Carta del mondo (640×321) e riquadri sotto la carta. */
export const MAP_Y = CELL_H + 6;
export const CARTA_H = 321;
const SOTTO = MAP_Y + CARTA_H + 4;
const ALTO_SOTTO = BARRA_BASSO.y - 4 - SOTTO;

export const F = {
  titolo: { x: 72, y: 28, w: 496, h: 424 },
  schedaMappa: { x: 8, y: SOTTO, w: 220, h: ALTO_SOTTO },
  notizieMappa: { x: 236, y: SOTTO, w: 396, h: ALTO_SOTTO },
  elenco: { x: 8, y: 28, w: 264, h: 300 },
  schedaElenco: { x: 280, y: 28, w: 352, h: 300 },
  notizieElenco: { x: 8, y: 334, w: 624, h: 118 },
  menu: { x: 8, y: 28, w: 624, h: 422 },
  bilancio: { x: 8, y: 28, w: 624, h: 330 },
  consiglieri: { x: 8, y: 28, w: 624, h: 380 },
  dialogo: { x: 92, y: 0, w: 456, h: 0 },          // y e h dipendono dal contenuto
  fine: { x: 40, y: 28, w: 560, h: 422 },
  rapporto: { x: 40, y: 36, w: 560, h: 408 },
  posta: { x: 40, y: 40, w: 560, h: 400 },
  agenda: { x: 40, y: 48, w: 560, h: 372 },
  guerre: { x: 8, y: 28, w: 624, h: 422 },
  aiuto: { x: 24, y: 28, w: 592, h: 424 },
  partite: { x: 8, y: 28, w: 624, h: 422 },
  archivio: { x: 8, y: 28, w: 624, h: 422 },
  guida: { x: 72, y: 90, w: 496, h: 250 },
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
