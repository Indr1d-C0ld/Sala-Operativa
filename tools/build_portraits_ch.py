#!/usr/bin/env python3
"""
I sette consiglieri cinesi, ricavati come quelli italiani (build_portraits_it.py) da candidati
PixelLab mai usati, con altri capelli, altra carnagione e altri abiti.

Uso: python3 tools/build_portraits_ch.py, poi python3 tools/build_portraits.py CH
"""
import numpy as np

from build_portraits_it import (AMBRA, BLU, CIANO, FONDO, GRIGIO, MARRONE, OLIVA, ROSSO, VERDE, VIOLA, X, Y, bordo, candidato, carnagione, ciocche,
                                cornice, fondo_pulito, macchia, punti, rampa, scala, scrivi, zona)

NERI = [GRIGIO + 1, GRIGIO + 1, GRIGIO + 2, GRIGIO + 3]


def chief():
    """Shen Yulan: capelli corti neri con qualche filo grigio, giacca verde petrolio."""
    i = fondo_pulito(candidato("chief_1"))
    viso = zona([(21, 21), (26, 17), (36, 14), (42, 20), (42, 34), (36, 42), (27, 42), (20, 34)])
    capelli = (Y < 32) & rampa(i, GRIGIO) & ~viso
    i = scala(i, capelli, {GRIGIO + g: GRIGIO + (1 if g < 9 else 2 if g < 12 else 3 if g < 14 else 5) for g in range(16)})
    frangia = viso & (Y < 19) & rampa(i, GRIGIO)
    i = scala(i, frangia, {GRIGIO + g: GRIGIO + 1 + g // 8 for g in range(16)})
    giacca = (Y > 40) & ~zona([(24, 40), (40, 40), (38, 50), (33, 63), (21, 63), (21, 56)])
    i = scala(i, giacca, {GRIGIO + 1: CIANO + 1, GRIGIO + 2: CIANO + 2, GRIGIO + 3: CIANO + 3})
    return scala(i, Y > 50, {CIANO + 12: GRIGIO + 13, CIANO + 10: GRIGIO + 11, CIANO + 11: GRIGIO + 12})


def security():
    """Gao Mingde: tempie grigie, occhiali, abito antracite, cravatta bordeaux."""
    i = candidato("security_7")
    testa = (Y < 50) & zona([(14, 6), (46, 6), (50, 22), (48, 34), (45, 40), (34, 52), (24, 48), (17, 38)])
    i = carnagione(i, testa, 4)
    abito = macchia(i, [(8, 60), (18, 60), (50, 60), (60, 60), (44, 50), (22, 47)], range(BLU + 1, BLU + 6), Y > 40)
    abito &= zona([(0, 63), (0, 56), (6, 50), (21, 44), (24, 63)]) | zona([(40, 63), (44, 40), (52, 45), (63, 50), (63, 63)])
    i[abito] = GRIGIO + 3
    i = scala(i, (Y > 48) & (X > 25) & (X < 33), {GRIGIO + 1: ROSSO + 1, GRIGIO + 2: ROSSO + 3, GRIGIO + 3: ROSSO + 4})
    return i


def state():
    """Lin Qiuwen: capelli neri raccolti, sciarpa verde giada."""
    i = candidato("state_7")
    viso = zona([(22, 14), (42, 14), (46, 24), (44, 40), (36, 52), (28, 52), (20, 40), (18, 24)])
    capelli = (Y < 40) & (rampa(i, MARRONE) | rampa(i, GRIGIO)) & ~viso
    i = scala(i, capelli, {MARRONE + k: GRIGIO + (1 if k < 9 else 2 if k < 13 else 4) for k in range(16)} | {GRIGIO + k: GRIGIO + 5 for k in range(5, 16)})
    occhi = zona([(20, 27), (45, 27), (45, 32), (20, 32)])
    i = scala(i, occhi, {GRIGIO + k: MARRONE + 2 for k in range(3, 10)} | {BLU + k: MARRONE + 2 for k in range(16)})
    fuori = (Y > 44) & (zona([(0, 44), (17, 44), (17, 50), (8, 56), (0, 60)]) | zona([(47, 44), (63, 44), (63, 60), (55, 56), (47, 50)]))
    i[fuori & rampa(i, BLU)] = FONDO
    collo = zona([(18, 45), (46, 45), (47, 63), (17, 63)]) & (Y > 45)
    i[collo & (i == FONDO)] = VERDE + 2
    return scala(i, collo, {BLU + k: VERDE + 1 + k // 2 for k in range(5, 16)} | {CIANO + k: VERDE + 5 + k // 2 for k in range(16)}
                 | {BLU + k: VERDE + 1 + k for k in range(4)})


def defense():
    """Qin Baoshan: capelli neri a spazzola, divisa verde con i nastrini."""
    i = cornice(candidato("defense_3"), 2)
    i[i == GRIGIO + 5] = np.where((Y < 3) | (Y > 60) | (X < 3) | (X > 60), FONDO, i)[i == GRIGIO + 5]
    i = scala(i, Y < 26, {GRIGIO + g: GRIGIO + (1 if g < 11 else 2 if g < 15 else 3) for g in range(5, 16)})
    punti(i, GRIGIO + 15, [(20, 24), (21, 24), (32, 24), (33, 24)])
    i[(Y > 26) & (Y < 36) & (X > 33) & rampa(i, ROSSO)] = MARRONE + 13
    bocca = (Y > 34) & (Y < 40) & (X > 18) & (X < 32) & rampa(i, GRIGIO) & (i > GRIGIO + 4)
    i[bocca] = MARRONE + 3
    lato = zona([(0, 63), (0, 57), (8, 51), (21, 46), (24, 63)]) | zona([(36, 63), (41, 55), (45, 41), (50, 45), (62, 49), (63, 63)])
    divisa = lato & rampa(i, BLU)
    i[divisa] = np.where(i[divisa] < BLU + 3, OLIVA + 1, OLIVA + 4)
    i = scala(i, lato, {GRIGIO + k: OLIVA + 4 for k in range(6, 15)})
    for y, colori in ((53, (ROSSO + 7, AMBRA + 10, ROSSO + 7, BLU + 9, VERDE + 8)), (56, (AMBRA + 10, BLU + 9, ROSSO + 7, VERDE + 8, AMBRA + 10))):
        for k, c in enumerate(colori):
            i[y:y + 2, 50 + 2 * k:52 + 2 * k] = c
    i[62] = i[63] = i[61]
    return i


def press():
    """Tang Weilin: giovane, abito grigio, cravatta rossa."""
    i = fondo_pulito(candidato("press_14"))
    testa = zona([(17, 6), (46, 6), (47, 30), (42, 41), (36, 47), (24, 40), (17, 28)])
    bocca = zona([(31, 31), (43, 31), (43, 36), (33, 36)])
    i = carnagione(i, testa & ~bocca, 4)
    i[testa & rampa(i, AMBRA)] = MARRONE + 14
    i = scala(i, bocca, {ROSSO + k: MARRONE + (6 if k < 3 else 9) for k in range(16)})
    i[32, 32:42] = MARRONE + 3
    i[31, 41:43] = MARRONE + 4
    giacca = Y > 38
    i = scala(i, giacca & ~testa, {MARRONE + k: GRIGIO + 4 for k in range(3, 10)} | {AMBRA + k: GRIGIO + 4 for k in range(16)})
    return scala(i, (Y > 46) & (X > 27) & (X < 41), {BLU + k: ROSSO + k // 2 + 1 for k in range(16)})


def intelligence():
    """Fang Ruolan: caschetto nero, giacca scura, collo alto bordeaux."""
    i = cornice(candidato("intelligence_2"), 1)
    viso = zona([(26, 13), (30, 13), (43, 24), (42, 36), (33, 44), (22, 36), (20, 24)])
    capelli = (Y < 46) & rampa(i, MARRONE) & (i < MARRONE + 5) & ~viso
    i = ciocche(i, capelli, [GRIGIO + 1, GRIGIO + 1, GRIGIO + 2, GRIGIO + 1, GRIGIO + 3])
    i = scala(i, viso & (Y > 23) & (Y < 30), {BLU + k: MARRONE + 1 for k in range(16)} | {CIANO + k: MARRONE + 2 for k in range(16)})
    collo = (Y > 42) & (X > 22) & (X < 40)
    i = scala(i, collo, {BLU + k: ROSSO + 1 + k for k in range(4)} | {CIANO: ROSSO + 1})
    i[(Y > 44) & (Y < 52) & (X > 24) & (X < 38) & (i == GRIGIO + 1)] = ROSSO + 2
    i[macchia(i, [(2, 2), (61, 2), (56, 6)], [BLU + 1, BLU + 2, BLU + 3, FONDO, BLU + 5], Y < 40)] = FONDO
    return i


def economy():
    """Xu Dehua: riga da un lato, occhiali tondi, gilet blu, rasato."""
    i = candidato("economy_14")
    testa = zona([(18, 10), (46, 10), (47, 34), (42, 46), (36, 51), (28, 51), (22, 46), (17, 34)])
    barba = np.isin(i, [0, GRIGIO, GRIGIO + 1, GRIGIO + 2, MARRONE, MARRONE + 1, BLU, BLU + 1, VIOLA]) & zona([(22, 33), (42, 33), (42, 46), (36, 49), (28, 49), (22, 46)])
    guance = np.isin(i, [0, GRIGIO + 1, GRIGIO + 2]) & (zona([(19, 30), (23, 30), (23, 44), (20, 38)]) | zona([(41, 30), (45, 30), (44, 38), (41, 44)]))
    i[barba | guance] = MARRONE + 6
    i[bordo(testa) & (Y > 38) & (barba | guance)] = MARRONE + 3
    i[zona([(26, 36), (38, 36), (38, 41), (26, 41)])] = MARRONE + 6
    i = carnagione(i, testa, 7)
    # sotto il naso la pelle era tutta barba: si ridisegnano bocca, mento e collo
    mento = zona([(23, 33), (41, 33), (40, 42), (35, 46), (29, 46), (24, 42)])
    i[mento & (Y > 34)] = MARRONE + 13
    i[mento & (Y > 34) & (X > 37)] = MARRONE + 11
    i[38, 28:37] = MARRONE + 3
    punti(i, MARRONE + 6, [(27, 37), (37, 37)])
    i[40, 30:35] = MARRONE + 10
    i[45:47, 28:36] = MARRONE + 10
    collo = zona([(27, 47), (37, 47), (34, 52), (30, 52)]) & ~rampa(i, GRIGIO)
    i[collo] = MARRONE + 8
    i = scala(i, collo, {BLU + k: MARRONE + 8 for k in range(4)})
    return scala(i, (Y > 44) & ~collo, {MARRONE + k: GRIGIO + (2 if k < 4 else 4) for k in range(9)})


if __name__ == "__main__":
    scrivi("CH", (chief, security, state, defense, press, intelligence, economy))
