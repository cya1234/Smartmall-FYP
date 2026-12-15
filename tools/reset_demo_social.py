"""Clear the social demo data before showing the site (keeps accounts and preferences).

Removes: feed posts, direct messages, group chats, notifications and expiring share links.
Keeps: accounts (users/sessions), the profile and its preferences, orders are in memory.

    .venv\\Scripts\\python.exe tools\\reset_demo_social.py
"""
import io
import json
import os

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
DATA = os.path.join(ROOT, "data")

# social.json is held in the server's memory; the cleanest way to reset it is to stop the
# server, run this, then start it again. The script says so when the file is locked.
targets = {
    "social.json": {"posts": [], "groups": [], "dms": [], "notifications": []},
    "shares.json": {"shares": {}},
}

for name, blank in targets.items():
    path = os.path.join(DATA, name)
    if not os.path.exists(path):
        print(f"  {name}: not present")
        continue
    try:
        doc = json.load(io.open(path, encoding="utf-8"))
    except Exception as exc:
        print(f"  {name}: could not read ({exc})")
        continue
    if name == "social.json":
        before = {k: len(doc.get(k, [])) for k in ("posts", "dms", "groups", "notifications")}
        doc.update(blank)
        io.open(path, "w", encoding="utf-8").write(json.dumps(doc, ensure_ascii=False, indent=1))
        print(f"  social.json cleared: {before} -> { {k: 0 for k in before} }")
    else:
        n = len(doc.get("shares", {}))
        io.open(path, "w", encoding="utf-8").write(json.dumps(blank, ensure_ascii=False, indent=1))
        print(f"  shares.json cleared ({n} links)")

print("  NOTE: restart the server so its in-memory copy is replaced (stop.bat / start.bat).")
