#!/usr/bin/env python3
"""Przenosi podpis (APK Signature Scheme v2/v3) między plikami, żeby klucz nigdy nie opuszczał jednego komputera.
  podpis.py wyjmij <podpisany.apk> <podpis.bin>
  podpis.py wstaw  <niepodpisany.apk> <podpis.bin> <wynik.apk>"""
import struct, sys

def koniec(d):
    i = d.rindex(b'PK\5\6'); return i, struct.unpack_from('<I', d, i + 16)[0]

def wyjmij(we, wy):
    d = open(we, 'rb').read(); _, cd = koniec(d)
    assert d[cd - 16:cd] == b'APK Sig Block 42', 'plik nie jest podpisany'
    n = struct.unpack_from('<Q', d, cd - 24)[0] + 8
    open(wy, 'wb').write(d[cd - n:cd])

def wstaw(we, podpis, wy):
    d, p = open(we, 'rb').read(), open(podpis, 'rb').read(); i, cd = koniec(d)
    assert d[cd - 16:cd] != b'APK Sig Block 42', 'plik ma już podpis'
    # apksigner wyrównuje początek bloku do 4096 bajtów
    w = bytearray(d[:cd] + b'\0' * (-cd % 4096) + p + d[cd:]); e = len(w) - (len(d) - i)
    struct.pack_into('<I', w, e + 16, cd + (-cd % 4096) + len(p)); open(wy, 'wb').write(w)

{'wyjmij': wyjmij, 'wstaw': wstaw}[sys.argv[1]](*sys.argv[2:])
