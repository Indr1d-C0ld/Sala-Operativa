import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ADVISORS } from "@melchior/core";
import it_ from "../src/testi/it.json";
import en from "../src/testi/en.json";
import paesiIt from "../src/testi/paesi.json";
import paesiEn from "../src/testi/paesi.en.json";
import { breve, forme, formeEn, parametri, voce, voceEn, type Forme } from "../src/paesi.js";
import { fill } from "../src/testo.js";
import { formatMoney, plurale } from "../src/i18n.js";
import { VARIANTI, unisci } from "../src/varianti.js";
import { CELL_W, WIDTH, wrapText } from "@melchior/ui";
import { classicRules, generationRules } from "@melchior/data";
import {
  BARRA_ALTO, BARRA_BASSO, COLONNE_BARRA, COLONNE_ETICHETTA_ANNALI, COLONNE_ETICHETTA_ELENCO, COLONNE_NOME_ELENCO, COLONNE_SCHEDA, COLONNE_VALORE_ELENCO,
  COLONNE_VALORE_TITOLO, COLONNE_VOCE_BILANCIO, F, adatta, colonne, colonneTitolo, interno,
} from "../src/layout.js";

/** Tutte le stringhe di un catalogo, con il loro percorso (chiave.indice…). */
function stringhe(x: unknown, path = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof x === "string") out.set(path, x);
  else if (Array.isArray(x)) x.forEach((y, k) => stringhe(y, `${path}[${k}]`).forEach((v, p) => out.set(p, v)));
  else if (x && typeof x === "object") for (const [k, y] of Object.entries(x)) stringhe(y, path ? `${path}.${k}` : k).forEach((v, p) => out.set(p, v));
  return out;
}

/** Radici dei segnaposto: {paese_il} e {paese_di} contano come "paese" (le forme cambiano con la lingua). */
const radici = (s: string) => new Set([...s.matchAll(/\{(\w+?)(?:_\w+)?\}/g)].map((m) => m[1]!).sort());

/** I cataloghi da controllare: quello di base e quelli dei paesi con le loro varianti. */
const CATALOGHI = [["US", { it: it_, en }], ...Object.entries(VARIANTI).map(([paese, v]) => [paese, { it: unisci(it_, v.it), en: unisci(en, v.en) }])] as
  [string, { it: typeof it_; en: typeof en }][];

describe("◇ le finestre sullo schermo 960×540", () => {
  it("stanno tutte fra la barra in alto e quella in basso", () => {
    for (const [nome, r] of Object.entries(F)) {
      expect(r.x, nome).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w, nome).toBeLessThanOrEqual(WIDTH);
      if (!r.h) continue;                      // il dialogo si misura sul contenuto
      expect(r.y, nome).toBeGreaterThanOrEqual(BARRA_ALTO);
      expect(r.y + r.h, nome).toBeLessThanOrEqual(BARRA_BASSO.y);
    }
  });

  it("si accorciano al contenuto senza spostare il centro, e non crescono mai", () => {
    const corta = adatta(F.guerre, 100);
    expect(corta.h).toBeLessThan(F.guerre.h);
    expect(interno(corta).h).toBe(100);
    expect(Math.abs(corta.y + corta.h / 2 - F.guerre.y - F.guerre.h / 2)).toBeLessThanOrEqual(1);
    expect(adatta(F.guerre, 5000)).toEqual(F.guerre);
  });
});

describe("◇ le varianti dei paesi giocabili", () => {
  it("ogni paese che si può scegliere ha nome, sigla, presentazione e, se non sono gli Stati Uniti, i suoi testi", () => {
    for (const n of Object.values(classicRules.nations).filter((x) => x.ready)) {
      for (const c of [it_, en]) expect(c.paesiGiocabili, n.code).toHaveProperty(n.code);
      if (n.code !== "US") expect(VARIANTI, n.code).toHaveProperty(n.code);
    }
  });

  it("ogni paese che si può scegliere ha i sette ritratti, 64×64 e con i colori della palette", () => {
    for (const n of Object.values(classicRules.nations).filter((x) => x.ready)) {
      for (const id of ADVISORS) {
        const b = readFileSync(resolve(import.meta.dirname, "../public/consiglieri", n.code === "US" ? "" : n.code, `${id}.bin`));
        expect(b.length, `${n.code} ${id}`).toBe(64 * 64);
        expect(b.every((x) => x === 0 || (x >= 16 && x < 160)), `${n.code} ${id}`).toBe(true);
      }
    }
  });

  it("cambiano solo frasi che esistono, uguali nelle due lingue, con gli stessi segnaposto", () => {
    for (const [paese, v] of Object.entries(VARIANTI)) {
      const VI = stringhe(v.it), VE = stringhe(v.en);
      expect([...VE.keys()].sort(), paese).toEqual([...VI.keys()].sort());
      for (const [base, variante] of [[it_, VI], [en, VE]] as const) {
        const B = new Map([...stringhe(base)].map(([k, x]) => [k.replace(/\[(\d+)\]/g, ".$1"), x]));
        for (const [k, x] of variante) {
          expect(B.has(k), `${paese} ${k}`).toBe(true);
          expect([...radici(x)], `${paese} ${k}`).toEqual([...radici(B.get(k)!)]);
          expect(x.split("|").length, `${paese} ${k}`).toBe(B.get(k)!.split("|").length);
        }
      }
    }
  });

  it.each(Object.keys(VARIANTI))("nei testi di un altro paese non resta nulla della Casa Bianca (%s)", (paese) => {
    // la Russia ha un presidente e una presidenza sue
    const americano = paese === "RS" ? /Casa Bianca|White House|\bCIA\b|Congresso|Congress\b|Segretari[oa] (di Stato|alla)|(?<!General )Secretary of|bilancio federale|Federal budget/ : /Casa Bianca|White House|\bCIA\b|Congresso|Congress\b|Segretari[oa] (di Stato|alla)|(?<!General )Secretary of|federale|Federal budget|[Pp]residenzial|[Pp]residential|presidenza\b|presidency/;
    const { it: a, en: b } = CATALOGHI.find(([p]) => p === paese)![1];
    // dove giudica un congresso di partito la parola è giusta, ma solo nelle frasi scritte per quel paese
    const congresso = classicRules.nations[paese]!.government === "congress";
    const sue = new Set([...stringhe(VARIANTI[paese]!.it).keys()]);
    for (const c of [a, b]) {
      // gli eventi americani hanno i loro testi: chi guida un altro paese ne legge solo gli esiti
      const { storia, ...resto } = c;
      const esiti = Object.fromEntries(Object.entries(storia).map(([k, x]) => [k, x.esiti]));
      const residui = [...stringhe({ ...resto, esiti })].filter(([k, x]) => americano.test(congresso && sue.has(k.replace(/\[(\d+)\]/g, ".$1")) ? x.replace(/Congress[o]?/g, "") : x) && k !== "esiti.allarme2001.nulla" && !k.includes("jugoslavia"));
      expect(residui).toEqual([]);
    }
  });
});

describe("◇ dove non si vota", () => {
  it.each(Object.values(classicRules.nations).filter((n) => n.ready && n.government === "congress").map((n) => n.code))("nessun testo parla di elettori o di elezioni (%s)", (paese) => {
    const voto = /elettor|elezion|sondagg|\bvoters?\b|\belections?\b|\bpolls?\b/i;
    // le elezioni a scelta del governo qui non ci sono, e gli altri paesi si presentano da soli
    const altrove = /^(titolo|testo|scelte|spiega|bottone|rifiuti|campagna)Voto|^votoIndetto|^comandi\.elezioni|^paesiGiocabili|^storia\.|^guida\[4\]|^spiegaVoci\.storia/;
    const { it: a, en: b } = CATALOGHI.find(([p]) => p === paese)![1];
    for (const c of [a, b]) expect([...stringhe(c)].filter(([k, x]) => voto.test(x) && !altrove.test(k))).toEqual([]);
  });
});

describe("cataloghi italiano e inglese", () => {
  const IT = stringhe(it_);
  const EN = stringhe(en);

  it("hanno le stesse chiavi e le stesse liste", () => {
    expect([...EN.keys()].sort()).toEqual([...IT.keys()].sort());
  });

  it("usano gli stessi segnaposto", () => {
    for (const [k, v] of IT) expect([...radici(EN.get(k) ?? "")], k).toEqual([...radici(v)]);
  });

  it("le righe d'aiuto stanno nella barra in basso, accanto a «Spazio giorno · Invio mese»", () => {
    for (const c of [it_, en]) {
      const destra = `${c.barraGiorno} · ${c.barraMese}`.length + 2;
      expect(c.aiuto.length + destra, "aiuto").toBeLessThanOrEqual(COLONNE_BARRA);
      for (const k of ["aiutoMenu", "aiutoScelta", "aiutoBilancio", "aiutoConsiglieri", "aiutoTitolo", "fineAiuto",
        "aiutoDialogo", "aiutoAiuto", "aiutoArchivio", "aiutoGuida", "salvataggioFallito",
        "aiutoPosta", "aiutoRapporto", "aiutoAgenda", "aiutoGuerre", "agendaNonAttiva", "svolta.ferma"] as const) {
        if (k === "svolta.ferma") {
          expect(c.svolta.ferma.length, k).toBeLessThanOrEqual(COLONNE_BARRA);
          continue;
        }
        expect(c[k].length, k).toBeLessThanOrEqual(COLONNE_BARRA);
      }
      for (const e of Object.values(c.errori)) expect(fill(e, { anno: "2026" }).length, e).toBeLessThanOrEqual(COLONNE_BARRA);
    }
  });

  it("i plurali hanno due forme in tutte e due le lingue", () => {
    for (const [k, v] of IT) expect(v.split("|").length, k).toBe((EN.get(k) ?? "").split("|").length);
    expect(plurale(it_.rapporti.chiefElection, 1)).toBe("Manca {v0} giorno alle elezioni.");
    expect(plurale(en.ricaduta, 3)).toContain("countries");
  });
});

/** Le forme corte più lunghe dei nomi dei paesi (i titoli usano i nomi corti), per misurare i titoli. */
function nomiPiuLunghi(): { it: Forme; en: Forme } {
  const lungo = (xs: Forme[]) => xs.reduce((a, b) => (b.su.length > a.su.length ? b : a));
  return {
    it: lungo(Object.keys(paesiIt).map((k) => breve(forme(voce(k), k)))),
    en: lungo(Object.keys(paesiEn).map((k) => breve(formeEn(voceEn(k), k)))),
  };
}

describe.each(CATALOGHI)("i testi stanno nelle finestre (%s)", (_paese, cat) => {
  const lunghi = nomiPiuLunghi();
  const con = (t: string, l: "it" | "en", extra: Record<string, string> = {}) =>
    fill(t, { ...parametri("paese", lunghi[l]), ...parametri("attore", lunghi[l]), ...extra });

  it("i nomi corti dei paesi stanno nella scheda", () => {
    for (const [code, v] of Object.entries(paesiIt) as [string, { nome: string; breve?: string }][]) {
      expect((v.breve ?? v.nome).length, `${code} ${v.nome}`).toBeLessThanOrEqual(COLONNE_SCHEDA);
    }
    for (const [code, v] of Object.entries(paesiEn) as [string, { nome: string; breve?: string }][]) {
      expect((v.breve ?? v.nome).length, `${code} ${v.nome}`).toBeLessThanOrEqual(COLONNE_SCHEDA);
    }
    expect(COLONNE_NOME_ELENCO).toBeGreaterThanOrEqual(18);
  });

  it("ideologie e regioni stanno nella scheda", () => {
    for (const l of ["it", "en"] as const) {
      for (const v of Object.values(cat[l].ideologie)) expect(v.length, v).toBeLessThanOrEqual(Math.min(COLONNE_SCHEDA, COLONNE_VALORE_ELENCO));
      for (const v of cat[l].regioni) expect(v.length, v).toBeLessThanOrEqual(COLONNE_VALORE_ELENCO);
      const c = cat[l];
      for (const v of [c.pil, c.pilProCapite, c.popolazione, c.spesaMilitare, c.truppe, c.influenza, c.ideologia,
        c.paceEticaAmbizione, c.regione, c.squadra, c.testate, c.inGuerra, c.mortiGuerra, c.ler, c.malcontento, c.ansiaSociale]) {
        expect(v.length, v).toBeLessThanOrEqual(COLONNE_ETICHETTA_ELENCO - 1);
      }
    }
  });

  it("motivi di rifiuto, fine partita e voci del bilancio", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      for (const v of Object.values(c.rifiuti)) expect(v.length, v).toBeLessThanOrEqual(colonne(F.menu));
      for (const v of Object.values(c.fineMotivo)) expect(v.length, v).toBeLessThanOrEqual(colonne(F.fine, 8));
      // ◇ capitale politico nel menu, e la credibilità di una minaccia nella finestra delle reazioni
      expect(fill(c.capitaleMenu, { v: "100", max: "100", mese: "30", costo: "100" }).length).toBeLessThanOrEqual(colonne(F.menu));
      expect(c.azioneRipetuta.length).toBeLessThanOrEqual(colonne(F.menu));
      expect(c.interessi.length).toBeLessThanOrEqual(12);
      expect(righe(fill(c.credibilita, { c: "100%", v: "0,5" }), colonne(F.dialogo, 8))).toBeLessThanOrEqual(2);
      for (const v of c.vociBilancio) expect(v.length, v).toBeLessThanOrEqual(COLONNE_VOCE_BILANCIO);
      for (const v of c.azioni) expect(v.length + 6, v).toBeLessThanOrEqual(Math.floor((F.menu.w - 8) / 2 / 8));
    }
  });

  it("i titoli delle finestre stanno nella barra del titolo, anche con i nomi più lunghi", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      expect(con(c.menuAzioni, l).length, c.menuAzioni).toBeLessThanOrEqual(colonneTitolo(F.menu));
      for (const who of Object.values(c.consiglieri)) {
        for (const w of who.nome.split(" ")) expect(w.length, w).toBeLessThanOrEqual(10);   // sotto il ritratto, senza toccare il testo
        expect(con(c.rapportoTitolo, l, { ruolo: who.ruolo }).length, who.ruolo).toBeLessThanOrEqual(colonneTitolo(F.consiglieri));
        expect(who.breve.length, who.breve).toBeLessThanOrEqual(9);
      }
      for (const t of [c.titoloReazione, c.titoloResa, c.titoloControspionaggio, c.confermaTitolo, c.nuovaTitolo, c.ricaricaTitolo]) {
        expect(t.length, t).toBeLessThanOrEqual(colonneTitolo(F.dialogo));
      }
      const controspionaggio = c.scelteControspionaggio.map((x) => x.replace("{p}", "100").replace("{costo}", "10"));
      for (const s of [...c.reazioni, ...c.scelteResa, ...c.scelteProposta, ...c.scelteConferma, ...controspionaggio]) {
        expect(s.length + 2, s).toBeLessThanOrEqual(colonne(F.dialogo, 8));
      }
    }
  });
});

/** Righe che occupa un testo a capo su `cols` colonne. */
const righe = (t: string, cols: number) => wrapText(t, cols).length;

describe.each(CATALOGHI)("i testi delle proposte di profondità stanno nelle finestre (%s)", (_paese, cat) => {
  const lunghi = nomiPiuLunghi();
  const con = (t: string, l: "it" | "en", extra: Record<string, string> = {}) =>
    fill(t, { ...parametri("paese", lunghi[l]), ...parametri("attore", lunghi[l]), ...parametri("teatro", lunghi[l]), ...extra });

  it("schermata iniziale: voci, valori fra ◄ e ► e spiegazioni su tre righe", () => {
    const colsSpiega = colonne(F.titolo, 16);
    const colsVoce = Math.floor((interno(F.titolo).w - 32 - CELL_W * (COLONNE_VALORE_TITOLO + 4)) / CELL_W);
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      for (const v of [c.vocePaese, c.voceAnno, c.voceSeme, c.voceDifficolta, c.voceStoria, c.voceDeriva, c.voceElezioni, c.voceDisastri, c.voceAgenda, c.voceTick]) {
        expect(v.length, v).toBeLessThanOrEqual(colsVoce);
      }
      for (const v of [...Object.values(c.paesiGiocabili).map((x) => x.nome), ...c.livelliDifficolta, ...c.livelliTick, ...c.livelliDeriva, c.storiaNessuna, c.si, c.no]) {
        expect(v.length, v).toBeLessThanOrEqual(COLONNE_VALORE_TITOLO);
      }
      const anni = { anno: "2026", anni: "1990, 2008, 2026" };
      for (const v of [...Object.values(c.paesiGiocabili).map((x) => x.spiega), ...Object.values(c.spiegaVoci), ...c.spiegaDifficolta, ...c.spiegaTick, ...c.spiegaDeriva]) {
        expect(righe(fill(v, anni), colsSpiega), v).toBeLessThanOrEqual(3);
      }
    }
  });

  it("titoli delle finestre nuove", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      const n = { n: "99" };
      for (const t of c.titoloPosta.split("|")) expect(fill(t, n).length, t).toBeLessThanOrEqual(colonneTitolo(F.posta));
      for (const t of c.guerreTitolo.split("|")) expect(fill(t, n).length, t).toBeLessThanOrEqual(colonneTitolo(F.guerre));
      expect(fill(c.rapportoAnno, { anno: "2026" }).length).toBeLessThanOrEqual(colonneTitolo(F.rapporto));
      expect(fill(c.agendaTitolo, n).length).toBeLessThanOrEqual(colonneTitolo(F.agenda));
      expect(fill(c.archivioImportanti, { n: "5.000" }).length).toBeLessThanOrEqual(colonneTitolo(F.archivio));
      expect(c.titoloAppello.length).toBeLessThanOrEqual(colonneTitolo(F.dialogo));
      expect(c.fineTitolo.length).toBeLessThanOrEqual(colonneTitolo(F.fine));
    }
  });

  it("finestre di scelta: reazioni con probabilità e costi, richiesta d'aiuto", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      // come in gioco.ts: etichetta allineata, probabilità, LER perso, rischio atomico
      const larga = Math.max(...c.reazioni.map((x) => x.length));
      const riga = `${"x".repeat(larga)} ${c.vetoBreve.padStart(4)}  LER -10%  ${fill(c.rischioAtomico, { p: "100%" })}`;
      expect(riga.length + 2, riga).toBeLessThanOrEqual(colonne(F.dialogo, 8));
      for (const s of c.scelteAppello) expect(s.length + 2, s).toBeLessThanOrEqual(colonne(F.dialogo, 8));
      const cols = colonne(F.dialogo, 8);
      expect(righe(con(c.testoAppello, l), cols)).toBeLessThanOrEqual(4);
      expect(righe(fill(c.spiegaAppello, { p: "100" }), cols)).toBeLessThanOrEqual(4);
      expect(righe(c.legendaReazione, cols)).toBeLessThanOrEqual(2);
      for (const e of Object.values(c.effettiProposta)) expect(righe(fill(c.seAccetti, { effetto: e }), cols), e).toBeLessThanOrEqual(3);
    }
  });

  it("un mondo che ricorda: chiamata degli alleati, embargo, scheda e rapporti", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      const cols = colonne(F.dialogo, 8);
      expect(c.titoloAlleanza.length).toBeLessThanOrEqual(colonneTitolo(F.dialogo));
      for (const s of c.scelteAlleanza) expect(s.length + 2, s).toBeLessThanOrEqual(colonne(F.dialogo, 8));
      const alleanza = Object.values(c.alleanze).reduce((a, b) => (b.length > a.length ? b : a));
      expect(righe(con(c.testoAlleanza, l), cols)).toBeLessThanOrEqual(3);
      expect(righe(fill(c.testoAlleanza2, { alleanza }), cols)).toBeLessThanOrEqual(3);
      for (const v of c.spiegaAlleanza) expect(righe(con(v, l, { n: "250.000", v: "10", ler: "10" }), cols), v).toBeLessThanOrEqual(3);
      // ◇ la richiesta di seguire chi guida l'alleanza, e la crisi di governo
      for (const s of [c.titoloCoalizione, c.titoloFiducia, c.titoloProtesta, c.titoloVicino]) expect(s.length, s).toBeLessThanOrEqual(colonneTitolo(F.dialogo));
      for (const s of [...c.scelteCoalizione, ...c.scelteFiducia, ...c.scelteProtesta, ...c.scelteVicino]) expect(s.length + 2, s).toBeLessThanOrEqual(colonne(F.dialogo, 8));
      for (const v of [con(c.testoCoalizione, l), fill(c.testoCoalizione2, { alleanza }), fill(c.testoFiducia, { v: "30" }), c.testoProtesta, ...c.spiegaProtesta.map((x) => fill(x, { c: "20", n: "100", v: "-10", ler: "-10" })),
        ...c.spiegaCoalizione.map((x) => con(x, l, { n: "250.000", v: "+2,5" })), ...c.spiegaFiducia.map((x) => fill(x, { c: "25", n: "100" }))]) {
        expect(righe(v, cols), v).toBeLessThanOrEqual(4);
      }
      // ◇ indire le elezioni
      expect(c.titoloVoto.length).toBeLessThanOrEqual(colonneTitolo(F.dialogo));
      for (const s of c.scelteVoto) expect(s.length + 2, s).toBeLessThanOrEqual(colonne(F.dialogo, 8));
      for (const v of [c.testoVoto, ...c.spiegaVoto]) expect(righe(fill(v, { n: "1.826", v: "100", c: "20", giu: "8", su: "4" }), cols), v).toBeLessThanOrEqual(4);
      for (const s of Object.values(c.rifiutiVoto)) expect(fill(s, { c: "20" }).length, s).toBeLessThanOrEqual(COLONNE_BARRA);
      expect(righe(con(c.confermaEmbargo, l, { v: "10,0%", noi: "0,1%" }), cols)).toBeLessThanOrEqual(3);
      for (const v of [c.alleanza, c.rapportiConNoi]) expect(v.length, v).toBeLessThanOrEqual(COLONNE_ETICHETTA_ELENCO - 1);
      for (const v of Object.values(c.alleanze)) expect(v.length + 3, v).toBeLessThanOrEqual(COLONNE_VALORE_ELENCO);
      for (const v of c.modiColore) expect(fill(c.coloriNotice, { modo: v }).length, v).toBeLessThanOrEqual(COLONNE_BARRA);
      // ogni evento della memoria ha la sua riga nel rapporto del segretario di Stato
      for (const k of ["action", "scandal", ...Object.keys(classicRules.memory.events)]) expect(c.rapporti, k).toHaveProperty(`stateDeed_${k}`);
      for (const a of generationRules.alliances) expect(c.alleanze, a.id).toHaveProperty(a.id);
    }
  });

  it("ogni evento storico ha i suoi testi, e stanno nella finestra di scelta", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      const storia = c.storia as Record<string, { titolo?: string; testo?: string; scelte?: Record<string, string>; esiti: Record<string, string> }>;
      expect(Object.keys(storia).sort()).toEqual(classicRules.history.events.map((e) => e.id).sort());
      for (const e of classicRules.history.events) {
        const t = storia[e.id]!;
        expect(Object.keys(t.esiti).sort(), e.id).toEqual(Object.keys(e.effects).sort());
        for (const x of Object.values(t.esiti)) expect(x.length, x).toBeLessThanOrEqual(84);     // due righe nel riquadro delle notizie
        if (e.choices.length === 1) continue;
        expect(t.titolo!.length, t.titolo).toBeLessThanOrEqual(colonneTitolo(F.dialogo));
        expect(righe(t.testo!, colonne(F.dialogo, 8)), e.id).toBeLessThanOrEqual(4);
        expect(Object.keys(t.scelte!)).toEqual(e.choices.map((x) => x.id));
        for (const x of e.choices) {
          const voce = x.cost ? fill(c.storiaCosto, { scelta: t.scelte![x.id]!, c: String(x.cost) }) : t.scelte![x.id]!;
          expect(voce.length + 2, voce).toBeLessThanOrEqual(colonne(F.dialogo, 8));
        }
      }
    }
  });

  it("guerra con il fronte: obiettivi, ordini, dati della barra", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      for (const s of c.scelteObiettivo) expect(s.length + 2, s).toBeLessThanOrEqual(colonne(F.dialogo, 8));
      for (const s of [...c.spiegaObiettivo.map((x) => fill(x, { f: "100" })), con(c.confermaLiberazione, l), con(c.confermaOccupante, l, { r: "100" })]) {
        expect(righe(s, colonne(F.dialogo, 8)), s).toBeLessThanOrEqual(3);
      }
      expect(righe(fill(c.ordiniGuerra, { a: "10", b: "10" }), colonne(F.guerre, 2))).toBeLessThanOrEqual(2);
      // tra la barra (8 colonne + 96 px) e l'andamento (72 px)
      const spazio = Math.floor((interno(F.guerre).w - 12 - 16 - 64 - 96 - 72 - 16) / CELL_W);
      for (const scopo of Object.values(c.obiettiviGuerra)) {
        expect(fill(c.fronteDati, { v: "100", scopo, r: "100" }).length, scopo).toBeLessThanOrEqual(spazio);
      }
      for (const s of Object.values(c.rifiutiGuerra)) expect(s.length, s).toBeLessThanOrEqual(COLONNE_BARRA);
      // i tre bottoni accanto a ▲, ▼ e Chiudi
      const bottoni = [c.bottoni.avanzaSvolta, fill(c.treguaBottone, { p: "95" }), c.rinforziBottone, "▲", "▼", c.bottoni.chiudi];
      expect(bottoni.reduce((n, b) => n + b.length * CELL_W + 18, 0)).toBeLessThanOrEqual(interno(F.guerre).w);
      for (const v of [c.voceOccupante, c.voceResistenza]) expect(v.length, v).toBeLessThanOrEqual(COLONNE_ETICHETTA_ELENCO - 1);
    }
  });

  it("posta diplomatica, rapporti annuali, agenda e sala della guerra", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      expect(c.testoPosta.length).toBeLessThanOrEqual(colonne(F.posta, 2));
      const a = c.annali;
      for (const v of [a.popolarita, a.pilNostro, a.pilMondo, a.pace, a.guerre, a.perNoi, a.regimi, a.atomiche, a.crisi,
        a.amici, a.nemici, a.nuoviAmici, a.nuoviNemici, a.amiciPerduti]) {
        expect(v.length, v).toBeLessThanOrEqual(COLONNE_ETICHETTA_ANNALI - 1);
      }
      // cause della popolarità su una riga (rientrata di due), con i valori a due cifre
      const cause = Object.values(a.causeNomi).map((x) => `${x} ▲10`).join(" · ");
      expect(cause.length + 2, cause).toBeLessThanOrEqual(colonne(F.rapporto, 2));
      // agenda: nome dell'obiettivo (senza il rivale) e valore stanno accanto
      for (const v of Object.values(c.obiettivi)) expect(fill(v, { rivale: "" }).length + 2, v).toBeLessThanOrEqual(colonne(F.agenda, 2) - 29);
      expect(fill(c.agendaValore, { v: "-100,5%", s: "-100,5%" }).length).toBeLessThanOrEqual(28);
      // sala della guerra: intestazioni delle colonne (larghe 12, 10, 12, 12) e spiegazione su due righe
      c.colonneGuerra.forEach((v, k) => expect(v.length, v).toBeLessThan([12, 10, 12, 12][k]!));
      expect(righe(c.spiegaSvolta, colonne(F.guerre, 2))).toBeLessThanOrEqual(2);
      for (const t of c.guerraTeatro.split("|")) expect(con(t, l, { n: "1.000" }).length, t).toBeLessThanOrEqual(colonne(F.guerre, 2));
    }
  });

  it("aiuto (H), guida e barra in alto", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      // le righe dell'aiuto: tasto in 13 colonne, descrizione nel resto; sotto, due righe sul LER
      const colsAiuto = Math.floor((interno(F.aiuto).w - 12) / CELL_W);
      for (const [tasto, descr] of Object.values(c.comandi)) {
        expect(tasto!.length, tasto).toBeLessThan(13);
        expect(descr!.length, descr).toBeLessThanOrEqual(colsAiuto - 13);
      }
      expect(righe(c.spiegaLer, colsAiuto)).toBeLessThanOrEqual(2);
      for (const p of c.guida) expect(righe(fill(p.testo, { anno: "2026" }), colonne(F.guida, 8)), p.titolo).toBeLessThanOrEqual(10);
      // barra in alto, nel caso peggiore senza l'avviso di salvataggio: spazi di due e data corta
      const segmenti = [fill(c.giorniElezioni, { n: "1.461" }), fill(c.popolarita, { v: "100%" }), fill(c.paceBarra, { v: "10,0", d: "▲" }), "31/12/2026"];
      expect(segmenti.reduce((n, x) => n + x.length + 2, c.titolo.length)).toBeLessThanOrEqual(COLONNE_BARRA);
    }
  });
});

describe("somme di denaro", () => {
  it("inglese con il simbolo davanti, italiano con mld e mln", () => {
    expect(formatMoney(1.2e9, "en")).toBe("$1.2B");
    expect(formatMoney(5.2e12, "en")).toBe("$5.2T");
    expect(formatMoney(50e6, "en")).toBe("$50M");
    expect(formatMoney(-132e9, "en")).toBe("-$132B");
    expect(formatMoney(1.2e9, "it")).toBe("1,2 mld $");
    expect(formatMoney(50e6, "it")).toBe("50 mln $");
    expect(formatMoney(21.4e12, "it")).toBe("21.400 mld $");
  });
});

describe("nomi inglesi dei paesi", () => {
  it("ogni paese della tabella italiana ha il suo nome inglese, unico", () => {
    const codes = Object.keys(paesiIt);
    expect(codes.filter((c) => !(c in paesiEn))).toEqual([]);
    const names = Object.values(paesiEn).map((v) => v.nome);
    expect(new Set(names).size).toBe(names.length);
  });

  it("forme con e senza articolo", () => {
    expect(formeEn(voceEn("US"), "US")).toMatchObject({ nome: "United States", il: "the United States", di: "of the United States", in: "in the United States" });
    expect(formeEn(voceEn("CH"), "CH")).toMatchObject({ il: "China", a: "to China", da: "from China" });
    expect(formeEn(voceEn("RP"), "RP").il).toBe("the Philippines");
    expect(formeEn(voceEn("SUHH"), "SUHH").il).toBe("the Soviet Union");
    expect(formeEn(voceEn("KN"), "KN").nome).toBe("North Korea");
  });

  it("nomi dell'epoca: Zaire, Swaziland, Macedonia", () => {
    expect(forme(voce("CG", 1990), "CG").in).toBe("nello Zaire");
    expect(forme(voce("CG", 2000), "CG").nome).toBe("RD del Congo");
    expect(formeEn(voceEn("WZ", 2010), "WZ").nome).toBe("Swaziland");
    expect(formeEn(voceEn("WZ", 2018), "WZ").nome).toBe("Eswatini");
    expect(forme(voce("MK", 1995), "MK").di).toBe("della Macedonia");
    expect(forme(voce("MA"), "MA").di).toBe("del Madagascar");
    expect(forme(voce("MA"), "MA").in).toBe("in Madagascar");
  });
});
