/**
 * Le partite salvate (S): la partita in corso e otto posti dove conservarne altre, da caricare,
 * portare su un file o riprendere da un file. Le partite restano in questo browser: il file serve a
 * spostarle su un altro dispositivo o a tenerne una copia.
 */
import { DIFFICULTIES } from "@melchior/core";
import { classicRules } from "@melchior/data";
import { CELL_H, CELL_W, drawText, drawWindow } from "@melchior/ui";
import { POSTI, elencoPosti, leggiPosto, liberaPosto, scriviPosto } from "./archivio.js";
import { avvisaErrore, caricaPosto, lasciandoLaPartita, loadSaved, partitaAttuale, riprendi, salva } from "./gioco.js";
import type { Cmd } from "./input.js";
import { COLONNE_PARTITE, F } from "./layout.js";
import { R, bottone, bottoniADestra, chiudi, apri, pila, type Aree, type Schermata } from "./pila.js";
import { ErroreGioco, FILE_MASSIMO, daFile, inFile, nomeFile, schedaDi, type SavedGame, type Scheda } from "./salvataggi.js";
import { Dialogo } from "./schermate.js";
import { S, fb, font, paeseGiocabile, theme, ui } from "./stato.js";
import { fill } from "./testo.js";

const ALTO_RIGA = CELL_H + 12;

/** Fa scegliere un file al giocatore; va chiamata durante un gesto (tasto, clic o tocco). */
function scegliFile(preso: (f: File) => void): void {
  const i = document.createElement("input");
  i.type = "file";
  i.accept = ".json,application/json";
  i.addEventListener("change", () => {
    const f = i.files?.[0];
    if (f) preso(f);
  });
  i.click();
}

function scarica(nome: string, testo: string): void {
  const url = URL.createObjectURL(new Blob([testo], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export class Partite implements Schermata {
  /** Riga scelta: 0 è la partita in corso, poi i posti. */
  k = 0;
  private attuale: Scheda | undefined;
  private posti: (Scheda | undefined)[] = [];
  /** Un'operazione sull'archivio è in corso: intanto non se ne avviano altre. */
  private occupata = true;

  constructor() {
    const g = partitaAttuale();
    this.attuale = g ? schedaDi(g, 0) : undefined;
    void this.fai(async () => undefined);
  }

  aiuto(): string {
    return S.testi.aiutoPartite;
  }
  annuncio(): string {
    return `${S.testi.partiteTitolo}. ${S.testi.aiutoPartite}`;
  }

  /** Esegue un'operazione e rilegge l'elenco; il messaggio che restituisce va nella barra in basso. */
  private async fai(op: () => Promise<string | undefined>): Promise<void> {
    this.occupata = true;
    try {
      const messaggio = await op();
      this.posti = await elencoPosti();
      if (messaggio) {
        S.notice = messaggio;
        R.annuncia(messaggio);
      }
    } catch (e) {
      if (pila.includes(this)) avvisaErrore(e);
    }
    this.occupata = false;
    R.ridisegna();
  }

  private scheda(k = this.k): Scheda | undefined {
    return k === 0 ? this.attuale : this.posti[k - 1];
  }

  private rifiuta(testo: string): void {
    S.notice = testo;
    ui("rifiuto");
  }

  private chiedi(testo: string, si: string, poi: () => void): void {
    ui("apri");
    apri(new Dialogo({
      titolo: () => S.testi.partiteTitolo,
      righe: () => [{ t: testo }],
      scelte: () => [si, S.testi.annulla],
      scelta: 1,
      conferma: (k) => (k === 0 ? poi() : ui("chiudi")),
      annulla: () => ui("chiudi"),
    }));
  }

  private carica(): void {
    if (this.occupata) return;
    if (!this.scheda()) this.rifiuta(S.testi.postoLibero);
    else if (this.k > 0) {
      const posto = this.k - 1;
      void lasciandoLaPartita(() => void caricaPosto(posto));
    } else if (S.sim) riprendi();
    else void loadSaved();
  }

  private salvaQui(): void {
    if (this.occupata) return;
    if (!this.attuale) return this.rifiuta(S.testi.errori.nessuno);
    if (this.k === 0) {
      if (S.sim) salva(true);
      return;
    }
    const posto = this.k - 1;
    const scrivi = () => {
      const g = partitaAttuale();
      if (!g) return;
      ui("salvataggio");
      void this.fai(async () => {
        await scriviPosto(posto, g);
        return fill(S.testi.conservata, { n: String(posto + 1) });
      });
    };
    const c = this.scheda();
    if (c && c.firma !== this.attuale.firma) this.chiedi(fill(S.testi.sostituirePosto, { n: String(this.k), data: this.data(c) }), S.testi.bottoni.sostituisci, scrivi);
    else scrivi();
  }

  private esporta(): void {
    if (this.occupata) return;
    if (!this.scheda()) return this.rifiuta(S.testi.postoLibero);
    const k = this.k;
    ui("ordine");
    void this.fai(async () => {
      const g = k === 0 ? partitaAttuale() : await leggiPosto(k - 1);
      if (!g) return undefined;
      const nome = nomeFile(g);
      scarica(nome, inFile(g));
      return fill(S.testi.esportata, { file: nome });
    });
  }

  /** Il file va nel posto scelto, se è libero, altrimenti nel primo libero. */
  private importa(): void {
    if (this.occupata) return;
    const posto = this.k > 0 && !this.scheda() ? this.k - 1 : this.posti.findIndex((s) => !s);
    if (posto < 0) return this.rifiuta(S.testi.nessunPosto);
    scegliFile((f) => void this.fai(async () => {
      if (f.size > FILE_MASSIMO) throw new ErroreGioco("file");
      const g: SavedGame = daFile(await f.text(), classicRules);
      await scriviPosto(posto, g);
      this.k = posto + 1;
      ui("salvataggio");
      return fill(S.testi.importata, { n: String(posto + 1) });
    }));
  }

  private elimina(): void {
    if (this.occupata) return;
    const c = this.scheda();
    if (this.k === 0) return this.rifiuta(S.testi.nonEliminabile);
    if (!c) return this.rifiuta(S.testi.postoLibero);
    const posto = this.k - 1;
    this.chiedi(fill(S.testi.eliminarePosto, { n: String(this.k), data: this.data(c) }), S.testi.bottoni.elimina, () => {
      ui("ordine");
      void this.fai(async () => {
        await liberaPosto(posto);
        return undefined;
      });
    });
  }

  private data(c: Scheda): string {
    return S.f.dataBreve.format(new Date(c.giorno * 86_400_000));
  }

  cmd(c: Cmd): void {
    if (c === "giu") this.k = Math.min(POSTI, this.k + 1);
    else if (c === "su") this.k = Math.max(0, this.k - 1);
    else if (c === "ok") this.carica();
    else if (c === "partite" || c === "salva") this.salvaQui();
    else if (c === "esporta") this.esporta();
    else if (c === "importa") this.importa();
    else if (c === "elimina") this.elimina();
    else if (c === "indietro") chiudi(this);
  }

  draw(aree: Aree): void {
    const t = S.testi;
    const r = F.partite;
    const area = drawWindow(fb, font, theme, r.x, r.y, r.w, r.h, t.partiteTitolo);
    const riga = (y: number, celle: readonly string[], colore: number) => {
      let x = area.x + 6;
      celle.forEach((testo, j) => {
        const w = COLONNE_PARTITE[j]! * CELL_W;
        drawText(fb, font, { x, y, w: w - CELL_W }, testo, colore, { mode: "ellipsis" });
        x += w;
      });
    };
    let y = area.y + 4;
    riga(y, t.colonnePartite, theme.textDim);
    y += CELL_H + 6;
    for (let k = 0; k <= POSTI; k++) {
      const c = this.scheda(k);
      const sel = k === this.k;
      if (sel) fb.fillRect(area.x + 2, y - 4, area.w - 4, ALTO_RIGA - 2, theme.selection);
      const nome = k === 0 ? t.partitaInCorso : String(k);
      const colore = sel ? theme.textHighlight : c ? theme.text : theme.textDim;
      riga(y, c ? [
        nome, this.data(c), `${c.anno} ${paeseGiocabile(c.paese ?? "US")?.sigla ?? ""}`, t.livelliDifficolta[DIFFICULTIES.indexOf(c.difficolta)] ?? "",
        c.finita ? t.partitaFinita : c.popolarita === null ? "—" : `${c.popolarita}%`,
        c.salvata ? S.f.dataOra.format(new Date(c.salvata)) : "—",
      ] : [nome, k === 0 ? "—" : t.libero], colore);
      aree.add({ x: area.x, y: y - 5, w: area.w, h: ALTO_RIGA }, () => {
        this.k = k;
        ui("cursore");
      });
      y += ALTO_RIGA;
    }
    drawText(fb, font, { x: area.x + 6, y: y + 2, w: area.w - 12 }, t.spiegaPartite, theme.textDim, { maxLines: 2 });
    const yb = area.y + area.h - CELL_H - 8;
    const c = this.scheda();
    let x = area.x + 4;
    const b = (testo: string, on: () => void, attivo: boolean) => { x += bottone(aree, x, yb, testo, on, attivo && !this.occupata) + 6; };
    b(t.bottoni.carica, () => this.carica(), !!c);
    b(t.bottoni.salvaQui, () => this.salvaQui(), !!this.attuale && (this.k > 0 || !!S.sim));
    b(t.bottoni.esporta, () => this.esporta(), !!c);
    b(t.bottoni.importa, () => this.importa(), true);
    b(t.bottoni.elimina, () => this.elimina(), !!c && this.k > 0);
    bottoniADestra(aree, area.x + area.w - 4, yb, [[t.bottoni.chiudi, () => chiudi(this)]]);
  }
}
