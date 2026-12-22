import type { Rules } from "../rules.js";
import type { WorldState } from "../types.js";

/**
 * ◇ Memoria diplomatica (`rules.memory`, fase 2 della revisione del 22 dicembre 2026). Ogni paese
 * ha un'opinione degli altri, da −100 (rancore) a +100 (fiducia): si muove con quello che gli
 * altri gli fanno e sfuma col tempo. `WorldState.memory` conserva solo le opinioni diverse da
 * zero; senza (regola spenta, scenari originali) le relazioni sono quelle dell'originale.
 */
const key = (a: number, b: number): number => a * 1000 + b;

/** Che cosa `a` pensa di `b`, −100…+100. */
export function opinion(w: WorldState, a: number, b: number): number {
  return w.memory?.[key(a, b)] ?? 0;
}

/** Sposta l'opinione che `a` ha di `b`; più è già estrema, meno si muove nella stessa direzione. */
export function shiftOpinion(w: WorldState, a: number, b: number, delta: number): void {
  if (!w.memory || a === b || !delta) return;
  const v = opinion(w, a, b);
  const room = v * delta > 0 ? 1 - Math.abs(v) / 100 : 1;
  w.memory[key(a, b)] = Math.min(100, Math.max(-100, v + delta * room));
}

/** Livelli di relazione in più o in meno per la memoria reciproca: il rancore pesa più della fiducia. */
export function memoryShift(w: WorldState, rules: Rules, a: number, b: number): number {
  if (!w.memory) return 0;
  const x = opinion(w, a, b);
  const y = opinion(w, b, a);
  const m = rules.memory;
  const v = m.worstWeight * Math.min(x, y) + (1 - m.worstWeight) * Math.max(x, y);
  return Math.max(-m.maxShift, Math.min(m.maxShift, Math.trunc(v / m.perLevel)));
}

/** Fine mese: la fiducia e, più piano, il rancore sfumano. */
export function fadeMemory(w: WorldState, rules: Rules): void {
  if (!w.memory) return;
  for (const k of Object.keys(w.memory)) {
    const v = w.memory[+k]!;
    const next = v * (v > 0 ? rules.memory.trustFade : rules.memory.grudgeFade);
    if (Math.abs(next) < 0.5) delete w.memory[+k];
    else w.memory[+k] = next;
  }
}

/** Un governo nuovo eredita solo una parte dei rancori e delle amicizie, i suoi e quelli degli altri verso di lui. */
export function forgetRegime(w: WorldState, rules: Rules, i: number): void {
  if (!w.memory) return;
  for (const k of Object.keys(w.memory)) {
    if (Math.floor(+k / 1000) === i || +k % 1000 === i) w.memory[+k]! *= rules.memory.regimeKeep;
  }
}

/** Quanto pesa sull'opinione del bersaglio un'azione subita, riuscita o fallita. */
export function actionMemory(rules: Rules, code: number, success: boolean): number {
  const e = rules.memory.actions[code];
  return e ? e[success ? 0 : 1] : 0;
}
