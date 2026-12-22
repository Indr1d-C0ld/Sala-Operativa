/**
 * Build dell'app. L'unica aggiunta scrive sw.js, il service worker per giocare senza rete, con
 * l'elenco dei file di questa build e la loro impronta.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

/** Scenari e musica si scaricano dopo, in secondo piano: il gioco parte anche senza. */
const DOPO = /^(scenarios|musica)\//;
/** File che servono solo a chi condivide il link o al server. */
const FUORI = new Set(["sw.js", "version.json", "anteprima.png"]);

export type FileRete = [percorso: string, impronta: string, subito: 0 | 1];

export function elencoFile(dir: string): FileRete[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(dir.length + 1).replaceAll("\\", "/"))
    .filter((p) => !FUORI.has(p))
    .sort()
    .map((p) => [p, createHash("sha256").update(readFileSync(join(dir, p))).digest("hex").slice(0, 16), DOPO.test(p) ? 0 : 1]);
}

export function serviceWorker(modello: string, elenco: FileRete[]): string {
  const segno = "const ELENCO = [];";
  if (!modello.includes(segno)) throw new Error("sw.js: manca il segno dell'elenco");
  return modello.replace(segno, () => `const ELENCO = ${JSON.stringify(elenco)};`);
}

function senzaRete(): Plugin {
  let dist = "";
  return {
    name: "senza-rete",
    apply: "build",
    configResolved(c) {
      dist = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      writeFileSync(join(dist, "sw.js"), serviceWorker(readFileSync(resolve(import.meta.dirname, "sw.js"), "utf8"), elencoFile(dist)));
    },
  };
}

export default defineConfig({ plugins: [senzaRete()] });
