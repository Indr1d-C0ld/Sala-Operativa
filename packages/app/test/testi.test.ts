import { describe, expect, it } from "vitest";
import it_ from "../src/testi/it.json";
import en from "../src/testi/en.json";
import paesiIt from "../src/testi/paesi.json";
import paesiEn from "../src/testi/paesi.en.json";
import { breve, forme, formeEn, parametri, voce, voceEn, type Forme } from "../src/paesi.js";
import { fill } from "../src/testo.js";
import { formatMoney, plurale } from "../src/i18n.js";
import {
  COLONNE_BARRA, COLONNE_ETICHETTA_ELENCO, COLONNE_NOME_ELENCO, COLONNE_SCHEDA, COLONNE_VALORE_ELENCO, COLONNE_VOCE_BILANCIO, F, colonne, colonneTitolo,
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
        "aiutoDialogo", "aiutoAiuto", "aiutoArchivio", "aiutoGuida", "salvataggioFallito"] as const) {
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

describe("i testi stanno nelle finestre", () => {
  const cat = { it: it_, en };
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
      for (const v of [c.pil, c.pilProCapite, c.popolazione, c.crescitaPil, c.spesaMilitare, c.truppe, c.influenza, c.ideologia,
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
      for (const v of c.vociBilancio) expect(v.length, v).toBeLessThanOrEqual(COLONNE_VOCE_BILANCIO);
      for (const v of c.azioni) expect(v.length + 6, v).toBeLessThanOrEqual(Math.floor((F.menu.w - 8) / 2 / 8));
    }
  });

  it("i titoli delle finestre stanno nella barra del titolo, anche con i nomi più lunghi", () => {
    for (const l of ["it", "en"] as const) {
      const c = cat[l];
      expect(con(c.menuAzioni, l).length, c.menuAzioni).toBeLessThanOrEqual(colonneTitolo(F.menu));
      for (const who of Object.values(c.consiglieri)) {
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
