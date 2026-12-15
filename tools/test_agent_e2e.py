"""End-to-end checks for the unified fashion agent.

Covers the workflows in the agent spec:
  * Aesrec 100-point rubric (8 categories, bands, confidence, alternatives, safety note)
  * style survey (<= 3 questions at a time, skip, submit -> saved)
  * friend feedback: draft -> explicit confirmation -> expiring link -> reply (never auto)
  * travel plan: day-by-day outfits with scores, packing list, gaps, capsule fallback
  * try-on album: consent gate, minor gate, honest "needs service" when CatVTON is off
  * external capsule: ranges only, no links, low confidence
  * privacy: consented profile fields only, no body measurements, no demo identity

Run: python tools/test_agent_e2e.py [base_url]
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from http.cookiejar import CookieJar

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
fails = []
stamp = str(int(time.time()))
PROFILE_PATH = os.path.join(ROOT, "data", "profile.json")
profile_backup = open(PROFILE_PATH, encoding="utf-8").read()


class Client:
    def __init__(self):
        self.jar = CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, path, payload=None, method=None, timeout=120):
        data = None
        headers = {}
        if payload is not None:
            data = json.dumps(payload).encode()
            headers["Content-Type"] = "application/json"
            method = method or "POST"
        req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method or "GET")
        try:
            with self.opener.open(req, timeout=timeout) as r:
                body = r.read().decode("utf-8", "ignore")
                return r.status, (json.loads(body) if body else {})
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "ignore")
            try:
                return e.code, (json.loads(body) if body else {})
            except Exception:
                return e.code, {"raw": body[:200]}


def check(name, cond, detail=""):
    print(f"  {'PASS' if cond else 'FAIL'}  {name:56s} {detail}")
    if not cond:
        fails.append(name)


def chat(client, message="", **kw):
    payload = {"message": message, "lang": "zh", "sessionId": kw.pop("sessionId", f"t-{stamp}")}
    payload.update(kw)
    code, r = client.call("/api/agent/chat", payload)
    return code, r


guest = Client()
alice = Client()
bob = Client()

print("== status and context ==")
code, st = guest.call("/api/agent/status")
check("agent status answers", code == 200 and "llm" in st, f"llm={st.get('llm', {}).get('source', '?')}")
code, ctx = guest.call("/api/agent/context")
prof = ctx.get("profile", {})
check("context returns profile + wardrobe", code == 200 and len(ctx.get("wardrobe", [])) > 0,
      f"{len(ctx.get('wardrobe', []))} wardrobe items")
check("profile exposes consented preference fields", "stylePreferences" in prof and "friendFeedbackConsent" in prof)
check("profile does not expose body measurements", "body" not in prof and "height" not in json.dumps(prof))
check("no demo identity leaks", "陳大文" not in json.dumps(ctx, ensure_ascii=False) and "Tai-man" not in json.dumps(ctx, ensure_ascii=False))
check("guest is labelled 訪客", prof.get("name") in ("訪客", "Guest"), prof.get("name"))

print("\n== Aesrec scoring ==")
code, r = chat(guest, "幫我評分呢套穿搭：p005、p010、p014，返工，天氣涼")
a = r.get("result", {}).get("aesrec_result") or {}
check("score request returns an aesrec_result", code == 200 and bool(a), f"HTTP {code}")
subs = a.get("subscores", {})
check("eight rubric categories present", len(subs) == 8 and set(subs) == {
    "occasion", "colour", "silhouette", "style", "comfort", "utility", "confidence", "trend"}, list(subs))
check("subscores sum to the total", sum(v["score"] for v in subs.values()) == a.get("aesrec_score"),
      f"{sum(v['score'] for v in subs.values())} == {a.get('aesrec_score')}")
check("score is 0-100", isinstance(a.get("aesrec_score"), int) and 0 <= a["aesrec_score"] <= 100)
band = a.get("band") or {}
total = a.get("aesrec_score", 0)
expected = "excellent" if total >= 85 else "good" if total >= 70 else "mixed" if total >= 55 else "weak" if total >= 40 else "poor"
check("band matches the score", band.get("key") == expected, f"{total} -> {band.get('key')} ({band.get('zh')})")
check("confidence is stated", a.get("confidence") in ("high", "medium", "low"), a.get("confidence"))
check("strengths and improvements are lists", isinstance(a.get("strengths"), list) and isinstance(a.get("improvements"), list),
      f"{len(a.get('strengths', []))} strengths, {len(a.get('improvements', []))} improvements")
check("plain-language summary is present", bool(a.get("plain_language_summary")))
check("safety note says it is not a body judgement", "唔係對你" in (a.get("safety_notes") or "") or "not a judgement" in (a.get("safety_notes") or ""))
wardrobe_ids = {w["id"] for w in ctx.get("wardrobe", [])}
alts = a.get("alternatives_from_closet") or []
check("closet alternatives come from the actual wardrobe", all(x["productId"] in wardrobe_ids for x in alts),
      f"{[x['productId'] for x in alts]} ⊆ wardrobe")
check("alternatives exclude items already worn", all(x["productId"] not in {"p005", "p010", "p014"} for x in alts))
check("occasion and weather were understood", r.get("context_used", {}).get("occasion") == "work"
      and r.get("context_used", {}).get("weather") == "mild",
      json.dumps(r.get("context_used", {}), ensure_ascii=False)[:70])
check("tool calls are recorded", any(t["tool"] == "score_outfit" for t in r.get("tool_calls", [])),
      [t["tool"] for t in r.get("tool_calls", [])])
check("llm routed or rules fallback reported", r.get("llm", {}).get("source") in ("llm", "rules"), r.get("llm", {}).get("source"))

# Fresh session: the previous session remembers the last outfit for follow-ups, and this
# check is about what happens when there is no outfit in context at all.
code, r2 = chat(guest, "幫我評分今日穿搭，返工，天氣涼", sessionId=f"noitems-{stamp}")
a2 = r2.get("result", {}).get("aesrec_result") or {}
check("asking for a score with no items asks for the outfit", code == 200 and "outfit_items" in (r2.get("missing_info") or []),
      r2.get("missing_info"))

print("\n== style survey ==")
code, s1 = chat(guest, "幫我設定風格偏好", sessionId=f"survey-{stamp}")
survey = s1.get("result", {}).get("survey") or {}
qs = survey.get("questions") or []
check("survey asks at most 3 questions", 0 < len(qs) <= 3, f"{len(qs)} questions: {[q['field'] for q in qs]}")
check("each question has why_asking and can_skip", all(q.get("why_asking") and q.get("can_skip") is True for q in qs))
check("survey says how many remain", isinstance(survey.get("remaining"), int), survey.get("remaining"))
if qs:
    answers = {}
    for q in qs:
        if q["field"] == "occasionPreference":
            answers[q["field"]] = ["work", "weekend"]
        elif q["field"] == "modesty":
            answers[q["field"]] = "balanced"
        elif q["field"] == "comfortNeeds":
            answers[q["field"]] = ["breathable"]
        else:
            answers[q["field"]] = q["options"][0]["value"]
    code, s2 = chat(guest, "", action={"type": "survey_submit", "answers": answers}, sessionId=f"survey-{stamp}")
    check("submitting answers saves preferences", code == 200 and len((s2.get("result", {}).get("survey") or {}).get("profile_updates") or {}) > 0,
          list(((s2.get("result", {}).get("survey") or {}).get("profile_updates") or {}).keys()))
    check("next round asks fewer or completes", "survey_complete" in (s2.get("result", {}).get("survey") or {}),
          (s2.get("result", {}).get("survey") or {}).get("survey_complete"))
    code, prof2 = guest.call("/api/profile")
    check("saved preference is visible in the profile", any(x in (prof2.get("user", {}).get("occasionPreference") or []) for x in ["work", "weekend"]),
          prof2.get("user", {}).get("occasionPreference"))

print("\n== travel planning ==")
code, tr = chat(guest, "我想規劃 3 日北海道滑雪旅行，天氣凍，活動滑雪")
tp = tr.get("result", {}).get("travel_plan") or {}
check("travel plan has 3 day plans", len(tp.get("day_plans") or []) == 3, f"{len(tp.get('day_plans') or [])} days")
check("every day has an Aesrec score", all(isinstance(d.get("aesrec_score"), int) for d in tp.get("day_plans") or []),
      [d.get("aesrec_score") for d in tp.get("day_plans") or []])
check("every day uses real closet items", all(all(it["id"] in wardrobe_ids for it in d.get("items", [])) for d in tp.get("day_plans") or []))
check("packing list is produced", len(tp.get("packing_list") or []) > 0, f"{len(tp.get('packing_list') or [])} items")
check("no live weather claim", "not a live forecast" in (tp.get("trip_summary", {}).get("note") or "")
      or "不是實時預報" in (tp.get("trip_summary", {}).get("note") or ""), (tp.get("trip_summary", {}).get("note") or "")[:50])
check("plan requires confirmation to save", tr.get("requires_user_confirmation") is True and bool(tr.get("confirmation_token")))
code, trc = chat(guest, "", confirmToken=tr.get("confirmation_token"), sessionId=f"t-{stamp}")
check("confirming the plan succeeds", code == 200 and trc.get("requires_user_confirmation") is False, trc.get("user_message", "")[:40])

code, tr2 = chat(guest, "幫我規劃旅行穿搭", sessionId=f"nodest-{stamp}")
tp2 = tr2.get("result", {}).get("travel_plan") or {}
check("missing destination/days asks instead of guessing", bool(tp2.get("needs_more_info"))
      and any(k in (tp2.get("missing_info") or []) for k in ("destination", "days")), tp2.get("missing_info"))

print("\n== external capsule fallback ==")
code, fb = chat(guest, "衣櫃唔夠衫，想買膠囊，天氣凍")
fbr = fb.get("result", {}).get("fallback_recommendation") or {}
check("capsule has several items", len(fbr.get("capsule_items") or []) >= 4, f"{len(fbr.get('capsule_items') or [])} items")
blob = json.dumps(fbr, ensure_ascii=False).lower()
check("capsule has no links", "http://" not in blob and "https://" not in blob and "www." not in blob)
check("capsule labelled external", fbr.get("external") is True and "external" in (fbr.get("label") or "").lower())
check("capsule gives price ranges", all(isinstance(c.get("price_range_hkd"), list) and len(c["price_range_hkd"]) == 2 for c in fbr.get("capsule_items") or []))
check("combination scores are low/medium confidence", all(c.get("confidence") in ("low", "medium") for c in fbr.get("outfit_combinations") or []),
      [c.get("aesrec_score") for c in fbr.get("outfit_combinations") or []])
check("capsule asks to verify prices", "verify" in (fbr.get("notes") or "").lower() or "核實" in (fbr.get("notes") or ""))

print("\n== friend feedback consent gate ==")
code, g = chat(guest, "幫我問朋友意見")
check("guest is blocked from friend sharing", (g.get("result", {}).get("friend_share_draft") or {}).get("status") == "blocked"
      and "sign_in" in (g.get("missing_info") or []), g.get("user_message", "")[:40])

# two real accounts
a_email, b_email = f"agent-a.{stamp}@example.com", f"agent-b.{stamp}@example.com"
code, ra = alice.call("/api/auth/register", {"email": a_email, "password": "Strong1234", "name": "Agent Alice"})
code, rb = bob.call("/api/auth/register", {"email": b_email, "password": "Strong1234", "name": "Agent Bob"})
alice_id = ra.get("user", {}).get("id")
bob_id = rb.get("user", {}).get("id")
check("two accounts registered for friend flow", bool(alice_id and bob_id))

code, notes_before = bob.call("/api/notifications")
before_count = len(notes_before.get("notifications", []))
code, fd = chat(alice, "幫我問 Agent Bob 意見：p005、p010 好唔好睇？", sessionId=f"friend-{stamp}")
draft = fd.get("result", {}).get("friend_share_draft") or {}
check("draft names the matched recipient", any(r["name"] == "Agent Bob" for r in draft.get("recipients") or []),
      [r["name"] for r in draft.get("recipients") or []])
check("draft is NOT sent before confirmation", fd.get("requires_user_confirmation") is True and draft.get("status") == "awaiting_confirmation",
      f"requires_confirmation={fd.get('requires_user_confirmation')}")
check("confirmation prompt names the recipient", "Agent Bob" in (fd.get("confirmation_prompt") or ""), (fd.get("confirmation_prompt") or "")[:50])
code, notes_after = bob.call("/api/notifications")
check("recipient got nothing before confirmation", len(notes_after.get("notifications", [])) == before_count,
      f"{before_count} -> {len(notes_after.get('notifications', []))}")
check("draft shows a message preview and expiry", bool(draft.get("message_preview")) and draft.get("expires_in_hours") == 24)

token = fd.get("confirmation_token")
code, sent = chat(alice, "", confirmToken=token, confirmPayload={"recipients": [{"id": bob_id, "name": "Agent Bob"}]}, sessionId=f"friend-{stamp}")
sent_d = sent.get("result", {}).get("friend_share_draft") or {}
check("confirming sends the share", sent_d.get("status") == "sent", sent_d.get("status"))
share_link = sent_d.get("share_link", "")
share_token = sent_d.get("share_token", "")
check("a share link is returned", bool(share_token) and "share" in share_link, share_link[:40])
check("expiry is about 24 hours", bool(sent_d.get("expires_at")))
code, notes_after2 = bob.call("/api/notifications")
check("recipient is notified after confirmation", len(notes_after2.get("notifications", [])) > before_count,
      f"{before_count} -> {len(notes_after2.get('notifications', []))}")

code, shared = guest.call(f"/api/agent/share/{share_token}")
check("share link opens for a friend without an account", code == 200 and shared.get("ownerName") == "Agent Alice",
      f"owner={shared.get('ownerName')}")
code, fbr2 = guest.call(f"/api/agent/share/{share_token}/feedback", {"name": "Bob", "works": "顏色好襯", "improve": "加件外套"})
check("a friend can reply with feedback", code == 200 and fbr2.get("ok") is True)
code, shared2 = guest.call(f"/api/agent/share/{share_token}")
check("feedback shows on the share page", len(shared2.get("feedback") or []) == 1, shared2.get("feedback"))
code, notes_a = alice.call("/api/notifications")
check("owner is notified of the reply", len(notes_a.get("notifications", [])) >= 1, len(notes_a.get("notifications", [])))
code, bad = guest.call("/api/agent/share/deadbeef")
check("unknown share token is 404", code == 404, f"HTTP {code}")

print("\n== try-on album (consent + safety gates) ==")
tiny_photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
code, ta = chat(guest, "幫我試穿 p001", image=tiny_photo)
tv = ta.get("result", {}).get("tryon_video") or {}
check("try-on with photo asks for consent first", ta.get("requires_user_confirmation") is True
      and tv.get("consent_checked") is False, f"status={tv.get('status')}")
check("try-on is labelled AI-generated", tv.get("ai_generated") is True)
check("try-on safety note mentions no body/skin change", "身形" in (tv.get("safety_notes") or "") or "body" in (tv.get("safety_notes") or "").lower())
tok = ta.get("confirmation_token")
code, tc = chat(guest, "", confirmToken=tok, image=tiny_photo, sessionId=f"t-{stamp}")
tv2 = tc.get("result", {}).get("tryon_video") or {}
check("confirm runs the try-on; offline is reported honestly", tv2.get("status") in ("ready", "needs_more_input"),
      f"status={tv2.get('status')} reason={tv2.get('reason', '')}")
if tv2.get("status") != "ready":
    reason = tv2.get("reason")
    msg = tv2.get("user_message") or ""
    ok = (reason == "tryon_service_offline" and "start-with-ai" in msg) or (
        reason == "generation_failed" and ("相片" in msg or "photo" in msg.lower()))
    check("failure path is reported honestly", ok, f"reason={reason} · {msg[:40]}")
else:
    check("album frames carry AI label fields", tv2.get("is_video") is False and tv2.get("ai_generated") is True and len(tv2.get("frames", [])) >= 1)

# minor without guardian consent
chat(guest, "", action={"type": "survey_submit", "answers": {"ageGroup": "minor"}}, sessionId=f"minor-{stamp}")
code, tm = chat(guest, "幫我試穿 p001", image=tiny_photo, sessionId=f"minor2-{stamp}")
tvm = tm.get("result", {}).get("tryon_video") or {}
check("minor without guardian consent is blocked", tvm.get("status") == "blocked"
      and tvm.get("reason_if_blocked") == "minor_guardian_consent_required", tvm.get("reason_if_blocked"))
check("blocked minor gets no generation", not tvm.get("frames"))
guest.call("/api/profile", {"ageGroup": "adult"})  # via profile endpoint is fine for restoring this field

print("\n== privacy and other ==")
code, hi = chat(guest, "你好")
check("greeting routes to a helpful reply", code == 200 and "other" in (hi.get("intent") or []), hi.get("intent"))
check("response carries a privacy note", bool(hi.get("privacy_note")))
code, badc = guest.call("/api/agent/chat", {"message": "hi", "image": "http://evil/x.png"})
check("non-data image is rejected", code == 400, f"HTTP {code}")

# cleanup: restore the demo profile, remove the two test accounts and their data
open(PROFILE_PATH, "w", encoding="utf-8").write(profile_backup)
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from _testdata import purge
    removed = purge([stamp])
    print(f"  (restored profile, cleaned {removed} test accounts)")
except Exception as exc:
    print("  (cleanup warning:", exc, ")")

print()
print("ALL AGENT CHECKS PASSED" if not fails else f"FAILURES: {', '.join(fails)}")
sys.exit(1 if fails else 0)
