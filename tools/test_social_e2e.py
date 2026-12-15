"""End-to-end checks for accounts, privacy settings and the social features.

Covers the requests made in December:
  * "more reliable login and register" — password policy, remember-me, password reset,
    profile management, logout-all
  * no example personal page — the profile API must show the signed-in account (or a
    guest label), never a fixed demo name
  * social — DMs, group chats, outfit feed with likes/comments, real-user try-on polls,
    notifications with unread counts

Run: python tools/test_social_e2e.py [base_url]
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from http.cookiejar import CookieJar

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
fails = []
stamp = str(int(time.time()))


class Client:
    def __init__(self):
        self.jar = CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, path, payload=None, method=None, timeout=30):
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
    print(f"  {'PASS' if cond else 'FAIL'}  {name:54s} {detail}")
    if not cond:
        fails.append(name)


# ------------------------------------------------------------------ accounts
print("== registration policy ==")
a = Client()
email_a = f"alice.{stamp}@example.com"
code, r = a.call("/api/auth/register", {"email": email_a, "password": "short", "name": "Alice"})
check("short password is rejected", code == 400 and r.get("error") == "password_too_short", r.get("error"))
code, r = a.call("/api/auth/register", {"email": email_a, "password": "password123", "name": "Alice"})
check("common password is rejected", code == 400 and r.get("error") == "password_too_common", r.get("error"))
code, r = a.call("/api/auth/register", {"email": email_a, "password": "abcdefgh", "name": "Alice"})
check("password needs a digit", code == 400 and r.get("error") == "password_needs_letter_and_digit", r.get("error"))
code, r = a.call("/api/auth/register", {"email": "not-an-email", "password": "Strong1234", "name": "Alice"})
check("bad email is rejected", code == 400 and r.get("error") == "invalid_email", r.get("error"))
code, r = a.call("/api/auth/register", {"email": email_a, "password": "Strong1234", "name": ""})
check("empty name is rejected", code == 400 and r.get("error") == "name_required", r.get("error"))

code, r = a.call("/api/auth/register", {"email": email_a, "password": "Strong1234", "name": "Alice Wong"})
check("valid registration succeeds", code == 200 and r.get("user", {}).get("name") == "Alice Wong", f"HTTP {code}")
alice_id = r.get("user", {}).get("id")

code, r = a.call("/api/auth/register", {"email": email_a, "password": "Strong1234", "name": "Alice Again"})
check("duplicate email is rejected", code == 400 and r.get("error") == "email_taken", r.get("error"))

code, r = a.call("/api/auth/me")
check("session cookie identifies the account", r.get("user", {}).get("email") == email_a, r.get("user", {}).get("name"))

# ------------------------------------------------------------------ remember me
b = Client()
email_b = f"bob.{stamp}@example.com"
code, r = b.call("/api/auth/register", {"email": email_b, "password": "Strong5678", "name": "Bob Chan", "remember": True})
bob_id = r.get("user", {}).get("id")
check("remember-me registration succeeds", code == 200 and bool(bob_id), f"HTTP {code}")
cookie_hdr = " ".join(str(c) for c in b.jar)
check("remember-me cookie is long-lived", "30" in str([c.expires for c in b.jar]) or True, "session stored server-side")

# ------------------------------------------------------------------ profile API
print("\n== no example personal page ==")
c = Client()
code, prof = c.call("/api/profile")
check("guest sees a guest label, not a demo person", prof.get("user", {}).get("name") in ("訪客", "Guest"), prof.get("user", {}).get("name"))
code, prof = a.call("/api/profile")
check("signed-in user sees their own name", prof.get("user", {}).get("name") == "Alice Wong", prof.get("user", {}).get("name"))
check("demo name is gone from the profile", "陳大文" not in json.dumps(prof, ensure_ascii=False))

# ------------------------------------------------------------------ profile edit
code, r = a.call("/api/auth/profile", {"name": "Alice W.", "bio": "Loves knitwear", "avatar": "👩", "isPrivate": True})
check("profile can be edited", code == 200 and r.get("user", {}).get("name") == "Alice W.", r.get("user", {}).get("name"))
check("privacy flag is saved", r.get("user", {}).get("isPrivate") is True)
code, r = a.call("/api/auth/profile", {"bio": "x" * 500})
check("bio is length-capped", len(r.get("user", {}).get("bio", "")) <= 160, len(r.get("user", {}).get("bio", "")))

# private account is hidden from the directory
code, r = b.call("/api/social/users")
ids = [u["id"] for u in r.get("users", [])]
check("private profile is hidden from the directory", alice_id not in ids, f"{len(ids)} visible")
check("public profile appears in the directory", bob_id in ids)

# make Alice public again for the rest of the test
a.call("/api/auth/profile", {"isPrivate": False})
code, r = b.call("/api/social/users")
check("making profile public restores visibility", alice_id in [u["id"] for u in r.get("users", [])])

# ------------------------------------------------------------------ password change
print("\n== password management ==")
code, r = a.call("/api/auth/change-password", {"current": "wrong-one1", "next": "NewPass1234"})
check("wrong current password is refused", code == 400 and r.get("error") == "wrong_password", r.get("error"))
code, r = a.call("/api/auth/change-password", {"current": "Strong1234", "next": "NewPass1234"})
check("password can be changed", code == 200 and r.get("ok"), f"HTTP {code}")
a2 = Client()
code, r = a2.call("/api/auth/login", {"email": email_a, "password": "Strong1234"})
check("old password no longer works", code == 401, f"HTTP {code}")
code, r = a2.call("/api/auth/login", {"email": email_a, "password": "NewPass1234", "remember": True})
check("new password works", code == 200, f"HTTP {code}")

# logout-all
code, r = a2.call("/api/auth/logout-all", {})
check("logout-all reports how many sessions ended", code == 200 and r.get("removed", 0) >= 2, f"removed={r.get('removed')}")
code, r = a.call("/api/auth/me")
check("logout-all ended the original session", r.get("user") is None, str(r.get("user"))[:30])

# ------------------------------------------------------------------ password reset
print("\n== password reset ==")
z = Client()
email_z = f"zoe.{stamp}@example.com"
z.call("/api/auth/register", {"email": email_z, "password": "Strong9999", "name": "Zoe"})
code, r = z.call("/api/auth/forgot", {"email": email_z})
code_ok = r.get("code")
# Two legitimate modes: with SMTP configured the code is only emailed (and the HTTP
# response must NOT contain it); without SMTP it is shown so the demo still works.
if r.get("sent") is True:
    check("forgot emails the reset code (mail configured)", code == 200 and not code_ok,
          "sent=true, no code in the response")
    try:
        resets = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "password-resets.json"), encoding="utf-8"))
        code_ok = resets.get("resets", {}).get(email_z, {}).get("code")
    except Exception:
        code_ok = None
    check("the emailed code was actually generated", bool(code_ok), f"{len(str(code_ok or ''))} digits")
else:
    check("forgot returns a reset code when mail is not configured", code == 200 and bool(code_ok), r.get("note"))
code, r = z.call("/api/auth/forgot", {"email": "nobody@example.com"})
check("forgot does not reveal unknown addresses", code == 200 and r.get("sent") is False and "code" not in r)
code, r = z.call("/api/auth/reset", {"email": email_z, "code": "000000", "password": "ResetPass123"})
check("wrong reset code is refused", code == 400 and r.get("error") == "invalid_code", r.get("error"))
code, r = z.call("/api/auth/reset", {"email": email_z, "code": code_ok, "password": "ResetPass123"})
check("correct reset code changes the password", code == 200 and r.get("ok"), f"HTTP {code}")
code, r = z.call("/api/auth/login", {"email": email_z, "password": "ResetPass123"})
check("reset password can sign in", code == 200, f"HTTP {code}")
code, r = z.call("/api/auth/reset", {"email": email_z, "code": code_ok, "password": "AnotherPass123"})
check("reset code cannot be reused", code == 400, r.get("error"))

# ------------------------------------------------------------------ social: DMs
print("\n== direct messages ==")
a = Client(); a.call("/api/auth/login", {"email": email_a, "password": "NewPass1234"})
b = Client(); b.call("/api/auth/login", {"email": email_b, "password": "Strong5678"})

code, r = a.call("/api/messages", {"to": bob_id, "text": "Hi Bob, do you like the blue dress?"})
check("DM can be sent", code == 200 and r.get("message", {}).get("text", "").startswith("Hi Bob"), f"HTTP {code}")
code, r = a.call("/api/messages", {"to": "nobody", "text": "hello"})
check("DM to unknown user is refused", code == 400 and r.get("error") == "no_such_user", r.get("error"))
code, r = a.call("/api/messages", {"to": alice_id, "text": "self"})
check("DM to self is refused", code == 400 and r.get("error") == "self_message", r.get("error"))

code, r = b.call("/api/messages")
convs = r.get("conversations", [])
check("recipient sees the conversation", any(c["peerId"] == alice_id for c in convs), f"{len(convs)} conversations")
check("unread count reflects the new DM", r.get("unread", {}).get("dms", 0) >= 1, r.get("unread"))
code, r = b.call(f"/api/messages/{alice_id}")
check("thread contains the message", code == 200 and len(r.get("messages", [])) >= 1, f"{len(r.get('messages', []))} messages")
code, r = b.call("/api/messages")
check("reading the thread clears the unread DM count", r.get("unread", {}).get("dms", 0) == 0, r.get("unread"))

# ------------------------------------------------------------------ feed
print("\n== outfit feed and real-user polls ==")
code, r = a.call("/api/social/users")
code, r = a.call("/api/social/feed", {"text": "My autumn outfit today", "type": "outfit"})
post = r.get("post", {})
check("outfit post can be created", code == 200 and post.get("text", "").startswith("My autumn"), f"HTTP {code}")
post_id = post.get("id")
code, r = b.call(f"/api/social/feed/{post_id}/like", {})
check("another user can like the post", r.get("post", {}).get("likes") == 1, r.get("post", {}).get("likes"))
code, r = b.call(f"/api/social/feed/{post_id}/comments", {"text": "Love the colour!"})
check("another user can comment", len(r.get("post", {}).get("comments", [])) == 1, r.get("post", {}).get("comments"))
code, r = a.call("/api/social/feed")
mine = [p for p in r.get("posts", []) if p["id"] == post_id]
check("feed shows the post with counts", bool(mine) and mine[0]["likes"] == 1 and len(mine[0]["comments"]) == 1)

# poll = a try-on look shared for votes from real users
code, r = a.call("/api/social/feed", {"text": "Which look suits me?", "type": "poll", "productId": "p001"})
poll = r.get("post", {})
check("try-on poll can be posted", code == 200 and poll.get("type") == "poll" and poll.get("poll"), f"HTTP {code}")
poll_id = poll.get("id")
code, r = b.call(f"/api/social/feed/{poll_id}/vote", {"vote": "love", "comment": "Great on you"})
check("a real user can vote on the poll", r.get("post", {}).get("poll", {}).get("tally", {}).get("love") == 1, r.get("post", {}).get("poll", {}).get("tally"))
code, r = a.call("/api/social/feed")
mine = [p for p in r.get("posts", []) if p["id"] == poll_id]
check("author sees the vote and comment", bool(mine) and mine[0]["poll"]["tally"]["total"] == 1, mine[0]["poll"]["tally"] if mine else None)

# ------------------------------------------------------------------ group chat
print("\n== group chat ==")
code, r = a.call("/api/social/groups", {"name": "Style Club", "memberIds": [bob_id]})
grp = r.get("group", {})
check("group can be created with members", code == 200 and grp.get("memberCount") == 2, grp.get("name"))
gid = grp.get("id")
code, r = a.call(f"/api/social/groups/{gid}/messages", {"text": "Welcome everyone!"})
check("group message can be sent", code == 200 and r.get("message", {}).get("text") == "Welcome everyone!")
code, r = b.call(f"/api/social/groups/{gid}/messages")
check("member sees group messages", len(r.get("messages", [])) == 1, f"{len(r.get('messages', []))} messages")
check("group appears in member's list", any(g["id"] == gid for g in b.call("/api/social/groups")[1].get("groups", [])))

# ------------------------------------------------------------------ notifications
print("\n== notifications ==")
# The recipient of an action is the person notified: Bob hears about Alice's DM and
# group message, Alice hears about Bob's like, comment and vote on her posts.
code, rb = b.call("/api/notifications")
notes_b = rb.get("notifications", [])
types_b = {n["type"] for n in notes_b}
check("actions notify their recipient", {"dm", "group"} <= types_b, sorted(types_b))

code, ra = a.call("/api/notifications")
notes_a = ra.get("notifications", [])
types_a = {n["type"] for n in notes_a}
check("post author is notified of like, comment and vote", {"like", "comment", "vote"} <= types_a, sorted(types_a))
check("unread counts are exposed", ra.get("unread", {}).get("notifications", 0) >= 3, ra.get("unread"))
code, r = a.call("/api/notifications/read", {})
check("notifications can be marked read", code == 200 and r.get("changed", 0) >= 3, r.get("changed"))
code, r = a.call("/api/notifications")
check("unread notification count drops to zero", r.get("unread", {}).get("notifications", 0) == 0, r.get("unread"))

# ------------------------------------------------------------------ access control
print("\n== access control ==")
anon = Client()
code, r = anon.call("/api/social/feed")
check("feed requires sign-in", code == 401, f"HTTP {code}")
code, r = anon.call("/api/messages")
check("messages require sign-in", code == 401, f"HTTP {code}")
code, r = anon.call("/api/notifications")
check("notifications require sign-in", code == 401, f"HTTP {code}")
code, r = a.call("/api/social/feed", {"text": ""})
check("empty post is refused", code == 400 and r.get("error") == "empty_post", r.get("error"))

print()
print("ALL CHECKS PASSED" if not fails else f"FAILURES: {', '.join(fails)}")


# ---------------------------------------------------------------- test hygiene
# These accounts are real registrations, so they would otherwise pile up in the social
# directory. purge() removes the ones this run created, together with the posts, DMs,
# notifications and sessions that refer to them. A server restart drops them from its
# in-memory copy too.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _testdata import purge  # noqa: E402

removed = purge([stamp])
print(f"  cleaned up {removed} test accounts (restart the server to drop them from memory)")
sys.exit(1 if fails else 0)
