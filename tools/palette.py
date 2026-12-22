"""
La palette a 256 colori del gioco, la stessa di packages/ui/src/palette.ts (un test le confronta):
sedici rampe da 16 toni. Le prime (0–159) sono lineari; le altre passano per quattro colori e cambiano
tinta dall'ombra alla luce, come nella pixel art disegnata a mano.
"""
import numpy as np

LINEARI = {
    "grey": (16, (0, 0, 0), (255, 255, 255)), "green": (32, (0, 24, 0), (140, 255, 120)),
    "amber": (48, (28, 14, 0), (255, 200, 60)), "red": (64, (30, 0, 0), (255, 80, 60)),
    "blue": (80, (0, 6, 30), (90, 140, 255)), "cyan": (96, (0, 24, 28), (120, 255, 255)),
    "brown": (112, (24, 14, 6), (220, 180, 120)), "olive": (128, (16, 20, 4), (190, 210, 90)),
    "violet": (144, (16, 0, 24), (210, 120, 255)),
}
# quattro colori ciascuna: ombra, mezz'ombra, mezza luce, luce
TINTE = {
    "ice": (0, (0, 0, 0), (74, 98, 140), (172, 198, 222), (250, 253, 255)),
    "sea": (160, (3, 8, 28), (10, 38, 82), (26, 92, 134), (118, 206, 204)),
    "forest": (176, (8, 20, 16), (24, 62, 34), (70, 118, 48), (172, 198, 104)),
    "sand": (192, (44, 26, 18), (130, 84, 46), (210, 162, 92), (252, 234, 178)),
    "rock": (208, (22, 18, 26), (82, 70, 72), (150, 136, 122), (234, 228, 214)),
    "skin": (224, (38, 16, 18), (122, 66, 48), (206, 142, 104), (254, 224, 192)),
    "steel": (240, (8, 12, 20), (36, 48, 66), (96, 116, 138), (216, 230, 240)),
}


def _giusto(v):
    return int(v + 0.5)              # come Math.round, per avere gli stessi valori del gioco


def rampe():
    """nome → (primo indice, sedici colori)."""
    out = {}
    for n, (i, a, b) in LINEARI.items():
        out[n] = (i, [tuple(_giusto(a[c] + (b[c] - a[c]) * k / 15) for c in range(3)) for k in range(16)])
    for n, (i, *q) in TINTE.items():
        out[n] = (i, [tuple(_giusto(q[k // 5][c] + (q[min(k // 5 + 1, 3)][c] - q[k // 5][c]) * (k % 5) / 5)
                            for c in range(3)) for k in range(16)])
    return out


def tavola():
    """256 × 3."""
    p = np.zeros((256, 3), np.int32)
    for i, cs in rampe().values():
        p[i:i + 16] = cs
    return p
