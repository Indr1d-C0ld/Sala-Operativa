import { CELL_H, CELL_W, type BitmapFont } from "./font.js";
import type { Framebuffer } from "./framebuffer.js";

/** Area di testo in pixel; `h` (se c'è) limita le righe. */
export interface TextArea { x: number; y: number; w: number; h?: number }

export interface TextOptions {
  /** "wrap" va a capo fra le parole, "ellipsis" taglia con "…" su una riga sola. */
  mode?: "wrap" | "ellipsis";
  /** Righe al massimo (con "wrap"): l'ultima finisce con "…" se il testo non ci sta. */
  maxLines?: number;
  align?: "left" | "center" | "right";
  /** Distanza fra le righe, in pixel (predefinita: l'altezza della cella). */
  lineHeight?: number;
  background?: number;
}

/** Quanti caratteri entrano in `w` pixel. */
export const colsIn = (w: number): number => Math.max(0, Math.floor(w / CELL_W));

/** Lunghezza in caratteri come la vede il font (un carattere per code point). */
export const textLength = (s: string): number => [...s].length;

/** Taglia a `cols` caratteri, con "…" alla fine se serve. */
export function ellipsize(text: string, cols: number): string {
  const chars = [...text];
  if (chars.length <= cols) return text;
  if (cols <= 0) return "";
  return `${chars.slice(0, cols - 1).join("").trimEnd()}…`;
}

/**
 * Va a capo fra le parole entro `cols` caratteri. Una parola più lunga della riga si spezza.
 * Con `maxLines` l'ultima riga ammessa prende il resto del testo, tagliato con "…".
 */
export function wrapText(text: string, cols: number, maxLines = Infinity): string[] {
  if (cols <= 0) return [];
  const rows: string[] = [];
  let row = "";
  const push = (r: string) => rows.push(r);
  for (const para of text.split("\n")) {
    row = "";
    for (let word of para.split(" ")) {
      while (textLength(word) > cols) {
        // parola più lunga della riga: si spezza dove capita
        if (row) {
          push(row);
          row = "";
        }
        const chars = [...word];
        push(chars.slice(0, cols).join(""));
        word = chars.slice(cols).join("");
      }
      if (row && textLength(row) + 1 + textLength(word) > cols) {
        push(row);
        row = word;
      } else row = row ? `${row} ${word}` : word;
    }
    push(row);
  }
  if (rows.length > maxLines) {
    const kept = rows.slice(0, maxLines);
    const rest = rows.slice(maxLines - 1).join(" ");
    kept[maxLines - 1] = ellipsize(rest, cols);
    return kept;
  }
  return rows;
}

/** Le righe che `drawText` disegnerebbe, senza disegnarle. */
export function layoutText(area: TextArea, text: string, opts: TextOptions = {}): string[] {
  const cols = colsIn(area.w);
  const lh = opts.lineHeight ?? CELL_H;
  const byHeight = area.h !== undefined ? Math.max(1, Math.floor((area.h + lh - CELL_H) / lh)) : Infinity;
  if (opts.mode === "ellipsis") return [ellipsize(text.replace(/\n/g, " "), cols)];
  return wrapText(text, cols, Math.min(opts.maxLines ?? Infinity, byHeight));
}

/**
 * L'unico modo di scrivere un testo in un'area: va a capo (`wrap`, predefinito) o taglia con i
 * puntini (`ellipsis`), così niente esce dalle finestre. Restituisce le righe disegnate.
 */
export function drawText(fb: Framebuffer, font: BitmapFont, area: TextArea, text: string, color: number, opts: TextOptions = {}): number {
  const rows = layoutText(area, text, opts);
  const lh = opts.lineHeight ?? CELL_H;
  rows.forEach((row, k) => {
    const n = textLength(row);
    const x = opts.align === "center" ? area.x + Math.floor((area.w - n * CELL_W) / 2)
      : opts.align === "right" ? area.x + area.w - n * CELL_W : area.x;
    font.draw(fb, row, x, area.y + k * lh, color, opts.background ?? -1);
  });
  return rows.length;
}
