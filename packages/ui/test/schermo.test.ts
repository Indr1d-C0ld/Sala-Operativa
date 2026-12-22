import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { Framebuffer, HEIGHT, RAMP, WIDTH, defaultPalette, refine2x, renderGlobe, type MapRaster } from "../src/index.js";

const mappa = (nome: string) => readFileSync(resolve(import.meta.dirname, "../../app/public/mappa", nome));

describe("schermo e palette", () => {
  it("lo schermo è 960×540, in 16:9", () => {
    expect([WIDTH, HEIGHT]).toEqual([960, 540]);
    expect(WIDTH / HEIGHT).toBeCloseTo(16 / 9);
    expect(new Framebuffer().pixels.length).toBe(960 * 540);
  });

  it("la palette usa tutti i 256 posti, senza rampe sovrapposte", () => {
    const p = defaultPalette();
    const colori = new Set(Array.from({ length: 256 }, (_, k) => p.slice(k * 3, k * 3 + 3).join()));
    expect(colori.size).toBeGreaterThanOrEqual(255);          // il nero c'è due volte: sfondo e primo grigio
    expect(new Set(Object.values(RAMP)).size).toBe(16);
  });

  it("gli script delle immagini usano la stessa palette (tools/palette.py)", () => {
    let testo: string;
    try {
      testo = execFileSync("python3", ["-c", "from palette import tavola; print(','.join(str(x) for x in tavola().ravel()))"],
        { cwd: resolve(import.meta.dirname, "../../../tools"), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return;                                                 // senza Python o NumPy (la CI) non c'è nulla da confrontare
    }
    expect(testo.trim().split(",").map(Number)).toEqual([...defaultPalette()]);
  });
});

describe("carta del mondo", () => {
  const meta = JSON.parse(mappa("carta.json").toString()) as Omit<MapRaster, "pixels">;
  const pixels = new Uint8Array(mappa("carta.bin")), relief = new Uint8Array(mappa("rilievo.bin"));

  it("è larga quanto lo schermo, e il rilievo ha gli stessi pixel", () => {
    expect([meta.width, meta.height]).toEqual([960, 481]);
    expect(pixels.length).toBe(960 * 481);
    expect(relief.length).toBe(pixels.length);
  });

  it("il mare prende solo i colori del mare", () => {
    expect(relief.every((c, k) => pixels[k] !== 0 || (c >= RAMP.sea && c < RAMP.sea + 16))).toBe(true);
  });

  it("il globo sta nel suo cerchio e mostra il paese in evidenza", () => {
    const g = renderGlobe({ ...meta, pixels, relief }, 60, 12, 34, meta.tiles.indexOf("IT"));
    expect(g.size).toBe(132);
    expect(g.pixels[0]).toBe(0);
    expect(g.pixels.some((c) => c === RAMP.amber + 15 || c === RAMP.amber + 14)).toBe(true);
    const mezzo = 66;
    g.pixels.forEach((c, k) => { if (c) expect(Math.hypot((k % 132) + 0.5 - mezzo, Math.floor(k / 132) + 0.5 - mezzo)).toBeLessThan(67); });
  });
});

describe("ritratti raffinati", () => {
  it("raddoppia il lato e non tocca le campiture piatte", () => {
    const piatto = new Uint8Array(16).fill(RAMP.sand + 9);
    expect([...refine2x(piatto, 4)]).toEqual(Array(64).fill(RAMP.sand + 9));
  });
});
