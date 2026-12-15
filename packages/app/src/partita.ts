/**
 * Le schermate di base: la partita (carta o elenco, scheda del paese, notizie) e la schermata
 * iniziale (anno, seme, deriva, elezioni, disastri; inizio o ripresa).
 */
import { ADVISORS, warOf } from "@melchior/core";
import { CELL_H, CELL_W, HEIGHT, RAMP, WIDTH, drawGauge, drawList, drawText, drawWindow, layoutText, textLength } from "@melchior/ui";
import { avanzaGiorno, avanzaMese, chiediRicarica, comando, loadSaved, newGame, riprendi, salva, savedGameDay, tornaAlTitolo } from "./gioco.js";
import type { Cmd } from "./input.js";
import { COLONNE_ETICHETTA_ELENCO, COLONNE_NOME_ELENCO, F, MAP_Y } from "./layout.js";
import { M, MAP_STYLE, centerOn, disegnaCarta, paeseSotto, setZoom, trascina } from "./mappa.js";
import { dataNotizia, notizieVere, reportText } from "./notizie.js";
import { R, apri, type Aree, type Schermata } from "./pila.js";
import { Archivio, Bilancio, Consiglieri, Dialogo, MenuAzioni } from "./schermate.js";
import {
  DRIFT_LEVELS, S, fb, font, ideologyName, money, nomeBreve, num, pct, randomSeed, regionName, scelto, theme, ui,
} from "./stato.js";
import { fill } from "./testo.js";

/** Segmenti della barra in alto durante la partita: voto, popolarità, data (da destra). */
export function infoBarra(): [string, number][] {
  const sim = S.sim;
  if (!sim) return [];
  const t = S.testi;
  const out: [string, number][] = [];
  if (S.saveFailed) out.push([t.nonSalvata, RAMP.red + 13]);
  const days = sim.daysToElection;
  if (sim.budget && days !== null) out.push([fill(t.giorniElezioni, { n: num(days) }), days <= 30 ? theme.textHighlight : theme.textDim]);
  if (sim.budget) out.push([fill(t.popolarita, { v: `${num(sim.budget.popularity)}%` }), sim.budget.popularity < 30 ? RAMP.red + 13 : theme.text]);
  out.push([S.f.data.format(sim.date), theme.textHighlight]);
  return out;
}

export class Partita implements Schermata {
  aiuto(): string {
    return S.testi.aiuto;
  }

  /** "Spazio giorno · Invio mese", sempre visibile e toccabile. */
  aiutoDestra(aree: Aree, y: number): number {
    const t = S.testi;
    const a = t.barraGiorno, b = t.barraMese, sep = " · ";
    const w = CELL_W * textLength(a + sep + b);
    let x = WIDTH - 8 - w;
    font.draw(fb, a, x, y, theme.textHighlight);
    aree.add({ x: x - 4, y: y - 4, w: CELL_W * textLength(a) + 8, h: CELL_H + 8 }, () => this.cmd("giorno"));
    x += CELL_W * textLength(a);
    font.draw(fb, sep, x, y, theme.textDim);
    x += CELL_W * textLength(sep);
    font.draw(fb, b, x, y, theme.textHighlight);
    aree.add({ x: x - 4, y: y - 4, w: CELL_W * textLength(b) + 8, h: CELL_H + 8 }, () => this.cmd("mese"));
    return w;
  }

  private seleziona(k: number): void {
    const n = S.order.length;
    S.selected = Math.max(0, Math.min(n - 1, k));
    if (M.zoom > 0) centerOn(scelto());
  }

  cmd(c: Cmd): void {
    const sim = S.sim;
    if (!sim) return;
    const n = c.startsWith("consigliere") ? Number(c.slice(-1)) : 0;
    const target = scelto();
    if (c === "giu") this.seleziona(S.selected + 1);
    else if (c === "su") this.seleziona(S.selected - 1);
    else if (c === "pagGiu") this.seleziona(S.selected + 16);
    else if (c === "pagSu") this.seleziona(S.selected - 16);
    else if (c === "giorno") avanzaGiorno();
    else if (c === "mese" || c === "ok") avanzaMese();
    else if (c === "azioni" && target !== undefined) {
      apri(new MenuAzioni(target));
      ui("apri");
    } else if (c === "bilancio" && sim.budget) {
      apri(new Bilancio());
      ui("apri");
    } else if ((c === "consiglieri" || n) && target !== undefined) {
      apri(new Consiglieri({ kind: "report", who: ADVISORS[Math.max(1, n) - 1]!, target }));
      ui("apri");
    } else if (c === "notizie") {
      apri(new Archivio());
      ui("apri");
    } else if (c === "vista") S.view = S.view === "mappa" ? "elenco" : "mappa";
    else if (c === "colori") S.colorMode = (S.colorMode + 1) % 3;
    else if (c === "rilievo") MAP_STYLE.view = MAP_STYLE.view === "fisica" ? "politica" : "fisica";
    else if (c === "zoom" && S.view === "mappa") setZoom((M.zoom + 1) % 3, R.ridisegna);
    else if (c === "salva") salva(true);
    else if (c === "carica") chiediRicarica();
    else if (c === "indietro") tornaAlTitolo();
  }

  tap(x: number, y: number): void {
    if (S.view !== "mappa") return;
    const i = paeseSotto(x, y);
    if (i < 0) return;
    const k = S.order.indexOf(i);
    if (k >= 0) S.selected = k;
    ui("cursore");
  }

  move(x: number, y: number): void {
    const h = S.view === "mappa" ? paeseSotto(x, y) : -1;
    if (h !== S.hovered) {
      S.hovered = h;
      R.ridisegna();
    }
  }

  drag(x0: number, y0: number, x: number, y: number, fine: boolean): void {
    if (S.view === "mappa" && y0 >= MAP_Y && y0 < MAP_Y + (M.carta?.height ?? 0)) trascina(x - x0, y - y0, fine);
  }

  wheel(x: number, y: number, verso: number): void {
    if (S.view !== "mappa" || !M.carta || y < MAP_Y || y >= MAP_Y + M.carta.height) return;
    setZoom(M.zoom + verso, R.ridisegna, [x, y - MAP_Y]);
    ui("clic");
  }

  draw(aree: Aree): void {
    if (!S.sim) return;
    if (S.view === "mappa" && M.carta) this.drawMappa(aree);
    else this.drawElenco(aree);
  }

  private drawMappa(aree: Aree): void {
    const sim = S.sim!;
    const t = S.testi;
    disegnaCarta();
    // livello d'ingrandimento: si tocca per cambiarlo
    const label = fill(t.zoomEtichetta, { z: t.zoom[M.zoom] ?? "" });
    const lw = CELL_W * textLength(label) + 8;
    fb.fillRect(0, MAP_Y, lw, CELL_H + 2, RAMP.grey + 2);
    font.draw(fb, label, 4, MAP_Y + 1, M.zoom ? theme.textHighlight : theme.text);
    aree.add({ x: 0, y: MAP_Y, w: lw, h: CELL_H + 6 }, () => this.cmd("zoom"));
    // il paese sotto il puntatore
    if (S.hovered >= 0) {
      const name = nomeBreve(S.hovered);
      const w = CELL_W * textLength(name) + 8;
      fb.fillRect(WIDTH - w, MAP_Y, w, CELL_H + 2, RAMP.grey + 2);
      font.draw(fb, name, WIDTH - w + 4, MAP_Y + 1, theme.textHighlight);
    }
    fb.hline(0, MAP_Y + M.carta!.height, WIDTH, RAMP.grey + 9);

    const r = F.schedaMappa;
    const card = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, t.schedaPaese);
    const idx = scelto();
    if (idx !== undefined) {
      const c = sim.world.countries[idx]!;
      const at = (k: number) => card.y + 2 + k * CELL_H;
      const w = card.w - 8;
      drawText(fb, font, { x: card.x + 4, y: at(0), w }, nomeBreve(idx).toUpperCase(), theme.textHighlight, { mode: "ellipsis" });
      drawText(fb, font, { x: card.x + 4, y: at(1), w }, ideologyName(c.ideology), theme.text, { mode: "ellipsis" });
      const pair = (k: number, label: string, value: string) => {
        const vw = CELL_W * textLength(value);
        drawText(fb, font, { x: card.x + 4, y: at(k), w: w - vw - CELL_W }, label, theme.textDim, { mode: "ellipsis" });
        font.draw(fb, value, card.x + card.w - 4 - vw, at(k), theme.text);
      };
      pair(2, t.pil, money(c.econPower * 1e5));
      const war = warOf(sim.world, idx);
      if (war) {
        const [a, d] = war.sides;
        pair(3, t.inGuerra, fill(t.statoGuerra, { a: num(a.strength), b: num(d.strength) }));
      } else pair(3, t.influenza, `${S.f.dec.format(c.influence)}%`);
    }
    this.drawNotizie(aree, F.notizieMappa, true);
  }

  /** Ultime notizie: ognuna su due righe al massimo; il riquadro si tocca per l'archivio. */
  private drawNotizie(aree: Aree, r: { x: number; y: number; w: number; h: number }, breve: boolean): void {
    const sim = S.sim!;
    const t = S.testi;
    const box = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, t.notizie);
    aree.add(r, () => {
      apri(new Archivio());
      ui("apri");
    });
    const recent = notizieVere(sim.reports).slice(-12).reverse();
    if (!recent.length) font.draw(fb, t.nessunaNotizia, box.x + 4, box.y + 2, theme.textDim);
    let y = box.y + 2;
    const fondo = box.y + box.h;
    for (const [k, n] of recent.entries()) {
      const when = dataNotizia(n, breve);
      const tx = box.x + 4 + CELL_W * (textLength(when) + 1);
      const rows = layoutText({ x: tx, y, w: box.x + box.w - 4 - tx }, reportText(n), { maxLines: 2 });
      const spazio = Math.floor((fondo - y) / CELL_H);
      if (spazio <= 0) break;
      const vis = rows.slice(0, spazio);
      if (vis.length < rows.length) vis[vis.length - 1] = `${vis.at(-1)!.replace(/.$/, "")}…`;
      const color = k === 0 ? theme.textHighlight : theme.text;
      font.draw(fb, when, box.x + 4, y, theme.textDim);
      vis.forEach((row, j) => font.draw(fb, row, tx, y + j * CELL_H, color));
      y += vis.length * CELL_H;
    }
  }

  private drawElenco(aree: Aree): void {
    const sim = S.sim!;
    const t = S.testi;
    const cs = sim.world.countries;
    const list = drawWindow(fb, font, theme, F.elenco.x, F.elenco.y, F.elenco.w, F.elenco.h, t.elencoPaesi);
    const visible = Math.floor(list.h / CELL_H);
    const top = Math.max(0, Math.min(S.selected - Math.floor(visible / 2), S.order.length - visible));
    const fit = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join("")}…` : s.padEnd(n));
    drawList(fb, font, theme, list,
      S.order.map((i) => `${fit(nomeBreve(i), COLONNE_NOME_ELENCO)} ${money(cs[i]!.econPower * 1e5).padStart(12)}`), S.selected, top);
    for (let r = 0; r < visible && top + r < S.order.length; r++) {
      const k = top + r;
      aree.add({ x: list.x, y: list.y + r * CELL_H, w: list.w, h: CELL_H }, () => {
        S.selected = k;
        ui("cursore");
      });
    }

    const card = drawWindow(fb, font, theme, F.schedaElenco.x, F.schedaElenco.y, F.schedaElenco.w, F.schedaElenco.h, t.schedaPaese);
    const idx = scelto();
    if (idx !== undefined) {
      const c = cs[idx]!;
      let y = card.y + 4;
      drawText(fb, font, { x: card.x + 4, y, w: card.w - 8 }, nomeBreve(idx).toUpperCase(), theme.textHighlight, { mode: "ellipsis" });
      y += CELL_H + 6;
      const vx = card.x + 4 + CELL_W * COLONNE_ETICHETTA_ELENCO;
      const vw = card.x + card.w - 4 - vx;
      const line = (label: string, value: string) => {
        if (y + CELL_H > card.y + card.h) return;
        drawText(fb, font, { x: card.x + 4, y, w: CELL_W * (COLONNE_ETICHETTA_ELENCO - 1) }, label, theme.textDim, { mode: "ellipsis" });
        drawText(fb, font, { x: vx, y, w: vw }, value, theme.text, { mode: "ellipsis" });
        y += CELL_H;
      };
      const gauge = (label: string, v: number, text: string) => {
        if (y + CELL_H > card.y + card.h) return;
        drawText(fb, font, { x: card.x + 4, y, w: CELL_W * (COLONNE_ETICHETTA_ELENCO - 1) }, label, theme.textDim, { mode: "ellipsis" });
        drawGauge(fb, vx, y + 2, 80, v, RAMP.green + 5, RAMP.green + 11);
        font.draw(fb, text, vx + 88, y, theme.text);
        y += CELL_H;
      };
      line(t.pil, money(c.econPower * 1e5));
      line(t.pilProCapite, money(c.pcGnp));
      line(t.popolazione, num(c.population));
      line(t.crescitaPil, pct(c.gdpGrowth));
      line(t.spesaMilitare, money(c.milSpend));
      line(t.truppe, num(c.troops));
      line(t.influenza, `${S.f.dec.format(c.influence)}%`);
      line(t.ideologia, ideologyName(c.ideology));
      line(t.paceEticaAmbizione, `${S.f.dec.format(c.peace)} / ${S.f.dec.format(c.ethic)} / ${S.f.dec.format(c.ambition)}`);
      const region = sim.world.regions.find((r) => r.members.some((m) => m.core && m.country === idx));
      line(t.regione, region ? regionName(region) : t.nessuna);
      line(t.squadra, !c.team ? t.nessuna
        : fill(sim.world.teamLeaders.includes(idx) ? t.guidaSquadra : t.membroSquadra, { n: String(c.team) }));
      if (c.warheads) line(t.testate, num(c.warheads));
      const war = warOf(sim.world, idx);
      if (war) {
        const [a, d] = war.sides;
        line(t.inGuerra, fill(t.statoGuerra, { a: num(a.strength), b: num(d.strength) }));
        line(t.mortiGuerra, num(Math.round(a.totalDead + d.totalDead)));
      }
      gauge(t.ler, c.ler, pct(c.ler));
      gauge(t.malcontento, c.outcry / 100, S.f.dec.format(c.outcry));
      gauge(t.ansiaSociale, c.anxiety.social / 100, S.f.dec.format(c.anxiety.social));
    }
    this.drawNotizie(aree, F.notizieElenco, false);
  }
}

/** Schermata d'attesa mentre si carica uno scenario. */
export class Caricamento implements Schermata {
  aiuto(): string {
    return "";
  }
  cmd(): void {}
  draw(): void {
    drawText(fb, font, { x: 0, y: HEIGHT / 2 - CELL_H, w: WIDTH }, S.testi.caricamento, theme.text, { align: "center", mode: "ellipsis" });
  }
}

export class Titolo implements Schermata {
  row = 0;
  aiuto(): string {
    return S.testi.aiutoTitolo;
  }
  annuncio(): string {
    return `${S.testi.titolo}. ${S.testi.sottotitoloGioco}. ${S.testi.aiutoTitolo}`;
  }

  /** Le voci in fondo: inizia, e torna alla partita in corso o continua quella salvata. */
  private azioni(): [string, () => void][] {
    const t = S.testi;
    const out: [string, () => void][] = [[t.inizia, () => this.inizia()]];
    if (S.sim && !S.sim.gameOver) {
      out.push([fill(t.tornaPartita, { data: S.f.dataBreve.format(S.sim.date) }), () => riprendi()]);
    } else {
      const saved = savedGameDay();
      if (saved !== null) out.push([fill(t.continua, { data: S.f.dataBreve.format(new Date(saved * 86_400_000)) }), () => void loadSaved()]);
    }
    return out;
  }

  private inizia(): void {
    const saved = savedGameDay();
    if (saved === null) {
      void newGame(S.setup);
      return;
    }
    // una partita salvata non si perde senza conferma
    ui("apri");
    apri(new Dialogo({
      titolo: () => S.testi.nuovaTitolo,
      righe: () => [{ t: fill(S.testi.nuovaTesto, { data: S.f.dataBreve.format(new Date(saved * 86_400_000)) }) }],
      scelte: () => S.testi.scelteNuova,
      scelta: 1,
      conferma: (k) => {
        if (k === 0) void newGame(S.setup);
        else ui("chiudi");
      },
      annulla: () => ui("chiudi"),
    }));
  }

  private regola(step: number, row = this.row): void {
    const s = S.setup;
    if (row === 0) S.setup = { ...s, year: Math.min(2026, Math.max(1990, s.year + step)) };
    else if (row === 1) S.setup = { ...s, seed: Math.max(0, s.seed + step) };
    else if (row === 2) S.setup = { ...s, drift: Math.min(DRIFT_LEVELS.length - 1, Math.max(0, s.drift + step)) };
    else if (row === 3) S.setup = { ...s, elections: !s.elections };
    else if (row === 4) S.setup = { ...s, disasters: !(s.disasters ?? true) };
    else return;
    ui("regola", step > 0 ? 1.12 : 0.89);
  }

  cmd(c: Cmd): void {
    const last = 4 + this.azioni().length;
    if (c === "giu") this.row = Math.min(last, this.row + 1);
    else if (c === "su") this.row = Math.max(0, this.row - 1);
    else if (c === "seme") {
      S.setup = { ...S.setup, seed: randomSeed() };
      ui("clic");
    } else if (c === "destra" || c === "sinistra") this.regola(c === "destra" ? 1 : -1);
    else if (c === "ok") {
      if (this.row <= 4) this.row = 5;
      else this.azioni()[this.row - 5]?.[1]();
    } else if (c === "carica") void loadSaved();
    else if (c === "indietro" && S.sim && !S.sim.gameOver) riprendi();
  }

  draw(aree: Aree): void {
    const t = S.testi;
    const r = F.titolo;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, t.nuovaPartita);
    let y = area.y + 8;
    const center = (s: string, color: number) => {
      drawText(fb, font, { x: area.x + 8, y, w: area.w - 16 }, s, color, { align: "center", mode: "ellipsis" });
      y += CELL_H;
    };
    center(t.titolo, theme.textHighlight);
    center(t.sottotitoloGioco, theme.textDim);
    aree.add({ x: area.x, y, w: area.w, h: CELL_H }, () => {
      comando("lingua");           // come il tasto L
    });
    center(t.lingua, theme.textDim);
    y += 8;
    const s = S.setup;
    const rows: [string, string][] = [
      [t.voceAnno, String(s.year)],
      [t.voceSeme, String(s.seed)],
      [t.voceDeriva, t.livelliDeriva[s.drift] ?? ""],
      [t.voceElezioni, s.elections ? t.si : t.no],
      [t.voceDisastri, s.disasters ?? true ? t.si : t.no],
    ];
    const xr = area.x + area.w - 16;          // bordo destro dei valori
    const vw = CELL_W * 14;                   // colonna dei valori: ◄ valore ►
    rows.forEach(([label, value], k) => {
      const sel = this.row === k;
      if (sel) fb.fillRect(area.x + 8, y - 1, area.w - 16, CELL_H + 2, theme.selection);
      const color = sel ? theme.textHighlight : theme.text;
      drawText(fb, font, { x: area.x + 16, y, w: area.w - 32 - vw }, label, color, { mode: "ellipsis" });
      font.draw(fb, "◄", xr - vw, y, color);
      font.draw(fb, "►", xr - CELL_W, y, color);
      drawText(fb, font, { x: xr - vw + CELL_W, y, w: vw - 2 * CELL_W }, value, color, { align: "center", mode: "ellipsis" });
      aree.add({ x: area.x, y: y - 3, w: xr - vw - area.x, h: CELL_H + 6 }, () => { this.row = k; ui("cursore"); });
      aree.add({ x: xr - vw - 6, y: y - 3, w: CELL_W * 3 + 6, h: CELL_H + 6 }, () => { this.row = k; this.regola(-1, k); });
      aree.add({ x: xr - CELL_W * 3, y: y - 3, w: CELL_W * 3 + 8, h: CELL_H + 6 }, () => { this.row = k; this.regola(1, k); });
      if (k === 1) {
        // toccare il seme ne sceglie uno a caso (come R)
        aree.add({ x: xr - vw + CELL_W * 3, y: y - 3, w: vw - CELL_W * 6, h: CELL_H + 6 }, () => {
          this.row = k;
          S.setup = { ...S.setup, seed: randomSeed() };
          ui("clic");
        });
      }
      y += CELL_H + 6;
    });
    y += 4;
    drawText(fb, font, { x: area.x + 16, y, w: area.w - 32 }, t.spiegaDeriva[s.drift] ?? "", theme.textDim, { maxLines: 3 });
    // le partite non vanno sul server: ciascuno ha la sua, nel proprio browser
    const azioni = this.azioni();
    y = area.y + area.h - (CELL_H + 8) * azioni.length - CELL_H - 10;
    center(t.notaSalvataggio, theme.textDim);
    y += 6;
    azioni.forEach(([label, on], k) => {
      const row = 5 + k;
      const sel = this.row === row;
      if (sel) fb.fillRect(area.x + 8, y - 2, area.w - 16, CELL_H + 4, theme.selection);
      drawText(fb, font, { x: area.x + 8, y, w: area.w - 16 }, sel ? `► ${label} ◄` : label, sel ? theme.textHighlight : theme.text,
        { align: "center", mode: "ellipsis" });
      aree.add({ x: area.x, y: y - 4, w: area.w, h: CELL_H + 8 }, () => {
        this.row = row;
        on();
      });
      y += CELL_H + 8;
    });
  }
}
