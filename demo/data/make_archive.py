"""Write demo/data/archive.js: 26 weeks of fictional sent jobs for the Archive page.

Every row is made up (brands, products and people match the board's mock data).
Shares are rounded from an anonymised summary of a real studio's job log.
Same seed -> same file.   Usage (from the repo root):  python -I demo/data/make_archive.py
"""
import datetime as dt
import json
import math
import re
import random
from pathlib import Path

rng = random.Random(24901)
END = dt.date(2026, 12, 7)  # the day before the board's demo day; today's sends come from the board
START = END - dt.timedelta(weeks=26) + dt.timedelta(days=1)

BRANDS = [  # (id, name, tag, client code, weight, products); job types use the board's names
    ("b-hazel", "Hazelbrook", 0, "NRD", 16, ["Choco Drops 125g", "Hazel Crisp Wafer 45g", "Dark Truffle Box 200g"]),
    ("b-alpen", "Alpenruh", 1, "NRD", 9, ["Muesli Bar Berry 6x25g", "Advent Calendar 150g"]),
    ("b-crunch", "Crunchetta", 2, "VLK", 15, ["Paprika Chips 175g", "Salted Pretzels 250g", "Party Mix 400g"]),
    ("b-fresca", "Brightfield", 3, "BRM", 12, ["Greek Yoghurt 500g lid", "Butter 250g wrapper", "Kefir 1L sleeve"]),
    ("b-purr", "Purrfin", 4, "OSK", 11, ["Cat Pouch Salmon 85g", "Kitten Dry Food 1.5kg", "Cat Treats Tuna 60g"]),
    ("b-casa", "Casalume", 5, "LMT", 9, ["Dish Tabs 40 pcs", "Laundry Pods Fresh 22 pcs", "Glass Cleaner 500ml label"]),
]
OPS = ["Beam", "Mint", "Arm", "Fon", "Kai", "Ploy", "Nat", "Toey"]
TYPES = [("Client based reloop", 36.9), ("Repro standard", 24.3), ("Artwork + repro", 12.0), ("Artwork standard", 9.3), ("Internal correction", 8.3),
         ("Studio mistake", 3.9), ("Retouching", 1.5), ("Packshot", 0.8), ("Clipping path", 0.3), ("3D", 0.3), ("Other", 2.4)]
FIX_TYPES = [("text", 30), ("trap", 14), ("separation", 12), ("position", 10), ("image", 9), ("artwork", 8), ("logo", 6), ("size", 5), ("cutter", 3), ("other", 3)]
PROGRAMS = [("Illustrator", 77.8), ("ArtPro+", 11.2), ("Photoshop", 5.3), ("ArtPro", 4.1), ("InDesign", 0.7), ("After Effects", 0.5)]
LEADS = ["Oat", "Joy"]
PRICE = {"Client based reloop": 450, "Repro standard": 900, "Artwork + repro": 1400, "Artwork standard": 1500, "Internal correction": 0, "Studio mistake": 0,
         "Retouching": 600, "Packshot": 800, "Clipping path": 250, "3D": 3500, "Other": 300}
EST = {"Client based reloop": [15, 30, 30, 60], "Repro standard": [30, 60, 60, 90], "Artwork + repro": [60, 120, 120, 180], "Artwork standard": [60, 120, 180],
       "Internal correction": [15, 30], "Studio mistake": [15, 30], "Retouching": [30, 60, 90], "Packshot": [60, 120], "Clipping path": [15, 30], "3D": [240, 480], "Other": [30, 60]}  # minutes  # THB, fictional
PRINT = [("Offset", 50.5), ("Flexo", 33.4), ("Gravure", 10.4), ("Corrugated", 3.8), ("Digital", 1.6)]  # same names as the board


_mock = (Path(__file__).resolve().parent / "mock-jobs.js").read_text(encoding="utf-8")
LIVE_NOS = {int(n) for n in re.findall(r'"jobNumber":\s*"[A-Z]+-(\d+)"', _mock)}


def pick(pairs):
    return rng.choices([p[0] for p in pairs], weights=[p[1] for p in pairs])[0]


def make():
    brands = [{"id": b[0], "name": b[1], "tag": b[2]} for b in BRANDS]
    rows, serial = [], 21000
    d = START
    while d <= END:
        if d.weekday() < 5:
            for _ in range(max(35, min(140, round(rng.gauss(74, 21))))):
                serial += 1
                while serial in LIVE_NOS:  # never reuse a job number the board's live jobs carry
                    serial += 1
                bi = rng.choices(range(len(BRANDS)), weights=[b[4] for b in BRANDS])[0]
                b = BRANDS[bi]
                rounds = rng.choices([0, 1, 2, 3], weights=[90.1, 8.72, 1.05, 0.13])[0]
                fix = ",".join(sorted({pick(FIX_TYPES) for _ in range(rounds)})) if rounds else ""
                # [sent date, job no, product, brand index, category, print, operator, fix rounds, fix types, shift, program, price THB, checked by,
                #  estimate min, actual min, waited on PM min, waited on client min, due 0 same day / 1 next day / 2 later]
                typ = pick(TYPES)
                op = rng.choice(LEADS) if rng.random() < 0.05 else rng.choice(OPS)
                week = (d - START).days // 7
                shift = "Day" if (OPS.index(op) if op in OPS else 0) % 2 == week % 2 else "Late"
                price = 0 if PRICE[typ] == 0 else round(PRICE[typ] * rng.uniform(0.85, 1.25) / 10) * 10
                checker = op if rng.random() < 0.55 else rng.choice(LEADS)
                est = rng.choice(EST[typ])
                ratio = math.exp(rng.gauss(math.log(0.67), 0.38)) * (rng.uniform(1.5, 2.5) if rng.random() < 0.06 else 1)
                act = max(5, round(est * ratio))
                wait_pm = round(math.exp(rng.gauss(math.log(80), 0.8))) if rng.random() < 0.22 else 0  # fictional: the real sheet never logged waits
                wait_cl = round(math.exp(rng.gauss(math.log(420), 0.7))) if rng.random() < 0.07 else 0
                lead = rng.choices([0, 1, 2], weights=[42.5, 35.2, 22.3])[0]  # due same day / next day / later
                rows.append([d.isoformat(), f"{b[3]}-{serial}", rng.choice(b[5]), bi, typ, pick(PRINT), op, rounds, fix,
                             shift, pick(PROGRAMS), price, checker, est, act, wait_pm, wait_cl, lead])
        d += dt.timedelta(days=1)
    rows.reverse()  # newest first
    return {"brands": brands, "fields": ["sent", "no", "product", "brand", "type", "print", "op", "rounds", "fix", "shift", "program", "price", "checker", "est", "act", "waitPm", "waitClient", "lead"], "rows": rows}


def check(a):
    n = len(a["rows"])
    assert 7000 < n < 12000, n
    rate = sum(1 for r in a["rows"] if r[7]) / n
    assert 0.07 < rate < 0.13, rate
    assert all(r[0] <= END.isoformat() for r in a["rows"])
    assert len({r[1] for r in a["rows"]}) == n  # job numbers unique
    return n


if __name__ == "__main__":
    a = make()
    n = check(a)
    out = Path(__file__).resolve().parent / "archive.js"
    out.write_text("// Generated by make_archive.py (fictional data).\nwindow.ARCHIVE = " +
                   json.dumps(a, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size / 1e3:.0f} KB): {n} sent jobs, {START} to {END}")
