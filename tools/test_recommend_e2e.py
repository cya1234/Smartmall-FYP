"""End-to-end checks for the personalisation layer (SPS API, attention, consent, wheel, try-on history).

Runs against a live server (default http://127.0.0.1:3000).
Run:  .venv\\Scripts\\python.exe tools\\test_recommend_e2e.py
"""
import http.cookiejar
import json
import sys
import time
import urllib.error
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
STAMP = str(int(time.time()))
fails = []


def check(name, ok, detail=""):
    print(f"  {'PASS' if ok else 'FAIL'}  {name:50s} {detail}")
    if not ok:
        fails.append(name)


class Session:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.cookie = None

    def call(self, path, method="GET", body=None):
        data = None
        headers = {}
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if self.cookie:
            headers["Cookie"] = self.cookie
        req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
        try:
            with self.opener.open(req, timeout=30) as r:
                raw = r.read().decode("utf-8", "ignore")
                sc = r.headers.get("set-cookie")
                if sc:
                    self.cookie = sc.split(";")[0]
                return r.status, json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "ignore")
            try:
                return e.code, json.loads(raw)
            except Exception:
                return e.code, {"raw": raw}


def register(sess, email, name):
    code, r = sess.call("/api/auth/register", "POST", {"email": email, "password": "RecPass1234", "name": name, "remember": True})
    return code, r


CHLOE_ONBOARDING = {
    "categories": ["Apparel", "Footwear"],
    "styles": ["Minimal", "Smart Casual", "Classic"],
    "colours": ["Navy Blue", "Beige", "White", "Grey"],
    "avoidColours": ["Pink", "Coral", "Red"],
    "occasions": ["Work", "Weekend", "Dinner"],
    "materials": ["Cotton", "Linen"],
    "budget": {"min": 300, "max": 1500},
    "pairs": [{"winner": "p004", "loser": "p007"}],
}
MARCO_ONBOARDING = {
    "categories": ["Apparel"],
    "styles": ["Street", "Sporty", "Casual"],
    "colours": ["Black", "Navy Blue", "Grey", "Olive"],
    "avoidColours": ["Beige", "Cream", "Pink"],
    "occasions": ["Weekend", "Outdoor", "Gym"],
    "materials": ["Cotton"],
    "budget": {"min": 150, "max": 800},
    "pairs": [],
}


def main():
    print("\n== setup: three accounts + guest ==")
    a = Session(); b = Session(); c = Session(); e = Session(); guest = Session()
    email_a, email_b, email_c, email_e = (f"rec.a.{STAMP}@example.com", f"rec.b.{STAMP}@example.com",
                                         f"rec.c.{STAMP}@example.com", f"rec.e.{STAMP}@example.com")
    ca, ra = register(a, email_a, "Rec Chloe")
    cb, rb = register(b, email_b, "Rec Marco")
    cc, rc = register(c, email_c, "Rec Cold")
    ce, re_ = register(e, email_e, "Rec Wheel")
    check("accounts register", ca == 200 and cb == 200 and cc == 200 and ce == 200, f"{ca}/{cb}/{cc}/{ce}")
    check("registration sets a session cookie", all(s.cookie for s in (a, b, c, e)) and len({s.cookie for s in (a, b, c, e)}) == 4)

    # ---------------------------------------------------------------- cold start
    print("\n== cold start (fresh account) ==")
    code, cold = c.call("/api/recommendations?scope=home")
    check("recommendations answer for a fresh account", code == 200 and cold.get("ok") is True)
    check("fresh account is cold start", cold.get("coldStart") is True and cold.get("mode") == "popular", f"mode={cold.get('mode')}")
    check("cold start has 5 items with no fake match", len(cold.get("items", [])) == 5 and all(x.get("match") is None for x in cold["items"]))
    check("cold start explains itself", cold["items"][0]["reasons"][0]["key"] == "cold-start")
    check("cold start reports no answers", cold.get("profile", {}).get("hasAnswers") is False)
    check("guest can call recommendations too", guest.call("/api/recommendations?scope=home")[0] == 200)
    check("guest cannot read /api/me/data", guest.call("/api/me/data")[0] == 401)

    # ---------------------------------------------------------------- onboarding A/B
    print("\n== onboarding + attention: Chloe vs Marco ==")
    check("Chloe onboarding saves", a.call("/api/onboarding", "POST", CHLOE_ONBOARDING)[0] == 200)
    check("Marco onboarding saves", b.call("/api/onboarding", "POST", MARCO_ONBOARDING)[0] == 200)
    ca_pref = a.call("/api/me/preferences", "PUT", {"wardrobeIds": ["p005", "p010", "p014", "p008", "p074"]})
    cb_pref = b.call("/api/me/preferences", "PUT", {"wardrobeIds": ["p056", "p057", "p014", "p039", "p059"]})
    check("per-account wardrobe overlay saves", ca_pref[0] == 200 and cb_pref[0] == 200 and
          ca_pref[1]["preferences"]["wardrobeIds"] == ["p005", "p010", "p014", "p008", "p074"], str(ca_pref[1].get("preferences")))
    check("wardrobe rejects unknown products", a.call("/api/me/preferences", "PUT", {"wardrobeIds": ["p999"]})[1].get("preferences", {}).get("wardrobeIds") == [])
    a.call("/api/me/preferences", "PUT", {"wardrobeIds": ["p005", "p010", "p014", "p008", "p074"]})
    b.call("/api/me/preferences", "PUT", {"wardrobeIds": ["p056", "p057", "p014", "p039", "p059"]})
    for pid in ("p069", "p069", "p073", "p009"):
        a.call("/api/attention", "POST", {"kind": "view", "productId": pid})
    for pid in ("p063", "p063", "p064", "p064"):
        b.call("/api/attention", "POST", {"kind": "view", "productId": pid})
    for pid in ("p069", "p064"):
        a.call("/api/attention", "POST", {"kind": "save", "productId": pid}) if pid == "p069" else b.call("/api/attention", "POST", {"kind": "save", "productId": pid})

    code, ra_ = a.call("/api/recommendations?scope=home&compare=1")
    codeb, rb_ = b.call("/api/recommendations?scope=home&compare=1")
    check("Chloe gets a personalised list", code == 200 and ra_.get("ok") and ra_.get("coldStart") is False)
    check("Marco gets a personalised list", codeb == 200 and rb_.get("ok") and rb_.get("coldStart") is False)
    topA = [x["id"] for x in ra_["items"]]
    topB = [x["id"] for x in rb_["items"]]
    print(f"     Chloe top5: {[(x['id'], x['match']) for x in ra_['items']]}")
    print(f"     Marco top5: {[(x['id'], x['match']) for x in rb_['items']]}")
    check("Chloe top5 matches the SPS fixture", topA == ["p073", "p069", "p103", "p017", "p106"], str(topA))
    check("Marco top5 matches the SPS fixture", topB == ["p064", "p063", "p055", "p060", "p011"], str(topB))
    check("Chloe p073 match = 83", ra_["items"][0]["match"] == 83, ra_["items"][0]["match"])
    check("Marco p064 match = 90", rb_["items"][0]["match"] == 90, rb_["items"][0]["match"])
    check("Chloe and Marco top5 differ by >= 3", len(set(topA) - set(topB)) >= 3, f"shared={sorted(set(topA) & set(topB))}")
    check("every item has bilingual breakdown + reasons",
          all(len(x["breakdown"]) == 6 and x["reasons"] and all(r.get("en") and r.get("zh") for r in x["reasons"]) for x in ra_["items"]))
    check("breakdown sums to match (Chloe)", all(sum(p["points"] for p in x["breakdown"]) == x["match"] for x in ra_["items"]))
    check("reasons quote the chosen styles", any("Because you chose" in r["en"] for x in ra_["items"] for r in x["reasons"]))
    check("Chloe avoided colours hidden", {"p001", "p003", "p023", "p025", "p075", "p079"} <= set(ra_["hidden"]["ids"]),
          f"count={ra_['hidden']['count']}")
    check("Chloe top5 has no avoided colour", not (set(topA) & set(ra_["hidden"]["ids"])))
    check("Marco avoided colours hidden", {"p076", "p069", "p079", "p121"} <= set(rb_["hidden"]["ids"]),
          f"count={rb_['hidden']['count']}")
    check("Chloe owned items excluded", not ({x["id"] for x in ra_["items"]} & {"p005", "p010", "p014", "p008", "p074"}))
    check("before = default catalogue order", ra_["before"][:3] == ["p001", "p002", "p003"])
    check("after = returned list", ra_["after"] == topA)
    check("profile summary carries answers", ra_["profile"]["styles"] == ["Minimal", "Smart Casual", "Classic"] and ra_["profile"]["budget"] == {"min": 300, "max": 1500}, ra_["profile"])
    check("Chloe p073 carries a behaviour reason (viewed once)",
          any(r["key"] == "behaviour" for r in ra_["items"][0]["reasons"]),
          str([r["key"] for r in ra_["items"][0]["reasons"]]))

    # ---------------------------------------------------------------- shop list
    print("\n== shop list (strict score order) ==")
    code, shop = a.call("/api/recommendations?scope=shop&limit=200")
    items = shop.get("items", [])
    check("shop returns the ranked catalogue", code == 200 and 80 <= len(items) <= 90, f"{len(items)} items (107 minus hidden/owned)")
    scores = [x["match"] for x in items]
    check("shop list is sorted by match desc", scores == sorted(scores, reverse=True))
    check("shop includes new 50-item batch", any(x["id"] in ("p103", "p106", "p101") for x in items))

    # ---------------------------------------------------------------- feedback
    print("\n== 'not for me' feedback + isolation ==")
    before_b = {x["id"]: x["match"] for x in b.call("/api/recommendations?scope=shop&limit=200")[1]["items"]}
    check("feedback rejects unknown product", a.call("/api/recommendations/feedback", "POST", {"productId": "nope", "action": "not_for_me"})[0] == 400)
    check("feedback rejects unknown action", a.call("/api/recommendations/feedback", "POST", {"productId": "p073", "action": "whatever"})[0] == 400)
    code, fb = a.call("/api/recommendations/feedback", "POST", {"productId": "p073", "action": "not_for_me"})
    check("feedback records not-for-me", code == 200 and "p073" in fb.get("notForMe", []))
    code, fb_list = a.call("/api/recommendations?scope=shop&limit=200")
    fb_by_id = {x["id"]: x for x in fb_list["items"]}
    check("p073 is penalised by 15", fb_by_id["p073"]["match"] == 68, fb_by_id["p073"]["match"])
    check("same-subcategory p004 is penalised too", fb_by_id["p004"]["match"] == 42, fb_by_id["p004"]["match"])
    check("feedback reason is shown", any(r["key"] == "feedback" for r in fb_by_id["p073"]["reasons"]))
    check("p073 no longer #1 on home", a.call("/api/recommendations?scope=home")[1]["items"][0]["id"] != "p073")
    after_b = {x["id"]: x["match"] for x in b.call("/api/recommendations?scope=shop&limit=200")[1]["items"]}
    check("Chloe's feedback does not affect Marco", before_b == after_b)

    # ---------------------------------------------------------------- wheel unlock
    print("\n== onboarding wheel: coupon + style boost ==")
    e.call("/api/onboarding", "POST", CHLOE_ONBOARDING)
    code, wheel = e.call("/api/wheel/unlock", "POST", {})
    check("wheel unlock answers", code == 200 and wheel.get("ok") is True)
    check("server chose a coupon", isinstance(wheel.get("coupon", {}).get("code"), str) and wheel["coupon"]["code"].startswith("CASH"), str(wheel.get("coupon")))
    check("coupon amount is in the HK$1–12 range", 1 <= (wheel.get("coupon") or {}).get("amountHkd", 0) <= 12, str((wheel.get("coupon") or {}).get("amountHkd")))
    boost_style = (wheel.get("boost") or {}).get("style")
    check("wheel grants a style boost", boost_style in ["Sporty", "Elegant", "Street", "Cozy", "Bold", "Minimal", "Smart Casual", "Classic"], str(boost_style))
    check("boost style is new to the shopper", boost_style not in CHLOE_ONBOARDING["styles"], str(boost_style))
    code, wheel2 = e.call("/api/wheel/unlock", "POST", {})
    check("second unlock is idempotent (no new coupon)", code == 200 and wheel2.get("alreadyUnlocked") is True and wheel2.get("coupon") is None)
    code, e_home = e.call("/api/recommendations?scope=home&compare=1")
    check("boost stored on the account", e_home.get("profile", {}).get("wheelBoost") == boost_style, str(e_home.get("profile", {}).get("wheelBoost")))
    check("boost comparison is present", e_home.get("boost") and e_home["boost"]["style"] == boost_style)
    check("boost moves at least one item", bool(e_home.get("boost", {}).get("moved")), str((e_home.get("boost") or {}).get("moved", [])[:3]))
    check("boost reason cites the wheel", any("wheel added" in r["en"] for x in e_home["items"] for r in x["reasons"]))
    check("boost comparison reports a visible change", e_home["boost"]["before"] != e_home["boost"]["after"] or bool(e_home["boost"]["moved"]),
          f"before={e_home['boost']['before']} after={e_home['boost']['after']}")
    check("boost kept the same 6-part sum", all(sum(p["points"] for p in x["breakdown"]) == x["match"] for x in e_home["items"]))

    # ---------------------------------------------------------------- consent
    print("\n== consent + data control ==")
    code, cons = e.call("/api/consent", "PUT", {"personalisation": False})
    check("consent can be switched off", code == 200 and cons.get("consent", {}).get("personalisation") is False)
    code, off = e.call("/api/recommendations?scope=home")
    check("consent off -> cold start (Popular)", code == 200 and off.get("coldStart") is True and off.get("mode") == "popular", f"mode={off.get('mode')}")
    check("consent off is reported in the payload", off.get("consent", {}).get("personalisation") is False)
    code, cons = e.call("/api/consent", "PUT", {"personalisation": True})
    code, on = e.call("/api/recommendations?scope=home")
    check("consent on -> personalised again", code == 200 and on.get("coldStart") is False)
    code, data = e.call("/api/me/data")
    blob = json.dumps(data)
    check("my-data returns own personalisation", code == 200 and data.get("personalisation", {}).get("onboarding") is not None)
    check("my-data contains no secrets", not any(k in blob.lower() for k in ("passwordhash", "password_hash", "\"salt\"", "sessiontoken")))
    code, _ = e.call("/api/me/reset", "POST", {"scope": "personalisation"})
    code2, after_reset = e.call("/api/recommendations?scope=home")
    check("my-data reset -> cold start", code == 200 and code2 == 200 and after_reset.get("coldStart") is True)
    code, _ = b.call("/api/me/reset", "POST", {"scope": "personalisation"})
    code2, b_after = b.call("/api/recommendations?scope=home")
    check("Marco reset also returns to Popular", code == 200 and b_after.get("coldStart") is True, f"mode={b_after.get('mode')}")

    # ---------------------------------------------------------------- reset endpoint (guest-style)
    print("\n== reset personalisation (unsaved guest lock) ==")
    code, rs = a.call("/api/recommendations/reset", "POST", {})
    check("reset endpoint answers", code == 200 and rs.get("ok") is True)
    code, a_after = a.call("/api/recommendations?scope=home")
    check("Chloe reset -> cold start", code == 200 and a_after.get("coldStart") is True)
    check("reset clears onboarding flag", a_after.get("profile", {}).get("hasAnswers") is False)

    # ---------------------------------------------------------------- validation
    print("\n== validation ==")
    check("attention rejects bad kind", guest.call("/api/attention", "POST", {"kind": "lick", "productId": "p001"})[0] == 400)
    check("attention rejects unknown product", guest.call("/api/attention", "POST", {"kind": "view", "productId": "p999"})[0] == 400)
    check("attention rejects empty event", guest.call("/api/attention", "POST", {"kind": "view"})[0] == 400)
    check("attention accepts a search event", guest.call("/api/attention", "POST", {"kind": "search", "query": "trench coat"})[0] == 200)
    code, rec_bad = a.call("/api/recommendations?scope=home&limit=abc")
    check("bad limit falls back gracefully", code == 200 and len(rec_bad.get("items", [])) == 5)

    # ---------------------------------------------------------------- try-on history
    print("\n== try-on history (last 5, no images) ==")
    s = Session(); register(s, f"rec.h.{STAMP}@example.com", "Rec History")
    try_ids = ["p001", "p065", "p003", "p068", "p071"]
    code, h = s.call("/api/tryon/history", "POST", {"garmentId": "p001", "mode": "photo"})
    check("try-on history records a garment", code == 200 and len(h.get("items", [])) == 1 and h["items"][0]["garmentId"] == "p001")
    check("history rejects non-demo garment", s.call("/api/tryon/history", "POST", {"garmentId": "p011", "mode": "photo"})[0] == 400)
    for gid in try_ids[1:]:
        s.call("/api/tryon/history", "POST", {"garmentId": gid, "mode": "album" if gid == "p068" else "photo"})
    code, h = s.call("/api/tryon/history")
    hl = h.get("items", [])
    check("history keeps at most 5 entries", len(hl) == 5, [x["garmentId"] for x in hl])
    check("history is newest first", hl[0]["garmentId"] == try_ids[-1], str([x["garmentId"] for x in hl]))
    check("history entries carry no image data", all("data:image" not in json.dumps(x) for x in hl))
    check("history entries carry catalogue info", all(x.get("name") and x.get("name_zh") and x.get("image") for x in hl))
    code, cleared = s.call("/api/tryon/history", "DELETE")
    check("history can be cleared", code == 200 and cleared.get("items") == [])

    # ---------------------------------------------------------------- cleanup
    print("\n== cleanup ==")
    try:
        sys.path.insert(0, "tools")
        from _testdata import purge
        n = purge([STAMP])
        print(f"  cleaned up {n} test accounts (restart the server to drop cached sessions if needed)")
    except Exception as exc:  # noqa: BLE001
        print("  cleanup warning:", exc)

    print()
    print("ALL CHECKS PASSED" if not fails else f"FAILURES: {', '.join(fails)}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
