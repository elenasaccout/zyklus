"""Erzeugt die App-Icons (PNG) aus den Linien unten – ohne zusätzliche Programme.

Aufruf im Projektordner:  python3 tools/make_icons.py
Die Linien entsprechen icons/icon.svg (Koordinaten auf einer 180 × 180 Fläche).
"""
import os
import struct
import zlib

BACKGROUND = (0x7B, 0x1E, 0x34)  # Burgunderrot
LINE = (0xFF, 0xFF, 0xFF)        # Weiß
STROKE_WIDTH = 3.2

# Jede Linie: Startpunkt und danach kubische Bézier-Kurven (Kontrollpunkt 1, Kontrollpunkt 2, Endpunkt)
PATHS = [
    [(68, 30), [(63, 44), (62, 56), (67, 70)], [(73, 86), (75, 98), (72, 112)], [(69, 126), (55, 136), (55, 156)]],
    [(112, 30), [(117, 44), (118, 56), (113, 70)], [(107, 86), (105, 98), (108, 112)], [(111, 126), (125, 136), (125, 156)]],
    # das kleine Y
    [(86, 131), [(87.5, 134.5), (89, 137), (90, 139)], [(91, 137), (92.5, 134.5), (94, 131)]],
    [(90, 139), [(90, 141.5), (90, 143.5), (90, 146)]],
]


def bezier_points(start, curves, steps=40):
    points = [start]
    p0 = start
    for c1, c2, p3 in curves:
        for i in range(1, steps + 1):
            t = i / steps
            u = 1 - t
            x = u**3 * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t**3 * p3[0]
            y = u**3 * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t**3 * p3[1]
            points.append((x, y))
        p0 = p3
    return points


def render(size):
    scale = size / 180
    radius = STROKE_WIDTH * scale / 2
    coverage = [[0.0] * size for _ in range(size)]

    for path in PATHS:
        pts = [(x * scale, y * scale) for x, y in bezier_points(path[0], path[1:])]
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            x0 = max(0, int(min(ax, bx) - radius - 2))
            x1 = min(size - 1, int(max(ax, bx) + radius + 2))
            y0 = max(0, int(min(ay, by) - radius - 2))
            y1 = min(size - 1, int(max(ay, by) + radius + 2))
            dx, dy = bx - ax, by - ay
            length2 = dx * dx + dy * dy or 1e-9
            for py in range(y0, y1 + 1):
                cy = py + 0.5
                row = coverage[py]
                for px in range(x0, x1 + 1):
                    cx = px + 0.5
                    t = max(0.0, min(1.0, ((cx - ax) * dx + (cy - ay) * dy) / length2))
                    ddx, ddy = cx - (ax + t * dx), cy - (ay + t * dy)
                    d = (ddx * ddx + ddy * ddy) ** 0.5
                    c = max(0.0, min(1.0, radius + 0.5 - d))  # weiche Kanten
                    if c > row[px]:
                        row[px] = c

    raw = bytearray()
    for row in coverage:
        raw.append(0)
        for c in row:
            raw += bytes(round(BACKGROUND[i] + (LINE[i] - BACKGROUND[i]) * c) for i in range(3))
    return bytes(raw)


def write_png(path, size):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(render(size), 9))
        + chunk(b"IEND", b"")
    )
    with open(path, "wb") as f:
        f.write(png)


if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
    for name, size in [("apple-touch-icon.png", 180), ("icon-192.png", 192), ("icon-512.png", 512)]:
        write_png(os.path.join(out, name), size)
        print("erstellt:", name)
