"""Verify the 50 clothes & trousers added on 16 Dec 2026 (p075–p124).

Offline check (reads data/products.json + public/assets/products). Prints a
summary and exits non-zero if anything is off. This is a maintenance utility,
not part of the automated test count.

Run:  .venv\\Scripts\\python.exe tools\\verify_clothes50.py
"""
import collections
import hashlib
import json
import os
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
PRODUCTS = os.path.join(ROOT, "data", "products.json")
IMAGES = os.path.join(ROOT, "public", "assets", "products")

EXPECTED = {
    "Top": 5, "Tshirt": 5, "Shirt": 6, "Sweater": 5, "Sweatshirt": 5,
    "Jacket": 5, "Jeans": 5, "Trousers": 6, "Track Pants": 4, "Shorts": 4,
}
NEED = ["name", "brand", "category", "subcategory", "price", "colorName", "color", "material",
        "style", "occasion", "season", "climate", "gender", "rating", "reviews", "description",
        "description_zh", "name_zh", "tags", "slots", "fit", "returnRate", "image", "imageCredit",
        "careNotes"]

fails = []


def check(name, ok, detail=""):
    print(f"  {'PASS' if ok else 'FAIL'}  {name:48s} {detail}")
    if not ok:
        fails.append(name)


def main():
    products = json.load(open(PRODUCTS, encoding="utf-8"))
    by_id = {p["id"]: p for p in products}
    new = [by_id[f"p{n:03d}"] for n in range(75, 125) if f"p{n:03d}" in by_id]

    check("catalogue has 107 items", len(products) == 107, f"{len(products)}")
    check("all 50 new ids exist (p075–p124)", len(new) == 50, f"{len(new)}")
    check("all new items are Apparel clothes/bottoms",
          all(p["category"] == "Apparel" for p in new),
          dict(collections.Counter(p["category"] for p in new)))
    counts = collections.Counter(p["subcategory"] for p in new)
    check("garment-type mix matches the plan", dict(counts) == EXPECTED, dict(counts))
    check("adult genders only, 25 Women / 25 Men",
          dict(collections.Counter(p["gender"] for p in new)) == {"Women": 25, "Men": 25},
          dict(collections.Counter(p["gender"] for p in new)))
    missing = [p["id"] for p in new if any(k not in p for k in NEED)]
    check("every new item has full metadata", not missing, ", ".join(missing) or f"{len(new)} checked")
    no_credit = [p["id"] for p in new if "Myntra fashion product images" not in p.get("imageCredit", "")]
    check("every new item credits the photo source", not no_credit, ", ".join(no_credit) or "all credited")
    check("all photos present and unique",
          len({hashlib.md5(open(os.path.join(IMAGES, f"{p['id']}.jpg"), "rb").read()).hexdigest() for p in new}) == 50
          and all(os.path.exists(os.path.join(IMAGES, f"{p['id']}.jpg")) for p in new),
          "50 files, 50 unique hashes")
    zh = collections.Counter(p["name_zh"] for p in products)
    dup_new = [p["name_zh"] for p in new if zh[p["name_zh"]] > 1]
    check("new Chinese names are unique", not dup_new, ", ".join(dup_new) or "ok")
    slots = collections.Counter(s for p in new for s in p["slots"])
    check("slots span top / outerwear / bottom", set(slots) == {"top", "outerwear", "bottom"}, dict(slots))
    prices = sorted(round(p["price"] * 7.8) for p in new)
    check("HKD price range is plausible", 150 <= prices[0] and prices[-1] <= 1600,
          f"HK${prices[0]}–HK${prices[-1]}")
    colours = len({p["colorName"] for p in new})
    check("colour variety", colours >= 12, f"{colours} distinct colours")

    print()
    print("  garment types:", ", ".join(f"{k} {v}" for k, v in counts.items()))
    print("  price range  :", f"HK${prices[0]}–HK${prices[-1]}", "| colours:", colours)
    print("  ALL CHECKS PASSED" if not fails else f"FAILURES: {', '.join(fails)}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
