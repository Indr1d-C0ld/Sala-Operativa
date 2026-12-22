#!/usr/bin/env python3
"""
I sette consiglieri britannici, ricavati come quelli italiani (build_portraits_it.py) da candidati
PixelLab mai usati, con altre pose, altri capelli e altri abiti.

Uso: python3 tools/build_portraits_uk.py, poi python3 tools/build_portraits.py UK
"""
import numpy as np

from build_portraits_it import (AMBRA, BLU, CIANO, FONDO, GRIGIO, MARRONE, OLIVA, ROSSO, VIOLA, X, Y, bordo, candidato, carnagione, ciocche, coda,
                                cornice, fondo_pulito, macchia, rampa, scala, scrivi, zona)


def chief():
    """Beatrice Hargreave: capelli rossi mossi, giacca verde petrolio, dolcevita chiaro."""
    i = candidato("intelligence_7")
    i[:, 0] = i[0] = FONDO
    i[63] = i[62] = i[61]
    viso = zona([(24, 20), (32, 11), (44, 22), (44, 38), (37, 45), (29, 45), (22, 37), (21, 24)])
    capelli = (Y < 45) & ~viso
    i = scala(i, capelli, {MARRONE + 1: ROSSO + 1, MARRONE + 2: ROSSO + 3, MARRONE + 3: MARRONE + 5, MARRONE + 4: MARRONE + 6})
    i[(Y > 46) & rampa(i, CIANO)] += 2
    collo = zona([(24, 45), (41, 45), (41, 63), (26, 63)])
    return scala(i, collo, {GRIGIO + 1: GRIGIO + 12, GRIGIO + 2: GRIGIO + 13, 0: GRIGIO + 8})


def security():
    """Edmund Adeyemi: capelli e pizzetto grigi, gessato, cravatta bordeaux."""
    i = candidato("security_3", True)
    chioma = np.isin(i, [GRIGIO + k for k in range(1, 10)]) & zona([(14, 0), (43, 0), (45, 7), (30, 8), (24, 20), (15, 22)])
    i = ciocche(i, chioma, [GRIGIO + 5, GRIGIO + 6, GRIGIO + 8, GRIGIO + 10])
    pizzo = (zona([(34, 41), (41, 41), (41, 44), (39, 46), (36, 46), (33, 43)]) | zona([(34, 33), (42, 33), (43, 34), (43, 36), (42, 34), (33, 34), (31, 37), (30, 36)])) & rampa(i, MARRONE)
    i[pizzo] = np.array([GRIGIO + 7, GRIGIO + 9, GRIGIO + 6, GRIGIO + 8, GRIGIO + 7])[(X * 2 + Y // 3) % 5][pizzo]
    i = scala(i, (Y > 46) & (X > 28) & (X < 42), {BLU + k: ROSSO + k for k in range(5)})
    righe = (i == GRIGIO + 2) & (Y > 44) & (X % 4 == 0)
    i[righe] = GRIGIO + 5
    return i


def state():
    """Eleanor Whitcombe: castana con i capelli corti, sciarpa viola e bianca."""
    i = candidato("state_3", True)
    capelli = (Y < 47) & rampa(i, GRIGIO) & ~zona([(21, 22), (46, 22), (46, 33), (21, 33)])
    i = scala(i, capelli, {GRIGIO + g: MARRONE + max(1, g * 2 // 3) for g in range(1, 16)})
    i[(Y < 47) & np.isin(i, [MARRONE + 9, MARRONE + 10]) & capelli] = MARRONE + 8
    basso = Y > 44
    i[basso & rampa(i, ROSSO) & (i > ROSSO + 3)] = GRIGIO + 12
    return i


def defense():
    """Alistair Crowe: capelli color sabbia, occhiali, cravatta di reggimento."""
    i = cornice(candidato("defense_4"), 2)
    i[i == GRIGIO + 1] = np.where(Y > 40, i, FONDO)[i == GRIGIO + 1]
    i = scala(i, Y < 18, {GRIGIO + g: AMBRA + 3 + g // 2 if g < 14 else MARRONE + 12 for g in range(5, 16)})
    i[zona([(20, 26), (33, 26), (33, 38), (20, 38)]) & rampa(i, ROSSO)] = MARRONE + 9
    i = scala(i, (Y < 23) & (Y > 17), {GRIGIO + g: MARRONE + 7 for g in range(9, 16)})
    return coda(i, 60)


def press():
    """Rohan Mehta: giovane, abito blu, cravatta turchese."""
    i = fondo_pulito(candidato("press_10"))
    testa = zona([(14, 6), (47, 6), (47, 40), (40, 50), (30, 48), (20, 38), (15, 28)])
    bocca = zona([(31, 30), (43, 30), (43, 36), (31, 36)])
    i = carnagione(i, testa & ~bocca, 0)
    i[testa & rampa(i, AMBRA)] = MARRONE + 10
    giacca = (Y > 38) & ~testa & ~zona([(20, 38), (26, 63), (44, 63), (44, 44), (38, 48), (30, 48)])
    i = scala(i, giacca, {GRIGIO + 1: BLU, GRIGIO + 2: BLU + 1} | {GRIGIO + k: BLU + 2 for k in range(3, 8)} | {MARRONE + k: BLU + 2 for k in range(3, 9)})
    cravatta = (Y > 44) & rampa(i, VIOLA)
    i[cravatta] = CIANO + 2 + (i[cravatta] % 16) // 2
    return i


def intelligence():
    """Harriet Locke: capelli neri, occhiali, giacca verde scuro."""
    i = candidato("chief_10")
    i[macchia(i, [(2, 2), (60, 2), (2, 40), (61, 40)], [BLU + 2, BLU + 3, FONDO, BLU + 5], Y < 62)] = FONDO
    capelli = (Y < 40) & rampa(i, GRIGIO) & ~zona([(19, 22), (42, 22), (42, 30), (19, 30)])
    i = scala(i, capelli, {GRIGIO + g: GRIGIO + 1 + g // 3 for g in range(1, 16)})
    giacca = (Y > 40) & ~zona([(20, 40), (40, 40), (38, 52), (28, 63), (20, 63)])
    return scala(i, giacca, {MARRONE + k: OLIVA + k for k in range(7)})


def economy():
    """Desmond Baptiste: ricci e barba grigi, gilet bordeaux, mano al mento."""
    i = candidato("economy_4")
    chioma = np.isin(i, [0, GRIGIO + 1, GRIGIO + 2, GRIGIO + 3]) & (Y < 30) & (zona([(12, 0), (48, 0), (47, 10), (27, 12), (22, 30), (12, 28)]))
    ricci = chioma & ~bordo(chioma)
    onda = np.sin(X * 1.3) + np.sin(Y * 1.45 + 0.8 * np.sin(X * 0.5))
    i[ricci] = np.array([GRIGIO + 3, GRIGIO + 5, GRIGIO + 7, GRIGIO + 9])[np.clip(((onda + 2) * 1.0).astype(int), 0, 3)][ricci]
    barba = np.isin(i, [0, GRIGIO + 1, GRIGIO + 2]) & zona([(22, 30), (27, 32), (34, 34), (46, 32), (46, 41), (36, 41), (30, 42), (24, 38)])
    i[barba] = np.where((X + Y) % 2, GRIGIO + 6, GRIGIO + 8)[barba]
    gilet = macchia(i, [(18, 52), (24, 60), (14, 47), (33, 60)], [MARRONE + k for k in range(3, 10)], (Y > 42) & (X < 38))
    return scala(i, gilet, {MARRONE + k: ROSSO + max(1, k - 2) for k in range(3, 10)})


if __name__ == "__main__":
    scrivi("UK", (chief, security, state, defense, press, intelligence, economy))
