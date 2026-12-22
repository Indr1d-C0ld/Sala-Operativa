/**
 * Le schermate di base: la partita (carta o elenco, scheda del paese, notizie) e la schermata
 * iniziale (anno, seme, deriva, elezioni, disastri; inizio o ripresa).
 */
import { ADVISORS, DIFFICULTIES, alliancesOf, newsLevel, occupationOf, opinion, teamLeader, warOf, type Simulation } from "@melchior/core";
import { classicRules, sceneggiature } from "@melchior/data";
import { CELL_H, CELL_W, HEIGHT, RAMP, WIDTH, drawGauge, drawList, drawPlate, drawText, drawWindow, layoutText, textLength } from "@melchior/ui";
import { avanzaGiorno, avanzaMese, chiediElezioni, chiediRicarica, comando, lasciandoLaPartita, loadSaved, newGame, riprendi, salva, savedGameDay, tornaAlTitolo } from "./gioco.js";
import type { Cmd } from "./input.js";
import { BARRA_ALTO, BARRA_BASSO, COLONNE_ETICHETTA_ELENCO, COLONNE_NOME_ELENCO, COLONNE_VALORE_TITOLO, F, MAP_Y, dentro } from "./layout.js";
import { M, MAP_STYLE, RAPPORTI, centerOn, disegnaCarta, disegnaCartina, disegnaTensioni, globo, paeseSotto, rapporto, setZoom, trascina } from "./mappa.js";
import { dataNotizia, nomeAlleanza, reportText } from "./notizie.js";
import { R, apri, type Aree, type Schermata } from "./pila.js";
import { AgendaPresidenziale, SalaGuerra } from "./finestre.js";
import { Partite } from "./partite.js";
import { aggiorna, rete } from "./rete.js";
import { Archivio, Bilancio, Consiglieri, MenuAzioni } from "./schermate.js";
import {
  DRIFT_LEVELS, S, completaSetup, fb, font, ideologyName, money, nomeBreve, num, paeseGiocabile, pct, randomSeed, regionName, scelto, setPaese, theme, ui,
} from "./stato.js";
import { fill } from "./testo.js";

/** Pace mondiale all'inizio dell'anno in corso (calcolarla rifà il conto degli amici: si tiene da parte). */
let pace0: { sim: Simulation; year: number; v: number } | null = null;
function paceInizioAnno(sim: Simulation): number {
  const year = sim.date.getUTCFullYear();
  if (pace0?.sim !== sim || pace0.year !== year) pace0 = { sim, year, v: sim.currentYear().worldPeace[0] };
  return pace0.v;
}

/** Colore della pace mondiale: rosso sotto 2 (si rischia la guerra), ambra fino a 3,5, poi verde. */
export function colorePace(v: number): number {
  if (v < 2) return RAMP.red + 13;
  if (v < 2.75) return RAMP.amber + 11;
  if (v < 3.5) return RAMP.amber + 14;
  return RAMP.green + 13;
}

/**
 * Segmenti della barra in alto durante la partita: voto, popolarità, pace mondiale, data (da
 * destra). Il terzo elemento, se c'è, è la forma corta da usare quando la barra è piena.
 */
export function infoBarra(): [string, number, string?][] {
  const sim = S.sim;
  if (!sim) return [];
  const t = S.testi;
  const out: [string, number, string?][] = [];
  if (S.saveFailed) out.push([t.nonSalvata, RAMP.red + 13]);
  const days = sim.daysToElection;
  if (sim.budget && days !== null) out.push([fill(t.giorniElezioni, { n: num(days) }), days <= 30 ? theme.textHighlight : theme.textDim]);
  if (sim.budget) out.push([fill(t.popolarita, { v: `${num(sim.budget.popularity)}%` }), sim.budget.popularity < 30 ? RAMP.red + 13 : theme.text]);
  // spia della pace mondiale, con la tendenza dall'inizio dell'anno
  const v = sim.world.worldPeace;
  const d = v - paceInizioAnno(sim);
  out.push([fill(t.paceBarra, { v: S.f.dec1.format(v), d: d > 0.05 ? "▲" : d < -0.05 ? "▼" : "" }), colorePace(v)]);
  out.push([S.f.data.format(sim.date), theme.textHighlight, S.f.dataBreve.format(sim.date)]);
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
    } else if (c === "guerre") {
      apri(new SalaGuerra());
      ui("apri");
    } else if (c === "agenda") {
      if (sim.agenda) {
        apri(new AgendaPresidenziale());
        ui("apri");
      } else {
        S.notice = S.testi.agendaNonAttiva;
        ui("rifiuto");
      }
    } else if (c === "elezioni") {
      if (sim.card.snap) chiediElezioni();
    } else if (c === "vista") S.view = S.view === "mappa" ? "elenco" : "mappa";
    else if (c === "colori") {
      S.colorMode = (S.colorMode + 1) % S.testi.modiColore.length;
      S.notice = fill(S.testi.coloriNotice, { modo: S.testi.modiColore[S.colorMode] ?? "" });
    }
    else if (c === "rilievo") MAP_STYLE.view = MAP_STYLE.view === "fisica" ? "politica" : "fisica";
    else if (c === "zoom" && S.view === "mappa") setZoom((M.zoom + 1) % 3, R.ridisegna);
    else if (c === "salva") salva(true);
    else if (c === "carica") chiediRicarica();
    else if (c === "partite") {
      apri(new Partite());
      ui("apri");
    } else if (c === "indietro") tornaAlTitolo();
  }

  /** Il punto è sulla carta, e non sotto la scheda o le notizie che le galleggiano sopra. */
  private sullaCarta(x: number, y: number): boolean {
    return S.view === "mappa" && y >= MAP_Y && y < MAP_Y + (M.carta?.height ?? 0) && !dentro(F.schedaMappa, x, y) && !dentro(F.notizieMappa, x, y);
  }

  tap(x: number, y: number): void {
    if (!this.sullaCarta(x, y)) return;
    const i = paeseSotto(x, y);
    if (i < 0) return;
    const k = S.order.indexOf(i);
    if (k >= 0) S.selected = k;
    ui("cursore");
  }

  move(x: number, y: number): void {
    const h = this.sullaCarta(x, y) ? paeseSotto(x, y) : -1;
    if (h !== S.hovered) {
      S.hovered = h;
      R.ridisegna();
    }
  }

  drag(x0: number, y0: number, x: number, y: number, fine: boolean): void {
    if (this.sullaCarta(x0, y0)) trascina(x - x0, y - y0, fine);
  }

  wheel(x: number, y: number, verso: number): void {
    if (!this.sullaCarta(x, y)) return;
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
    disegnaTensioni();
    // livello d'ingrandimento: si tocca per cambiarlo
    const label = fill(t.zoomEtichetta, { z: t.zoom[M.zoom] ?? "" });
    const lw = CELL_W * textLength(label) + 8;
    drawPlate(fb, 0, MAP_Y, lw, CELL_H + 2);
    font.draw(fb, label, 4, MAP_Y + 1, M.zoom ? theme.textHighlight : theme.text);
    aree.add({ x: 0, y: MAP_Y, w: lw, h: CELL_H + 6 }, () => this.cmd("zoom"));
    // ◇ capitale politico, accanto (a destra c'è il paese sotto il puntatore)
    if (classicRules.capital.enabled) {
      const cap = fill(t.capitaleBarra, { v: num(Math.floor(sim.capital)) });
      const cw = CELL_W * textLength(cap) + 8;
      drawPlate(fb, lw + 4, MAP_Y, cw, CELL_H + 2);
      font.draw(fb, cap, lw + 8, MAP_Y + 1, sim.capital < 20 ? RAMP.red + 13 : theme.text);
    }
    // il paese sotto il puntatore
    if (S.hovered >= 0) {
      const name = nomeBreve(S.hovered);
      const w = CELL_W * textLength(name) + 8;
      drawPlate(fb, WIDTH - w, MAP_Y, w, CELL_H + 2);
      font.draw(fb, name, WIDTH - w + 4, MAP_Y + 1, theme.textHighlight);
    }
    fb.hline(0, MAP_Y + M.carta!.height, WIDTH, RAMP.steel + 9);

    const r = F.schedaMappa;
    const card = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, t.schedaPaese);
    // la scheda completa sta nella vista a elenco
    aree.add(r, () => this.cmd("vista"));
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
      const occ = c.econPower ? undefined : occupationOf(sim.world, idx);
      if (occ) pair(2, t.voceOccupante, nomeBreve(occ.occupier));
      else pair(2, t.pil, money(c.econPower * 1e5));
      const war = warOf(sim.world, idx);
      if (occ) pair(3, t.voceResistenza, `${num(Math.round(occ.resistance))}%`);
      else if (war) {
        const [a, d] = war.sides;
        pair(3, t.inGuerra, fill(t.statoGuerra, { a: num(a.strength), b: num(d.strength) }));
      } else pair(3, t.influenza, `${S.f.dec.format(c.influence)}%`);
      pair(4, t.popolazione, num(c.population));
      pair(5, t.truppe, num(c.troops));
      const indicatore = (k: number, label: string, v: number, testo: string, a: number) => {
        drawText(fb, font, { x: card.x + 4, y: at(k), w: 17 * CELL_W }, label, theme.textDim, { mode: "ellipsis" });
        drawGauge(fb, card.x + 4 + 17 * CELL_W, at(k) + 2, 43, v, a + 6, a + 11);
        font.draw(fb, testo, card.x + card.w - 4 - CELL_W * textLength(testo), at(k), theme.text);
      };
      indicatore(6, t.ler, c.ler, num(100 * c.ler), RAMP.green);
      indicatore(7, t.malcontento, c.outcry / 100, num(c.outcry), RAMP.amber);
      if (idx !== sim.player && c.econPower) {
        const livello = rapporto(idx);
        drawText(fb, font, { x: card.x + 4, y: at(8), w }, t.umori[7 - livello] ?? "", RAPPORTI[livello - 1] ?? theme.text, { mode: "ellipsis" });
      }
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
    // solo le notizie che contano: il contorno resta nell'archivio (N)
    const recent = sim.reports.filter((n) => newsLevel(n, sim.player) !== "noise").slice(-12).reverse();
    if (!recent.length) font.draw(fb, t.nessunaNotizia, box.x + 4, box.y + 2, theme.textDim);
    let y = box.y + 2;
    const fondo = box.y + box.h;
    for (const n of recent) {
      const when = dataNotizia(n, breve);
      const tx = box.x + 4 + CELL_W * (textLength(when) + 1);
      const rows = layoutText({ x: tx, y, w: box.x + box.w - 10 - tx }, reportText(n), { maxLines: 2 });
      const spazio = Math.floor((fondo - y) / CELL_H);
      if (spazio <= 0) break;
      const vis = rows.slice(0, spazio);
      if (vis.length < rows.length) vis[vis.length - 1] = `${vis.at(-1)!.replace(/.$/, "")}…`;
      const color = newsLevel(n, sim.player) === "crisis" ? theme.textHighlight : theme.text;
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
      const occ = c.econPower ? undefined : occupationOf(sim.world, idx);
      if (occ) {
        line(t.voceOccupante, nomeBreve(occ.occupier));
        gauge(t.voceResistenza, occ.resistance / 100, `${num(Math.round(occ.resistance))}%`);
      }
      line(t.pil, `${money(c.econPower * 1e5)} (${c.gdpGrowth > 0 ? "+" : ""}${pct(c.gdpGrowth)})`);
      line(t.pilProCapite, money(c.pcGnp));
      line(t.popolazione, num(c.population));
      line(t.spesaMilitare, money(c.milSpend));
      line(t.truppe, num(c.troops));
      line(t.influenza, `${S.f.dec.format(c.influence)}%`);
      line(t.ideologia, ideologyName(c.ideology));
      line(t.paceEticaAmbizione, `${S.f.dec.format(c.peace)} / ${S.f.dec.format(c.ethic)} / ${S.f.dec.format(c.ambition)}`);
      const region = sim.world.regions.find((r) => r.members.some((m) => m.core && m.country === idx));
      line(t.regione, region ? regionName(region) : t.nessuna);
      // ◇ l'alleanza prende il posto della squadra (i membri stanno in quella di chi guida)
      const patti = alliancesOf(sim.world, idx).sort((a, b) => b.members.length - a.members.length);
      if (patti.length) line(t.alleanza, nomeAlleanza(patti[0]!.id) + (patti.length > 1 ? ` +${patti.length - 1}` : ""));
      else line(t.squadra, !c.team ? t.nessuna : fill(teamLeader(sim.world, c.team) === idx ? t.guidaSquadra : t.membroSquadra, { n: String(c.team) }));
      if (idx !== sim.player && c.econPower) {
        const o = Math.round(opinion(sim.world, idx, sim.player));
        line(t.rapportiConNoi, (t.umori[7 - rapporto(idx)] ?? "") + (o ? ` ${o > 0 ? "+" : ""}${o}` : ""));
      }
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
    // dove si trova: la carta del mondo ingrandita attorno al paese
    const q = F.cartina;
    const cartina = drawWindow(fb, font, theme, q.x, q.y, q.w, q.h, idx === undefined ? "" : nomeBreve(idx));
    if (idx !== undefined && disegnaCartina(cartina, idx)) {
      aree.add(q, () => {
        S.view = "mappa";
        ui("clic");
      });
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

/** Voci regolabili della schermata iniziale, nell'ordine in cui compaiono. */
const VOCI_TITOLO = ["paese", "anno", "seme", "difficolta", "storia", "deriva", "elezioni", "disastri", "agenda", "tick"] as const;
type VoceTitolo = (typeof VOCI_TITOLO)[number];
/** ◇ Un anno ha una storia se ha la sua sceneggiatura o se da lì in poi c'è ancora qualche evento. */
const conStoria = (anno: number): boolean => !!sceneggiature[anno] || classicRules.history.events.some((e) => (e.date ?? "") >= `${anno}`);

/** ◇ I paesi che si possono guidare, nell'ordine in cui si scorrono. */
const PAESI = Object.values(classicRules.nations).filter((n) => n.ready);
/** ◇ Primo anno in cui si può guidare un paese. */
const primoAnno = (paese: string): number => classicRules.nations[paese]?.from ?? 1990;

export class Titolo implements Schermata {
  row = 0;
  constructor() {
    setPaese(completaSetup(S.setup).paese);
  }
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
    out.push([t.partiteTitolo, () => this.partite()]);
    if (rete.nuovaVersione) out.push([t.aggiorna, () => aggiorna()]);
    return out;
  }

  private partite(): void {
    apri(new Partite());
    ui("apri");
  }

  /** Nota sotto le voci: dove sta la partita, e se il gioco è pronto anche senza rete. */
  private nota(): string {
    const t = S.testi;
    if (rete.pronta) return t.notaSenzaRete;
    return rete.scaricati === null ? t.notaSalvataggio : fill(t.notaScarico, { p: String(rete.scaricati) });
  }

  /** Una nuova partita prende il posto di quella in corso: prima si propone di conservarla. */
  private inizia(): void {
    void lasciandoLaPartita(() => void newGame(completaSetup(S.setup)));
  }

  private regola(step: number, row = this.row): void {
    const s = completaSetup(S.setup);
    const voce = VOCI_TITOLO[row];
    if (voce === "paese") {
      const k = PAESI.findIndex((n) => n.code === s.paese);
      const { code } = PAESI[(k + step + PAESI.length) % PAESI.length]!;
      S.setup = { ...s, paese: code, year: Math.max(primoAnno(code), s.year) };
      setPaese(code);
    } else if (voce === "anno") S.setup = { ...s, year: Math.min(2026, Math.max(primoAnno(s.paese), s.year + step)) };
    else if (voce === "seme") S.setup = { ...s, seed: Math.max(0, s.seed + step) };
    else if (voce === "deriva") S.setup = { ...s, drift: Math.min(DRIFT_LEVELS.length - 1, Math.max(0, s.drift + step)) };
    else if (voce === "elezioni") S.setup = { ...s, elections: !s.elections };
    else if (voce === "disastri") S.setup = { ...s, disasters: !s.disasters };
    else if (voce === "difficolta") {
      const k = Math.min(DIFFICULTIES.length - 1, Math.max(0, DIFFICULTIES.indexOf(s.difficulty) + step));
      const d = DIFFICULTIES[k]!;
      // la difficoltà porta con sé la sua scelta della storia scritta, che resta modificabile
      S.setup = { ...s, difficulty: d, storia: classicRules.difficulty[d].script };
    } else if (voce === "storia") S.setup = { ...s, storia: !s.storia };
    else if (voce === "agenda") S.setup = { ...s, agenda: !s.agenda };
    else if (voce === "tick") S.setup = { ...s, classicWarTick: !s.classicWarTick };
    else return;
    ui("regola", step > 0 ? 1.12 : 0.89);
  }

  cmd(c: Cmd): void {
    const n = VOCI_TITOLO.length;
    const last = n - 1 + this.azioni().length;
    if (c === "giu") this.row = Math.min(last, this.row + 1);
    else if (c === "su") this.row = Math.max(0, this.row - 1);
    else if (c === "seme") {
      S.setup = { ...S.setup, seed: randomSeed() };
      ui("clic");
    } else if (c === "destra" || c === "sinistra") this.regola(c === "destra" ? 1 : -1);
    else if (c === "ok") {
      if (this.row < n) this.row = n;
      else this.azioni()[this.row - n]?.[1]();
    } else if (c === "carica") void loadSaved();
    else if (c === "partite") this.partite();
    else if (c === "indietro" && S.sim && !S.sim.gameOver) riprendi();
  }

  /** Riga di spiegazione della voce scelta (per le voci in fondo, quella della difficoltà). */
  private spiegazione(): string {
    const t = S.testi;
    const s = completaSetup(S.setup);
    switch (VOCI_TITOLO[this.row]) {
      case "paese": return paeseGiocabile(s.paese)?.spiega ?? "";
      case "anno": return t.spiegaVoci.anno;
      case "seme": return t.spiegaVoci.seme;
      case "deriva": return t.spiegaDeriva[s.drift] ?? "";
      case "elezioni": return t.spiegaVoci.elezioni;
      case "disastri": return t.spiegaVoci.disastri;
      case "storia": return fill(conStoria(s.year) ? t.spiegaVoci.storia : t.spiegaVoci.storiaNessuna, { anno: String(s.year) });
      case "agenda": return t.spiegaVoci.agenda;
      case "tick": return t.spiegaTick[s.classicWarTick ? 1 : 0] ?? "";
      default: return t.spiegaDifficolta[DIFFICULTIES.indexOf(s.difficulty)] ?? "";
    }
  }

  /** A sinistra della finestra: il titolo grande e il globo, girato sul paese scelto. */
  private drawSpazio(): void {
    const alto = BARRA_ALTO + 1, fondo = BARRA_BASSO.y;
    fb.fillRect(0, alto, WIDTH, fondo - alto, RAMP.black);
    // stelle: sempre le stesse, da un generatore minimo
    let v = 20_251;
    const caso = (n: number) => { v = (v * 48_271) % 2_147_483_647; return v % n; };
    for (let k = 0; k < 420; k++) {
      const x = caso(WIDTH), y = alto + caso(fondo - alto), luce = caso(100);
      fb.plot(x, y, RAMP.ice + 2 + Math.floor(luce / 9));
      if (luce > 96) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) fb.plot(x + dx, y + dy, RAMP.ice + 5);
    }
    const g = globo(completaSetup(S.setup).paese);
    if (g) fb.blit(g.pixels, g.size, g.size, 222 - g.size / 2, 306 - g.size / 2, 0);
    const titolo = S.testi.titolo.toUpperCase();
    font.drawBig(fb, titolo, Math.max(8, 222 - textLength(titolo) * CELL_W * 1.5), 30, RAMP.amber + 15, RAMP.amber + 7, RAMP.steel + 1);
  }

  draw(aree: Aree): void {
    const t = S.testi;
    this.drawSpazio();
    const r = F.titolo;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, t.nuovaPartita);
    let y = area.y + 8;
    const center = (s: string, color: number) => {
      drawText(fb, font, { x: area.x + 8, y, w: area.w - 16 }, s, color, { align: "center", mode: "ellipsis" });
      y += CELL_H;
    };
    center(t.sottotitoloGioco, theme.textDim);
    aree.add({ x: area.x, y, w: area.w, h: CELL_H }, () => {
      comando("lingua");           // come il tasto L
    });
    center(t.lingua, theme.textDim);
    y += 8;
    const s = completaSetup(S.setup);
    const senzaStoria = !conStoria(s.year);
    const valori: Record<VoceTitolo, [string, string]> = {
      paese: [t.vocePaese, paeseGiocabile(s.paese)?.nome ?? s.paese],
      anno: [t.voceAnno, String(s.year)],
      seme: [t.voceSeme, String(s.seed)],
      difficolta: [t.voceDifficolta, t.livelliDifficolta[DIFFICULTIES.indexOf(s.difficulty)] ?? ""],
      storia: [t.voceStoria, senzaStoria ? t.storiaNessuna : s.storia ? t.si : t.no],
      deriva: [t.voceDeriva, t.livelliDeriva[s.drift] ?? ""],
      elezioni: [t.voceElezioni, s.elections ? t.si : t.no],
      disastri: [t.voceDisastri, s.disasters ? t.si : t.no],
      agenda: [t.voceAgenda, s.agenda ? t.si : t.no],
      tick: [t.voceTick, t.livelliTick[s.classicWarTick ? 1 : 0] ?? ""],
    };
    const xr = area.x + area.w - 16;          // bordo destro dei valori
    const vw = CELL_W * (COLONNE_VALORE_TITOLO + 4);   // colonna dei valori: ◄ valore ►
    VOCI_TITOLO.forEach((voce, k) => {
      const [label, value] = valori[voce];
      const sel = this.row === k;
      if (sel) fb.fillRect(area.x + 8, y - 1, area.w - 16, CELL_H + 2, theme.selection);
      const color = sel ? theme.textHighlight : theme.text;
      drawText(fb, font, { x: area.x + 16, y, w: area.w - 32 - vw }, label, color, { mode: "ellipsis" });
      font.draw(fb, "◄", xr - vw, y, color);
      font.draw(fb, "►", xr - CELL_W, y, color);
      const vc = voce === "storia" && senzaStoria ? theme.textDim : color;
      drawText(fb, font, { x: xr - vw + CELL_W, y, w: vw - 2 * CELL_W }, value, vc, { align: "center", mode: "ellipsis" });
      aree.add({ x: area.x, y: y - 1, w: xr - vw - area.x, h: CELL_H + 2 }, () => { this.row = k; ui("cursore"); });
      aree.add({ x: xr - vw - 6, y: y - 1, w: CELL_W * 3 + 6, h: CELL_H + 2 }, () => { this.row = k; this.regola(-1, k); });
      aree.add({ x: xr - CELL_W * 3, y: y - 1, w: CELL_W * 3 + 8, h: CELL_H + 2 }, () => { this.row = k; this.regola(1, k); });
      if (voce === "seme") {
        // toccare il seme ne sceglie uno a caso (come R)
        aree.add({ x: xr - vw + CELL_W * 3, y: y - 1, w: vw - CELL_W * 6, h: CELL_H + 2 }, () => {
          this.row = k;
          S.setup = { ...S.setup, seed: randomSeed() };
          ui("clic");
        });
      }
      y += CELL_H + 2;
    });
    y += 4;
    drawText(fb, font, { x: area.x + 16, y, w: area.w - 32 }, this.spiegazione(), theme.textDim, { maxLines: 3 });
    // le partite non vanno sul server: ciascuno ha la sua, nel proprio browser
    const azioni = this.azioni();
    const passo = CELL_H + 6;
    y = area.y + area.h - passo * azioni.length - CELL_H - 8;
    center(this.nota(), theme.textDim);
    y += 4;
    azioni.forEach(([label, on], k) => {
      const row = VOCI_TITOLO.length + k;
      const sel = this.row === row;
      if (sel) fb.fillRect(area.x + 8, y - 2, area.w - 16, CELL_H + 4, theme.selection);
      drawText(fb, font, { x: area.x + 8, y, w: area.w - 16 }, sel ? `► ${label} ◄` : label, sel ? theme.textHighlight : theme.text,
        { align: "center", mode: "ellipsis" });
      aree.add({ x: area.x, y: y - 3, w: area.w, h: passo }, () => {
        this.row = row;
        on();
      });
      y += passo;
    });
  }
}
