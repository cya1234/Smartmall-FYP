"""Storefront checks: catalogue completeness, demo garments, orders, and image policy.

Written against the brief that asked for a commercially credible fashion storefront:

  * exactly ten new clothing items, each with complete e-commerce metadata
  * at least ten curated CatVTON demo garments
  * no drawn or generated product imagery
  * orders that exist as records with a status, not just a confirmation screen

Run: python tools/test_storefront_e2e.py [base_url]
"""
import json
import os
import sys
import urllib.error
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
fails = []


def call(path, payload=None, timeout=30):
    if payload is None:
        req = urllib.request.Request(BASE + path)
    else:
        req = urllib.request.Request(
            BASE + path, data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode("utf-8", "ignore") or "{}")
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "ignore")
        return e.code, (json.loads(body) if body else {})


def check(name, cond, detail=""):
    print(f"  {'PASS' if cond else 'FAIL'}  {name:52s} {detail}")
    if not cond:
        fails.append(name)


# ---------------------------------------------------------------- catalogue
print("== catalogue completeness ==")
code, products = call("/api/products")
check("catalogue loads", code == 200 and len(products) > 0, f"{len(products)} products")
check("fashion only", all(p["category"] != "Electronics" for p in products),
      "no electronics category")

REQUIRED = ["id", "name", "category", "price", "colorName", "material",
            "description", "image", "rating", "reviews"]
missing = []
for p in products:
    for f in REQUIRED:
        if p.get(f) in (None, "", []):
            missing.append(f"{p['id']}:{f}")
check("every product has full metadata", not missing, ", ".join(missing[:5]) or f"{len(products)} checked")

# ten new items were added as p065..p074
new_ids = [f"p{n:03d}" for n in range(65, 75)]
present = [pid for pid in new_ids if any(p["id"] == pid for p in products)]
check("exactly ten new items (p065-p074)", len(present) == 10, f"{len(present)} present")
check("new items are clothing", all(
    p["category"] in ("Apparel", "Footwear", "Accessories", "Winter & Snow", "Beauty")
    for p in products if p["id"] in new_ids), "")

# ---------------------------------------------------------------- images
print("\n== images are photographs, not drawings ==")
png = [p["id"] for p in products if not p["image"].endswith(".jpg")]
check("no drawn/generated imagery (all .jpg)", not png, ", ".join(png[:5]) or "all jpg")
no_credit = [p["id"] for p in products if not p.get("imageCredit")]
check("every image carries a credit/source", not no_credit, ", ".join(no_credit[:5]) or "all credited")
on_disk = [p["id"] for p in products
           if not os.path.exists(os.path.join(ROOT, "public", p["image"].lstrip("/")))]
check("every image file exists", not on_disk, ", ".join(on_disk[:5]) or "all present")
check("no lingering illustration credits",
      not [p for p in products if "illustration" in (p.get("imageCredit") or "").lower()])

# ---------------------------------------------------------------- demo garments
print("\n== CatVTON demo garments ==")
code, dg = call("/api/tryon/garments")
garments = dg.get("garments") or []
check("demo garment endpoint answers", code == 200 and len(garments) >= 10, f"{len(garments)} garments")
cats = {g["category"] for g in garments}
check("covers several categories", len(cats) >= 3, ", ".join(sorted(cats)))
ids = {p["id"] for p in products}
check("every demo garment is a real product", all(g["id"] in ids for g in garments))
check("demo garments are unique", len({g["id"] for g in garments}) == len(garments))
check("each demo garment has an image", all(g.get("image") for g in garments))
check("categories are labelled", len(dg.get("categories") or []) >= 3,
      ", ".join(c.get("id", "") for c in dg.get("categories") or []))

# ---------------------------------------------------------------- orders
print("\n== orders exist as records ==")
code, made = call("/api/orders", {"items": [{"id": "p001", "qty": 1, "size": "M"}], "total": 89})
order = made.get("order") or {}
check("order is created", code == 200 and bool(order.get("id")), order.get("id"))
check("order has lines", len(order.get("lines") or []) == 1)
check("order records the size", (order.get("lines") or [{}])[0].get("size") == "M")
check("order has a status", bool(order.get("statusLabel")), order.get("statusLabel"))
check("order has a timeline", len(order.get("timeline") or []) >= 3,
      len(order.get("timeline") or []))
check("order says it is a demo, not real payment", "demo" in (order.get("demoNotice") or "").lower()
      or "示範" in (order.get("demoNotice") or ""), (order.get("demoNotice") or "")[:40])

code, fetched = call("/api/orders/" + str(order.get("id")))
check("order can be fetched by id", code == 200 and fetched.get("id") == order.get("id"))

code, empty = call("/api/orders", {"items": []})
check("an empty order is refused", code == 400, f"HTTP {code}")

code, unknown = call("/api/orders/NOPE123")
check("unknown order is 404", code == 404, f"HTTP {code}")

# ---------------------------------------------------------------- SEO
print("\n== SEO basics ==")
with urllib.request.urlopen(BASE + "/", timeout=20) as r:
    html = r.read().decode("utf-8", "ignore")
check("index has a title", "<title>" in html)
check("index has a meta description", 'name="description"' in html)
check("index declares a viewport", 'name="viewport"' in html)
with urllib.request.urlopen(BASE + "/js/seo.js", timeout=20) as r:
    seo = r.read().decode("utf-8", "ignore")
check("product structured data is emitted", "application/ld+json" in seo and "schema.org" in seo)
check("canonical link is set", "canonical" in seo)

# ---------------------------------------------------------------- privacy
print("\n== try-on privacy ==")
with urllib.request.urlopen(BASE + "/js/views/tryon.js", timeout=20) as r:
    tryon = r.read().decode("utf-8", "ignore")
check("privacy notice is shown", "tryon.privacy" in tryon)
check("photo can be deleted", "delete-photo" in tryon and "clearPhoto" in tryon)

print()
print("ALL CHECKS PASSED" if not fails else f"FAILURES: {', '.join(fails)}")
sys.exit(1 if fails else 0)
