/**
 * Gioco senza rete: registra il service worker (sw.js, scritto dalla build), che tiene nel browser
 * tutti i file del gioco. Gli scenari e la musica si scaricano in secondo piano dopo il resto; con il
 * risparmio dati attivo solo quando servono. Una versione nuova aspetta che la scelga il giocatore
 * (o che il gioco venga chiuso), così non cambia nulla a metà partita.
 */
import { R } from "./pila.js";

export const rete = {
  /** Tutti i file sono nel browser: si gioca anche senza rete, da qualunque anno. */
  pronta: false,
  /** Percentuale già scaricata, o null se non si sa. */
  scaricati: null as number | null,
  nuovaVersione: null as ServiceWorker | null,
};

let ricarica = false;
/** Passa alla versione nuova: il service worker prende il comando e la pagina si ricarica. */
export function aggiorna(): void {
  ricarica = true;
  rete.nuovaVersione?.postMessage("attiva");
}

function segui(sw: ServiceWorker): void {
  const guarda = () => {
    // alla prima visita non c'è una versione vecchia da sostituire
    if (sw.state !== "installed" || !navigator.serviceWorker.controller) return;
    rete.nuovaVersione = sw;
    R.ridisegna();
  };
  sw.addEventListener("statechange", guarda);
  guarda();
}

export async function registraRete(): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;
  sw.addEventListener("message", (e: MessageEvent<unknown>) => {
    const m = e.data as { fatti?: unknown; totale?: unknown } | null;
    if (typeof m?.fatti !== "number" || typeof m.totale !== "number" || !m.totale) return;
    rete.pronta = m.fatti >= m.totale;
    rete.scaricati = Math.floor((100 * m.fatti) / m.totale);
    R.ridisegna();
  });
  sw.addEventListener("controllerchange", () => {
    if (ricarica) location.reload();
  });
  try {
    const reg = await sw.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" });
    if (reg.waiting) segui(reg.waiting);
    reg.addEventListener("updatefound", () => {
      if (reg.installing) segui(reg.installing);
    });
    const attivo = (await sw.ready).active;
    const risparmio = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    attivo?.postMessage(risparmio ? "stato" : "completa");
  } catch {
    // browser o server che non lo permettono: si gioca con la rete
  }
}
