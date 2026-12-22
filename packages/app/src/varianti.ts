/**
 * ◇ I testi del paese guidato. Il catalogo di base (testi/it.json, en.json) parla degli Stati Uniti;
 * per un altro paese gli si sovrappone la sua variante (testi/varianti/<paese>.<lingua>.json), che
 * contiene solo le frasi diverse: cariche, parlamento o partito, servizi segreti, legge di bilancio. Le voci
 * di un elenco si indicano con la loro posizione ("guida": { "0": … }).
 */
import varChEn from "./testi/varianti/CH.en.json";
import varChIt from "./testi/varianti/CH.it.json";
import varItEn from "./testi/varianti/IT.en.json";
import varItIt from "./testi/varianti/IT.it.json";
import varRsEn from "./testi/varianti/RS.en.json";
import varRsIt from "./testi/varianti/RS.it.json";
import varUkEn from "./testi/varianti/UK.en.json";
import varUkIt from "./testi/varianti/UK.it.json";
import { CATALOGHI, type Lingua, type Testi } from "./i18n.js";

export interface Variante { [chiave: string]: string | Variante }
export const VARIANTI: Record<string, Record<Lingua, Variante>> = {
  IT: { it: varItIt, en: varItEn },
  UK: { it: varUkIt, en: varUkEn },
  CH: { it: varChIt, en: varChEn },
  RS: { it: varRsIt, en: varRsEn },
};

/** Copia di `base` con le frasi di `v` al posto delle sue. */
export function unisci<T>(base: T, v: Variante): T {
  const out = (Array.isArray(base) ? [...base] : { ...base }) as Record<string, unknown>;
  for (const [k, x] of Object.entries(v)) out[k] = typeof x === "string" ? x : unisci(out[k], x);
  return out as T;
}

const pronti = new Map<string, Testi>();
/** Il catalogo di una lingua con le frasi del paese guidato. */
export function testiDi(l: Lingua, paese: string): Testi {
  const v = VARIANTI[paese]?.[l];
  if (!v) return CATALOGHI[l];
  const chiave = `${paese}.${l}`;
  let t = pronti.get(chiave);
  if (!t) pronti.set(chiave, (t = unisci(CATALOGHI[l], v)));
  return t;
}
