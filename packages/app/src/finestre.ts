/**
 * Le finestre delle "proposte di profondità" (audit di dicembre 2026, sezione 7): posta
 * diplomatica, rapporto di fine anno (e il disegno degli annali che usa anche il consuntivo di
 * fine partita), agenda presidenziale e sala della guerra. Come le altre, sono schermate della
 * pila: ricevono solo i loro comandi e registrano le loro aree toccabili.
 */
import { POPULARITY_CAUSES, supplyOf, type MailItem, type ObjectiveResult, type War, type YearReport } from "@melchior/core";
import { classicRules } from "@melchior/data";
import { CELL_H, CELL_W, RAMP, drawText, drawWindow, textLength } from "@melchior/ui";
import { avanzaFinoAllaSvolta, effettoProposta } from "./gioco.js";
import { plurale } from "./i18n.js";
import type { Cmd } from "./input.js";
import { COLONNE_ETICHETTA_ANNALI, F, adatta, type Rett } from "./layout.js";
import { R, bottone, bottoniADestra, chiudi, type Aree, type Schermata } from "./pila.js";
import { S, fb, font, money, nomeBreve, np, num, pct, sortCountries, theme, ui } from "./stato.js";
import { fill } from "./testo.js";

/** Colori delle variazioni: in meglio, in peggio. */
const BUONO = RAMP.green + 14;
const CATTIVO = RAMP.red + 13;

/** Freccia e colore di una variazione; `meglioSeSale` dice se crescere è un bene. */
function variazione(d: number, testo: string, meglioSeSale = true, soglia = 0.05): [string, number] {
  if (Math.abs(d) < soglia) return [testo, theme.text];
  const sale = d > 0;
  return [`${sale ? "▲" : "▼"}${testo}`, sale === meglioSeSale ? BUONO : CATTIVO];
}

/** Disegna una riga di pezzi colorati; restituisce la x dopo l'ultimo. Si ferma al bordo `xMax`. */
function pezzi(x: number, y: number, xMax: number, parti: [string, number][]): number {
  for (const [testo, colore] of parti) {
    const room = Math.floor((xMax - x) / CELL_W);
    if (room <= 0) break;
    drawText(fb, font, { x, y, w: xMax - x }, testo, colore, { mode: "ellipsis" });
    x += CELL_W * Math.min(room, textLength(testo));
  }
  return x;
}

/** Nomi corti di al più tre paesi, con "e altri n" per il resto; "nessuno" se l'elenco è vuoto. */
function nomi(xs: number[], totale = xs.length): string {
  const a = S.testi.annali;
  if (!totale) return a.nessuno;
  const visti = xs.slice(0, 3).map(nomeBreve).filter(Boolean);
  const altri = totale - visti.length;
  return altri > 0 ? `${visti.join(", ")} ${fill(plurale(a.altri, altri), { n: num(altri) })}` : visti.join(", ");
}

/**
 * Il rapporto di un anno (o il consuntivo di più anni): popolarità e cause, PIL, pace mondiale,
 * guerre, regimi caduti, atomiche, crisi, amici e nemici. Restituisce la y dopo l'ultima riga;
 * le righe che non stanno sopra `yMax` si saltano (le meno importanti sono in fondo).
 */
export function disegnaAnnali(rep: YearReport, area: Rett, y: number, yMax: number): number {
  const a = S.testi.annali;
  const x = area.x + 6;
  const vx = x + CELL_W * COLONNE_ETICHETTA_ANNALI;
  const xMax = area.x + area.w - 6;
  const riga = (etichetta: string, parti: [string, number][]) => {
    if (y + CELL_H > yMax) return;
    drawText(fb, font, { x, y, w: vx - x - CELL_W }, etichetta, theme.textDim, { mode: "ellipsis" });
    pezzi(vx, y, xMax, parti);
    y += CELL_H;
  };
  const freccia = (a0: number, b0: number, fmt: (v: number) => string, meglioSeSale = true, soglia = 0.05): [string, number][] => {
    const [d, c] = variazione(b0 - a0, fmt(Math.abs(b0 - a0)), meglioSeSale, soglia);
    return [[`${fmt(a0)} → ${fmt(b0)}  `, theme.text], [d, c]];
  };
  const percento = (a0: number, b0: number): [string, number][] => {
    const d = a0 > 0 ? (b0 / a0 - 1) * 100 : 0;
    const [t, c] = variazione(d, `${S.f.dec.format(Math.abs(d))}%`);
    return [[`${money(a0)} → ${money(b0)}  `, theme.text], [t, c]];
  };
  const [p0, p1] = rep.popularity;
  riga(a.popolarita, freccia(p0, p1, (v) => `${num(v)}%`, true, 0.5));
  // le cause della popolarità, sotto, su tutta la larghezza
  if (y + CELL_H <= yMax) {
    pezzi(x + 2 * CELL_W, y, xMax, POPULARITY_CAUSES.flatMap((k, i): [string, number][] => {
      const v = rep.causes[k];
      const [t, c] = variazione(v, num(Math.abs(v)), true, 0.5);
      return [[`${i ? " · " : ""}${a.causeNomi[k]} `, theme.textDim], [Math.abs(v) < 0.5 ? "0" : t, c]];
    }));
    y += CELL_H;
  }
  riga(a.pilNostro, percento(rep.gdp[0], rep.gdp[1]));
  riga(a.pilMondo, percento(rep.worldGdp[0], rep.worldGdp[1]));
  riga(a.pace, freccia(rep.worldPeace[0], rep.worldPeace[1], (v) => S.f.dec1.format(v)));
  riga(a.guerre, [[fill(a.guerreValori, { a: num(rep.warsStarted), b: num(rep.warsEnded), c: num(rep.warsActive) }), theme.text]]);
  riga(a.perNoi, [[fill(a.perNoiValori, { a: num(rep.warsWon), b: num(rep.warsLost) }),
    rep.warsLost ? CATTIVO : rep.warsWon ? BUONO : theme.text]]);
  const regimi = [...new Set(rep.regimes)];
  riga(a.regimi, [[`${num(rep.regimes.length)}${regimi.length ? `: ${nomi(regimi)}` : ""}`, theme.text]]);
  riga(a.atomiche, [[num(rep.nuclear), rep.nuclear ? CATTIVO : theme.text]]);
  riga(a.crisi, [[num(rep.crises), theme.text]]);
  riga(a.amici, freccia(rep.friends[0], rep.friends[1], num, true, 0.5));
  riga(a.nemici, freccia(rep.enemies[0], rep.enemies[1], num, false, 0.5));
  riga(a.nuoviAmici, [[nomi(rep.newFriends), rep.newFriends.length ? BUONO : theme.text]]);
  riga(a.nuoviNemici, [[nomi(rep.newEnemies), rep.newEnemies.length ? CATTIVO : theme.text]]);
  riga(a.amiciPerduti, [[nomi(rep.lostFriends), rep.lostFriends.length ? CATTIVO : theme.text]]);
  return y;
}

// ---------------------------------------------------------------------------------------------
// Rapporto di fine anno: si apre il 1° gennaio, si chiude con Invio, Esc o un tocco
// ---------------------------------------------------------------------------------------------
export class Rapporto implements Schermata {
  constructor(readonly rep: YearReport) {}
  private titolo(): string {
    return fill(S.testi.rapportoAnno, { anno: String(this.rep.year) });
  }
  annuncio(): string {
    const [a, b] = this.rep.popularity;
    return `${this.titolo()}. ${S.testi.annali.popolarita} ${num(a)}% → ${num(b)}%`;
  }
  aiuto(): string {
    return S.testi.aiutoRapporto;
  }
  cmd(c: Cmd): void {
    if (c === "ok" || c === "indietro") chiudi(this);
  }
  tap(): void {
    chiudi(this);
    ui("chiudi");
  }
  draw(aree: Aree): void {
    const r = F.rapporto;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, this.titolo());
    const yb = area.y + area.h - CELL_H - 8;
    disegnaAnnali(this.rep, area, area.y + 6, yb - 4);
    aree.add(r, () => this.tap());
    bottoniADestra(aree, area.x + area.w - 4, yb, [[S.testi.bottoni.chiudi, () => this.tap()]]);
  }
}

// ---------------------------------------------------------------------------------------------
// Posta diplomatica: le proposte minori del mese, ognuna da accettare o respingere
// ---------------------------------------------------------------------------------------------
const ALTO_PROPOSTA = 2 * CELL_H + 4;

export class Posta implements Schermata {
  k = 0;
  private inizio = 0;
  private visibili = 1;
  readonly accetta: boolean[];
  private aperto = performance.now();

  constructor(readonly items: MailItem[]) {
    // le proposte minori sono gesti di distensione: si parte accettandole tutte
    this.accetta = items.map(() => true);
    setTimeout(() => R.ridisegna(), 630);
  }

  /** Come nei dialoghi: appena aperta, un Invio o un doppio tocco non confermano. */
  private pronto(): boolean {
    return performance.now() - this.aperto >= 600;
  }

  private titolo(): string {
    const n = this.items.length;
    return fill(plurale(S.testi.titoloPosta, n), { n: num(n) });
  }

  private azione(code: number): string {
    return (S.testi.azioni[code] ?? "").replace(/ \(.*\)$/, "");
  }

  annuncio(): string {
    const t = S.testi;
    const voci = this.items.map((m) => `${nomeBreve(m.actor)}: ${this.azione(m.code)}`);
    return [this.titolo(), t.testoPosta, ...voci, t.aiutoPosta].join(". ");
  }

  aiuto(): string {
    return S.testi.aiutoPosta;
  }

  private scegli(k: number): void {
    this.k = Math.max(0, Math.min(this.items.length - 1, k));
  }

  private commuta(k = this.k): void {
    this.accetta[k] = !this.accetta[k];
    ui("regola", this.accetta[k] ? 1.12 : 0.89);
  }

  private tutte(si: boolean): void {
    this.accetta.fill(si);
    ui("clic");
  }

  private conferma(): void {
    const sim = S.sim;
    if (!sim || !this.pronto()) return;
    chiudi(this);
    sim.decideMailbag(this.accetta);
    sortCountries();
    ui("ordine");
  }

  cmd(c: Cmd): void {
    if (c === "giu") this.scegli(this.k + 1);
    else if (c === "su") this.scegli(this.k - 1);
    else if (c === "pagGiu") this.scegli(this.k + this.visibili);
    else if (c === "pagSu") this.scegli(this.k - this.visibili);
    else if (c === "sinistra" || c === "destra" || c === "giorno") this.commuta();
    else if (c === "ok") this.conferma();
  }

  wheel(_x: number, _y: number, verso: number): void {
    this.scegli(this.k - verso);
  }

  draw(aree: Aree): void {
    const t = S.testi;
    const r = adatta(F.posta, Math.max(3, this.items.length) * ALTO_PROPOSTA + 3 * CELL_H + 18);
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, this.titolo());
    const yb = area.y + area.h - CELL_H - 8;
    drawText(fb, font, { x: area.x + 6, y: area.y + 4, w: area.w - 12 }, t.testoPosta, theme.textDim, { mode: "ellipsis" });
    const y0 = area.y + 4 + CELL_H + 6;
    this.visibili = Math.max(1, Math.floor((yb - 4 - y0) / ALTO_PROPOSTA));
    if (this.k < this.inizio) this.inizio = this.k;
    if (this.k >= this.inizio + this.visibili) this.inizio = this.k - this.visibili + 1;
    this.inizio = Math.max(0, Math.min(this.inizio, this.items.length - this.visibili));
    const [si = "", no = ""] = t.scelteProposta;
    const tw = CELL_W * (Math.max(textLength(si), textLength(no)) + 4);      // ◄ Accetta ►
    const xt = area.x + area.w - 6 - tw;
    const pronto = this.pronto();
    let y = y0;
    for (let k = this.inizio; k < Math.min(this.items.length, this.inizio + this.visibili); k++) {
      const m = this.items[k]!;
      const sel = k === this.k;
      if (sel) fb.fillRect(area.x + 2, y - 1, area.w - 4, ALTO_PROPOSTA - 2, theme.selection);
      const quando = S.f.giornoMese.format(new Date(m.day * 86_400_000));
      const x = area.x + 6;
      font.draw(fb, quando, x, y, theme.textDim);
      const tx = x + CELL_W * (textLength(quando) + 1);
      drawText(fb, font, { x: tx, y, w: xt - tx - CELL_W }, `${nomeBreve(m.actor)} · ${this.azione(m.code)}`,
        sel ? theme.textHighlight : theme.text, { mode: "ellipsis" });
      drawText(fb, font, { x: tx, y: y + CELL_H, w: xt - tx - CELL_W }, effettoProposta(m.code), theme.textDim, { mode: "ellipsis" });
      const ok = this.accetta[k]!;
      drawText(fb, font, { x: xt, y, w: tw }, `◄ ${ok ? si : no} ►`, ok ? BUONO : CATTIVO, { align: "center", mode: "ellipsis" });
      aree.add({ x: area.x, y: y - 2, w: xt - area.x - 4, h: ALTO_PROPOSTA }, () => {
        this.k = k;
        ui("cursore");
      });
      aree.add({ x: xt - 4, y: y - 2, w: tw + 8, h: ALTO_PROPOSTA }, () => {
        this.k = k;
        this.commuta(k);
      });
      y += ALTO_PROPOSTA;
    }
    const n = this.items.length;
    const voci: [string, () => void][] = [];
    if (n > this.visibili) {
      font.draw(fb, `${this.inizio + 1}–${Math.min(n, this.inizio + this.visibili)} / ${n}`, area.x + 6, yb + 2, theme.textDim);
      voci.push(["▲", () => this.scegli(this.k - this.visibili)], ["▼", () => this.scegli(this.k + this.visibili)]);
    }
    voci.push([t.bottoni.tutteSi, () => this.tutte(true)], [t.bottoni.tutteNo, () => this.tutte(false)]);
    bottoniADestra(aree, area.x + area.w - 4 - (CELL_W * textLength(t.bottoni.conferma) + 18), yb, voci);
    const bw = CELL_W * textLength(t.bottoni.conferma) + 12;
    bottone(aree, area.x + area.w - 4 - bw, yb, t.bottoni.conferma, () => this.conferma(), pronto);
  }
}

// ---------------------------------------------------------------------------------------------
// Agenda presidenziale (O): obiettivi del mandato, punteggio, mandati chiusi
// ---------------------------------------------------------------------------------------------
/** Valore raggiunto e soglia di un obiettivo, nelle sue unità. */
function valoreObiettivo(r: ObjectiveResult): [string, string] {
  const segno = (v: number) => `${v > 0 ? "+" : ""}${num(v)}`;
  switch (r.id) {
    case "growth": return [pct(r.value), pct(r.target)];
    case "debt": return [pct(r.value), `max ${pct(r.target)}`];
    case "popularity": return [`${num(r.value)}%`, `${num(r.target)}%`];
    case "peace": return [S.f.dec1.format(r.value), S.f.dec1.format(r.target)];
    case "allies": return [segno(r.value), segno(r.target)];
    // il debito e l'influenza del rivale devono restare sotto la soglia
    case "rival": return [`${S.f.dec.format(r.value)}%`, `< ${S.f.dec.format(r.target)}%`];
  }
}

export class AgendaPresidenziale implements Schermata {
  aiuto(): string {
    return S.testi.aiutoAgenda;
  }
  annuncio(): string {
    const a = S.sim?.agenda;
    return a ? `${fill(S.testi.agendaTitolo, { n: num(a.term) })}. ${fill(S.testi.agendaPunteggio, { v: num(a.score) })}` : "";
  }
  cmd(c: Cmd): void {
    if (c === "indietro" || c === "ok" || c === "agenda") chiudi(this);
  }
  draw(aree: Aree): void {
    const sim = S.sim;
    const ag = sim?.agenda;
    if (!sim || !ag) return;
    const t = S.testi;
    const r = adatta(F.agenda, 3 * (CELL_H + 2) + (7 + Math.max(1, ag.history.length)) * CELL_H + 32);
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, fill(t.agendaTitolo, { n: num(ag.term) }));
    const yb = area.y + area.h - CELL_H - 8;
    const x = area.x + 6;
    const w = area.w - 12;
    const data = (d: number) => S.f.data.format(new Date(d * 86_400_000));
    let y = area.y + 4;
    const riga = (testo: string, colore: number = theme.text) => {
      if (y + CELL_H > yb - 4) return;
      drawText(fb, font, { x, y, w }, testo, colore, { mode: "ellipsis" });
      y += CELL_H;
    };
    riga(fill(t.agendaPunteggio, { v: num(ag.score) }), theme.textHighlight);
    riga(fill(t.agendaFine, { data: data(ag.end) }));
    const giorni = sim.daysToElection;
    if (giorni !== null) riga(fill(t.agendaVerifica, { data: data(sim.day + giorni) }), theme.textDim);
    y += 8;
    riga(t.agendaObiettivi, theme.textDim);
    const vw = CELL_W * 28;
    for (const o of sim.agendaProgress() ?? []) {
      if (y + CELL_H > yb - 4) break;
      const colore = o.achieved ? BUONO : CATTIVO;
      font.draw(fb, o.achieved ? "✓" : "✗", x, y, colore);
      const nome = fill((t.obiettivi as Record<string, string>)[o.id] ?? o.id, { rivale: nomeBreve(ag.baseline.rival) });
      drawText(fb, font, { x: x + 2 * CELL_W, y, w: w - 2 * CELL_W - vw - CELL_W }, nome, theme.text, { mode: "ellipsis" });
      const [v, s] = valoreObiettivo(o);
      drawText(fb, font, { x: x + w - vw, y, w: vw }, fill(t.agendaValore, { v, s }), colore, { align: "right", mode: "ellipsis" });
      y += CELL_H + 2;
    }
    y += 8;
    riga(t.agendaStorico, theme.textDim);
    if (!ag.history.length) riga(t.agendaNessunMandato);
    for (const h of ag.history) {
      riga(fill(t.annali.agendaMandato, {
        n: num(h.term), k: num(h.results.filter((x) => x.achieved).length), m: num(h.results.length), p: num(h.points),
      }));
    }
    bottoniADestra(aree, area.x + area.w - 4, yb, [[t.bottoni.chiudi, () => chiudi(this)]]);
  }
}

// ---------------------------------------------------------------------------------------------
// Sala della guerra leggera (W): le guerre in corso e "avanza fino alla svolta"
// ---------------------------------------------------------------------------------------------
const ALTO_GUERRA = 4 * CELL_H + 6;
/** Larghezza della barra del fronte e del suo andamento, in pixel. */
const W_FRONTE = 96;
const W_ANDAMENTO = 72;

export class SalaGuerra implements Schermata {
  /** La guerra scelta, per id: resta la stessa anche se l'elenco cambia. */
  private id: number | null = null;
  private inizio = 0;
  private visibili = 1;

  private guerre(): War[] {
    return S.sim?.world.wars ?? [];
  }

  private indice(): number {
    const ws = this.guerre();
    const k = ws.findIndex((w) => w.id === this.id);
    return k >= 0 ? k : 0;
  }

  private scegli(k: number): void {
    const ws = this.guerre();
    if (!ws.length) return;
    this.id = ws[Math.max(0, Math.min(ws.length - 1, k))]!.id;
  }

  aiuto(): string {
    return S.testi.aiutoGuerre;
  }

  annuncio(): string {
    const n = this.guerre().length;
    return n ? fill(plurale(S.testi.guerreTitolo, n), { n: num(n) }) : S.testi.nessunaGuerra;
  }

  private avanza(): void {
    const w = this.guerre()[this.indice()];
    if (!w) {
      ui("rifiuto");
      return;
    }
    avanzaFinoAllaSvolta(w.id);
  }

  cmd(c: Cmd): void {
    if (c === "indietro" || c === "guerre") chiudi(this);
    else if (c === "giu") this.scegli(this.indice() + 1);
    else if (c === "su") this.scegli(this.indice() - 1);
    else if (c === "pagGiu") this.scegli(this.indice() + this.visibili);
    else if (c === "pagSu") this.scegli(this.indice() - this.visibili);
    else if (c === "ok") this.avanza();
    else if (c === "tregua") this.tregua();
    else if (c === "seme") this.rinforzi();          // il tasto R: qui sono i rinforzi
  }

  /** ◇ Un ordine sulla guerra scelta che ora non si può dare: il motivo va nella barra in basso. */
  private rifiutato(id: number, ordine: "truce" | "reinforce"): boolean {
    const no = S.sim!.warOrderRefusal(id, ordine);
    if (!no) return false;
    S.notice = S.testi.rifiutiGuerra[no];
    ui("rifiuto");
    return true;
  }

  private tregua(): void {
    const w = this.guerre()[this.indice()];
    if (!w || this.rifiutato(w.id, "truce")) return;
    const si = S.sim!.offerTruce(w.id);
    S.notice = si ? S.testi.treguaFirmata : S.testi.rifiutiGuerra.tooSoon;
    ui(si ? "ordine" : "rifiuto");
  }

  private rinforzi(): void {
    const w = this.guerre()[this.indice()];
    if (!w || this.rifiutato(w.id, "reinforce")) return;
    const n = S.sim!.sendReinforcements(w.id);
    S.notice = fill(S.testi.rinforziNostri, { n: num(n), ...np("paese", w.theater) });
    ui("ordine");
  }

  /** ◇ Barra del fronte (0–100, con la tacca dell'obiettivo), dati e andamento degli ultimi mesi. */
  private disegnaFronte(w: War, x: number, xMax: number, y: number): void {
    if (w.front === undefined) return;
    const t = S.testi;
    const scopo = w.aim ?? "conquest";
    const meta = classicRules.front.aims[scopo];
    font.draw(fb, t.fronte, x, y, theme.textDim);
    const bx = x + CELL_W * 8;
    fb.fillRect(bx, y + 4, W_FRONTE, 8, RAMP.blue + 6);
    fb.fillRect(bx, y + 4, Math.round((W_FRONTE * w.front) / 100), 8, RAMP.red + 11);
    fb.fillRect(Math.min(bx + W_FRONTE - 1, bx + Math.round((W_FRONTE * meta) / 100)), y + 2, 1, 12, RAMP.amber + 14);
    const dati = fill(t.fronteDati, {
      v: num(Math.round(w.front)), scopo: t.obiettiviGuerra[scopo], r: num(Math.round(100 * (w.supply ?? supplyOf(S.sim!.world, classicRules, w)))),
    });
    const ax = xMax - W_ANDAMENTO;
    drawText(fb, font, { x: bx + W_FRONTE + CELL_W, y, w: ax - bx - W_FRONTE - 2 * CELL_W }, dati, theme.text, { mode: "ellipsis" });
    const storia = [...(w.track ?? []), w.front].slice(-W_ANDAMENTO / 3);
    fb.fillRect(ax, y + 2, W_ANDAMENTO, 12, RAMP.steel + 3);
    storia.forEach((v, k) => {
      const h = Math.max(1, Math.round((12 * v) / 100));
      fb.fillRect(ax + k * 3, y + 14 - h, 2, h, RAMP.red + 11);
    });
  }

  wheel(_x: number, _y: number, verso: number): void {
    this.scegli(this.indice() - verso);
  }

  draw(aree: Aree): void {
    const sim = S.sim;
    if (!sim) return;
    const t = S.testi;
    const ws = this.guerre();
    const r = adatta(F.guerre, Math.max(2, ws.length) * ALTO_GUERRA + 4 * CELL_H + 24);
    const titolo = fill(plurale(t.guerreTitolo, ws.length), { n: num(ws.length) });
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, titolo);
    const yb = area.y + area.h - CELL_H - 8;
    const x = area.x + 6;
    // colonne dei numeri, allineate a destra: truppe, forza, caduti, civili
    const destra = area.x + area.w - 6;
    const bordi = [destra - CELL_W * 34, destra - CELL_W * 24, destra - CELL_W * 12, destra];
    const xNomi = x + 2 * CELL_W;
    const wNomi = bordi[0]! - CELL_W * 12 - xNomi;
    const aDestra = (testo: string, bordo: number, y: number, colore: number) =>
      font.draw(fb, testo, bordo - CELL_W * textLength(testo), y, colore);
    let y = area.y + 4;
    t.colonneGuerra.forEach((c, k) => aDestra(c, bordi[k]!, y, theme.textDim));
    y += CELL_H + 4;
    const spiega = yb - 4 - 2 * CELL_H;
    if (!ws.length) drawText(fb, font, { x, y, w: area.w - 12 }, t.nessunaGuerra, theme.text, { mode: "ellipsis" });
    const k0 = this.indice();
    if (this.id === null && ws.length) this.id = ws[0]!.id;
    this.visibili = Math.max(1, Math.floor((spiega - 4 - y) / ALTO_GUERRA));
    if (k0 < this.inizio) this.inizio = k0;
    if (k0 >= this.inizio + this.visibili) this.inizio = k0 - this.visibili + 1;
    this.inizio = Math.max(0, Math.min(this.inizio, ws.length - this.visibili));
    for (let k = this.inizio; k < Math.min(ws.length, this.inizio + this.visibili); k++) {
      const w = ws[k]!;
      const sel = k === k0;
      if (sel) fb.fillRect(area.x + 2, y - 1, area.w - 4, ALTO_GUERRA - 4, theme.selection);
      const giorni = Math.max(0, sim.day - w.start);
      drawText(fb, font, { x, y, w: area.w - 12 }, fill(plurale(t.guerraTeatro, giorni), { ...np("teatro", w.theater), n: num(giorni) }),
        sel ? theme.textHighlight : theme.text, { mode: "ellipsis" });
      w.sides.forEach((side, j) => {
        const yy = y + (j + 1) * CELL_H;
        drawText(fb, font, { x: xNomi, y: yy, w: wNomi }, side.countries.map(nomeBreve).join(", "), theme.text, { mode: "ellipsis" });
        const forza = side.strength;
        aDestra(num(Math.round(side.troops)), bordi[0]!, yy, theme.text);
        aDestra(`${num(forza)}%`, bordi[1]!, yy, forza < 25 ? CATTIVO : forza < 50 ? RAMP.amber + 13 : theme.text);
        aDestra(num(Math.round(side.totalDead)), bordi[2]!, yy, theme.text);
        aDestra(num(Math.round(side.totalCivilians)), bordi[3]!, yy, theme.text);
      });
      this.disegnaFronte(w, xNomi, destra, y + 3 * CELL_H);
      aree.add({ x: area.x, y: y - 2, w: area.w, h: ALTO_GUERRA - 2 }, () => {
        this.id = w.id;
        ui("cursore");
      });
      y += ALTO_GUERRA;
    }
    // ◇ in una nostra guerra gli ordini, altrimenti che cos'è una svolta
    const nostra = ws[k0] && sim.truceChance(ws[k0].id) !== null ? ws[k0] : undefined;
    const F3 = classicRules.front;
    drawText(fb, font, { x, y: spiega, w: area.w - 12 }, nostra
      ? fill(t.ordiniGuerra, { a: num(F3.offerCost), b: num(F3.reinforceCost) }) : t.spiegaSvolta, theme.textDim, { maxLines: 2 });
    const voci: [string, () => void][] = [];
    if (ws.length > this.visibili) {
      voci.push(["▲", () => this.scegli(k0 - this.visibili)], ["▼", () => this.scegli(k0 + this.visibili)]);
    }
    voci.push([t.bottoni.chiudi, () => chiudi(this)]);
    bottoniADestra(aree, area.x + area.w - 4, yb, voci);
    let xb = area.x + 4;
    xb += bottone(aree, xb, yb, t.bottoni.avanzaSvolta, () => this.avanza(), ws.length > 0 && !sim.pending && !sim.gameOver) + 6;
    if (nostra) {
      xb += bottone(aree, xb, yb, fill(t.treguaBottone, { p: num(sim.truceChance(nostra.id) ?? 0) }), () => this.tregua(), !sim.warOrderRefusal(nostra.id, "truce")) + 6;
      bottone(aree, xb, yb, t.rinforziBottone, () => this.rinforzi(), !sim.warOrderRefusal(nostra.id, "reinforce"));
    }
  }
}
