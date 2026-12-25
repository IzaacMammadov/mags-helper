#!/usr/bin/env python3
"""Packs every postcode in backend/postcodes/ into the one file the page loads, whole, the
first time a postcode is typed: were it to load only the area it needed, that would say
where the postcode was.

backend/postcodes/ holds a file to each postcode area, generated from the Office for
National Statistics' Postcode Directory, November 2026, a line to each outward code:

    SW10 514743 -1924 0AA00w03j0AB01302m…

the southernmost and westernmost of its postcodes in ten-thousandths of a degree, then nine
characters to each postcode: its second half, and how far north and east of that it is, in
base 36.

The packed file is compressed with gzip, and holds: the length of the list that follows, in
four bytes; the list, a line to each outward code of its name, its south, its west, how many
postcodes it has and how many bytes they take; and then the postcodes. An outward code's
are three runs of numbers, one after another: how many second halves are skipped before
each, how much further north each is than the last, and how much further east. A number is
seven bits to a byte, lowest first, with the top bit set where more follow; one that may be
negative is doubled, less one where it is.
"""

import glob
import gzip
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, "postcodes")
OUT = os.path.join(HERE, "..", "frontend", "public", "data", "postcodes.bin")


def number(n: int) -> bytes:
    out = bytearray()
    while n > 127:
        out.append(n & 127 | 128)
        n >>= 7
    out.append(n)
    return bytes(out)


def either_way(n: int) -> bytes:
    return number(2 * n if n >= 0 else -2 * n - 1)


def half(text: str) -> int:
    return int(text[0]) * 676 + (ord(text[1]) - 65) * 26 + ord(text[2]) - 65


def pack() -> None:
    lines, body, count = [], bytearray(), 0
    for path in sorted(glob.glob(os.path.join(SOURCE, "*.txt"))):
        with open(path, encoding="ascii") as f:
            for line in f.read().splitlines():
                outward, south, west, text = line.split(" ")
                units = sorted(
                    (half(text[i : i + 3]), int(text[i + 3 : i + 6], 36), int(text[i + 6 : i + 9], 36))
                    for i in range(0, len(text), 9)
                )
                runs = [bytearray(), bytearray(), bytearray()]
                was = (-1, 0, 0)
                for unit in units:
                    if unit[0] == was[0]:
                        raise SystemExit(f"{outward} has the same postcode twice")
                    runs[0] += number(unit[0] - was[0] - 1)
                    runs[1] += either_way(unit[1] - was[1])
                    runs[2] += either_way(unit[2] - was[2])
                    was = unit
                packed = b"".join(runs)
                body += packed
                count += len(units)
                lines.append(f"{outward} {south} {west} {len(units)} {len(packed)}")
    listed = "\n".join(lines).encode()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT + ".tmp", "wb") as f:
        f.write(gzip.compress(len(listed).to_bytes(4, "little") + listed + body, 9, mtime=0))
    os.replace(OUT + ".tmp", OUT)
    print(f"{count:,} postcodes in {len(lines):,} outward codes: {os.path.getsize(OUT):,} bytes")


if __name__ == "__main__":
    pack()
