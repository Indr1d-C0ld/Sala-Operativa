import { describe, expect, it } from "vitest";
import { cmdDiTasto } from "../src/input.js";

const tasto = (key: string, o: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; repeat: boolean }> = {}) =>
  cmdDiTasto({ key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...o });

describe("tasti e comandi", () => {
  it("traduce i tasti in comandi", () => {
    expect(tasto("Enter")).toBe("ok");
    expect(tasto(" ")).toBe("giorno");
    expect(tasto("A")).toBe("azioni");
    expect(tasto("?")).toBe("aiuto");
    expect(tasto("3")).toBe("consigliere3");
    expect(tasto("W")).toBe("guerre");
    expect(tasto("o")).toBe("agenda");
    expect(tasto("f")).toBe("filtro");
  });

  it("Invio tenuto premuto non conferma; le frecce e Spazio si ripetono", () => {
    expect(tasto("Enter", { repeat: true })).toBe("ripetuto");
    expect(tasto("a", { repeat: true })).toBe("ripetuto");
    expect(tasto("ArrowDown", { repeat: true })).toBe("giu");
    expect(tasto(" ", { repeat: true })).toBe("giorno");
  });

  it("con Ctrl, Cmd o Alt e per i tasti che il gioco non usa il tasto resta al browser", () => {
    expect(tasto("r", { ctrlKey: true })).toBeNull();
    expect(tasto("+", { metaKey: true })).toBeNull();
    expect(tasto("F5", { altKey: true })).toBeNull();
    expect(tasto("F12")).toBeNull();
    expect(tasto("q")).toBeNull();
  });
});
