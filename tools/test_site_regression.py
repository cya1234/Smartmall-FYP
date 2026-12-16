"""Full-site regression check after the CLIP integration."""
import json
import os
import re
import sys
import urllib.request

BASE = "http://127.0.0.1:3000"
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
fails = []


def get(path):
    return json.load(urllib.request.urlopen(BASE + path, timeout=30))


def post(path, payload):
    req = urllib.request.Request(
        BASE + path, data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    return json.load(urllib.request.urlopen(req, timeout=60))


def check(name, cond, detail=""):
    print(f"  {'PASS' if cond else 'FAIL'}  {name:40s} {detail}")
    if not cond:
        fails.append(name)


print("== core ==")
check("health", get("/api/health").get("ok") is True)
products = get("/api/products")
check("catalog", len(products) >= 45, f"{len(products)} products")
check("zh search", len(get("/api/products?q=%E6%BB%91%E9%9B%AA")) > 0, "滑雪")

print("\n== original AI modules still work ==")
a = post("/api/assistant", {"query": "我下個月要去海島婚禮，穿什麼好？", "lang": "zh"})
check("assistant memory", len(a.get("memoryUsed", [])) > 0, a["bundles"][0]["title"][:34])
pa = post("/api/price-agent", {"productIds": ["p031", "p032"], "lang": "zh"})
check("price agent", pa["summary"]["negotiatedTotal"] < pa["summary"]["originalTotal"],
      f"{pa['summary']['originalTotal']} -> {pa['summary']['negotiatedTotal']}")
# Social voting is now by real registered users, so this creates two accounts, posts a
# try-on poll and votes on it from the other one. The accounts are removed afterwards.
import time as _time
from http.cookiejar import CookieJar as _CookieJar


def _client():
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(_CookieJar()))


def _call(opener, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        BASE + path, data=data,
        headers={"Content-Type": "application/json"} if data else {})
    return json.load(opener.open(req, timeout=60))


_stamp = str(int(_time.time()))
_u1, _u2 = _client(), _client()
_call(_u1, "/api/auth/register", {"email": f"reg1.{_stamp}@example.com", "password": "Strong1234", "name": "Reg One"})
_call(_u2, "/api/auth/register", {"email": f"reg2.{_stamp}@example.com", "password": "Strong1234", "name": "Reg Two"})
_poll = _call(_u1, "/api/social/feed", {"type": "poll", "productId": "p031", "text": "適合我嗎？"})["post"]
_voted = _call(_u2, f"/api/social/feed/{_poll['id']}/vote", {"vote": "love"})
_tally = _voted["post"]["poll"]["tally"]
check("social voting (real users)", _tally["total"] == 1 and _tally["love"] == 1, str(_tally))


def _cleanup_social_test_accounts():
    up = os.path.join(ROOT, "data", "users.json")
    try:
        with open(up, encoding="utf-8") as f:
            users = json.load(f)
    except Exception:
        return
    drop = {u["id"] for u in users["users"] if _stamp in u["email"] and u["email"].endswith("@example.com")}
    if not drop:
        return
    users["users"] = [u for u in users["users"] if u["id"] not in drop]
    with open(up, "w", encoding="utf-8") as f:
        json.dump(users, f, ensure_ascii=False, indent=1)
    sp = os.path.join(ROOT, "data", "sessions.json")
    try:
        with open(sp, encoding="utf-8") as f:
            sess = json.load(f)
        sess["sessions"] = {t: s for t, s in sess["sessions"].items() if s.get("userId") not in drop}
        with open(sp, "w", encoding="utf-8") as f:
            json.dump(sess, f, ensure_ascii=False, indent=1)
    except Exception:
        pass
    socp = os.path.join(ROOT, "data", "social.json")
    try:
        with open(socp, encoding="utf-8") as f:
            soc = json.load(f)
        soc["posts"] = [p for p in soc.get("posts", []) if p.get("authorId") not in drop]
        with open(socp, "w", encoding="utf-8") as f:
            json.dump(soc, f, ensure_ascii=False, indent=1)
    except Exception:
        pass


_cleanup_social_test_accounts()
pr = get("/api/profile?lang=zh")
check("profile/memory", len(pr["insights"]) > 0 and len(pr["wardrobe"]) > 0,
      f"{len(pr['insights'])} insights, {len(pr['wardrobe'])} wardrobe")
r1 = get("/api/return-risk/p032?lang=zh")
check("return prediction", r1["recommendedSize"] != r1["usualSize"], f"{r1['usualSize']}->{r1['recommendedSize']}")
s = post("/api/support/session", {"productId": "p004", "reason": "defect"})
an = post("/api/support/analyze", {"sessionId": s["id"], "lang": "zh",
                                   "features": {"brightness": 0.42, "edgeDensity": 0.09,
                                                "colourVariance": 0.21, "darkSpotRatio": 0.14, "saturation": 0.35}})
form = post("/api/support/submit", {"sessionId": s["id"], "lang": "zh"})
check("smart support", form["rma"].startswith("RMA-"), f"{an['label_zh']} -> {form['rma']}")
fc = get("/api/forecast/p031")
check("forecast", fc["advisory"]["headline_zh"] is not None, fc["advisory"]["headline_zh"])
# Try-on is now a real CatVTON call: without a photo it reports needs-photo
# (or unavailable if the service is down); the overlay fallback still works.
tr = post("/api/tryon", {"productId": "p031"})
tn = tr.get("status")
check("try-on", tn in ("needs-photo", "unavailable", "synthesized"),
      f"status={tn} engine={tr.get('engine')}")

print("\n== new CLIP visual search ==")
st = get("/api/visual-search/status")
clip_on = st.get("online") is True
if clip_on:
       check("clip online", True, f"{st.get('model')} on {st.get('gpu')}, {st.get('indexed')} indexed")
       vs = post("/api/visual-search", {"query": "a blue ski jacket"})
       # Top-3 rather than top-1: with the 107-item catalogue (50 clothes/trousers
       # added 16 Dec) a padded jacket can outrank the ski jacket on text similarity.
       # This matches the retrieval criterion in tools/test_clip_search.py: an expected
       # item (the blue ski jacket p031 or the navy puffer p007) in the top 3.
       top3 = [r["id"] for r in vs.get("results", [])[:3]]
       check("clip retrieval", vs.get("engine") == "clip" and any(pid in ("p031", "p007") for pid in top3),
             f"top3={top3} {vs.get('tookMs')}ms")
else:
    # CLIP is stopped on purpose (it holds ~640 MiB of VRAM). The site must
    # still answer visual search from the colour fallback.
    vs = post("/api/visual-search", {"query": "a blue ski jacket"})
    check("clip offline -> colour fallback", vs.get("engine") == "colour" and len(vs["results"]) > 0,
          f"engine={vs.get('engine')}, {len(vs['results'])} results")
    print("       (start ai-service/visual_search_service.py to test real CLIP retrieval)")

print("\n== the chosen size is visible and reaches the cart ==")
# This is the bug the site had: product.js marked the picked size with an `active`
# class that no CSS rule defined, so the page showed only the recommended size (which
# has a green rule and a tick). A source-level check is what catches that class of
# mistake; a screenshot caught it first, but this makes it stay fixed.
def served(path):
    return urllib.request.urlopen(BASE + path, timeout=20).read().decode("utf-8", "ignore")

css = served("/css/styles.css")
check("selected size has a style rule", ".size-btn.active" in css,
      "missing .size-btn.active")

prod = served("/js/views/product.js")
check("chosen size is shown as text", "rr.youChose" in prod)
check("add-to-cart carries the size", "addToCart(p.id, qty, chosenSize)" in prod)

cart_js = served("/js/cart.js")
check("the cart stores a size per line", "size: size ||" in cart_js)
check("the cart keeps size when qty changes", "size: c[id]?.size || null" in cart_js)

print("\n== every ui helper a view calls is imported ==")
# This is the bug the home page had: the banner called isZh() but home.js imported
# only { productCard, esc, t }, so render threw a ReferenceError and the page stayed
# blank while every other route worked. A missing import is invisible to node --check
# and to any test that only exercises the API, so check it directly.
UI_EXPORTS = [
    "esc", "fmtPrice", "hexA", "toast", "pName", "pDesc", "mediaInner", "thumbHTML",
    "productCard", "spinner", "emptyState", "itemTile", "agoLabel",
    "t", "bi", "money", "currency", "isZh",
]
bad_imports = []
for name in sorted(os.listdir(os.path.join(ROOT, "public", "js", "views"))):
    if not name.endswith(".js"):
        continue
    src = served(f"/js/views/{name}")
    m = re.search(r"import\s*\{([^}]*)\}\s*from\s*'\.\./ui\.js'", src)
    imported = set()
    if m:
        imported = {x.strip().split(" as ")[0] for x in m.group(1).split(",") if x.strip()}
    # A view may legitimately define its own helper with the same name (survey.js has
    # a local money() formatter), so anything declared in the file is not a miss.
    declared = set(re.findall(r"(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)", src))
    for sym in UI_EXPORTS:
        # a bare call, not a member access and not a string
        if (re.search(r"(?<![\w.])" + re.escape(sym) + r"\s*\(", src)
                and sym not in imported and sym not in declared):
            bad_imports.append(f"{name}:{sym}")
check("no view calls an unimported ui helper", not bad_imports,
      ", ".join(bad_imports[:6]) or f"{len(UI_EXPORTS)} helpers checked")

print("\n== sizing: the Hong Kong way, and not for things without sizes ==")
# Shoe sizes here are the EU/Asian numbers Hong Kong shops quote, with the foot length
# in cm, which is the measurement a shopper can actually check.
shoe = get("/api/return-risk/p013?lang=zh")
labels = [s["label"] for s in (shoe.get("sizes") or [])]
check("shoe sizes are EU numbers, not 'EU 41' strings",
      labels and all(l.isdigit() for l in labels), labels[:4])
check("shoe range covers 36-46", labels[:1] == ["36"] and labels[-1:] == ["46"], f"{labels[:1]}..{labels[-1:]}")
check("shoe sizes carry foot length in cm",
      all(isinstance(s.get("cm"), (int, float)) for s in shoe["sizes"]), shoe["sizes"][:2])
check("the shoe note mentions the Hong Kong convention",
      "歐碼" in (shoe.get("sizeNote") or ""), shoe.get("sizeNote"))
check("the usual shoe size survived the migration", shoe.get("usualSize") == "41", shoe.get("usualSize"))

# A size selector on a pair of earbuds is a bug, not a feature.
for pid in ("p019", "p021", "p022"):
    r = get(f"/api/return-risk/{pid}?lang=zh")
    check(f"{pid} has no size to choose", r.get("sizeable") is False and not r.get("sizes"),
          f"sizeable={r.get('sizeable')} sizes={r.get('sizes')}")
check("apparel still has letter sizes",
      [s["label"] for s in get("/api/return-risk/p001?lang=zh")["sizes"]] ==
      ["XS", "S", "M", "L", "XL", "XXL"])
check("a beanie gets a short ladder, not XS-XXL",
      [s["label"] for s in get("/api/return-risk/p036?lang=zh")["sizes"]] ==
      ["S", "M", "L", "XL"])


print("\n== try-on sample people ==")
try:
    samples = get("/assets/persons/persons.json")
    check("sample people are listed", isinstance(samples, list) and len(samples) >= 8, f"{len(samples)} samples")
    first = urllib.request.urlopen(BASE + "/assets/persons/" + samples[0]["file"], timeout=20)
    check("the first sample loads", first.status == 200, samples[0]["file"])
except Exception as exc:
    check("sample people are listed", False, repr(exc))

print("\n== product photos ==")
withimg = [p for p in products if p.get("image")]
raw = urllib.request.urlopen(BASE + withimg[0]["image"], timeout=20).read()
# Every product photo is a JPEG; the drawn PNG illustrations were replaced or removed.
is_image = raw[:2] == b"\xff\xd8"
check("photos served", is_image and len(raw) > 5000, f"{len(withimg)} photos, {len(raw)//1024}KB")

missing = [p["id"] for p in products if not p.get("image")]
check("every product has an image", not missing, ",".join(missing) or f"all {len(products)}")

# No hand-drawn or generated imagery is left: every product image is a JPEG photograph
# with a source credit (see tools/test_storefront_e2e.py for the full policy check).
non_jpeg = [p["id"] for p in products if not p["image"].endswith(".jpg")]
check("no drawn illustrations remain", not non_jpeg, ",".join(non_jpeg) or f"all {len(products)} are .jpg")

print(f"\n  {'ALL SITE CHECKS PASSED' if not fails else 'FAILURES: ' + ', '.join(fails)}")
sys.exit(1 if fails else 0)
