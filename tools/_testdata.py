"""Remove accounts created by test runs, so they never appear in the social directory.

Test suites register real accounts (that is what makes the auth tests meaningful), but the
accounts persist in data/users.json. Every test uses an @example.com address that carries
its run's timestamp, so both the targeted purge and the sweep are unambiguous.
"""
import json
import os
import re

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))


def _load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def _save(path, value):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False, indent=1)


def purge(tokens):
    """Remove users whose email contains any of `tokens` (and any data that refers to them)."""
    tokens = [str(t) for t in tokens if t]
    if not tokens:
        return 0
    up = os.path.join(ROOT, "data", "users.json")
    users = _load(up, {"users": []})
    drop = {u["id"] for u in users["users"]
            if u["email"].endswith("@example.com") and any(t in u["email"] for t in tokens)}
    if not drop:
        return 0
    users["users"] = [u for u in users["users"] if u["id"] not in drop]
    _save(up, users)

    sp = os.path.join(ROOT, "data", "sessions.json")
    sess = _load(sp, {"sessions": {}})
    sess["sessions"] = {t: s for t, s in sess["sessions"].items() if s.get("userId") not in drop}
    _save(sp, sess)

    rp = os.path.join(ROOT, "data", "password-resets.json")
    if os.path.exists(rp):
        resets = _load(rp, {"resets": {}})
        resets["resets"] = {k: v for k, v in resets["resets"].items() if v.get("userId") not in drop}
        _save(rp, resets)

    socp = os.path.join(ROOT, "data", "social.json")
    if os.path.exists(socp):
        soc = _load(socp, {})
        soc["posts"] = [p for p in soc.get("posts", []) if p.get("authorId") not in drop]
        for p in soc["posts"]:
            p["likes"] = [x for x in p.get("likes", []) if x not in drop]
            p["comments"] = [c for c in p.get("comments", []) if c.get("authorId") not in drop]
            p["votes"] = [v for v in p.get("votes", []) if v.get("userId") not in drop]
        soc["groups"] = [g for g in soc.get("groups", []) if g.get("ownerId") not in drop]
        for g in soc["groups"]:
            g["memberIds"] = [m for m in g.get("memberIds", []) if m not in drop]
            g["messages"] = [m for m in g.get("messages", []) if m.get("from") not in drop]
        soc["groups"] = [g for g in soc["groups"] if g.get("memberIds")]
        soc["dms"] = [m for m in soc.get("dms", []) if m.get("from") not in drop and m.get("to") not in drop]
        soc["notifications"] = [n for n in soc.get("notifications", []) if n.get("userId") not in drop]
        _save(socp, soc)

    _prune_shares(drop)
    _prune_user_state(drop)
    return len(drop)


def _prune_user_state(drop):
    """Remove per-account onboarding/preferences/attention/try-on history for dropped accounts."""
    sp = os.path.join(ROOT, "data", "user-state.json")
    if not os.path.exists(sp):
        return
    try:
        doc = _load(sp, {"accounts": {}})
        accounts = doc.get("accounts") or {}
        keep = {k: v for k, v in accounts.items() if k not in drop}
        if len(keep) != len(accounts):
            doc["accounts"] = keep
            _save(sp, doc)
    except Exception:
        pass


def _prune_shares(drop):
    """Remove friend-feedback shares owned by the dropped accounts."""
    sp = os.path.join(ROOT, "data", "shares.json")
    if not os.path.exists(sp):
        return
    try:
        doc = _load(sp, {"shares": {}})
        shares = doc.get("shares") or {}
        keep = {t: s for t, s in shares.items() if s.get("ownerId") not in drop}
        if len(keep) != len(shares):
            doc["shares"] = keep
            _save(sp, doc)
    except Exception:
        pass


# Run timestamps are 10-digit epoch seconds; test local parts carry them after a prefix.
_TEST_PATTERN = re.compile(r"^[a-z0-9_-]+[.+]\d{9,}$")


def sweep_example_accounts():
    """Remove every @example.com account that looks test-generated (used by the cleaner)."""
    up = os.path.join(ROOT, "data", "users.json")
    users = _load(up, {"users": []})
    drop = {u["id"] for u in users["users"]
            if u["email"].endswith("@example.com")
            and _TEST_PATTERN.match(u["email"].split("@")[0])}
    if not drop:
        return 0
    users["users"] = [u for u in users["users"] if u["id"] not in drop]
    _save(up, users)

    sp = os.path.join(ROOT, "data", "sessions.json")
    sess = _load(sp, {"sessions": {}})
    sess["sessions"] = {t: s for t, s in sess["sessions"].items() if s.get("userId") not in drop}
    _save(sp, sess)

    socp = os.path.join(ROOT, "data", "social.json")
    if os.path.exists(socp):
        soc = _load(socp, {})
        soc["posts"] = [p for p in soc.get("posts", []) if p.get("authorId") not in drop]
        for p in soc["posts"]:
            p["likes"] = [x for x in p.get("likes", []) if x not in drop]
            p["comments"] = [c for c in p.get("comments", []) if c.get("authorId") not in drop]
            p["votes"] = [v for v in p.get("votes", []) if v.get("userId") not in drop]
        soc["groups"] = [g for g in soc.get("groups", []) if g.get("ownerId") not in drop]
        for g in soc["groups"]:
            g["memberIds"] = [m for m in g.get("memberIds", []) if m not in drop]
            g["messages"] = [m for m in g.get("messages", []) if m.get("from") not in drop]
        soc["groups"] = [g for g in soc["groups"] if g.get("memberIds")]
        soc["dms"] = [m for m in soc.get("dms", []) if m.get("from") not in drop and m.get("to") not in drop]
        soc["notifications"] = [n for n in soc.get("notifications", []) if n.get("userId") not in drop]
        _save(socp, soc)

    _prune_shares(drop)
    _prune_user_state(drop)
    return len(drop)
