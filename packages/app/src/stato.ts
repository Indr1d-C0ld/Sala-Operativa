/**
 * Stato condiviso dalle schermate: lingua e testi, partita in corso, paese scelto, risorse di
 * disegno e suoni d'interfaccia. Le schermate lo leggono e lo cambiano; main.ts lo collega al
 * browser.
 */
import { actionThreshold, occupationOf, type Difficulty, type ScenarioPack, type Simulation } from "@melchior/core";
import { classicRules } from "@melchior/data";
import { BitmapFont, DEFAULT_THEME, Framebuffer, ITALIAN_CHARSET } from "@melchior/ui";
import { GameAudio, type SoundName } from "./audio.js";
import { formatMoney, formatPct, formatiDi, linguaIniziale, ricordaLingua, type Formati, type Lingua, type Testi } from "./i18n.js";
import { breve, forme, formeEn, parametri, voce, voceEn, type Forme } from "./paesi.js";
import { testiDi } from "./varianti.js";

type PackCountry = ScenarioPack["countries"][number];

/**
 * Le scelte della schermata iniziale. I campi facoltativi mancano nei salvataggi più vecchi:
 * `completaSetup` li riempie con i valori predefiniti.
 */
export interface Setup {
  year: number; seed: number; drift: number; elections: boolean; disasters?: boolean;
  /** ◇ Difficoltà (pace iniziale e ritmo delle crisi). */
  difficulty?: Difficulty;
  /** ◇ Storia scritta: la sceneggiatura dell'anno, se c'è. */
  storia?: boolean;
  /** ◇ Agenda presidenziale. */
  agenda?: boolean;
  /** ◇ Tick di guerra settimanale, come nell'originale. */
  classicWarTick?: boolean;
  /** ◇ Paese guidato (codice del Factbook, `rules.nations`); predefinito: gli Stati Uniti. */
  paese?: string;
}
export const DRIFT_LEVELS = [0, 0.15, 0.35, 0.6, 1];
export const randomSeed = (): number => Math.floor(Math.random() * 1_000_000);

/** Setup con tutti i campi: per i salvataggi vecchi valgono i valori predefiniti. */
export function completaSetup(s: Setup): Required<Setup> {
  const difficulty = s.difficulty ?? "historical";
  return {
    ...s, disasters: s.disasters ?? true, difficulty, storia: s.storia ?? classicRules.difficulty[difficulty].script,
    agenda: s.agenda ?? false, classicWarTick: s.classicWarTick ?? false, paese: s.paese ?? "US",
  };
}

const lingua0 = linguaIniziale();
export const S = {
  lingua: lingua0 as Lingua,
  /** Paese guidato, a cui si adattano i testi: quello della partita o, nella schermata iniziale, quello scelto. */
  paese: "US",
  testi: testiDi(lingua0, "US") as Testi,
  f: formatiDi(lingua0) as Formati,
  pack: null as ScenarioPack | null,
  sim: null as Simulation | null,
  names: [] as string[],
  /** Nomi corti per schede, elenchi ed etichette. */
  brevi: [] as string[],
  nameForms: [] as Forme[],
  /** Indici dei paesi ordinati per PIL; `selected` è una posizione in questo elenco. */
  order: [] as number[],
  selected: 0,
  view: "mappa" as "elenco" | "mappa",
  colorMode: 0,                    // 0 ideologia, 1 squadre, 2 regioni, 3 rapporti con noi
  hovered: -1,
  setup: completaSetup({ year: 1990, seed: randomSeed(), drift: 0, elections: true }) as Setup,
  /** Le scelte con cui è nata la partita in corso (`setup` cambia mentre si prepara la prossima). */
  setupPartita: null as Setup | null,
  /** Avviso nella barra in basso, fino al prossimo comando. */
  notice: "",
  /** L'ultimo salvataggio automatico non è riuscito: lo si ricorda nella barra in alto. */
  saveFailed: false,
};

export const fb = new Framebuffer();
export const font = BitmapFont.fromSystemFont(ITALIAN_CHARSET);
export const theme = DEFAULT_THEME;
export const audio = new GameAudio(import.meta.env.BASE_URL);

/** Paese scelto (indice nel mondo), se c'è. */
export const scelto = (): number | undefined => S.order[S.selected];

/** Passa all'altra lingua: catalogo, formati, nomi dei paesi; la scelta resta nel browser. */
export function setLingua(l: Lingua): void {
  S.lingua = l;
  S.testi = testiDi(l, S.paese);
  S.f = formatiDi(l);
  document.documentElement.lang = l;
  ricordaLingua(l);
  if (S.pack) computeNames(S.pack);
}

/** ◇ Adatta i testi al paese guidato (cariche, parlamento, servizi segreti). */
export function setPaese(paese: string): void {
  S.paese = paese;
  S.testi = testiDi(S.lingua, paese);
}

/** Nome del paese nella lingua scelta: dalla tabella; per un codice che non c'è, da Intl o dal Factbook. */
function countryName(c: PackCountry, anno: number): string {
  const v = S.lingua === "it" ? voce(c.code, anno)?.nome : voceEn(c.code, anno)?.nome;
  if (v) return v;
  try {
    const n = c.iso2 ? S.f.regioni.of(c.iso2) : undefined;
    if (n && n !== c.iso2) return n;
  } catch {
    // codice ISO non riconosciuto: si usa il nome del Factbook
  }
  return c.name;
}

/**
 * Nomi dei paesi del pacchetto, con articoli e preposizioni della lingua scelta e con i nomi
 * dell'anno della partita (Zaire, Swaziland, Macedonia).
 */
export function computeNames(p: ScenarioPack): void {
  const anno = S.sim?.date.getUTCFullYear() ?? p.year;
  // ◇ con la storia i paesi nascono e cambiano: comandano quelli del mondo, non quelli del pacchetto
  const noti = new Map(p.countries.map((c) => [c.code, c]));
  const elenco: PackCountry[] = S.sim
    ? S.sim.world.countries.map((c) => noti.get(c.key) ?? ({ code: c.key, name: c.name } as PackCountry)) : p.countries;
  S.nameForms = elenco.map((c) => (S.lingua === "it"
    ? forme(voce(c.code, anno), countryName(c, anno))
    : formeEn(voceEn(c.code, anno), countryName(c, anno))));
  S.names = S.nameForms.map((f) => f.nome);
  S.brevi = S.nameForms.map((f) => f.breve);
}

/** Parametri di testo di un paese ({radice}, {radice_il}, {radice_di}, …), vuoti se manca. */
export const np = (radice: string, i?: number): Record<string, string> =>
  parametri(radice, i !== undefined && i >= 0 ? S.nameForms[i] : undefined);
/** Come `np`, con i nomi corti: per i titoli delle finestre. */
export const npBreve = (radice: string, i?: number): Record<string, string> => {
  const f = i !== undefined && i >= 0 ? S.nameForms[i] : undefined;
  return parametri(radice, f ? breve(f) : undefined);
};
export const nome = (i?: number): string => (i !== undefined && i >= 0 ? S.names[i] ?? "" : "");
export const nomeBreve = (i?: number): string => (i !== undefined && i >= 0 ? S.brevi[i] ?? "" : "");

export const num = (x: number): string => S.f.num.format(x);
export const money = (x: number | null): string => (x === null ? S.testi.nd : formatMoney(x, S.lingua));
export const pct = (x: number): string => formatPct(x, S.lingua);

/** Nome dell'ideologia (lettera delle regole) e della regione (indice) nella lingua scelta. */
export const ideologyName = (letter: string): string =>
  (S.testi.ideologie as Record<string, string>)[letter] ?? classicRules.ideologies.find((x) => x.letter === letter)?.name ?? S.testi.nd;
export const regionName = (r: { id: number; name: string }): string => S.testi.regioni[r.id] ?? r.name;

export function sortCountries(): void {
  const sim = S.sim;
  if (!sim) return;
  const cs = sim.world.countries;
  const keep = scelto();
  S.order = cs.map((_, i) => i).sort((a, b) => cs[b]!.econPower - cs[a]!.econPower);
  if (keep !== undefined) S.selected = Math.max(0, S.order.indexOf(keep));
}

/** Probabilità di successo in % (la soglia S vale su un tiro 1..100), o null se non si tira. */
export function chance(code: number, target: number): number | null {
  const sim = S.sim;
  if (!sim) return null;
  // ◇ su un paese occupato: il ritiro dipende dall'occupante, le armi alla resistenza arrivano sempre
  if (!sim.world.countries[target]!.econPower && occupationOf(sim.world, target)) return code === 17 ? sim.withdrawalChance(target) : null;
  const s = actionThreshold(sim.world, classicRules, sim.player, target, code);
  return s === null ? null : Math.round(Math.min(Math.max(s * sim.actionOdds(code, target) - 1, 0), 100));
}

// ---- suoni d'interfaccia ----
let uiSound: { name: SoundName; volume: number; rate: number } | null = null;
const UI_VOLUME: Partial<Record<SoundName, number>> = { cursore: 0.45, clic: 0.5, regola: 0.5, apri: 0.6, chiudi: 0.6 };
/** Suono d'interfaccia per il comando in corso; l'ultimo scelto vince. `rate` lo intona. */
export function ui(name: SoundName, rate = 1): void {
  uiSound = { name, volume: UI_VOLUME[name] ?? 0.7, rate };
}
/** Prende (e azzera) il suono d'interfaccia in attesa. */
export function prendiSuono(): typeof uiSound {
  const s = uiSound;
  uiSound = null;
  return s;
}

/** ◇ Nome, sigla e presentazione di un paese che si può guidare. */
export const paeseGiocabile = (code: string): { nome: string; sigla: string; spiega: string } | undefined =>
  (S.testi.paesiGiocabili as Record<string, { nome: string; sigla: string; spiega: string }>)[code];
