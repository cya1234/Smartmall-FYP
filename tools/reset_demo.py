"""Demo state helper for the 8 Jan SmartMall demo.

Options (combine freely):
  --status       print server health + both personas' current top-5 / boost / hidden (default)
  --personas     re-seed Chloe and Marco exactly (runs tools/seed_personas.mjs)
  --fresh-a      reset Chloe to a cold-start account so she can do the live onboarding in the demo;
                 Marco stays seeded (also clears the guest bucket)
  --backup       copy mutable data files to .cache/demo_backup/
  --restore      restore those files (restart the server afterwards)
  --social       clear demo social state (runs tools/reset_demo_social.py)
  --base URL     server base (default http://127.0.0.1:3000)

Examples:
  .venv\\Scripts\\python.exe tools\\reset_demo.py --status
  .venv\\Scripts\\python.exe tools\\reset_demo.py --personas --social
  .venv\\Scripts\\python.exe tools\\reset_demo.py --fresh-a
  .venv\\Scripts\\python.exe tools\\reset_demo.py --backup
"""
import argparse
import http.cookiejar
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
DATA = os.path.join(ROOT, "data")
BACKUP = os.path.join(ROOT, ".cache", "demo_backup")
FILES = ["users.json", "sessions.json", "user-state.json", "social.json", "shares.json",
         "password-resets.json", "preferences.json", "analytics.db", "analytics.db-wal", "analytics.db-shm"]
PERSONAS = [("Chloe", "chloe@smartmall.demo"), ("Marco", "marco@smartmall.demo")]
PASSWORD = "DemoPersona1234"


class Client:
    def __init__(self, base):
        self.base = base
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, path, method="GET", body=None):
        data = None
        headers = {}
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with self.opener.open(req, timeout=20) as r:
                raw = r.read().decode("utf-8", "ignore")
                return r.status, (json.loads(raw) if raw else {})
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "ignore")
            try:
                return e.code, json.loads(raw)
            except Exception:
                return e.code, {"raw": raw}


def health(base):
    try:
        with urllib.request.urlopen(base + "/api/health", timeout=5) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": str(exc)}


def login(base, email):
    c = Client(base)
    code, r = c.call("/api/auth/login", "POST", {"email": email, "password": PASSWORD, "remember": True})
    if code != 200 or not r.get("ok"):
        return None
    return c


def show_status(base):
    h = health(base)
    print(f"\n== SmartMall demo status → {base} ==")
    print(f"  server: {'UP' if h.get('ok') else 'DOWN'} {'' if h.get('ok') else h.get('error', '')}")
    if not h.get("ok"):
        return 1
    for name, email in PERSONAS:
        c = login(base, email)
        if not c:
            print(f"  {name:6s} ({email}): cannot sign in — run --personas")
            continue
        _, rec = c.call("/api/recommendations?scope=home&compare=1")
        top = "  ".join(f"{x['id']}({x['match']})" for x in rec.get("items", []))
        prof = rec.get("profile", {})
        state = "COLD START (ready for live onboarding)" if rec.get("coldStart") else "personalised"
        print(f"  {name:6s} {email}: {state}")
        print(f"         top5: {top or '—'}")
        print(f"         boost: {prof.get('wheelBoost') or '—'} | hidden: {rec.get('hidden', {}).get('count', 0)} | "
              f"answers: {'yes' if prof.get('hasAnswers') else 'no'} | attention: {prof.get('attentionCount', 0)} | wardrobe: {prof.get('wardrobeCount', 0)}")
        if rec.get("boost"):
            print(f"         unboosted top5: {', '.join(rec['boost'].get('before', []))}")
    c = Client(base)
    _, guest = c.call("/api/recommendations?scope=home")
    print(f"  guest bucket: {'cold start' if guest.get('coldStart') else 'has state'} (hidden {guest.get('hidden', {}).get('count', 0)})")
    return 0


def do_backup():
    os.makedirs(BACKUP, exist_ok=True)
    copied = 0
    for f in FILES:
        src = os.path.join(DATA, f)
        if os.path.exists(src):
            try:
                shutil.copy2(src, os.path.join(BACKUP, f))
                copied += 1
            except Exception as exc:  # noqa: BLE001
                print(f"  could not back up {f}: {exc}")
    with open(os.path.join(BACKUP, "meta.json"), "w", encoding="utf-8") as fh:
        json.dump({"at": time.strftime("%Y-%m-%d %H:%M:%S")}, fh)
    print(f"  backed up {copied} data files → {BACKUP}")
    return 0


def do_restore():
    if not os.path.isdir(BACKUP):
        print("  no backup found at", BACKUP)
        return 1
    restored = 0
    for f in FILES:
        src = os.path.join(BACKUP, f)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(DATA, f))
            restored += 1
    print(f"  restored {restored} data files from {BACKUP}")
    print("  restart the server (node server.js) so in-memory state reloads from disk")
    return 0


def do_social():
    script = os.path.join(ROOT, "tools", "reset_demo_social.py")
    if not os.path.exists(script):
        print("  tools/reset_demo_social.py not found")
        return 1
    r = subprocess.run([sys.executable, script])
    return r.returncode


def do_personas(base):
    script = os.path.join(ROOT, "tools", "seed_personas.mjs")
    node = os.environ.get("NODE_EXE", "node")
    r = subprocess.run([node, script, "--base", base], cwd=ROOT)
    return r.returncode


def do_fresh_a(base):
    c = login(base, "chloe@smartmall.demo")
    if not c:
        print("  Chloe account not found — run --personas first (or register chloe@smartmall.demo)")
        return 1
    code, r = c.call("/api/recommendations/reset", "POST", {"all": True})
    guest = Client(base)
    guest.call("/api/recommendations/reset", "POST", {"all": False})
    _, rec = c.call("/api/recommendations?scope=home")
    ok = code == 200 and rec.get("coldStart") is True
    print(f"  Chloe reset to cold start: {'yes' if ok else 'NO'} (top5: {[x['id'] for x in rec.get('items', [])]})")
    print("  Marco is unchanged. Tip: also clear browser localStorage (or use incognito) so the")
    print("  '10 answers' flow is a true first visit; then go to #/welcome and answer as Chloe.")
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser(description="SmartMall demo state helper")
    ap.add_argument("--base", default=os.environ.get("SM_BASE", "http://127.0.0.1:3000"))
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--personas", action="store_true")
    ap.add_argument("--fresh-a", action="store_true")
    ap.add_argument("--backup", action="store_true")
    ap.add_argument("--restore", action="store_true")
    ap.add_argument("--social", action="store_true")
    args = ap.parse_args()
    if not any([args.personas, args.fresh_a, args.backup, args.restore, args.social]):
        return show_status(args.base)
    rc = 0
    if args.social:
        print("\n== clearing demo social state ==")
        rc = do_social() or rc
    if args.personas:
        print("\n== seeding personas ==")
        rc = do_personas(args.base) or rc
    if args.fresh_a:
        print("\n== resetting Chloe for live onboarding ==")
        rc = do_fresh_a(args.base) or rc
    if args.backup:
        print("\n== backing up demo data ==")
        rc = do_backup() or rc
    if args.restore:
        print("\n== restoring demo data ==")
        rc = do_restore() or rc
    if args.status or not (args.backup or args.restore):
        show_status(args.base)
    return rc


if __name__ == "__main__":
    sys.exit(main())
