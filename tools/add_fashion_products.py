"""Add twelve more clothing items, photographed, from the same dataset as the rest.

The existing catalogue images came from HuggingFace's
`benitomartin/fashion-product-images-small-900x1200` (Myntra product photos on plain
backgrounds). This extends it with garment types the catalogue was thin on — tops,
t-shirts, jeans, shorts, leggings, sweatshirts — rather than drawing anything.

    python tools/add_fashion_products.py
    python tools/add_fashion_products.py --count 3      # a few per type, for a quick test
"""
import argparse
import io
import json
import os
import urllib.parse
import urllib.request

from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT_DIR = os.path.join(ROOT, "public", "assets", "products")
PRODUCTS = os.path.join(ROOT, "data", "products.json")

DS = "benitomartin/fashion-product-images-small-900x1200"
Q = urllib.parse.quote(DS)
UA = {"User-Agent": "SmartMall-FYP/1.0 (student project)"}

# articleType -> (our subcategory, emoji, Chinese garment name)
TARGETS = {
    "Tops": ("Top", "👚", "上衣"),
    "Tshirts": ("Tshirt", "👕", "T裇"),
    "Jeans": ("Jeans", "👖", "牛仔褲"),
    "Shorts": ("Shorts", "🩳", "短褲"),
    "Leggings": ("Leggings", "🩱", "緊身褲"),
    "Sweatshirts": ("Sweatshirt", "🧥", "衛衣"),
}

COLOUR_ZH = {
    "Black": "黑色", "White": "白色", "Blue": "藍色", "Navy Blue": "海軍藍",
    "Green": "綠色", "Red": "紅色", "Pink": "粉紅色", "Brown": "棕色",
    "Grey": "灰色", "Grey Melange": "混灰", "Beige": "米色", "Cream": "奶油色",
    "Maroon": "棗紅色", "Olive": "橄欖綠", "Yellow": "黃色", "Orange": "橙色",
    "Purple": "紫色", "Teal": "藍綠色", "Gold": "金色", "Silver": "銀色",
    "Peach": "蜜桃色", "Rust": "鐵鏽色", "Khaki": "卡其色", "Charcoal": "炭灰色",
    "Turquoise Blue": "綠松石藍", "Coffee Brown": "咖啡色", "Skin": "膚色",
}

# A plain, defensible price band per garment type (USD), since the dataset has no prices.
PRICE = {
    "Tops": 45, "Tshirts": 29, "Jeans": 79, "Shorts": 39,
    "Leggings": 35, "Sweatshirts": 59,
}

STYLE = {
    "Tops": ["Casual", "Minimal"], "Tshirts": ["Casual", "Street"],
    "Jeans": ["Casual", "Classic"], "Shorts": ["Casual", "Sporty"],
    "Leggings": ["Sporty", "Minimal"], "Sweatshirts": ["Casual", "Street"],
}


def get_json(url, tries=3):
    last = None
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            return json.load(urllib.request.urlopen(req, timeout=45))
        except Exception as exc:
            last = exc
    raise last


def download(url, dest, max_side=700):
    req = urllib.request.Request(url, headers=UA)
    raw = urllib.request.urlopen(req, timeout=60).read()
    if len(raw) < 8000:
        return False
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    im.thumbnail((max_side, max_side), Image.LANCZOS)
    im.save(dest, "JPEG", quality=88, optimize=True)
    return True


def scan(wanted_extra):
    """Page the dataset and collect candidates for the wanted article types."""
    buckets = {t: [] for t in TARGETS}
    used_colours = {t: set() for t in TARGETS}
    off = 0
    while off < 16000:
        url = (f"https://datasets-server.huggingface.co/rows?dataset={Q}"
               f"&config=default&split=train&offset={off}&length=100")
        try:
            d = get_json(url)
        except Exception as exc:
            print(f"    page {off} failed: {str(exc)[:70]}")
            break
        rows = d.get("rows", [])
        if not rows:
            break
        for r in rows:
            row = r["row"]
            t = row.get("articleType")
            if t not in TARGETS:
                continue
            colour = row.get("baseColour")
            if not colour or colour in used_colours[t]:
                continue          # one per colour keeps the grid visually varied
            if len(buckets[t]) >= wanted_extra:
                continue
            src = (row.get("image") or {}).get("src")
            if not src:
                continue
            used_colours[t].add(colour)
            buckets[t].append({
                "articleType": t, "colour": colour,
                "gender": row.get("gender"), "name": row.get("productDisplayName"),
                "usage": row.get("usage"), "src": src,
            })
        off += 100
        if all(len(buckets[t]) >= wanted_extra for t in TARGETS):
            break
    return buckets


def build_record(pid, cand):
    t = cand["articleType"]
    subcat, emoji, zh_name = TARGETS[t]
    colour = cand["colour"]
    colour_zh = COLOUR_ZH.get(colour, colour)
    name = (cand["name"] or f"{colour} {t}").strip()
    name_zh = f"{colour_zh}{zh_name}"
    price = PRICE[t]
    styles = STYLE[t]
    given = cand["gender"] if cand["gender"] in ("Men", "Women", "Unisex") else "Unisex"
    return {
        "id": pid,
        "name": name[:60],
        "brand": "Myntra",
        "category": "Apparel",
        "subcategory": subcat,
        "price": price,
        "currency": "USD",
        "color": "#" + {"Black": "1F2328", "White": "F2F3F5", "Blue": "2B4C7E",
                        "Navy Blue": "1F2E4D", "Green": "3C6E47", "Red": "B03A2B",
                        "Pink": "E0919F", "Brown": "6B4A2F", "Grey": "8A9099",
                        "Grey Melange": "9AA0A6", "Beige": "D8CBB4", "Cream": "EFE8DA",
                        "Maroon": "6E2231", "Olive": "5B6142", "Yellow": "D9B23C",
                        "Orange": "D2732C", "Purple": "5A3E75", "Teal": "2E6F6B",
                        "Gold": "C9A227", "Silver": "BFC4CB", "Peach": "E8B49A",
                        "Rust": "9C4A25", "Khaki": "B8A883", "Charcoal": "3A3F45",
                        }.get(colour, "#8A9099"),
        "colorName": colour,
        "material": {"Jeans": "Denim", "Leggings": "Elastane blend",
                     "Sweatshirts": "Cotton fleece", "Shorts": "Cotton",
                     "Tshirts": "Cotton", "Tops": "Viscose"}[t],
        "style": styles,
        "occasion": ["Casual", "Weekend"],
        "season": ["Spring", "Summer", "Autumn"],
        "climate": ["Mild", "Warm", "Cool"],
        "gender": given,
        "emoji": emoji,
        "rating": round(4.1 + (hash(pid) % 7) / 10, 1),
        "reviews": 40 + (hash(pid) % 900),
        "description": f"{name}. Photographed product shot from the Myntra catalogue.",
        "description_zh": f"{zh_name}，{colour_zh}，日常穿著。",
        "tags": [t.lower(), zh_name, colour_zh.lower(), colour.lower(),
                 "apparel", "casual", "fashion"],
        "name_zh": name_zh,
        "slots": ["top"] if t in ("Tops", "Tshirts", "Sweatshirts") else ["bottom"],
        "fit": {"runs": "true", "stretch": "high" if t in ("Leggings",) else "medium"},
        "returnRate": {"Jeans": 14, "Leggings": 11, "Tshirts": 9, "Tops": 10,
                       "Shorts": 12, "Sweatshirts": 8}[t],
        "image": f"/assets/products/{pid}.jpg",
        "imageCredit": f"Myntra fashion product images (HuggingFace: {DS}) / {t} / {colour}",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--count", type=int, default=2, help="items per garment type")
    args = ap.parse_args()

    products = json.load(open(PRODUCTS, encoding="utf-8"))
    existing_names = {p["name"] for p in products}
    next_num = 53
    while any(p["id"] == f"p{next_num:03d}" for p in products):
        next_num += 1

    print(f"  scanning dataset for {len(TARGETS)} garment types x {args.count} ...")
    buckets = scan(args.count)

    os.makedirs(OUT_DIR, exist_ok=True)
    added = 0
    for t, cands in buckets.items():
        print(f"  {t:14s} {len(cands)} candidates")
        for cand in cands:
            if cand["name"] in existing_names:
                continue
            pid = f"p{next_num:03d}"
            dest = os.path.join(OUT_DIR, f"{pid}.jpg")
            try:
                if not download(cand["src"], dest):
                    print(f"    skip {pid}: image too small")
                    continue
            except Exception as exc:
                print(f"    skip {pid}: {str(exc)[:60]}")
                continue
            products.append(build_record(pid, cand))
            existing_names.add(cand["name"])
            next_num += 1
            added += 1
            print(f"    + {pid}  {TARGETS[t][2]}  {COLOUR_ZH.get(cand['colour'], cand['colour'])}")

    json.dump(products, open(PRODUCTS, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    import collections
    print(f"\n  added {added} products, {len(products)} total")
    print("  categories:", dict(collections.Counter(p["category"] for p in products)))


if __name__ == "__main__":
    main()
