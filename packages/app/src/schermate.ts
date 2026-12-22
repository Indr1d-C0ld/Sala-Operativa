/**
 * Le finestre che si aprono sopra la partita: dialoghi di scelta e di conferma, menu delle azioni,
 * bilancio, consiglieri, aiuto, archivio delle notizie, guida e fine della partita. Ognuna riceve
 * solo i comandi e i tocchi destinati a lei (vedi pila.ts).
 */
import {
  ACTIONS, ADVISORS, WAR_AIMS, advisorReport, cabinetBriefing, deterrent, embargoCost, newsLevel, occupationOf, type AdvisorId, type Report,
} from "@melchior/core";
import { classicRules } from "@melchior/data";
import { CELL_H, CELL_W, HEIGHT, RAMP, drawText, drawWindow, layoutText, textLength } from "@melchior/ui";
import { disegnaAnnali } from "./finestre.js";
import { chiediElezioni, comando, tornaAlTitolo } from "./gioco.js";
import type { Cmd } from "./input.js";
import { F, adatta } from "./layout.js";
import { advisorText, dataNotizia, notizieVere, reportText } from "./notizie.js";
import { Aree, R, apri, bottoniADestra, chiudi, type Schermata } from "./pila.js";
import { FACE, PORTRAIT, drawFace, drawPortrait, haRitratto } from "./ritratti.js";
import { S, chance, fb, font, money, np, npBreve, num, pct, sortCountries, theme, ui } from "./stato.js";
import { fill } from "./testo.js";

const SPY_FUNDING = 50;           // M$ per lo spionaggio e gli aiuti d'emergenza
const MENU_SPLIT = ACTIONS.findIndex((a) => a.group === "covert");  // prima colonna: diplomazia e commercio

// ---------------------------------------------------------------------------------------------
// Dialogo: un testo e alcune scelte. Appena aperto c'è un tempo morto, perché un Invio tenuto o
// un doppio tocco non confermino una scelta che non si è ancora letta.
// ---------------------------------------------------------------------------------------------
export interface Riga { t: string; evidenza?: boolean; tenue?: boolean; colore?: number }
export interface OpzioniDialogo {
  titolo: () => string;
  righe: () => Riga[];
  scelte: () => string[];
  /** Scelta evidenziata all'apertura. */
  scelta?: number;
  /** Chiamata dopo la chiusura della finestra, con l'indice della scelta. */
  conferma: (k: number) => void;
  /** Esc chiude senza scegliere; se manca, Esc non fa nulla (il tempo è fermo, si deve scegliere). */
  annulla?: () => void;
  ritardo?: number;
  aiuto?: () => string;
}

export class Dialogo implements Schermata {
  scelta: number;
  private aperto = performance.now();
  private ritardo: number;

  constructor(private o: OpzioniDialogo) {
    this.scelta = o.scelta ?? 0;
    this.ritardo = o.ritardo ?? 600;
    setTimeout(() => R.ridisegna(), this.ritardo + 30);
  }

  private pronto(): boolean {
    return performance.now() - this.aperto >= this.ritardo;
  }

  annuncio(): string {
    return [this.o.titolo(), ...this.o.righe().map((r) => r.t), ...this.o.scelte()].map((p) => (/[.!?…:]$/.test(p) ? p : `${p}.`)).join(" ");
  }

  aiuto(): string {
    return this.o.aiuto?.() ?? S.testi.aiutoDialogo;
  }

  private ok(): void {
    if (!this.pronto()) return;
    chiudi(this);
    this.o.conferma(this.scelta);
  }

  cmd(c: Cmd): void {
    const n = this.o.scelte().length;
    if (c === "giu" || c === "destra") this.scelta = Math.min(n - 1, this.scelta + 1);
    else if (c === "su" || c === "sinistra") this.scelta = Math.max(0, this.scelta - 1);
    else if (c === "ok") this.ok();
    else if (c === "indietro" && this.o.annulla) {
      chiudi(this);
      this.o.annulla();
    }
  }

  draw(aree: Aree): void {
    const r0 = F.dialogo;
    const w = r0.w - 8 - 16;
    const testi = this.o.righe().map((r) => ({ r, rows: layoutText({ x: 0, y: 0, w }, r.t, { maxLines: 4 }) }));
    const scelte = this.o.scelte();
    const altoTesto = testi.reduce((h, x) => h + x.rows.length * CELL_H, 0);
    const h = CELL_H + 10 + 4 + altoTesto + 8 + scelte.length * (CELL_H + 4) + 4;
    const y0 = Math.max(26, Math.floor((HEIGHT - h) / 2) - 8);
    const area = drawWindow(fb, font, theme, r0.x, y0, r0.w, h, this.o.titolo());
    let y = area.y + 4;
    for (const { r, rows } of testi) {
      const color = r.colore ?? (r.evidenza ? theme.textHighlight : r.tenue ? theme.textDim : theme.text);
      for (const row of rows) {
        font.draw(fb, row, area.x + 8, y, color);
        y += CELL_H;
      }
    }
    y += 6;
    const pronto = this.pronto();
    scelte.forEach((s, k) => {
      const sel = k === this.scelta;
      if (sel) fb.fillRect(area.x + 2, y, area.w - 4, CELL_H + 2, theme.selection);
      const color = !pronto ? theme.textDim : sel ? theme.textHighlight : theme.text;
      drawText(fb, font, { x: area.x + 8, y: y + 1, w: area.w - 16 }, `${sel ? "►" : " "} ${s}`, color, { mode: "ellipsis" });
      aree.add({ x: area.x, y, w: area.w, h: CELL_H + 4 }, () => {
        if (k === this.scelta) this.ok();
        else {
          this.scelta = k;
          ui("cursore");
        }
      });
      y += CELL_H + 4;
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Menu delle azioni contro il paese scelto
// ---------------------------------------------------------------------------------------------
/** Azioni che chiedono una seconda conferma, con probabilità e costo: coperte, militari offensive, nucleari. */
const DA_CONFERMARE = new Set([10, 11, 12, 13, 14, 15, 16, 20, 21, 24, 25]);

export class MenuAzioni implements Schermata {
  k = 0;
  constructor(readonly target: number) {}

  aiuto(): string {
    return S.testi.aiutoMenu;
  }

  private rifiuto(code: number) {
    const sim = S.sim!;
    return sim.playerRefusal(code, this.target);
  }

  cmd(c: Cmd): void {
    const n = ACTIONS.length;
    if (c === "indietro" || c === "azioni") chiudi(this);
    else if (c === "giu") this.k = Math.min(n - 1, this.k + 1);
    else if (c === "su") this.k = Math.max(0, this.k - 1);
    else if (c === "destra" && this.k < MENU_SPLIT) this.k = Math.min(n - 1, this.k + MENU_SPLIT);
    else if (c === "sinistra" && this.k >= MENU_SPLIT) this.k = Math.max(0, this.k - MENU_SPLIT);
    else if (c === "pagGiu") this.k = n - 1;
    else if (c === "pagSu") this.k = 0;
    else if (c === "ok") this.esegui();
    else if (c === "gabinetto") this.gabinetto();
  }

  private gabinetto(): void {
    const code = ACTIONS[this.k]!.code;
    // per un'azione non ammessa il motivo è già nel menu: niente riunione
    if (this.rifiuto(code)) {
      ui("rifiuto");
      return;
    }
    apri(new Consiglieri({ kind: "briefing", code, target: this.target }));
    ui("apri");
  }

  private esegui(): void {
    const a = ACTIONS[this.k]!;
    if (this.rifiuto(a.code)) {
      ui("rifiuto");
      return;
    }
    if (DA_CONFERMARE.has(a.code)) {
      ui("apri");
      apri(confermaAzione(a.code, this.target, !!a.funded, (fondi) => this.ordina(fondi)));
    } else this.ordina();
  }

  /** Dà l'ordine: con l'azione eseguita il menu si chiude. */
  ordina(fondi?: number): void {
    const sim = S.sim;
    if (!sim) return;
    const a = ACTIONS[this.k]!;
    const out = sim.act(a.code, this.target, fondi ?? (a.funded ? SPY_FUNDING : 0));
    if (typeof out === "string") {
      ui("rifiuto");
      S.notice = S.testi.rifiuti[out];
      return;
    }
    chiudi(this);
    sortCountries();
    ui("ordine");
  }

  draw(aree: Aree): void {
    const sim = S.sim;
    if (!sim) return;
    const target = this.target;
    const area = drawWindow(fb, font, theme, F.menu.x, F.menu.y, F.menu.w, F.menu.h, fill(S.testi.menuAzioni, { ...npBreve("paese", target) }));
    const colW = Math.floor(area.w / 2);
    const columns = [ACTIONS.slice(0, MENU_SPLIT), ACTIONS.slice(MENU_SPLIT)];
    columns.forEach((list, col) => {
      let y = area.y + 2;
      let group = "";
      for (const a of list) {
        const x = area.x + 4 + col * colW;
        if (a.group !== group) {
          group = a.group;
          if (y > area.y + 2) y += 4;
          font.draw(fb, S.testi.gruppiAzioni[a.group], x, y, theme.textDim);
          y += CELL_H;
        }
        const k = ACTIONS.indexOf(a);
        const refused = this.rifiuto(a.code);
        const p = refused ? null : chance(a.code, target);
        const value = refused ? "—" : p === null ? S.testi.sempre : `${p}%`;
        if (k === this.k) fb.fillRect(x - 2, y, colW - 8, CELL_H, theme.selection);
        const color = k === this.k ? theme.textHighlight : refused ? theme.textDim : theme.text;
        const vw = textLength(value) * CELL_W;
        drawText(fb, font, { x, y, w: colW - 16 - vw }, S.testi.azioni[a.code] ?? "", color, { mode: "ellipsis" });
        font.draw(fb, value, x + colW - 12 - vw, y, color);
        aree.add({ x: x - 2, y, w: colW - 8, h: CELL_H }, () => {
          if (this.k === k) this.esegui();
          else {
            this.k = k;
            ui("cursore");
          }
        });
        y += CELL_H;
      }
    });
    const current = ACTIONS[this.k]!;
    const why = this.rifiuto(current.code);
    const yb = area.y + area.h - CELL_H - 8;
    // ◇ capitale politico e costo dell'azione scelta
    if (classicRules.capital.enabled) {
      const ripetuta = sim.actionOdds(current.code, target) < 1;
      let y = yb - 4 * CELL_H - 10;
      if (ripetuta) drawText(fb, font, { x: area.x + 4, y, w: area.w - 8 }, S.testi.azioneRipetuta, RAMP.amber + 14, { mode: "ellipsis" });
      y += CELL_H;
      drawText(fb, font, { x: area.x + 4, y, w: area.w - 8 }, fill(S.testi.capitaleMenu, {
        v: num(Math.floor(sim.capital)), max: num(classicRules.capital.max), mese: num(Math.round(sim.capitalIncome)), costo: num(sim.actionCost(current.code, target)),
      }), theme.text, { mode: "ellipsis" });
    }
    if (why) drawText(fb, font, { x: area.x + 4, y: yb - 2 * CELL_H - 6, w: area.w - 8 }, S.testi.rifiuti[why], theme.textHighlight, { maxLines: 2 });
    else drawText(fb, font, { x: area.x + 4, y: yb - CELL_H - 6, w: area.w - 8 }, S.testi.toccaDiNuovo, theme.textDim, { mode: "ellipsis" });
    bottoniADestra(aree, area.x + area.w - 4, yb, [
      [S.testi.bottoni.esegui, () => this.esegui()],
      [S.testi.bottoni.gabinetto, () => this.gabinetto()],
      [S.testi.bottoni.chiudi, () => chiudi(this)],
    ]);
  }
}

/** Seconda conferma di un'azione pesante: probabilità, costo, effetto sulla popolarità. */
function confermaAzione(code: number, target: number, funded: boolean, ordina: (fondi?: number) => void): Dialogo {
  const sim = S.sim!;
  const t = () => S.testi;
  const pericolosa = code === 21 || code === 24;
  const occ = sim.world.countries[target]!.econPower ? undefined : occupationOf(sim.world, target);
  // ◇ un'invasione ha un obiettivo, che si sceglie qui; contro un occupante è sempre la liberazione
  const obiettivi = code === 21 && classicRules.front.enabled && !occ;
  const d: Dialogo = new Dialogo({
    titolo: () => t().confermaTitolo,
    righe: () => {
      const w = sim.world;
      const P = w.countries[sim.player]!;
      const T = w.countries[target]!;
      const p = chance(code, target);
      const righe: Riga[] = [
        { t: fill(t().confermaAzione, { azione: t().azioni[code] ?? "", ...np("paese", target) }), evidenza: true },
        { t: p === null ? t().confermaCerta : fill(t().confermaProb, { p: `${p}%` }) },
      ];
      const costo = sim.actionCost(code, target);
      if (costo) righe.push({ t: fill(t().confermaCapitale, { costo: num(costo), v: num(Math.floor(sim.capital)) }) });
      if (funded) righe.push({ t: fill(t().confermaCosto, { soldi: money(SPY_FUNDING * 1e6) }) });
      if (code >= 12 && code <= 16) {
        // la stampa la scopre se rand(1,100) > min(100·LER + 25, 90)
        const rischio = Math.max(0, 100 - Math.min(100 * P.ler + 25, 90));
        righe.push({ t: fill(t().confermaScandalo, { p: `${Math.round(rischio)}%` }), tenue: true });
      } else {
        const v = sim.actionPopularity(code, target);
        const s = v > 0 ? `+${S.f.dec.format(v)}` : S.f.dec.format(v);
        righe.push({ t: fill(t().confermaPopolarita, { v: s }), colore: v < 0 ? RAMP.red + 13 : theme.text });
      }
      // ◇ quanto costa un embargo a chi lo subisce e a noi
      if (code === 10 || code === 11) {
        const L = classicRules.links;
        const gia = w.embargoes?.find((x) => x.from === sim.player && x.to === target);
        const e = embargoCost(w, classicRules, sim.player, target, code === 11 ? 1 : L.limited, gia ? (sim.day - gia.day) / 365 : 0);
        if (L.enabled) righe.push({ t: fill(t().confermaEmbargo, { ...np("paese", target), v: pct(e.target), noi: pct(e.self) }), tenue: true });
      }
      if (occ && code !== 21) righe.push({ t: fill(t().confermaOccupante, { ...np("attore", occ.occupier), r: num(Math.round(occ.resistance)) }), tenue: true });
      if (code === 21 && occ) righe.push({ t: fill(t().confermaLiberazione, { ...np("attore", occ.occupier) }) });
      if (obiettivi) {
        const scopo = WAR_AIMS[d.scelta];
        righe.push({ t: fill(t().spiegaObiettivo[d.scelta] ?? "", { f: String(scopo ? classicRules.front.aims[scopo] : 0) }) });
      } else if (code === 21) righe.push({ t: t().confermaGuerra, tenue: true });
      if (code === 24) righe.push({ t: t().confermaNucleare, colore: RAMP.red + 13 });
      if (code === 24 && classicRules.secondStrike.enabled && deterrent(T)) righe.push({ t: fill(t().confermaArsenale, { n: num(T.warheads) }), colore: RAMP.red + 13 });
      return righe;
    },
    scelte: () => (obiettivi ? t().scelteObiettivo : t().scelteConferma),
    scelta: obiettivi ? WAR_AIMS.length : pericolosa ? 1 : 0,
    conferma: (k) => {
      if (obiettivi && k < WAR_AIMS.length) ordina(k + 1);
      else if (!obiettivi && k === 0) ordina();
      else ui("chiudi");
    },
    annulla: () => ui("chiudi"),
    ritardo: pericolosa ? 900 : 500,
  });
  return d;
}

// ---------------------------------------------------------------------------------------------
// Bilancio federale
// ---------------------------------------------------------------------------------------------
const RATE_KEYS = ["personal", "corporate", "sales", "tariffs"] as const;
const SPEND_KEYS = ["defense", "social", "aid", "research"] as const;

export class Bilancio implements Schermata {
  row = 0;
  aiuto(): string {
    return S.testi.aiutoBilancio;
  }

  private regola(sign: number): void {
    const sim = S.sim;
    const b = sim?.budget;
    if (!sim || !b) return;
    ui("regola", sign > 0 ? 1.12 : 0.89);           // più alto quando la voce cresce
    const rates = { ...b.proposed.rates };
    const spending = { ...b.proposed.spending };
    if (this.row < 4) {
      const k = RATE_KEYS[this.row]!;
      rates[k] = Math.min(Math.max(Math.round((rates[k] + sign * 0.005) * 1000) / 1000, 0), 0.9);
    } else {
      const k = SPEND_KEYS[this.row - 4]!;
      spending[k] = Math.max(0, spending[k] + sign * 0.025 * Math.max(b.spending[k], 1e9));
    }
    sim.proposeBudget(rates, spending);
  }

  cmd(c: Cmd): void {
    if (c === "indietro" || c === "bilancio" || c === "ok") chiudi(this);
    else if (c === "giu") this.row = Math.min(7, this.row + 1);
    else if (c === "su") this.row = Math.max(0, this.row - 1);
    else if (c === "destra") this.regola(1);
    else if (c === "sinistra") this.regola(-1);
  }

  draw(aree: Aree): void {
    const sim = S.sim;
    const b = sim?.budget;
    if (!sim || !b) return;
    const t = S.testi;
    const area = drawWindow(fb, font, theme, F.bilancio.x, F.bilancio.y, F.bilancio.w, F.bilancio.h, t.bilancio);
    const p = sim.evaluateBudget()!;
    const colL = area.x + 4;
    const col = (n: number) => area.x + 4 + CELL_W * n;
    const valA = col(34);        // in vigore (bordo destro)
    const valB = col(47);        // proposto
    let y = area.y + 2;
    const right = (text: string, x: number, color: number) => font.draw(fb, text, x - CELL_W * textLength(text), y, color);
    drawText(fb, font, { x: colL, y, w: CELL_W * 21 }, t.imposte, theme.textDim, { mode: "ellipsis" });
    right(t.inVigore, valA, theme.textDim);
    right(t.proposto, valB, theme.textDim);
    y += CELL_H;
    const row = (k: number, now: string, next: string) => {
      const sel = k === this.row;
      if (sel) fb.fillRect(area.x + 1, y, col(50) - area.x - 1, CELL_H, theme.selection);
      const color = sel ? theme.textHighlight : theme.text;
      drawText(fb, font, { x: colL, y, w: CELL_W * 21 }, t.vociBilancio[k] ?? "", color, { mode: "ellipsis" });
      right(now, valA, theme.textDim);
      right(next, valB, now === next ? color : RAMP.amber + 14);
      aree.add({ x: area.x, y, w: col(35) - area.x, h: CELL_H }, () => {
        this.row = k;
        ui("cursore");
      });
      // ◄ e ► per il tocco: sulla riga scelta
      if (sel) {
        font.draw(fb, "◄", col(35), y, theme.textHighlight);
        font.draw(fb, "►", col(48), y, theme.textHighlight);
      }
      aree.add({ x: col(35) - 4, y, w: CELL_W * 2 + 4, h: CELL_H }, () => { this.row = k; this.regola(-1); });
      aree.add({ x: col(37), y, w: col(47) - col(37), h: CELL_H }, () => { this.row = k; ui("cursore"); });
      aree.add({ x: col(48) - 2, y, w: CELL_W * 2 + 4, h: CELL_H }, () => { this.row = k; this.regola(1); });
      y += CELL_H + 2;
    };
    RATE_KEYS.forEach((key, k) => row(k, pct(b.rates[key]), pct(b.proposed.rates[key])));
    y += 6;
    drawText(fb, font, { x: colL, y, w: CELL_W * 21 }, t.spese, theme.textDim, { mode: "ellipsis" });
    y += CELL_H;
    SPEND_KEYS.forEach((key, k) => row(4 + k, money(b.spending[key]), money(b.proposed.spending[key])));
    // proiezione
    const px = col(51);
    y = area.y + 2;
    const line = (label: string, value: string, color = theme.text) => {
      const vw = CELL_W * textLength(value);
      drawText(fb, font, { x: px, y, w: area.x + area.w - 6 - vw - CELL_W - px }, label, theme.textDim, { mode: "ellipsis" });
      font.draw(fb, value, area.x + area.w - 6 - vw, y, color);
      y += CELL_H;
    };
    font.draw(fb, t.proiezione, px, y, theme.textDim);
    y += CELL_H;
    line(t.entrate, money(p.totalRevenue));
    line(t.uscite, money(p.totalSpending));
    if (Math.abs(p.interest) >= 5e9) line(t.interessi, money(p.interest), p.interest > 0 ? RAMP.red + 12 : theme.text);
    line(t.saldo, money(p.balance), p.balance < 0 ? RAMP.red + 12 : theme.text);
    line(t.debito, money(Math.abs(b.debt)));
    y += 6;
    line(t.crescitaAttesa, pct(p.target.growth), p.target.growth < 0 ? RAMP.red + 12 : theme.text);
    line(t.popolaritaAttesa, `${num(p.target.popularity)}%`, p.target.popularity < 30 ? RAMP.red + 12 : theme.text);
    line(t.profitti, pct(p.target.profits));
    line(t.importazioni, pct(p.target.imports));
    const yb = area.y + area.h - CELL_H - 8;
    drawText(fb, font, { x: colL, y: yb + 2, w: area.w - 120 }, t.notaBilancio, theme.textDim, { mode: "ellipsis" });
    bottoniADestra(aree, area.x + area.w - 4, yb, [[t.bottoni.chiudi, () => chiudi(this)]]);
  }
}

// ---------------------------------------------------------------------------------------------
// Consiglieri: rapporto di un consigliere sul paese scelto, o riunione di gabinetto su un'azione
// ---------------------------------------------------------------------------------------------
type VistaConsiglieri = { kind: "report"; who: AdvisorId; target: number } | { kind: "briefing"; code: number; target: number };

export class Consiglieri implements Schermata {
  constructor(public v: VistaConsiglieri) {}

  aiuto(): string {
    return S.testi.aiutoConsiglieri;
  }

  private mostra(who: AdvisorId): void {
    this.v = { kind: "report", who, target: this.v.target };
    ui("clic");
  }

  cmd(c: Cmd): void {
    const v = this.v;
    const n = c.startsWith("consigliere") ? Number(c.slice(-1)) : 0;
    if (n >= 1 && n <= 7) this.mostra(ADVISORS[n - 1]!);
    else if (c === "elezioni" && S.sim?.card.snap) chiediElezioni();
    else if (c === "indietro" || c === "ok" || c === "gabinetto" || c === "consiglieri") chiudi(this);
    else if (v.kind === "report" && (c === "destra" || c === "sinistra")) {
      const k = ADVISORS.indexOf(v.who) + (c === "destra" ? 1 : -1);
      this.mostra(ADVISORS[(k + ADVISORS.length) % ADVISORS.length]!);
    }
  }

  draw(aree: Aree): void {
    const sim = S.sim;
    if (!sim) return;
    const v = this.v;
    const t = S.testi;
    const ctx = sim.advisorContext();
    const brief = v.kind === "report" ? null : cabinetBriefing(ctx, v.target, v.code, sim.actionOdds(v.code, v.target));
    const r = brief ? adatta(F.consiglieri, brief.opinions.length * (FACE + 4) + CELL_H + 20) : F.consiglieri;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h,
      v.kind === "report"
        ? fill(t.rapportoTitolo, { ruolo: t.consiglieri[v.who].ruolo, ...npBreve("paese", v.target) })
        : fill(t.riunione, { azione: t.azioni[v.code] ?? "", ...npBreve("paese", v.target) }));
    const yb = area.y + area.h - CELL_H - 8;
    if (v.kind === "report" || !brief) {
      if (v.kind !== "report") return;
      drawPortrait(v.who, area.x + 6, area.y + 6);
      // nome e cognome su due righe, per non invadere la colonna del testo
      t.consiglieri[v.who].nome.split(" ").forEach((w, k) =>
        font.draw(fb, w, area.x + 6, area.y + PORTRAIT + 12 + k * CELL_H, theme.textDim));
      let y = area.y + 4;
      const tx = area.x + PORTRAIT + 32;
      const tw = area.x + area.w - 6 - tx;
      for (const l of advisorReport(ctx, v.who, v.target)) {
        const room = Math.floor((yb - (v.who === "chief" && sim.card.snap ? CELL_H + 18 : 4) - y) / CELL_H);
        if (room <= 0) break;
        y += drawText(fb, font, { x: tx, y, w: tw }, advisorText(l, ctx.news as Report[]), theme.text, { maxLines: room }) * CELL_H + 3;
      }
      // ◇ dove il governo sceglie la data del voto, il capo di gabinetto offre di indirlo
      if (v.who === "chief" && sim.card.snap) bottoniADestra(aree, area.x + area.w - 4, yb - CELL_H - 14, [[t.bottoneVoto, () => comando("elezioni")]]);
      // linguette dei sette consiglieri
      const tabW = Math.floor((area.w - 4) / ADVISORS.length);
      ADVISORS.forEach((who, k) => {
        const x = area.x + 2 + k * tabW;
        const sel = who === v.who;
        fb.fillRect(x, yb, tabW - 2, CELL_H + 4, sel ? theme.selection : theme.windowFace);
        fb.bevel(x, yb, tabW - 2, CELL_H + 4, theme.windowLight, theme.windowDark, sel);
        drawText(fb, font, { x: x + 3, y: yb + 2, w: tabW - 6 }, t.consiglieri[who].breve,
          sel ? theme.textHighlight : theme.titleText, { mode: "ellipsis" });
        aree.add({ x, y: yb, w: tabW - 2, h: CELL_H + 4 }, () => this.mostra(who));
      });
      return;
    }
    // riunione di gabinetto: un parere per consigliere
    const ch = brief.chance === null ? t.sempre : `${brief.chance}%`;
    const sum = brief.opinions.reduce((s, x) => s + x.stance, 0);
    let y = area.y + 3;
    for (const o of brief.opinions) {
      if (y + 2 * CELL_H > yb - 4) break; // niente testo fuori dalla finestra
      const color = o.stance > 0 ? RAMP.green + 13 : o.stance < 0 ? RAMP.red + 13 : theme.textDim;
      const who = t.consiglieri[o.advisor];
      // con il ritratto il testo scorre a destra del volto; senza, resta il rientro di prima
      const face = haRitratto(o.advisor);
      const tx = face ? area.x + FACE + 12 : area.x + 4;
      const top = y;
      if (face) drawFace(o.advisor, area.x + 4, y);
      drawText(fb, font, { x: tx, y, w: area.x + area.w - tx - 4 }, `${who.ruolo}:`, theme.textDim, { mode: "ellipsis" });
      y += CELL_H;
      const text = fill((t.pareri as Record<string, string>)[o.reason] ?? o.reason, { chance: ch, sintesi: t.sintesi[Math.sign(sum) + 1] ?? "" });
      y += drawText(fb, font, { x: tx + 12, y, w: area.x + area.w - tx - 20 }, text, color, { maxLines: Math.max(1, Math.floor((yb - 4 - y) / CELL_H)) }) * CELL_H;
      y = Math.max(y, face ? top + FACE + 2 : y) + 2;
    }
    bottoniADestra(aree, area.x + area.w - 4, yb, [[t.bottoni.chiudi, () => chiudi(this)]]);
  }
}

// ---------------------------------------------------------------------------------------------
// Aiuto: tutti i comandi; ogni riga si tocca per eseguirla
// ---------------------------------------------------------------------------------------------
const RIGHE_AIUTO: (Cmd | "scorri")[] = [
  "giorno", "mese", "scorri", "azioni", "bilancio", "consiglieri", "notizie", "guerre", "agenda", "vista", "colori", "rilievo", "zoom",
  "elezioni", "salva", "carica", "partite", "musica", "suoni", "lingua", "indietro",
];

export class Aiuto implements Schermata {
  aiuto(): string {
    return S.testi.aiutoAiuto;
  }
  annuncio(): string {
    return S.testi.aiutoTitoloFinestra;
  }
  cmd(c: Cmd): void {
    if (c === "indietro" || c === "ok") chiudi(this);
  }
  private esegui(c: Cmd | "guida"): void {
    chiudi(this);
    if (c === "guida") {
      apri(new Guida(false));
      ui("apri");
      R.ridisegna();
    } else comando(c);
  }
  draw(aree: Aree): void {
    const t = S.testi;
    const r = F.aiuto;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, t.aiutoTitoloFinestra);
    let y = area.y + 2;
    const kw = CELL_W * 13;
    for (const c of RIGHE_AIUTO) {
      if (c === "elezioni" && !S.sim?.card.snap) continue;
      const [tasto = "", descr = c] = (t.comandi as Record<string, string[]>)[c] ?? [];
      drawText(fb, font, { x: area.x + 6, y, w: kw - CELL_W }, tasto, theme.textHighlight, { mode: "ellipsis" });
      drawText(fb, font, { x: area.x + 6 + kw, y, w: area.w - 12 - kw }, descr, theme.text, { mode: "ellipsis" });
      if (c !== "scorri") aree.add({ x: area.x, y, w: area.w, h: CELL_H }, () => this.esegui(c as Cmd | "guida"));
      y += CELL_H;
    }
    y += 2;
    drawText(fb, font, { x: area.x + 6, y, w: area.w - 12, h: area.y + area.h - y - CELL_H - 10 }, t.spiegaLer, theme.textDim);
    bottoniADestra(aree, area.x + area.w - 4, area.y + area.h - CELL_H - 8,
      [[t.comandi.guida[1]!, () => this.esegui("guida")], [t.bottoni.chiudi, () => chiudi(this)]]);
  }
}

// ---------------------------------------------------------------------------------------------
// Archivio delle notizie (N): tutte le notizie salvate, dalla più recente
// ---------------------------------------------------------------------------------------------
export class Archivio implements Schermata {
  inizio = 0;
  /** Solo le notizie importanti (livello "world" e "crisis" del nucleo), o tutte. */
  importanti = false;
  private visibili = 10;
  private trascinaDa: number | null = null;

  aiuto(): string {
    return S.testi.aiutoArchivio;
  }

  private notizie(): Report[] {
    const sim = S.sim;
    if (!sim) return [];
    const tutte = notizieVere(sim.reports);
    return (this.importanti ? tutte.filter((r) => newsLevel(r, sim.player) !== "noise") : tutte).reverse();
  }

  private scorri(d: number): void {
    const n = this.notizie().length;
    this.inizio = Math.max(0, Math.min(Math.max(0, n - 1), this.inizio + d));
  }

  private filtra(): void {
    this.importanti = !this.importanti;
    this.inizio = 0;
    ui("clic");
  }

  cmd(c: Cmd): void {
    if (c === "indietro" || c === "notizie" || c === "ok") chiudi(this);
    else if (c === "giu") this.scorri(1);
    else if (c === "su") this.scorri(-1);
    else if (c === "pagGiu") this.scorri(this.visibili);
    else if (c === "pagSu") this.scorri(-this.visibili);
    else if (c === "filtro") this.filtra();
  }

  drag(_x0: number, y0: number, _x: number, y: number, fine: boolean): void {
    this.trascinaDa ??= this.inizio;
    this.inizio = this.trascinaDa;
    this.scorri(Math.round((y0 - y) / (CELL_H * 1.5)));
    if (fine) this.trascinaDa = null;
  }

  wheel(_x: number, _y: number, verso: number): void {
    this.scorri(-verso * 3);
  }

  draw(aree: Aree): void {
    const t = S.testi;
    const sim = S.sim;
    const news = this.notizie();
    const r = F.archivio;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h,
      fill(this.importanti ? t.archivioImportanti : t.archivioTitolo, { n: num(news.length) }));
    const yb = area.y + area.h - CELL_H - 8;
    let y = area.y + 2;
    let shown = 0;
    if (!news.length) font.draw(fb, t.nessunaNotizia, area.x + 4, y, theme.textDim);
    for (let k = this.inizio; k < news.length; k++) {
      const n = news[k]!;
      const when = dataNotizia(n, false);
      const text = reportText(n);
      const tx = area.x + 4 + CELL_W * (textLength(when) + 1);
      const rows = layoutText({ x: tx, y, w: area.x + area.w - 4 - tx }, text, { maxLines: 3 });
      if (y + rows.length * CELL_H > yb - 4) break;
      // crisi in evidenza, notizie del mondo normali, contorno attenuato
      const livello = sim ? newsLevel(n, sim.player) : "world";
      const color = livello === "crisis" ? theme.textHighlight : livello === "noise" ? theme.textDim : theme.text;
      font.draw(fb, when, area.x + 4, y, theme.textDim);
      rows.forEach((row, j) => font.draw(fb, row, tx, y + j * CELL_H, color));
      y += rows.length * CELL_H + 2;
      shown++;
    }
    this.visibili = Math.max(1, shown);
    const fine = Math.min(news.length, this.inizio + shown);
    font.draw(fb, news.length ? `${this.inizio + 1}–${fine} / ${news.length}` : "", area.x + 4, yb + 2, theme.textDim);
    bottoniADestra(aree, area.x + area.w - 4, yb, [
      [this.importanti ? t.bottoni.tutte : t.bottoni.soloImportanti, () => this.filtra()],
      ["▲", () => this.scorri(-this.visibili)],
      ["▼", () => this.scorri(this.visibili)],
      [t.bottoni.chiudi, () => chiudi(this)],
    ]);
  }
}

// ---------------------------------------------------------------------------------------------
// Guida della prima partita
// ---------------------------------------------------------------------------------------------
export class Guida implements Schermata {
  pagina = 0;
  constructor(readonly prima: boolean) {}
  annuncio(): string {
    const p = S.testi.guida[this.pagina];
    return p ? `${p.titolo}. ${this.testo()}` : "";
  }
  aiuto(): string {
    return S.testi.aiutoGuida;
  }
  private testo(): string {
    return fill(S.testi.guida[this.pagina]?.testo ?? "", { anno: String(S.sim?.date.getUTCFullYear() ?? S.setup.year) });
  }
  private vai(d: number): void {
    const n = S.testi.guida.length;
    const p = this.pagina + d;
    if (p >= n) {
      chiudi(this);
      ui("chiudi");
    } else if (p >= 0) {
      this.pagina = p;
      ui("clic");
      R.annuncia(this.annuncio());
    }
  }
  cmd(c: Cmd): void {
    if (c === "ok" || c === "destra" || c === "giu") this.vai(1);
    else if (c === "sinistra" || c === "su") this.vai(-1);
    else if (c === "indietro") chiudi(this);
  }
  draw(aree: Aree): void {
    const t = S.testi;
    const p = t.guida[this.pagina];
    if (!p) return;
    const r = F.guida;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, `${t.guidaTitolo} · ${this.pagina + 1}/${t.guida.length}`);
    font.draw(fb, p.titolo, area.x + 8, area.y + 6, theme.textHighlight);
    const yb = area.y + area.h - CELL_H - 8;
    drawText(fb, font, { x: area.x + 8, y: area.y + 6 + CELL_H + 8, w: area.w - 16, h: yb - area.y - CELL_H - 24 }, this.testo(), theme.text);
    const ultima = this.pagina === t.guida.length - 1;
    const voci: [string, () => void][] = [];
    if (this.pagina > 0) voci.push([t.bottoni.indietro, () => this.vai(-1)]);
    if (!ultima) voci.push([t.bottoni.salta, () => chiudi(this)]);
    voci.push([ultima ? t.bottoni.fine : t.bottoni.avanti, () => this.vai(1)]);
    bottoniADestra(aree, area.x + area.w - 4, yb, voci);
  }
}

// ---------------------------------------------------------------------------------------------
// Fine della partita
// ---------------------------------------------------------------------------------------------
export class Fine implements Schermata {
  aiuto(): string {
    return S.testi.fineAiuto;
  }
  annuncio(): string {
    const sim = S.sim;
    return sim?.gameOver ? `${S.testi.fineTitolo}. ${S.testi.fineMotivo[sim.gameOver] ?? ""}` : "";
  }
  cmd(c: Cmd): void {
    if (c === "indietro" || c === "ok") tornaAlTitolo();
    else if (c === "notizie") apri(new Archivio());
  }
  /** Motivo, dati finali e consuntivo della partita (con l'agenda, punteggio e mandati). */
  draw(aree: Aree): void {
    const sim = S.sim;
    if (!sim?.gameOver) return;
    const t = S.testi;
    const r = F.fine;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, t.fineTitolo);
    const P = sim.world.countries[sim.player];
    const yb = area.y + area.h - CELL_H - 8;
    let y = area.y + 4;
    const w = area.w - 16;
    const vinta = sim.gameOver === "termsCompleted" || sim.gameOver === "agendaComplete";
    y += drawText(fb, font, { x: area.x + 8, y, w }, t.fineMotivo[sim.gameOver] ?? "", vinta ? RAMP.green + 14 : theme.textHighlight,
      { maxLines: 2 }) * CELL_H + 2;
    const dati = fill(t.fineDati, {
      ler: P ? pct(P.ler) : "-", pop: sim.budget ? `${num(sim.budget.popularity)}%` : "-", n: String(sim.terms),
    });
    const data = S.f.data.format(sim.date);
    drawText(fb, font, { x: area.x + 8, y, w: w - CELL_W * (textLength(data) + 2) }, dati, theme.text, { mode: "ellipsis" });
    font.draw(fb, data, area.x + 8 + w - CELL_W * textLength(data), y, theme.textDim);
    y += CELL_H + 6;
    const ag = sim.agenda;
    const righeAgenda = ag ? 1 + Math.min(ag.history.length, 2) : 0;
    const fondo = yb - 6 - righeAgenda * CELL_H;
    const rep = sim.summary();
    if (rep) {
      const a0 = new Date(rep.from * 86_400_000).getUTCFullYear(), a1 = new Date(rep.to * 86_400_000).getUTCFullYear();
      drawText(fb, font, { x: area.x + 6, y, w: area.w - 12 }, a0 === a1 ? fill(t.rapportoAnno, { anno: String(a0) })
        : fill(t.consuntivo, { da: String(a0), a: String(a1) }), theme.textDim, { mode: "ellipsis" });
      y += CELL_H;
      y = disegnaAnnali(rep, area, y, fondo);
    }
    if (ag) {
      y = Math.max(y + 4, fondo);
      const an = t.annali;
      drawText(fb, font, { x: area.x + 6, y, w: area.w - 12 }, `${an.agenda}: ${fill(an.agendaPunti, { v: num(ag.score) })}`,
        theme.textHighlight, { mode: "ellipsis" });
      y += CELL_H;
      for (const h of ag.history.slice(-2)) {
        drawText(fb, font, { x: area.x + 6 + CELL_W * 2, y, w: area.w - 12 - CELL_W * 2 }, fill(an.agendaMandato, {
          n: num(h.term), k: num(h.results.filter((x) => x.achieved).length), m: num(h.results.length), p: num(h.points),
        }), theme.text, { mode: "ellipsis" });
        y += CELL_H;
      }
    }
    bottoniADestra(aree, area.x + area.w - 4, yb, [
      [t.bottoni.notizie, () => apri(new Archivio())],
      [t.bottoni.menuIniziale, () => tornaAlTitolo()],
    ]);
  }
}
