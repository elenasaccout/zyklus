"""Erzeugt die App-Icons (PNG) – ohne zusätzliche Programme.

Aufruf im Projektordner:  python3 tools/make_icons.py
Das Motiv entspricht icons/icon.svg (Koordinaten auf einer 180 × 180 Fläche):
ein weißer Ring (der Zyklus) mit einem rosa Punkt oben (der Eisprung) auf Burgunderrot.
"""
import os
import struct
import zlib

BACKGROUND = (0x7B, 0x1E, 0x34)  # Burgunderrot (Periode)
RING = (0xFF, 0xFF, 0xFF)        # Weiß
DOT = (0xFF, 0x88, 0xD5)         # Rosa (Ovulation)

CENTER = (90, 90)
RING_RADIUS = 45   # Mitte der Ringlinie
RING_WIDTH = 18
DOT_CENTER = (90, 45)
DOT_RADIUS = 13.5


def clamp(v):
    return max(0.0, min(1.0, v))


def render(size):
    scale = size / 180
    cx, cy = CENTER[0] * scale, CENTER[1] * scale
    dx0, dy0 = DOT_CENTER[0] * scale, DOT_CENTER[1] * scale
    ring_r, ring_half = RING_RADIUS * scale, RING_WIDTH * scale / 2
    dot_r = DOT_RADIUS * scale

    raw = bytearray()
    for py in range(size):
        raw.append(0)
        y = py + 0.5
        for px in range(size):
            x = px + 0.5
            # Abdeckung mit weichen Kanten (Abstand zur Form, 1 Pixel Übergang)
            d_ring = abs(((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 - ring_r)
            ring = clamp(ring_half + 0.5 - d_ring)
            dot = clamp(dot_r + 0.5 - ((x - dx0) ** 2 + (y - dy0) ** 2) ** 0.5)
            color = [BACKGROUND[i] + (RING[i] - BACKGROUND[i]) * ring for i in range(3)]
            color = [color[i] + (DOT[i] - color[i]) * dot for i in range(3)]
            raw += bytes(round(c) for c in color)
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
