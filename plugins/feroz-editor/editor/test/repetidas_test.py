"""Que se quita y que no al proponer el corte. Correr: python editor/test/repetidas_test.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
from ingest import marcar

CASOS = [  # lo que se dice, lo que debe quedar
    ("y no hablo de estar definidito con 14 de grasa, hablo de estar definido de verdad con 9", None),
    ("no se trata de comer menos cada día, se trata de comer mejor cada día", None),
    ("hoy vamos a ver cómo entrenas, hoy vamos a ver cómo entrenar pierna en casa", "hoy vamos a ver cómo entrenar pierna en casa"),
    ("no hablo de estar definidito, no hablo de estar definido de verdad con 9", "no hablo de estar definido de verdad con 9"),
    ("el primer, el primer paso es dormir bien", "el primer paso es dormir bien"),
    ("soy dueño de mi vida, soy dueño de mi tiempo y de todo lo demás", None),
]
mal = 0
for dicho, queda in CASOS:
    pal = [{"w": w, "t0": i * 0.3, "t1": i * 0.3 + 0.28} for i, w in enumerate(dicho.split())]
    sale = " ".join(p["w"] for p in marcar(pal, [], 0.4) if not p["q"])
    ok = sale == (queda or dicho)
    mal += not ok
    print("ok   " if ok else "FALLA", sale)
sys.exit(mal > 0)
