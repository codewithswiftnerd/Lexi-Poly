"""Check a live Pikamus deployment over real HTTP.

    python scripts/smoke_test.py https://your-app.up.railway.app

It registers a throw-away account, logs in, reads the profile, changes the password, logs out
and checks that the website and its deep links are served. Needs only the standard library.
The test account stays in the database; delete it from /django-admin/ if you like.
"""
import json
import sys
import time
import urllib.error
import urllib.request

base = (sys.argv[1] if len(sys.argv) > 1 else "").rstrip("/")
if not base.startswith("http"):
    sys.exit("Usage: python scripts/smoke_test.py https://your-domain")

failures = []


def call(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method)
    req.add_header("Accept", "application/json")
    if data:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Token {token}")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.headers, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read().decode("utf-8", "replace")


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"  ({detail})"))
    if not ok:
        failures.append(name)


email = f"smoke{int(time.time())}@example.com"
password = "Sm0ke-test-passw0rd!"
new_password = "An0ther-test-passw0rd!"

s, _, b = call("GET", "/api/health/")
check("health endpoint", s == 200, f"{s} {b[:80]}")

s, h, b = call("POST", "/api/auth/register/", {"first_name": "Smoke", "last_name": "Test", "email": email, "password": password})
check("register (POST /api/auth/register/)", s == 201, f"{s} {b[:120]}")
token = json.loads(b).get("token") if s == 201 else None

s, _, b = call("POST", "/api/auth/register/", {"first_name": "Smoke", "last_name": "Test", "email": email, "password": password})
check("duplicate register is rejected cleanly", s == 400, f"{s}")

s, _, b = call("POST", "/api/auth/login/", {"email": email, "password": "wrong-password-123"})
check("wrong password is rejected", s == 400, f"{s}")

s, _, b = call("POST", "/api/auth/login/", {"email": email, "password": password})
check("login", s == 200 and "token" in b, f"{s} {b[:120]}")
token = json.loads(b).get("token") if s == 200 else token

s, _, b = call("GET", "/api/auth/me/")
check("me without a token is refused", s == 401, f"{s}")
s, _, b = call("GET", "/api/auth/me/", token=token)
check("me with a token", s == 200 and email in b, f"{s} {b[:120]}")

s, _, b = call("POST", "/api/auth/change-password/", {"current_password": password, "new_password": new_password}, token=token)
check("change password", s == 200, f"{s} {b[:160]}")
token = json.loads(b).get("token") if s == 200 else token
s, _, b = call("POST", "/api/auth/login/", {"email": email, "password": new_password})
check("login with the new password", s == 200, f"{s}")
token = json.loads(b).get("token") if s == 200 else token

s, _, b = call("POST", "/api/auth/logout/", token=token)
check("logout", s == 204, f"{s}")
s, _, b = call("GET", "/api/auth/me/", token=token)
check("old token no longer works", s == 401, f"{s}")

s, h, b = call("GET", "/api/does-not-exist/")
check("unknown API path gives JSON 404", s == 404 and "detail" in b and "<html" not in b.lower(), f"{s}")

for path in ("/", "/login", "/register", "/search", "/dictionary/jagoi/some-word"):
    s, h, b = call("GET", path)
    check(f"website page {path}", s == 200 and "<div id=\"root\"" in b, f"{s}")
s, h, b = call("GET", "/django-admin/login/")
check("Django admin login page", s == 200, f"{s}")

print()
if failures:
    sys.exit(f"{len(failures)} check(s) failed: " + "; ".join(failures))
print("All checks passed.")
