import { describe, expect, it } from "vitest";
import { ellipsize, layoutText, wrapText } from "../src/text.js";

describe("testo nelle aree", () => {
  it("va a capo fra le parole e spezza le parole troppo lunghe", () => {
    expect(wrapText("uno due tre quattro", 8)).toEqual(["uno due", "tre", "quattro"]);
    expect(wrapText("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });

  it("con un massimo di righe l'ultima finisce con i puntini", () => {
    expect(wrapText("uno due tre quattro cinque", 8, 2)).toEqual(["uno due", "tre qua…"]);
  });

  it("taglia una riga con i puntini contando i caratteri, non i byte", () => {
    expect(ellipsize("Città", 5)).toBe("Città");
    expect(ellipsize("Repubblica Democratica", 10)).toBe("Repubblic…");
  });

  it("l'altezza dell'area limita le righe", () => {
    expect(layoutText({ x: 0, y: 0, w: 64, h: 32 }, "una due tre quattro cinque sei sette")).toHaveLength(2);
    expect(layoutText({ x: 0, y: 0, w: 64 }, "una due tre quattro", { mode: "ellipsis" })).toEqual(["una due…"]);
  });
});
