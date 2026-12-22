#!/usr/bin/env python3
"""
I sette consiglieri italiani, ricavati dai candidati PixelLab mai usati per quelli americani.

Ogni ritratto parte da un candidato con un'altra posa (data/sources/consiglieri/candidati/) e ne
cambia carnagione, capelli, abiti e qualche dettaglio, sempre con i colori della palette del gioco.
Scrive data/sources/consiglieri/IT/<id>.png; poi `python3 tools/build_portraits.py IT` li converte.

Uso: python3 tools/build_portraits_it.py
"""
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.argv = sys.argv[:1]
import build_portraits as b  # noqa: E402

PAL = b.palette()
GRIGIO, VERDE, AMBRA, ROSSO, BLU, CIANO, MARRONE, OLIVA, VIOLA = range(16, 160, 16)
FONDO = BLU + 4


def candidato(nome, specchio=False):
    i = b.quantize(b.load(b.SRC / "candidati" / f"{nome}.png"), PAL).copy()
    return i[:, ::-1].copy() if specchio else i


def zona(*poligoni):
    """Maschera 64×64 dall'unione di poligoni [(x, y), …]."""
    m = Image.new("1", (64, 64))
    d = ImageDraw.Draw(m)
    for p in poligoni:
        d.polygon(p, fill=1, outline=1)
    return np.asarray(m).copy()


def rampa(i, r):
    return (i >= r) & (i < r + 16)


def macchia(i, semi, colori, dove=None):
    """Zona connessa (4 vicini) dai punti `semi`, sui soli `colori`."""
    ok = np.isin(i, list(colori)) & (True if dove is None else dove)
    m = np.zeros((64, 64), bool)
    coda = [(x, y) for x, y in semi if ok[y, x]]
    while coda:
        x, y = coda.pop()
        if m[y, x]:
            continue
        m[y, x] = True
        coda += [(u, v) for u, v in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)) if 0 <= u < 64 and 0 <= v < 64 and ok[v, u] and not m[v, u]]
    return m


def punti(i, colore, xs):
    for x, y in xs:
        i[y, x] = colore


def bordo(m):
    """Pixel della maschera che toccano l'esterno."""
    p = np.pad(m, 1)
    return m & ~(p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:])


def cornice(i, n=1):
    """Toglie il filetto chiaro lungo i bordi di alcuni candidati."""
    for k in range(n):
        for riga in (i[k], i[63 - k], i[:, k], i[:, 63 - k]):
            riga[rampa(riga, GRIGIO)] = FONDO
    return i


Y, X = np.mgrid[0:64, 0:64]


def scala(i, dove, tab):
    """Nella zona cambia gli indici secondo la tabella {vecchio: nuovo}."""
    out = i.copy()
    for a, v in tab.items():
        out[dove & (i == a)] = v
    return out


def carnagione(i, dove, salto, cima=15):
    """Schiarisce la pelle di `salto` gradi della rampa marrone; i contorni rossastri diventano ombre."""
    out = i.copy()
    pelle = dove & rampa(i, MARRONE) & (i > MARRONE + 1)
    out[pelle] = np.minimum(i[pelle] + salto, MARRONE + cima)
    out[dove & rampa(i, ROSSO)] = MARRONE + 5
    return out


def ciocche(i, m, toni, passo=(0.55, 0.9)):
    """Riempie i capelli scuri di `m` con ciocche curve nei `toni` dati; il contorno resta scuro."""
    onda = np.sin(X * passo[0] + Y * passo[1] * 0.35 + 1.7 * np.sin(Y * 0.23)) + 0.45 * np.sin(X * 1.9 - Y * 0.8)
    k = np.clip(((onda + 1.45) / 2.9 * len(toni)).astype(int), 0, len(toni) - 1)
    out = i.copy()
    dentro = m & ~bordo(m)
    out[dentro] = np.array(toni)[k[dentro]]
    return out


def fondo_pulito(i):
    """Toglie le sfumature a retino dietro la figura."""
    out = i.copy()
    out[macchia(i, [(1, 1), (62, 1), (2, 30), (61, 30)], range(BLU + 1, BLU + 5))] = FONDO
    return out


def coda(i, riga):
    """Prolunga la figura fino al bordo basso."""
    i[riga + 1:] = i[riga]
    return i


def chief():
    """Marta Valdesi: capelli ramati, giacca bordeaux."""
    i = candidato("chief_8", True)
    capelli = rampa(i, GRIGIO) & (Y < 45)
    toni = [MARRONE, MARRONE, MARRONE + 1, MARRONE + 1, MARRONE + 2, MARRONE + 2, MARRONE + 3, AMBRA + 3, AMBRA + 3, AMBRA + 4, AMBRA + 4, AMBRA + 5,
            AMBRA + 5, AMBRA + 6, AMBRA + 7, AMBRA + 8]
    i = scala(i, capelli, {GRIGIO + g: v for g, v in enumerate(toni)})
    busto = zona([(24, 45), (17, 47), (8, 50), (5, 55), (3, 63), (62, 63), (61, 58), (56, 50), (45, 46), (39, 42), (36, 46), (30, 58)])
    i = scala(i, busto, {BLU: ROSSO, BLU + 1: ROSSO + 1, BLU + 2: ROSSO + 3, BLU + 3: ROSSO + 5, FONDO: ROSSO + 5})
    i[~busto & (Y > 30) & np.isin(i, [BLU + 1, BLU + 2, BLU + 3])] = FONDO
    return i


def security():
    """Aldo Ferrante: capelli grigio ferro, baffi, divisa con i nastrini."""
    i = cornice(candidato("defense_10", True), 2)
    i[i == GRIGIO + 1] = FONDO
    i = scala(i, Y < 15, {GRIGIO + g: GRIGIO + g // 2 for g in range(8, 16)})
    i = scala(i, (Y < 24) & (Y > 16), {GRIGIO + 15: GRIGIO + 6, GRIGIO + 14: GRIGIO + 6, GRIGIO + 13: GRIGIO + 5, GRIGIO + 12: GRIGIO + 5,
                                      GRIGIO + 11: GRIGIO + 4, GRIGIO + 10: GRIGIO + 4, GRIGIO + 9: GRIGIO + 4})
    punti(i, GRIGIO + 15, [(29, 25), (30, 25), (43, 25), (44, 25)])
    i = scala(i, (Y > 38) & ((X < 17) | (X > 42) | (Y > 46)), {MARRONE: BLU, MARRONE + 1: BLU + 1, MARRONE + 2: BLU + 1, MARRONE + 3: BLU + 2, MARRONE + 4: BLU + 2,
                                                              MARRONE + 5: BLU + 3})
    i[macchia(i, [(20, 59), (19, 58)], list(range(AMBRA, AMBRA + 16)) + list(range(MARRONE + 6, MARRONE + 16)) + [MARRONE, MARRONE + 1, BLU + 1, BLU], zona([(16, 55), (23, 55), (23, 62), (16, 62)]))] = BLU + 2
    # baffi
    for y, a, z, g in ((33, 35, 41, 5), (34, 33, 42, 7), (35, 32, 43, 6)):
        i[y, a:z] = [GRIGIO + g + ((x + y) % 2) for x in range(a, z)]
    # nastrini
    for y, colori in ((56, [ROSSO + 10, GRIGIO + 14, VERDE + 8]), (58, [AMBRA + 13, BLU + 11, ROSSO + 10])):
        for k, c in enumerate(colori):
            i[y:y + 2, 15 + k * 3:18 + k * 3] = c
        i[y + 1, 15:24] = i[y + 1, 15:24] - 2
    return coda(i, 61)


def state():
    """Giulio Santacroce: capelli e barba d'argento, occhiali, panciotto grigio."""
    i = candidato("economy_8", True)
    testa = zona([(14, 8), (50, 8), (50, 37), (45, 42), (37, 53), (30, 58), (24, 50), (15, 42)])
    scuro = np.isin(i, [0, GRIGIO + 1, GRIGIO + 2, GRIGIO + 3, BLU])
    chioma = macchia(i, [(30, 4), (45, 14)], [0, GRIGIO, GRIGIO + 1, GRIGIO + 2, GRIGIO + 3], Y < 25) & ((Y < 12) | (X > 40))
    barba = scuro & zona([(17, 33), (37, 33), (42, 31), (43, 41), (34, 49), (22, 49), (17, 44)])
    i = carnagione(i, testa, 7)
    i = ciocche(i, chioma, [GRIGIO + 6, GRIGIO + 8, GRIGIO + 10, GRIGIO + 12, GRIGIO + 13])
    i[bordo(chioma)] = GRIGIO + 4
    i[testa & (Y < 11) & (i == 0)] = GRIGIO + 4
    i[barba] = np.where((X * 3 + Y * 5) % 4 == 0, GRIGIO + 7, np.where((X + Y) % 2, GRIGIO + 10, GRIGIO + 12))[barba]
    ciglia = scuro & zona([(20, 17), (38, 17), (38, 21), (18, 22)])
    i[ciglia] = GRIGIO + 6
    panciotto = (Y > 40) & rampa(i, MARRONE) & ~testa
    return scala(i, panciotto, {MARRONE + k: GRIGIO + max(1, k - 1) for k in range(16)})


def defense():
    """Elena Brusadin: bionda, giacca verde oliva, foulard chiaro."""
    i = candidato("state_15", True)
    i[zona([(2, 16), (9, 16), (9, 32), (2, 32)])] = FONDO
    capelli = (Y < 47) & rampa(i, GRIGIO) & ~zona([(20, 22), (47, 22), (47, 33), (20, 33)])
    i = scala(i, capelli, {GRIGIO + g: v for g, v in enumerate([MARRONE + 1, MARRONE + 2, MARRONE + 3, MARRONE + 4, MARRONE + 5, AMBRA + 6, AMBRA + 7, AMBRA + 8,
                                                             AMBRA + 9, AMBRA + 10, AMBRA + 11, MARRONE + 13, MARRONE + 14, MARRONE + 15, MARRONE + 15, MARRONE + 15])})
    chioma = (Y < 46) & rampa(i, MARRONE) & ~zona([(20, 16), (24, 14), (36, 13), (43, 15), (46, 24), (45, 36), (40, 46), (30, 50), (20, 44), (17, 34), (17, 24)])
    i = scala(i, chioma, {MARRONE + k: AMBRA + k - 3 for k in range(6, 15)})
    for k in range(16):
        i[(Y > 40) & (i == VERDE + k)] = GRIGIO + min(15, 6 + k)
        i[(Y > 40) & (i == OLIVA + k)] = GRIGIO + min(15, 5 + k)
    i[(Y > 46) & rampa(i, AMBRA)] = GRIGIO + 13
    giacca = (Y > 45) & ~zona([(15, 45), (45, 45), (43, 63), (18, 63)])
    return scala(i, giacca, {GRIGIO + k: OLIVA + k + 2 for k in range(1, 8)})


def press():
    """Nicola Perrone: castano, barba di un giorno, giacca color cammello, cravatta verde."""
    i = fondo_pulito(candidato("press_3", True))
    chioma = np.isin(i, [0, GRIGIO + 1, GRIGIO + 2, GRIGIO + 3]) & zona([(16, 0), (46, 0), (46, 14), (42, 9), (28, 9), (25, 20), (22, 24), (16, 22)])
    i = ciocche(i, chioma, [MARRONE + 1, MARRONE + 2, MARRONE + 3, MARRONE + 5])
    testa = zona([(16, 8), (46, 8), (46, 40), (38, 49), (30, 46), (20, 34), (16, 28)])
    bocca = zona([(31, 32), (42, 32), (42, 36), (31, 36)])
    i = carnagione(i, testa & ~bocca, 1, 13)
    i[testa & rampa(i, AMBRA)] = MARRONE + 11
    guancia = zona([(24, 33), (30, 31), (43, 31), (43, 37), (39, 42), (33, 42)]) & ~bocca & np.isin(i, [MARRONE + 11, MARRONE + 12, MARRONE + 13])
    i[guancia & ((X + Y) % 2 == 0)] = MARRONE + 8
    i = scala(i, Y > 38, {GRIGIO + 1: MARRONE + 2, GRIGIO + 2: MARRONE + 4, GRIGIO + 3: MARRONE + 5, GRIGIO + 4: MARRONE + 7, GRIGIO + 6: MARRONE + 9})
    return scala(i, (Y > 44) & (X > 27) & (X < 42), {BLU + k: VERDE + max(0, k - 4) for k in range(5, 16)} | {BLU + k: VERDE + k for k in range(4)})


def intelligence():
    """Livia Montecorvo: capelli bianchi, dolcevita vinaccia, giacca antracite."""
    i = candidato("intelligence_12", True)
    i[:, 0] = i[:, 1] = FONDO
    i[0] = FONDO
    chioma = (Y < 46) & np.isin(i, [0, MARRONE, MARRONE + 1, MARRONE + 2, MARRONE + 3, GRIGIO + 1])
    chioma = macchia(i, [(20, 10), (45, 20), (30, 5)], [0, MARRONE, MARRONE + 1, MARRONE + 2, MARRONE + 3, GRIGIO + 1], chioma & ~zona([(24, 22), (41, 20), (41, 40), (24, 40)]))
    ombra = chioma & (i == 0)
    i = ciocche(i, chioma, [GRIGIO + 9, GRIGIO + 11, GRIGIO + 13, GRIGIO + 14, GRIGIO + 15])
    i[ombra & ~bordo(chioma)] = GRIGIO + 7
    i[bordo(chioma)] = GRIGIO + 4
    i = scala(i, Y > 41, {BLU: ROSSO, BLU + 1: VIOLA + 3})
    i = scala(i, Y > 41, {GRIGIO + 1: GRIGIO + 3})
    return i


def economy():
    """Bruno Castellani: stempiato, barba corta castana, giacca di tweed, cravatta ocra."""
    i = candidato("security_14", True)
    testa = zona([(12, 3), (50, 3), (50, 32), (45, 40), (38, 50), (30, 53), (22, 46), (13, 34)])
    chioma = np.isin(i, [0, GRIGIO + 1, GRIGIO + 2, GRIGIO + 3, GRIGIO + 4, GRIGIO + 5]) & zona([(17, 0), (48, 0), (49, 20), (41, 20), (38, 7), (20, 7)])
    barba = (zona([(44, 27), (46, 28), (44, 37), (38, 45), (30, 49), (23, 47), (20, 42), (22, 40), (29, 41), (36, 38), (41, 33)])
             | zona([(20, 33), (32, 33), (33, 38), (31, 38), (30, 34), (21, 34)])) & rampa(i, MARRONE) & (i > MARRONE + 1)
    bocca = zona([(20, 34), (31, 34), (31, 37), (20, 37)])
    i = carnagione(i, testa, 3)
    i = ciocche(i, chioma, [MARRONE + 2, MARRONE + 3, MARRONE + 4, MARRONE + 6])
    barba &= ~bocca
    i[barba] = np.where((X * 2 + Y * 3) % 5 == 0, MARRONE + 6, np.where((X + Y) % 3 == 0, MARRONE + 3, MARRONE + 4))[barba]
    i[bordo(barba) & ((X + Y) % 2 == 0) & (Y < 41)] = MARRONE + 7
    i = scala(i, Y > 36, {GRIGIO + 8: GRIGIO + 13, GRIGIO + 9: GRIGIO + 15, GRIGIO + 10: GRIGIO + 15})
    giacca = macchia(i, [(10, 55), (50, 55), (14, 50), (45, 50), (5, 60), (58, 60), (17, 60), (43, 60), (47, 45)], [FONDO, BLU + 5], Y > 37)
    cravatta = (Y > 46) & (X > 25) & (X < 37) & np.isin(i, [BLU + 1, BLU + 2, BLU + 3])
    i[cravatta] = AMBRA + 6 + (i[cravatta] - BLU)
    i[giacca] = np.where((X + Y) % 2, MARRONE + 4, MARRONE + 5)[giacca]
    return i


def scrivi(paese, ritratti):
    fuori = b.ROOT / "data/sources/consiglieri" / paese
    fuori.mkdir(parents=True, exist_ok=True)
    for f in ritratti:
        Image.fromarray(PAL[f()].astype(np.uint8)).save(fuori / f"{f.__name__}.png")


if __name__ == "__main__":
    scrivi("IT", (chief, security, state, defense, press, intelligence, economy))
