import type { Newborn } from "@melchior/core";
import dati from "./nascite.json" with { type: "json" };

/** ◇ Stati che possono nascere in una partita: scritti da `npm run nascite` (tools/nascite.ts). */
export const nascite: Newborn[] = dati;
