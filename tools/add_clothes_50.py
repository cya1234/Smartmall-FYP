"""Add ~50 clothes & trousers products (10 garment types) to the SmartMall catalogue.

Source: the same online Myntra fashion catalogue image set used for the existing
products (HuggingFace: benitomartin/fashion-product-images-small-900x1200), via
the HuggingFace datasets-server. Real product photography, no generated imagery.

Selection rules
  * Only clothing (Tops, Tshirts, Shirts, Sweaters, Sweatshirts, Jackets) and
    trousers/bottoms (Jeans, Trousers, Track Pants, Shorts) — no footwear,
    accessories, beauty or ski gear.
  * Adults only (Men / Women / Unisex); no kids' items; no "Ethnic"/"Home" usage.
  * One product per colour inside a subcategory; no duplicate Chinese name.
  * Image bytes must be unique against the existing 57 and within the new batch.
  * Gender balanced where the source has enough of both.

Run:  .venv\\Scripts\\python.exe tools\\add_clothes_50.py
"""
import argparse
import hashlib
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request

from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT_DIR = os.path.join(ROOT, "public", "assets", "products")
PRODUCTS_JSON = os.path.join(ROOT, "data", "products.json")
CACHE = os.path.join(ROOT, ".cache")
MANIFEST = os.path.join(CACHE, "clothes50_manifest.json")
BACKUP = os.path.join(CACHE, "products_before_clothes50.json")

DS = "benitomartin/fashion-product-images-small-900x1200"
Q = urllib.parse.quote(DS)
UA = {"User-Agent": "SmartMall-FYP/1.0 (student project)"}

# articleType -> subcategory, emoji, Chinese garment name, count, price list (USD)
TARGETS = {
    "Tops":        ("Top",        "👚", "上衣",   5, [39, 45, 49, 55, 42]),
    "Tshirts":     ("Tshirt",     "👕", "T裇",   5, [25, 29, 35, 29, 32]),
    "Shirts":      ("Shirt",      "👔", "襯衫",   6, [59, 69, 79, 64, 74, 84]),
    "Sweaters":    ("Sweater",    "🧶", "毛衣",   5, [79, 89, 99, 84, 94]),
    "Sweatshirts": ("Sweatshirt", "🧥", "衛衣",   5, [49, 59, 65, 55, 69]),
    "Jackets":     ("Jacket",     "🧥", "外套",   5, [139, 149, 169, 159, 179]),
    "Jeans":       ("Jeans",      "👖", "牛仔褲", 5, [69, 79, 89, 74, 84]),
    "Trousers":    ("Trousers",   "👖", "長褲",   6, [69, 79, 89, 84, 94, 74]),
    "Track Pants": ("Track Pants", "🩳", "運動褲", 4, [49, 55, 59, 65]),
    "Shorts":      ("Shorts",     "🩳", "短褲",   4, [35, 39, 45, 42]),
}
TOTAL = sum(v[3] for v in TARGETS.values())
FIRST_NUM = 75  # p075 ... p124

# subcategory -> garment facts used by the app (slots, material, fit, return rate)
TYPE_FACTS = {
    "Tops":        ("top",       "Viscose",      "medium", 10),
    "Tshirts":     ("top",       "Cotton",       "medium",  9),
    "Shirts":      ("top",       "Cotton",       "low",    11),
    "Sweaters":    ("top",       "Wool blend",   "medium", 10),
    "Sweatshirts": ("top",       "Cotton fleece", "medium", 8),
    "Jackets":     ("outerwear", "Polyester",    "low",    12),
    "Jeans":       ("bottom",    "Denim",        "medium", 14),
    "Trousers":    ("bottom",    "Cotton blend", "medium", 13),
    "Track Pants": ("bottom",    "Polyester",    "high",   10),
    "Shorts":      ("bottom",    "Cotton",       "medium", 12),
}

# type -> default style / occasion pairs (overridden by the source "usage" when useful)
TYPE_STYLE = {
    "Tops": [["Casual", "Minimal"], ["Elegant", "Casual"]],
    "Tshirts": [["Casual", "Street"], ["Casual", "Minimal"]],
    "Shirts": [["Smart Casual", "Classic"], ["Casual", "Classic"]],
    "Sweaters": [["Cozy", "Classic"], ["Cozy", "Minimal"]],
    "Sweatshirts": [["Casual", "Street"], ["Casual", "Sporty"]],
    "Jackets": [["Classic", "Smart Casual"], ["Casual", "Classic"]],
    "Jeans": [["Casual", "Classic"]],
    "Trousers": [["Smart Casual", "Classic"], ["Classic", "Minimal"]],
    "Track Pants": [["Sporty", "Functional"]],
    "Shorts": [["Casual", "Sporty"]],
}
TYPE_OCC = {
    "Tops": [["Casual", "Weekend"], ["Work", "Dinner"]],
    "Tshirts": [["Casual", "Weekend"]],
    "Shirts": [["Office", "Business", "Interview"], ["Work", "Dinner", "Weekend"]],
    "Sweaters": [["Casual", "Work", "Dinner"]],
    "Sweatshirts": [["Casual", "Weekend"]],
    "Jackets": [["Casual", "Outdoor"], ["Work", "Weekend"]],
    "Jeans": [["Casual", "Weekend"]],
    "Trousers": [["Office", "Business", "Casual"], ["Work", "Dinner", "Weekend"]],
    "Track Pants": [["Casual", "Weekend", "Gym"], ["Outdoor", "Gym"]],
    "Shorts": [["Casual", "Weekend"], ["Outdoor", "Casual"]],
}

# baseColour -> (Chinese, hex). Fallbacks handle "Dark Blue", "Light Grey", ...
COLOUR_INFO = {
    "black": ("黑色", "1F2328"), "white": ("白色", "F2F3F5"), "off white": ("米白色", "F0EDE4"),
    "blue": ("藍色", "2B4C7E"), "navy blue": ("海軍藍", "1F2E4D"), "navy": ("海軍藍", "1F2E4D"),
    "sky blue": ("天藍色", "7FB3D5"), "dark blue": ("深藍色", "1B2F52"), "light blue": ("淺藍色", "9CC3E0"),
    "royal blue": ("皇家藍", "23408C"), "turquoise blue": ("綠松石藍", "3AA6A0"),
    "green": ("綠色", "3C6E47"), "olive": ("橄欖綠", "5B6142"), "dark green": ("深綠色", "2F5239"),
    "light green": ("淺綠色", "9BBF8A"), "forest green": ("森林綠", "2C5137"), "moss": ("苔綠色", "6B7A45"),
    "lime green": ("青檸綠", "9BCB4A"), "mint green": ("薄荷綠", "A8D8C0"), "sea green": ("海綠色", "3E8E7E"),
    "grey": ("灰色", "8A9099"), "gray": ("灰色", "8A9099"), "grey melange": ("混灰色", "9AA0A6"),
    "dark grey": ("深灰色", "5A6068"), "light grey": ("淺灰色", "B9BFC5"), "charcoal": ("炭灰色", "3A3F45"),
    "beige": ("米色", "D8CBB4"), "cream": ("奶油色", "EFE8DA"), "sand": ("沙色", "D6C7A8"),
    "khaki": ("卡其色", "B8A883"), "tan": ("黃褐色", "C2A173"), "taupe": ("灰褐色", "9E9082"),
    "brown": ("棕色", "6B4A2F"), "dark brown": ("深棕色", "4A3220"), "light brown": ("淺棕色", "A47C55"),
    "coffee brown": ("咖啡色", "5A3D2B"), "camel": ("駝色", "B98E5F"),
    "red": ("紅色", "B03A2B"), "dark red": ("深紅色", "8B2A22"), "bright red": ("鮮紅色", "D63B2F"),
    "maroon": ("棗紅色", "6E2231"), "burgundy": ("酒紅色", "6B2030"), "rust": ("鐵鏽色", "9C4A25"),
    "coral": ("珊瑚色", "E8756B"), "crimson": ("深紅色", "A31E3A"),
    "pink": ("粉紅色", "E0919F"), "blush pink": ("腮紅粉", "E9BCC2"), "baby pink": ("淺粉紅色", "F2C6CE"),
    "hot pink": ("桃紅色", "D94F86"), "rose": ("玫瑰色", "C96A7A"), "peach": ("蜜桃色", "E8B49A"),
    "purple": ("紫色", "5A3E75"), "lavender": ("薰衣草紫", "B7A5D8"), "mauve": ("藕紫色", "9B7A9E"),
    "yellow": ("黃色", "D9B23C"), "mustard": ("芥末黃", "C8A03C"),
    "orange": ("橙色", "D2732C"), "teal": ("藍綠色", "2E6F6B"),
    "gold": ("金色", "C9A227"), "silver": ("銀色", "BFC4CB"),
    "nude": ("裸色", "D9B8A0"), "multi": ("多色", "8A9099"), "skin": ("膚色", "E3C3A8"),
}
SKIP_COLOURS = {"skin", "multi", "nude"}
SKIP_USAGE = {"ethnic", "home", None, ""}
ALLOWED_GENDER = {"Men", "Women", "Unisex"}

# source season -> (our seasons, our climates)
SEASON_MAP = {
    "summer": (["Spring", "Summer"], ["Warm", "Tropical", "Mild"]),
    "winter": (["Autumn", "Winter"], ["Cold", "Cool"]),
    "fall": (["Autumn", "Winter"], ["Cool", "Mild"]),
    "spring": (["Spring", "Summer"], ["Mild", "Warm"]),
    "all season": (["Spring", "Autumn", "Winter"], ["Mild", "Cool"]),
}
CARE = "手洗或低溫機洗；不可漂白；陰涼處晾乾。 / Hand wash or low-temperature machine wash; do not bleach; line dry."


def get_json(url, tries=6):
    last = None
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            return json.load(urllib.request.urlopen(req, timeout=60))
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(2.5 + 1.5 * tries)
    raise last


def colour_info(name):
    """Return (display name, Chinese, hex) for a source colour string."""
    raw = (name or "").strip()
    key = raw.lower()
    if key in COLOUR_INFO:
        zh, hx = COLOUR_INFO[key]
        return raw, zh, hx
    # dark / light prefixes
    prefix = ""
    core = key
    for p, zhp in (("dark ", "深"), ("light ", "淺"), ("bright ", "鮮"), ("baby ", "淺"), ("deep ", "深")):
        if key.startswith(p):
            prefix, core = zhp, key[len(p):]
            break
    if core in COLOUR_INFO:
        zh, hx = COLOUR_INFO[core]
        return raw, prefix + zh, hx
    # substring family fallback
    for fam, (zh, hx) in (
        ("black", COLOUR_INFO["black"]), ("white", COLOUR_INFO["white"]),
        ("navy", COLOUR_INFO["navy blue"]), ("blue", COLOUR_INFO["blue"]),
        ("olive", COLOUR_INFO["olive"]), ("green", COLOUR_INFO["green"]),
        ("grey", COLOUR_INFO["grey"]), ("gray", COLOUR_INFO["grey"]),
        ("beige", COLOUR_INFO["beige"]), ("cream", COLOUR_INFO["cream"]),
        ("brown", COLOUR_INFO["brown"]), ("maroon", COLOUR_INFO["maroon"]),
        ("burgundy", COLOUR_INFO["burgundy"]), ("red", COLOUR_INFO["red"]),
        ("pink", COLOUR_INFO["pink"]), ("purple", COLOUR_INFO["purple"]),
        ("lavender", COLOUR_INFO["lavender"]), ("yellow", COLOUR_INFO["yellow"]),
        ("orange", COLOUR_INFO["orange"]), ("teal", COLOUR_INFO["teal"]),
        ("peach", COLOUR_INFO["peach"]), ("khaki", COLOUR_INFO["khaki"]),
        ("rust", COLOUR_INFO["rust"]),
    ):
        if fam in key:
            return raw, prefix + zh, hx
    return raw, raw, "8A9099"


def style_occ_for(article_type, usage, idx):
    styles = TYPE_STYLE[article_type][idx % len(TYPE_STYLE[article_type])]
    occ = TYPE_OCC[article_type][idx % len(TYPE_OCC[article_type])]
    u = (usage or "").strip().lower()
    if u == "sports":
        return ["Sporty", "Functional"], (["Casual", "Weekend", "Gym"] if article_type != "Track Pants" else ["Outdoor", "Gym"])
    if u == "formal" and article_type in ("Shirts", "Trousers", "Jackets", "Sweaters"):
        return ["Formal", "Classic"], ["Formal", "Office", "Business"]
    if u == "smart casual" and article_type in ("Shirts", "Trousers", "Sweaters", "Jackets"):
        return ["Smart Casual", "Classic"], ["Work", "Office", "Casual"]
    if u == "travel" and article_type in ("Jackets", "Trousers", "Shorts"):
        return styles, ["Travel", "Casual", "Outdoor"]
    return list(styles), list(occ)


def season_climate_for(article_type, season):
    s = (season or "all season").strip().lower()
    seasons, climates = SEASON_MAP.get(s, (["Spring", "Autumn", "Winter"], ["Mild", "Cool"]))
    seasons, climates = list(seasons), list(climates)
    if article_type == "Jackets" and "Cold" not in climates:
        climates.insert(0, "Cold")
    if article_type in ("Shorts", "Tshirts", "Tops") and not any(c in climates for c in ("Warm", "Tropical")):
        climates = ["Mild", "Warm"]
    if article_type == "Sweaters" and "Cold" not in climates:
        climates.append("Cold")
    return seasons, climates


EXTRA_POOL = {"Jeans": 40, "Jackets": 30, "Sweaters": 30}


def scan(pool_per_type, max_rows=5000):
    """Page the dataset and collect candidates for every target type."""
    pools = {t: [] for t in TARGETS}
    caps = {t: EXTRA_POOL.get(t, pool_per_type) for t in TARGETS}
    seen_src = set()
    off = 0
    pages = 0
    while off < max_rows:
        url = (f"https://datasets-server.huggingface.co/rows?dataset={Q}"
               f"&config=default&split=train&offset={off}&length=100")
        try:
            d = get_json(url)
        except Exception as exc:  # noqa: BLE001
            print(f"    page {off} failed after retries: {str(exc)[:80]}")
            off += 100
            continue
        rows = d.get("rows", [])
        if not rows:
            break
        pages += 1
        for r in rows:
            row = r["row"]
            t = row.get("articleType")
            if t not in TARGETS:
                continue
            if len(pools[t]) >= caps[t]:
                continue
            gender = row.get("gender")
            if gender not in ALLOWED_GENDER:
                continue
            if (row.get("usage") or "").strip().lower() in SKIP_USAGE:
                continue
            colour = (row.get("baseColour") or "").strip()
            if not colour or colour.lower() in SKIP_COLOURS:
                continue
            name = (row.get("productDisplayName") or "").strip()
            if not name or any(w in name.lower() for w in ("kids", "baby", "infant", "boy's", "girl's")):
                continue
            src = (row.get("image") or {}).get("src")
            if not src or src in seen_src:
                continue
            seen_src.add(src)
            pools[t].append({
                "type": t, "colour": colour, "gender": gender, "name": name,
                "usage": row.get("usage"), "season": row.get("season"), "src": src,
            })
        off += 100
        time.sleep(0.45)
        if pages % 10 == 0:
            print(f"    scanned {off} rows · " + " ".join(f"{t[:4]}:{len(pools[t])}" for t in TARGETS))
        if all(len(pools[t]) >= caps[t] for t in TARGETS):
            break
    print(f"    scan done: {off} rows, pools: " + ", ".join(f"{t}={len(pools[t])}" for t in TARGETS))
    return pools


def rank_candidates(t, pools, existing_colours, existing_zh):
    """Candidates for one type, in the order we would try them.

    First pass: one per colour and a unique Chinese name. When the source cannot
    offer enough distinct colours (Jeans), a second pass adds clearly qualified
    names (Washed blue / Women's blue / Men's blue) so the list stays readable.
    """
    used_colours = set(existing_colours)
    used_zh = set(existing_zh)
    primary, overflow = [], []
    for cand in pick_gender_balanced(pools[t], len(pools[t])):
        ckey = cand["colour"].strip().lower()
        _raw, czh, _hex = colour_info(cand["colour"])
        nzh = name_zh_for(t, cand, used_zh, czh)
        if ckey in used_colours or nzh is None:
            overflow.append((cand, czh))
            continue
        used_colours.add(ckey)
        used_zh.add(nzh)
        primary.append(dict(cand, name_zh=nzh))
    extra = []
    overflow = sorted(overflow, key=lambda x: 0 if "blue" in x[0]["colour"].lower() else 1)
    for cand, czh in overflow:
        nzh = name_zh_for(t, cand, used_zh, czh, allow_qualifier=(t == "Jeans"))
        if not nzh:
            continue
        used_zh.add(nzh)
        extra.append(dict(cand, name_zh=nzh))
    return primary + extra


def name_zh_for(article_type, cand, used_zh, colour_zh, allow_qualifier=False):
    """Chinese product name. For jeans, add a fit/wash/gender qualifier when the
    plain colour name is already taken (the source only has Blue/White/Grey left)."""
    zh_name = TARGETS[article_type][2]
    base = f"{colour_zh}{zh_name}"
    if base not in used_zh:
        return base
    if not allow_qualifier:
        return None
    nm = (cand["name"] or "").lower()
    tries = []
    if "wash" in nm:
        tries.append(f"洗水{base}")
    if "slim" in nm or "skinny" in nm:
        tries.append(f"修身{base}")
    if "straight" in nm:
        tries.append(f"直筒{base}")
    if "relaxed" in nm or "loose" in nm:
        tries.append(f"寬鬆{base}")
    gz = {"Men": "男裝", "Women": "女裝", "Unisex": "中性"}.get(cand["gender"], "")
    if gz:
        tries.append(f"{gz}{base}")
    for x in tries:
        if x not in used_zh:
            return x
    return None


def pick_gender_balanced(cands, n):
    """Order candidates to alternate women/men as far as the pool allows."""
    women = [c for c in cands if c["gender"] == "Women"]
    men = [c for c in cands if c["gender"] == "Men"]
    uni = [c for c in cands if c["gender"] == "Unisex"]
    out = []
    wi = mi = ui = 0
    while len(out) < len(women) + len(men) + len(uni):
        if len(out) % 2 == 0:
            if wi < len(women):
                out.append(women[wi]); wi += 1
            elif mi < len(men):
                out.append(men[mi]); mi += 1
            elif ui < len(uni):
                out.append(uni[ui]); ui += 1
        else:
            if mi < len(men):
                out.append(men[mi]); mi += 1
            elif wi < len(women):
                out.append(women[wi]); wi += 1
            elif ui < len(uni):
                out.append(uni[ui]); ui += 1
    return out


def md5_file(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url, dest, max_side=700):
    req = urllib.request.Request(url, headers=UA)
    raw = urllib.request.urlopen(req, timeout=90).read()
    if len(raw) < 8000:
        return False
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    if im.width < 400 or im.height < 500:
        return False
    im.thumbnail((max_side, max_side), Image.LANCZOS)
    im.save(dest, "JPEG", quality=88, optimize=True)
    return True


def num(pid):
    return int(pid[1:])


def build_record(pid, cand, idx):
    t = cand["type"]
    subcat, emoji, zh_name, _n, prices = TARGETS[t]
    colour = cand["colour"]
    _, colour_zh, colour_hex = colour_info(colour)
    name = cand["name"].strip()[:60]
    name_zh = cand.get("name_zh") or f"{colour_zh}{zh_name}"
    slot, material, stretch, ret = TYPE_FACTS[t]
    styles, occ = style_occ_for(t, cand["usage"], idx)
    seasons, climates = season_climate_for(t, cand["season"])
    gender = cand["gender"]
    seed = int(hashlib.md5(pid.encode()).hexdigest()[:8], 16)
    rating = round(4.2 + (seed % 7) / 10, 1)
    reviews = 40 + (seed % 620)
    tags = []
    for x in [t.lower(), zh_name, colour_zh, colour.lower(), "apparel", *[s.lower() for s in styles], "fashion"]:
        if x and x not in tags:
            tags.append(x)
    return {
        "id": pid,
        "name": name,
        "brand": "Myntra",
        "category": "Apparel",
        "subcategory": subcat,
        "price": prices[idx % len(prices)],
        "currency": "USD",
        "color": "#" + colour_hex,
        "colorName": colour,
        "material": material,
        "style": styles,
        "occasion": occ,
        "season": seasons,
        "climate": climates,
        "gender": gender,
        "emoji": emoji,
        "rating": rating,
        "reviews": reviews,
        "description": f"{name}. Photographed product shot from the Myntra catalogue.",
        "description_zh": f"{zh_name}，{colour_zh}。材質：{material}。建議手洗或低溫機洗，不可漂白，陰涼處晾乾。",
        "tags": tags,
        "name_zh": name_zh,
        "slots": [slot],
        "fit": {"runs": "true", "stretch": stretch},
        "returnRate": ret,
        "image": f"/assets/products/{pid}.jpg",
        "imageCredit": f"Myntra fashion product images (HuggingFace: {DS}) / {t} / {colour}",
        "careNotes": CARE,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pool", type=int, default=24, help="candidates collected per type")
    ap.add_argument("--max-rows", type=int, default=5000)
    args = ap.parse_args()

    products = json.load(open(PRODUCTS_JSON, encoding="utf-8"))
    existing_by_sub = {}
    existing_zh = set()
    for p in products:
        existing_by_sub.setdefault(p["subcategory"], set()).add(p["colorName"].strip().lower())
        existing_zh.add(p["name_zh"])
    existing_hashes = {md5_file(os.path.join(OUT_DIR, f)) for f in os.listdir(OUT_DIR) if f.endswith(".jpg")}
    print(f"  catalogue: {len(products)} items, {len(existing_hashes)} images")

    t0 = time.time()
    pools = scan(args.pool, args.max_rows)
    print(f"  scan took {time.time() - t0:.0f}s")

    # rank candidates per type (first pick + spares used if a download fails)
    ranked = {}
    for t, (subcat, _emoji, _zh, n, _prices) in TARGETS.items():
        ranked[t] = rank_candidates(t, pools, existing_by_sub.get(subcat, set()), existing_zh)
        print(f"    ranked {t}: {len(ranked[t])} candidates for {n} slots")

    # backup before writing
    os.makedirs(CACHE, exist_ok=True)
    if not os.path.exists(BACKUP):
        json.dump(products, open(BACKUP, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"  backup: {BACKUP}")

    new_records, manifest = [], []
    batch_hashes = set()
    pid_num = FIRST_NUM
    for t, meta in TARGETS.items():
        need = meta[3]
        got = 0
        for cand in ranked[t]:
            if got >= need:
                break
            pid = f"p{pid_num:03d}"
            dest = os.path.join(OUT_DIR, f"{pid}.jpg")
            ok = False
            for attempt in range(2):
                try:
                    req = urllib.request.Request(cand["src"], headers=UA)
                    raw = urllib.request.urlopen(req, timeout=90).read()
                    if len(raw) < 8000:
                        raise ValueError("tiny image")
                    im = Image.open(io.BytesIO(raw)).convert("RGB")
                    if im.width < 400 or im.height < 500:
                        raise ValueError("small image")
                    im.thumbnail((700, 700), Image.LANCZOS)
                    buf = io.BytesIO()
                    im.save(buf, "JPEG", quality=88, optimize=True)
                    data = buf.getvalue()
                    digest = hashlib.md5(data).hexdigest()
                    if digest in existing_hashes or digest in batch_hashes:
                        raise ValueError("duplicate image")
                    with open(dest, "wb") as f:
                        f.write(data)
                    batch_hashes.add(digest)
                    ok = True
                    break
                except Exception as exc:  # noqa: BLE001
                    print(f"    retry {pid} ({cand['type']} / {cand['name'][:30]}): {str(exc)[:60]}")
                    if os.path.exists(dest):
                        os.remove(dest)
                    time.sleep(1.0)
            if not ok:
                print(f"    ↷ spare needed — skipped candidate ({cand['name'][:36]})")
                continue
            rec = build_record(pid, cand, got)
            new_records.append(rec)
            manifest.append({
                "id": pid, "type": cand["type"], "subcategory": rec["subcategory"],
                "name": rec["name"], "name_zh": rec["name_zh"], "colour": cand["colour"],
                "gender": cand["gender"], "usage": cand["usage"], "season": cand["season"],
                "price_usd": rec["price"], "src": cand["src"],
            })
            print(f"    ✓ {pid}  {cand['type']:<12} {cand['gender']:<6} {cand['colour']:<14} {cand['name'][:42]}")
            pid_num += 1
            got += 1
        if got < need:
            print(f"    ⚠ {t}: only {got}/{need} downloaded")

    print(f"  downloaded {len(new_records)}/{TOTAL} new products")
    if len(new_records) < TOTAL:
        print("  ⚠ incomplete batch — products.json not modified")
        return 1

    products.extend(new_records)
    json.dump(products, open(PRODUCTS_JSON, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(manifest, open(MANIFEST, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"  ✅ products.json now has {len(products)} items (added p{FIRST_NUM:03d}–p{num(new_records[-1]['id']):03d})")
    print(f"  manifest: {MANIFEST}")


if __name__ == "__main__":
    sys.exit(main() or 0)
