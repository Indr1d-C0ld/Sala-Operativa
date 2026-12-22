/**
 * Ingresso: traduce tastiera, mouse e tocco in comandi del gioco. Le schermate ricevono solo
 * comandi (`Cmd`) e tocchi in coordinate del framebuffer 960×540, mai eventi del browser.
 *
 * - I tasti con Ctrl, Cmd o Alt restano al browser (ricarica, zoom, strumenti), come quelli che il
 *   gioco non usa.
 * - La ripetizione automatica di un tasto tenuto premuto vale solo per frecce, pagine e Spazio:
 *   Invio tenuto premuto non conferma più nulla.
 * - Mouse e dito passano dai Pointer Events: un tocco senza trascinamento è un "tap", uno con
 *   trascinamento un "drag"; il mouse senza tasti premuti dà anche "move" (il paese sotto il
 *   puntatore).
 */
import { HEIGHT, WIDTH } from "@melchior/ui";

export type Cmd =
  | "su" | "giu" | "sinistra" | "destra" | "pagSu" | "pagGiu"
  | "ok" | "indietro" | "giorno" | "mese"
  | "azioni" | "bilancio" | "consiglieri" | "gabinetto" | "aiuto" | "notizie"
  | "guerre" | "agenda" | "filtro" | "tregua" | "elezioni"
  | "vista" | "colori" | "rilievo" | "zoom" | "salva" | "carica" | "partite" | "esporta" | "importa" | "elimina" | "musica" | "suoni" | "lingua" | "seme"
  | "consigliere1" | "consigliere2" | "consigliere3" | "consigliere4" | "consigliere5" | "consigliere6" | "consigliere7";

const PER_TASTO: Record<string, Cmd> = {
  ArrowUp: "su", ArrowDown: "giu", ArrowLeft: "sinistra", ArrowRight: "destra", PageUp: "pagSu", PageDown: "pagGiu",
  Enter: "ok", Escape: "indietro", Backspace: "indietro", " ": "giorno",
  a: "azioni", b: "bilancio", g: "gabinetto", h: "aiuto", "?": "aiuto", F1: "aiuto", n: "notizie",
  w: "guerre", o: "agenda", f: "filtro", t: "tregua", p: "elezioni",
  Tab: "vista", c: "colori", v: "rilievo", z: "zoom", F5: "salva", F9: "carica", s: "partite", e: "esporta", i: "importa", Delete: "elimina", m: "musica", u: "suoni", l: "lingua", r: "seme",
  "1": "consigliere1", "2": "consigliere2", "3": "consigliere3", "4": "consigliere4", "5": "consigliere5", "6": "consigliere6", "7": "consigliere7",
};
/** Comandi che si ripetono tenendo premuto il tasto. */
const RIPETIBILI = new Set<Cmd>(["su", "giu", "sinistra", "destra", "pagSu", "pagGiu", "giorno"]);

/** Il comando di un tasto, o null se il tasto resta al browser. */
export function cmdDiTasto(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "repeat">): Cmd | null | "ripetuto" {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const cmd = PER_TASTO[k];
  if (!cmd) return null;
  if (e.repeat && !RIPETIBILI.has(cmd)) return "ripetuto";
  return cmd;
}

export interface Gestori {
  /** Restituisce false se il comando non serve alla schermata in cima: il tasto resta al browser. */
  cmd(c: Cmd): boolean;
  tap(x: number, y: number): void;
  /** Trascinamento: punto di partenza e punto attuale; `fine` alla fine del gesto. */
  drag(x0: number, y0: number, x: number, y: number, fine: boolean): void;
  move(x: number, y: number): void;
  wheel(x: number, y: number, verso: number): void;
  /** Un tocco qualsiasi (tastiera o puntatore): sblocca l'audio. */
  gesto(tocco: boolean): void;
}

/** Collega tastiera e puntatore ai gestori. */
export function collegaIngresso(canvas: HTMLCanvasElement, g: Gestori): void {
  window.addEventListener("keydown", (e) => {
    const c = cmdDiTasto(e);
    if (c === null) return;
    if (c === "ripetuto") {
      e.preventDefault();
      return;
    }
    g.gesto(false);
    if (g.cmd(c)) e.preventDefault();
  });

  const punto = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) * WIDTH) / r.width, ((e.clientY - r.top) * HEIGHT) / r.height];
  };
  let giu: { id: number; x: number; y: number; mosso: boolean } | null = null;
  const SOGLIA = 6;          // pixel del framebuffer oltre i quali un tocco diventa trascinamento

  canvas.addEventListener("pointerdown", (e) => {
    g.gesto(e.pointerType !== "mouse");
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const [x, y] = punto(e);
    giu = { id: e.pointerId, x, y, mosso: false };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // puntatore già rilasciato: il gesto resta comunque valido
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const [x, y] = punto(e);
    if (giu && giu.id === e.pointerId) {
      if (!giu.mosso && Math.abs(x - giu.x) + Math.abs(y - giu.y) > SOGLIA) giu.mosso = true;
      if (giu.mosso) g.drag(giu.x, giu.y, x, y, false);
      return;
    }
    if (e.pointerType === "mouse") g.move(x, y);
  });
  const fine = (e: PointerEvent, annullato: boolean) => {
    if (!giu || giu.id !== e.pointerId) return;
    const [x, y] = punto(e);
    const d = giu;
    giu = null;
    if (d.mosso) g.drag(d.x, d.y, x, y, true);
    else if (!annullato) g.tap(d.x, d.y);
  };
  canvas.addEventListener("pointerup", (e) => fine(e, false));
  canvas.addEventListener("pointercancel", (e) => fine(e, true));
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && !giu) g.move(-1, -1);
  });
  canvas.addEventListener("wheel", (e) => {
    const [x, y] = punto(e);
    e.preventDefault();
    g.wheel(x, y, e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
}

/** Comandi della barra a tocco, nell'ordine in cui compaiono. */
export const BARRA: readonly (Cmd | "schermoIntero")[] = [
  "giorno", "mese", "azioni", "bilancio", "consiglieri", "guerre", "agenda", "ok", "indietro", "aiuto", "schermoIntero",
];
