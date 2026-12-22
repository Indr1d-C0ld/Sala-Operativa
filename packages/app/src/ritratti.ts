/**
 * Ritratti dei consiglieri: 64×64 indicizzati sulla palette del gioco, raffinati a 128×128 quando si
 * caricano (`refine2x`); nelle riunioni si vede il volto dall'originale. Quelli americani stanno in
 * public/consiglieri/<id>.bin, quelli degli altri paesi in public/consiglieri/<paese>/<id>.bin.
 */
import { ADVISORS, type AdvisorId } from "@melchior/core";
import { RAMP, refine2x } from "@melchior/ui";
import { S, fb, font, theme } from "./stato.js";

const FILE = 64;
export const PORTRAIT = 128;
export const FACE = 48;
/** ◇ Paesi con i ritratti già disegnati; per gli altri si vedono le iniziali. */
const CON_RITRATTI = ["US", "IT", "UK", "CH", "RS"];
type Serie = Partial<Record<AdvisorId, Uint8Array>>;
const serie: Record<string, { ritratti: Serie; volti: Serie }> = {};
const nostri = () => serie[S.paese] ?? { ritratti: {}, volti: {} };

export async function carica(paese = "US"): Promise<void> {
  if (serie[paese] || !CON_RITRATTI.includes(paese)) return;
  const portraits: Serie = {};
  const volti: Serie = {};
  serie[paese] = { ritratti: portraits, volti };
  await Promise.all(ADVISORS.map(async (id) => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}consiglieri/${paese === "US" ? "" : `${paese}/`}${id}.bin`);
      if (!r.ok) return;
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes.length !== FILE * FILE) return;
      portraits[id] = refine2x(bytes, FILE);
      volti[id] = volto(bytes);
    } catch {
      // nessun ritratto: resta il riquadro con le iniziali
    }
  }));
}

/** Volto ritagliato dal ritratto: centrato in orizzontale, dal bordo superiore; testa e colletto. */
function volto(img: Uint8Array): Uint8Array {
  const ox = (FILE - FACE) / 2, oy = 4;
  const face = new Uint8Array(FACE * FACE);
  for (let r = 0; r < FACE; r++) face.set(img.subarray((oy + r) * FILE + ox, (oy + r) * FILE + ox + FACE), r * FACE);
  return face;
}

export const haRitratto = (who: AdvisorId): boolean => nostri().ritratti[who] !== undefined;

export function drawPortrait(who: AdvisorId, x: number, y: number): void {
  const img = nostri().ritratti[who];
  fb.bevel(x - 2, y - 2, PORTRAIT + 4, PORTRAIT + 4, theme.windowLight, theme.windowDark, true);
  if (img) {
    fb.blit(img, PORTRAIT, PORTRAIT, x, y);
    return;
  }
  fb.ditherRect(x, y, PORTRAIT, PORTRAIT, RAMP.steel + 3, RAMP.steel + 5, 8);
  const initials = S.testi.consiglieri[who].nome.split(" ").map((w) => w[0]).join("");
  font.draw(fb, initials, x + (PORTRAIT - 8 * initials.length) / 2, y + PORTRAIT / 2 - 8, theme.textHighlight);
}

/** Il volto, per i pareri della riunione di gabinetto. */
export function drawFace(who: AdvisorId, x: number, y: number): void {
  const face = nostri().volti[who];
  if (!face) return;
  fb.bevel(x - 1, y - 1, FACE + 2, FACE + 2, theme.windowLight, theme.windowDark, true);
  fb.blit(face, FACE, FACE, x, y);
}
