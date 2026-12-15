/**
 * Pila di schermate. Si disegnano tutte, dal fondo alla cima, ma comandi e tocchi vanno solo a
 * quella in cima: una finestra aperta non lascia passare tasti né clic verso quello che copre.
 *
 * Ogni schermata, mentre si disegna, registra le sue aree cliccabili (righe di menu, scelte,
 * bottoni); un tocco fuori da queste va al suo gestore `tap`, se ce l'ha.
 */
import { CELL_H, CELL_W, textLength } from "@melchior/ui";
import type { Cmd } from "./input.js";
import type { Rett } from "./layout.js";
import { fb, font, theme } from "./stato.js";

export interface Area extends Rett { on: () => void }

/** Registro delle aree cliccabili; registra solo per la schermata in cima. */
export class Aree {
  readonly list: Area[] = [];
  constructor(readonly attive: boolean) {}
  add(r: Rett, on: () => void): void {
    if (this.attive) this.list.push({ ...r, on });
  }
  /** L'area più in alto che contiene il punto (le ultime registrate stanno sopra). */
  at(x: number, y: number): Area | undefined {
    for (let k = this.list.length - 1; k >= 0; k--) {
      const a = this.list[k]!;
      if (x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h) return a;
    }
    return undefined;
  }
}

export interface Schermata {
  /** Disegna la schermata e registra le aree cliccabili. */
  draw(aree: Aree): void;
  cmd(c: Cmd): void;
  /** Riga d'aiuto nella barra in basso. */
  aiuto(): string;
  /** Testo a destra nella barra in basso (sempre visibile), con le sue aree; restituisce la larghezza. */
  aiutoDestra?(aree: Aree, y: number): number;
  tap?(x: number, y: number): void;
  drag?(x0: number, y0: number, x: number, y: number, fine: boolean): void;
  move?(x: number, y: number): void;
  wheel?(x: number, y: number, verso: number): void;
  /** Annuncio per i lettori di schermo quando la schermata si apre. */
  annuncio?(): string;
}

/** Collegamenti a main.ts: ridisegno e sincronizzazione con la simulazione. */
export const R = {
  ridisegna: (): void => {},
  annuncia: (_t: string): void => {},
};

export const pila: Schermata[] = [];
export const cima = (): Schermata | undefined => pila.at(-1);

export function apri(s: Schermata): void {
  pila.push(s);
  const a = s.annuncio?.();
  if (a) R.annuncia(a);
}
export function chiudi(s: Schermata): void {
  const k = pila.lastIndexOf(s);
  if (k >= 0) pila.splice(k, 1);
}
/** Ricomincia la pila da una schermata di base. */
export function base(s: Schermata): void {
  pila.length = 0;
  apri(s);
}

/**
 * Bottone a cornice con un testo (per il tocco e per il mouse); restituisce la larghezza.
 * `attivo` false lo disegna spento e senza area.
 */
export function bottone(aree: Aree, x: number, y: number, testo: string, on: () => void, attivo = true): number {
  const w = textLength(testo) * CELL_W + 12;
  fb.fillRect(x, y, w, CELL_H + 4, theme.windowFace);
  fb.bevel(x, y, w, CELL_H + 4, theme.windowLight, theme.windowDark);
  font.draw(fb, testo, x + 6, y + 2, attivo ? theme.titleText : theme.windowLight);
  if (attivo) aree.add({ x, y, w, h: CELL_H + 4 }, on);
  return w;
}

/** Fila di bottoni allineati a destra che finisce in `xMax`. */
export function bottoniADestra(aree: Aree, xMax: number, y: number, voci: [string, () => void][]): void {
  let x = xMax;
  for (const [t, on] of [...voci].reverse()) {
    x -= textLength(t) * CELL_W + 12;
    bottone(aree, x, y, t, on);
    x -= 6;
  }
}
