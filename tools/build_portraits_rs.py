#!/usr/bin/env python3
"""
I sette consiglieri russi, ricavati come quelli italiani (build_portraits_it.py) da candidati
PixelLab mai usati, con altri capelli, altra carnagione e altri abiti.

Uso: python3 tools/build_portraits_rs.py, poi python3 tools/build_portraits.py RS
"""
import numpy as np

from build_portraits_it import (AMBRA, BLU, CIANO, FONDO, GRIGIO, MARRONE, OLIVA, ROSSO, VERDE, VIOLA, X, Y, bordo, candidato, carnagione, ciocche,
                                cornice, fondo_pulito, macchia, punti, rampa, scala, scrivi, zona)


def chief():
    """Marina Orlova: capelli castani, giacca prugna."""
    i = fondo_pulito(candidato("chief_15"))
    i[(X < 12) & (Y < 40) & (i == BLU + 5)] = FONDO
    viso = zona([(21, 19), (27, 14), (36, 12), (44, 18), (45, 32), (40, 42), (32, 43), (22, 38), (19, 30)])
    capelli = (Y < 44) & rampa(i, GRIGIO) & ~viso
    toni = [0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9]
    i = scala(i, capelli, {GRIGIO + g: MARRONE + t for g, t in enumerate(toni)})
    i = scala(i, viso & (Y < 19), {GRIGIO + g: MARRONE + t for g, t in enumerate(toni)})
    giacca = (Y > 40) & ~zona([(25, 38), (42, 38), (43, 63), (34, 63), (24, 48)])
    return scala(i, giacca, {MARRONE: VIOLA, MARRONE + 1: VIOLA + 1, MARRONE + 2: VIOLA + 2, MARRONE + 3: VIOLA + 3, MARRONE + 4: VIOLA + 4})


def security():
    """Viktor Zimin: capelli grigi, occhiali, abito nero, cravatta bordeaux; senza la mano alzata."""
    i = candidato("security_11")
    testa = zona([(14, 6), (46, 6), (50, 22), (48, 34), (45, 41), (36, 50), (24, 48), (17, 38)])
    i = carnagione(i, testa & (Y < 50), 4)
    i = scala(i, (Y < 24) & testa, {GRIGIO + 2: GRIGIO + 6, GRIGIO + 3: GRIGIO + 8, GRIGIO + 4: GRIGIO + 9})
    mano = zona([(0, 39), (11, 39), (11, 50), (9, 63), (0, 63)])
    i[mano] = FONDO
    # al posto della mano la spalla, specchiata dall'altro lato
    spalla = zona([(0, 63), (0, 56), (4, 53), (11, 49), (13, 63)])
    i[spalla] = GRIGIO + 2
    i[bordo(spalla) & (X < 12) & (Y < 57)] = 0
    camicia = zona([(24, 46), (42, 40), (42, 63), (22, 63)]) & (Y > 44)
    cravatta = camicia & (X > 26) & (X < 36) & rampa(i, BLU) & (i < BLU + 4)
    i[cravatta] = np.where(i[cravatta] == BLU, ROSSO + 1, ROSSO + 3)
    return scala(i, camicia, {GRIGIO + 8: GRIGIO + 13, GRIGIO + 9: GRIGIO + 15, BLU + 7: GRIGIO + 10, BLU + 8: GRIGIO + 11, BLU + 9: GRIGIO + 11, BLU + 10: GRIGIO + 12})


def state():
    """Roman Levin: tempie grigie, barba corta, abito scuro, cravatta blu."""
    i = fondo_pulito(candidato("press_0"))
    i[(Y > 28) & np.isin(i, [BLU + 1]) & ((X < 20) | (X > 44))] = FONDO
    testa = zona([(16, 6), (46, 6), (47, 30), (42, 40), (36, 46), (26, 44), (21, 38), (16, 28)])
    bocca = zona([(26, 33), (39, 33), (36, 38), (29, 38)])
    i = carnagione(i, testa & ~bocca, 4)
    i[testa & rampa(i, AMBRA)] = MARRONE + 14
    i = scala(i, bocca, {ROSSO + k: MARRONE + (4 if k < 3 else 8) for k in range(16)})
    barba = zona([(20, 30), (24, 32), (27, 35), (38, 35), (41, 31), (44, 30), (43, 37), (37, 43), (28, 43), (22, 38)]) & ~bocca & rampa(i, MARRONE)
    barba |= zona([(27, 32), (38, 32), (39, 33), (26, 33)]) & rampa(i, MARRONE)
    i[barba] = np.where((X + Y) % 2 == 0, MARRONE + 4, MARRONE + 6)[barba]
    tempie = (Y > 11) & (Y < 25) & ((X < 22) | (X > 41)) & np.isin(i, [0, GRIGIO, GRIGIO + 1, GRIGIO + 2])
    i[tempie & ((X + Y) % 2 == 0)] = GRIGIO + 6
    giacca = (Y > 38) & ~testa
    i = scala(i, giacca & ((X < 24) | (X > 42)), {GRIGIO + 4: GRIGIO + 3, GRIGIO + 5: GRIGIO + 3} | {MARRONE + k: GRIGIO + 3 for k in range(3, 14)})
    i = scala(i, (Y > 44) & (X > 26) & (X < 40), {ROSSO + k: BLU + 2 + k for k in range(9)})
    return scala(i, (Y > 38) & (X > 26) & (X < 42) & testa, {ROSSO + k: MARRONE + 7 for k in range(9)})


def defense():
    """Oleg Rudakov: capelli grigio ferro, divisa verde scuro con mostrine rosse e nastrini."""
    i = cornice(candidato("defense_9"), 2)
    i[(i == GRIGIO + 1) & (~zona([(16, 8), (46, 6), (47, 46), (24, 48)]) | (X > 43))] = FONDO
    testa = (Y < 50) & zona([(14, 4), (47, 4), (48, 40), (44, 47), (34, 50), (22, 42), (15, 34)])
    i = scala(i, Y < 26, {GRIGIO + g: GRIGIO + (2 + g // 4) for g in range(6, 16)})
    punti(i, GRIGIO + 15, [(27, 24), (31, 24), (32, 24), (41, 24), (44, 24)])
    i = carnagione(i, testa, 3)
    corpo = (Y > 38) & ~testa
    i = scala(i, corpo, {BLU + 1: OLIVA + 1, BLU + 2: OLIVA + 3, BLU + 3: OLIVA + 3})
    i[macchia(i, [(2, 40), (61, 42)], [OLIVA + 3], (Y < 48) & ((X < 8) | (X > 56)))] = FONDO
    i = scala(i, corpo & rampa(i, MARRONE) & (Y > 54), {MARRONE + k: OLIVA + 3 for k in range(16)})
    i[56:63, 45:50] = OLIVA + 3
    # mostrine sul bavero e nastrini sul petto
    i[50:54, 15:18] = ROSSO + 7
    i[50:54, 46:48] = ROSSO + 7
    punti(i, AMBRA + 11, [(16, 51), (46, 51)])
    for y, colori in ((56, (ROSSO + 7, BLU + 9, AMBRA + 10, VERDE + 8, ROSSO + 7)), (59, (AMBRA + 10, ROSSO + 7, BLU + 9, AMBRA + 10, VERDE + 8))):
        for k, c in enumerate(colori):
            i[y:y + 2, 49 + 2 * k:51 + 2 * k] = c
    i[62] = i[63] = i[61]
    return i


def press():
    """Daria Belova: caschetto biondo, giacca bordeaux, collo alto chiaro."""
    i = cornice(candidato("intelligence_14"), 1)
    viso = zona([(27, 13), (31, 13), (43, 24), (43, 36), (34, 44), (22, 36), (20, 25)])
    capelli = (Y < 46) & rampa(i, MARRONE) & (i > MARRONE) & (i < MARRONE + 6) & ~viso
    i = ciocche(i, capelli, [AMBRA + 5, AMBRA + 6, AMBRA + 8, AMBRA + 7, AMBRA + 10])
    i = scala(i, bordo(capelli), {MARRONE + k: AMBRA + 3 for k in range(6)})
    collo = (Y > 42) & (X > 22) & (X < 41)
    i = scala(i, collo, {BLU: GRIGIO + 9, BLU + 1: GRIGIO + 13, BLU + 2: GRIGIO + 13})
    return scala(i, Y > 45, {GRIGIO + 1: ROSSO + 3})


def intelligence():
    """Pavel Sorokin: occhiali tondi, barba e capelli grigi, abito scuro."""
    i = candidato("economy_12")
    testa = zona([(17, 8), (46, 8), (48, 34), (42, 47), (36, 52), (28, 52), (21, 46), (16, 34)])
    i = carnagione(i, testa, 7)
    scuri = np.isin(i, [0, GRIGIO, GRIGIO + 1, GRIGIO + 2, GRIGIO + 3])
    capelli = scuri & zona([(16, 14), (20, 4), (28, 1), (40, 1), (47, 7), (47, 18), (42, 12), (26, 14), (22, 24), (16, 24)])
    capelli &= ~bordo(capelli)
    i = ciocche(i, capelli, [GRIGIO + 3, GRIGIO + 4, GRIGIO + 6, GRIGIO + 5, GRIGIO + 7])
    pelo = scuri & ~capelli & (Y > 30) & (zona([(20, 34), (44, 34), (43, 46), (36, 52), (28, 52), (21, 46)])) & testa & ~bordo(testa)
    i[pelo] = np.where((X * 3 + Y * 5) % 7 < 3, GRIGIO + 4, np.where((X + Y) % 3 == 0, GRIGIO + 7, GRIGIO + 5))[pelo]
    return scala(i, (Y > 44) & ~testa, {MARRONE + k: GRIGIO + (1 if k < 4 else 2) for k in range(12)})


def economy():
    """Galina Frolova: capelli argento, occhiali, scialle rosso e oro."""
    i = candidato("state_12")
    scialle = zona([(20, 44), (45, 44), (46, 63), (19, 63)]) & (Y > 46)
    i = scala(i, scialle, {CIANO + k: AMBRA + k for k in range(16)} | {BLU + k: ROSSO + 1 + k // 2 for k in range(16)} | {VIOLA + k: ROSSO + 2 + k for k in range(8)})
    cappotto = (Y > 38) & ~zona([(20, 36), (45, 36), (46, 63), (19, 63)])
    figura = cappotto & zona([(0, 63), (2, 56), (8, 50), (18, 40), (46, 40), (56, 50), (62, 57), (63, 63)])
    return scala(i, figura, {BLU + k: VERDE + 1 + k // 2 for k in range(4)} | {GRIGIO + k: VERDE + 3 for k in range(2, 6)})


if __name__ == "__main__":
    scrivi("RS", (chief, security, state, defense, press, intelligence, economy))
