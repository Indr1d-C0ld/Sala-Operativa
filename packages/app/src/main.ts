/**
 * Sala Operativa nel browser: collega la pila di schermate (pila.ts) allo schermo 960×540, alla
 * tastiera, al mouse e al tocco (input.ts), alla barra dei comandi a tocco, all'audio e ai lettori
 * di schermo. Le regole del gioco stanno in @melchior/core; le schermate in partita.ts e
 * schermate.ts; il flusso della partita in gioco.ts.
 */
import type { Report } from "@melchior/core";
import { CELL_W, HEIGHT, RAMP, Screen, WIDTH, defaultPalette, drawPlate, drawText, textLength } from "@melchior/ui";
import { comando, dopoIlTocco, partita } from "./gioco.js";
import { BARRA, collegaIngresso, type Cmd } from "./input.js";
import { BARRA_ALTO, BARRA_BASSO, COLONNE_BARRA } from "./layout.js";
import { loadMap } from "./mappa.js";
import { SOUND_OF, SOUND_RANK, notizieVere, reportText } from "./notizie.js";
import { Titolo, infoBarra } from "./partita.js";
import { Aree, R, base, cima, pila } from "./pila.js";
import { registraRete } from "./rete.js";
import { carica as caricaRitratti } from "./ritratti.js";
import { S, audio, fb, font, prendiSuono, theme } from "./stato.js";

const canvas = document.getElementById("schermo") as HTMLCanvasElement;
const screen = new Screen(canvas, defaultPalette());
const annunci = document.getElementById("annunci");
const barra = document.getElementById("comandi");
const ruota = document.getElementById("ruota");
document.documentElement.lang = S.lingua;

/** Aree cliccabili dell'ultimo disegno (solo della schermata in cima). */
let aree = new Aree(true);

// ---- audio e annunci ----
let lastReport: Report | undefined;
let lastPending: unknown = null;
let ultimoAnnuncio = "";

// gli annunci di un disegno si leggono insieme: prima le notizie, poi la finestra che si è aperta
let inCoda: string[] = [];
R.annuncia = (t: string) => {
  if (t && !inCoda.includes(t)) inCoda.push(t);
};
function leggiAnnunci(notizie: string): void {
  // ogni pezzo finisce con un punto, senza raddoppiarlo
  const testo = [notizie, ...inCoda].filter(Boolean).map((p) => (/[.!?…:]$/.test(p) ? p : `${p}.`)).join(" ");
  inCoda = [];
  if (!annunci || !testo || testo === ultimoAnnuncio) return;
  ultimoAnnuncio = testo;
  annunci.textContent = testo;
}

/**
 * Suona il comando appena dato e l'effetto più importante fra le notizie arrivate dall'ultimo
 * disegno, sceglie la musica e annuncia le notizie nuove ai lettori di schermo. Un evento copre il
 * suono del comando, tranne un ordine appena dato: prima si sente l'ordine partire, poi l'esito.
 */
let notizieDaLeggere = "";
function updateAudio(): void {
  notizieDaLeggere = "";
  const pressed = prendiSuono();
  const sim = S.sim;
  if (!sim || pila[0] !== partita) {
    void audio.playMusic("tema");
    if (pressed) audio.play(pressed.name, pressed.volume, pressed.rate);
    return;
  }
  const reports = sim.reports;
  const from = lastReport ? reports.lastIndexOf(lastReport) + 1 : reports.length;
  const fresh = from > 0 || !lastReport ? reports.slice(from) : reports.slice(-5);
  lastReport = reports.at(-1);
  const candidates = fresh.map((r) => SOUND_OF[r.key]).filter((x): x is NonNullable<typeof x> => !!x);
  if (sim.pending && sim.pending !== lastPending) candidates.push("squillo");    // una decisione chiama al telefono
  lastPending = sim.pending;
  const best = SOUND_RANK.find((x) => candidates.includes(x));
  const afterOrder = pressed?.name === "ordine";
  if (pressed && (!best || afterOrder)) audio.play(pressed.name, pressed.volume, pressed.rate);
  if (best) {
    const newYear = best === "mese" && fresh.some((r) => r.key === "endOfYear");
    audio.play(best, best === "mese" ? 0.6 : 0.8, newYear ? 0.8 : 1, afterOrder ? 0.45 : 0);
  }
  notizieDaLeggere = notizieVere(fresh).slice(-3).map((r) => reportText(r).replace(/([^.!?…])$/, "$1.")).join(" ");
  const atWar = sim.player >= 0 && sim.world.wars.some((w) => w.sides.some((side) => side.countries.includes(sim.player)));
  void audio.playMusic(atWar || sim.world.worldPeace <= 2 || sim.gameOver ? "crisi" : "tema");
}

// ---- disegno ----
function render(): void {
  updateAudio();
  aree = new Aree(true);
  const t = S.testi;
  // fondo: acciaio scuro con il reticolo di una carta operativa
  fb.gradient(0, 0, WIDTH, HEIGHT, RAMP.steel + 3, RAMP.steel);
  for (let k = 40; k < WIDTH; k += 40) fb.vline(k, 0, HEIGHT, RAMP.steel + 2);
  for (let k = 30; k < HEIGHT; k += 40) fb.hline(0, k, WIDTH, RAMP.steel + 2);

  // barra in alto: titolo a sinistra, voto, popolarità e data a destra
  drawPlate(fb, 0, 0, WIDTH, BARRA_ALTO + 1);
  let x = WIDTH - 8;
  // con la barra piena (in inglese, o con l'avviso di salvataggio fallito) gli spazi si stringono
  // e poi la data si accorcia: il titolo a sinistra deve restare leggibile
  let segmenti = pila[0] === partita ? infoBarra() : [];
  const lunghezza = (spazio: number) => segmenti.reduce((n, [testo]) => n + textLength(testo) + spazio, textLength(t.titolo));
  const spazio = lunghezza(3) <= COLONNE_BARRA ? 3 : 2;
  if (lunghezza(2) > COLONNE_BARRA) segmenti = segmenti.map(([testo, colore, corto]) => [corto ?? testo, colore]);
  for (const [testo, colore] of segmenti.reverse()) {
    x -= CELL_W * textLength(testo);
    font.draw(fb, testo, x, 2, colore);
    x -= CELL_W * spazio;
  }
  const lungo = `${t.titolo} · ${t.sottotitolo}`;
  const titolo = textLength(lungo) * CELL_W <= x - 8 ? lungo : t.titolo;
  drawText(fb, font, { x: 8, y: 2, w: x - 8 }, titolo, theme.text, { mode: "ellipsis" });

  // schermate, dal fondo alla cima: solo la cima registra le aree cliccabili
  const top = cima();
  for (const s of pila) {
    // quello che sta sotto una finestra aperta va in ombra
    if (s === top && pila.length > 1) fb.shadow(0, BARRA_ALTO + 1, WIDTH, BARRA_BASSO.y - BARRA_ALTO - 1);
    s.draw(s === top ? aree : new Aree(false));
  }

  // barra in basso: avviso o aiuto della schermata in cima, e a destra i comandi del tempo
  const b = BARRA_BASSO;
  drawPlate(fb, b.x, b.y, b.w, b.h);
  const y = b.y + 4;
  let destra = WIDTH - 8;
  if (!S.notice && top?.aiutoDestra) destra -= top.aiutoDestra(aree, y) + CELL_W * 2;
  const testo = S.notice || top?.aiuto() || "";
  drawText(fb, font, { x: 8, y, w: destra - 8 }, testo, S.notice ? theme.textHighlight : theme.text, { mode: "ellipsis" });
  aree.add({ x: 0, y: b.y, w: Math.min(destra, 8 + CELL_W * textLength(testo)), h: b.h }, () => comando("aiuto"));
  screen.present(fb);
  if (S.notice) R.annuncia(S.notice);
  leggiAnnunci(notizieDaLeggere);
  aggiornaBarra();
}

let inAttesa = false;
R.ridisegna = () => {
  if (inAttesa) return;
  inAttesa = true;
  const fai = () => {
    if (!inAttesa) return;
    inAttesa = false;
    render();
  };
  requestAnimationFrame(fai);
  setTimeout(fai, 50);          // anche con la scheda in secondo piano
};

// ---- ingresso ----
/** I tasti che il gioco non usa nella schermata in cima restano al browser (F5 e Tab nel titolo). */
function gestito(c: Cmd): boolean {
  const inPartita = cima() === partita;
  if ((c === "salva" || c === "vista" || c === "colori" || c === "rilievo" || c === "zoom") && !inPartita) return false;
  return true;
}

collegaIngresso(canvas, {
  cmd: (c) => {
    if (!gestito(c)) return false;
    comando(c);
    return true;
  },
  tap: (x, y) => {
    S.notice = "";
    const a = aree.at(x, y);
    if (a) a.on();
    else cima()?.tap?.(x, y);
    dopoIlTocco();
  },
  drag: (x0, y0, x, y, fine) => {
    cima()?.drag?.(x0, y0, x, y, fine);
    R.ridisegna();
  },
  move: (x, y) => {
    canvas.style.cursor = aree.at(x, y) ? "pointer" : "";
    cima()?.move?.(x, y);
  },
  wheel: (x, y, verso) => {
    cima()?.wheel?.(x, y, verso);
    R.ridisegna();
  },
  gesto: (tocco) => {
    audio.unlock();
    if (tocco) modoTocco(true);
  },
});

// ---- barra dei comandi a tocco ----
const bottoni = new Map<string, HTMLButtonElement>();
if (barra) {
  for (const c of BARRA) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset["cmd"] = c;
    btn.addEventListener("click", () => {
      audio.unlock();
      if (c === "schermoIntero") void schermoIntero();
      else comando(c);
    });
    barra.append(btn);
    bottoni.set(c, btn);
  }
}
let linguaBarra = "";
function aggiornaBarra(): void {
  // il bottone dell'agenda c'è solo nelle partite con l'agenda presidenziale
  const agenda = bottoni.get("agenda");
  if (agenda) agenda.hidden = !S.sim?.agenda;
  if (linguaBarra === `${S.paese}.${S.lingua}`) return;
  linguaBarra = `${S.paese}.${S.lingua}`;
  const t = S.testi;
  for (const [c, btn] of bottoni) {
    const etichetta = (t.barra as Record<string, string>)[c] ?? c;
    btn.textContent = etichetta;
    btn.setAttribute("aria-label", (t.barraAria as Record<string, string>)[c] ?? etichetta);
  }
  barra?.setAttribute("aria-label", t.ariaBarra);
  canvas.setAttribute("aria-label", t.ariaSchermo);
  if (ruota) ruota.textContent = t.ruota;
  document.title = t.titoloPagina;
}

async function schermoIntero(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen();
      // sui telefoni che lo permettono si blocca anche l'orizzontale
      await (window.screen.orientation as unknown as { lock?: (o: string) => Promise<void> } | undefined)?.lock?.("landscape");
    }
  } catch {
    // schermo intero o blocco non disponibili
  }
  adatta();
}

function modoTocco(on: boolean): void {
  if (document.body.classList.contains("tocco") === on) return;
  document.body.classList.toggle("tocco", on);
  adatta();
}

/** Adatta il canvas allo spazio, tolta la barra a tocco (a lato in orizzontale, sotto in verticale). */
function adatta(): void {
  const vv = window.visualViewport;
  let w = vv?.width ?? window.innerWidth;
  let h = vv?.height ?? window.innerHeight;
  const orizzontale = w > h;
  document.body.classList.toggle("orizzontale", orizzontale);
  if (document.body.classList.contains("tocco") && barra) {
    if (orizzontale) w -= barra.offsetWidth;
    else h -= barra.offsetHeight + (ruota?.offsetHeight ?? 0);
  }
  screen.fit(w, h);
}

window.addEventListener("resize", adatta);
window.visualViewport?.addEventListener("resize", adatta);
document.addEventListener("fullscreenchange", adatta);
document.addEventListener("visibilitychange", () => audio.sospendi(document.hidden));
if (window.matchMedia("(pointer: coarse)").matches) document.body.classList.add("tocco");

base(new Titolo());
aggiornaBarra();
adatta();
render();
void loadMap().then(() => caricaRitratti()).then(() => R.ridisegna(), () => undefined).then(registraRete);
