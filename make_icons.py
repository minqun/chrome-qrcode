"""Generate simple QR-code-styled PNG icons using only stdlib."""
import struct
import zlib
import os

OUT = os.path.dirname(os.path.abspath(__file__))

# A simple 8x8 stylized "QR" pattern (1 = dark, 0 = light)
PATTERN = [
    [1,1,1,1,1,1,1,0],
    [1,0,0,0,0,0,1,0],
    [1,0,1,1,1,0,1,0],
    [1,0,1,1,1,0,1,0],
    [1,0,1,1,1,0,1,0],
    [1,0,0,0,0,0,1,0],
    [1,1,1,1,1,1,1,0],
    [0,0,0,0,0,0,0,1],
]

def write_png(path, size):
    """Write an RGBA PNG of `size`x`size` with the QR-styled pattern."""
    scale = size // 8
    pad = (size - scale * 8) // 2
    pixels = []
    for y in range(size):
        row = bytearray()
        row.append(0)  # filter byte
        for x in range(size):
            px = x - pad
            py = y - pad
            if 0 <= px < scale * 8 and 0 <= py < scale * 8:
                cell = PATTERN[py // scale][px // scale]
            else:
                cell = 0
            if cell:
                row.extend([24, 24, 24, 255])  # near-black
            else:
                row.extend([255, 255, 255, 255])  # white
        pixels.append(bytes(row))
    raw = b"".join(pixels)

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff))

    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(raw, 9)
    png = sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")

    with open(path, "wb") as f:
        f.write(png)

for s in (16, 32, 48, 128):
    write_png(os.path.join(OUT, f"icon{s}.png"), s)
    print(f"wrote icon{s}.png")
