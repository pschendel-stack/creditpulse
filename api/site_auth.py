"""Shared-password sign-in for the whole CreditPulse site.

Enabled when the SITE_PASSWORD environment variable is set (a Sensitive
variable in Vercel); with it unset, the site stays open, as in local dev.

Every page and API route then needs a signed session cookie, issued by
POST /login and valid for SESSION_DAYS. Pages without a session redirect to
/login; API routes answer 401 JSON. The token is an expiry timestamp signed
with a key derived from the password, so changing the password signs every
existing session out. The secret-gated BDC refresh routes keep their own
authorisation and are exempt.

The site's HTML is served by this function (not as a static file) so it
can't be fetched around the gate; vercel.json routes every path here.
"""

import asyncio
import hashlib
import hmac
import html
import os
import time
from pathlib import Path
from typing import Optional
from urllib.parse import parse_qs, quote

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, Response

COOKIE = "cp_session"
SESSION_DAYS = 30
FAILED_LOGIN_DELAY_S = 1.0
INDEX_HTML = Path(__file__).resolve().parents[1] / "index.html"

# Paths reachable without a session: the sign-in flow itself, and the
# refresh endpoints, which check their own bearer secret.
PUBLIC_PATHS = {"/login", "/logout", "/favicon.ico"}
PUBLIC_PREFIXES = ("/api/bdc-value-map/refresh",)


def site_password() -> str:
    return os.environ.get("SITE_PASSWORD", "")


def _key(password: str) -> bytes:
    return hashlib.sha256(b"creditpulse-site-session:" + password.encode()).digest()


def make_token(password: str, now: Optional[float] = None) -> str:
    expires = int((now or time.time()) + SESSION_DAYS * 86400)
    sig = hmac.new(_key(password), str(expires).encode(), hashlib.sha256).hexdigest()
    return f"{expires}.{sig}"


def token_valid(token: Optional[str], password: str, now: Optional[float] = None) -> bool:
    if not token or not password or "." not in token:
        return False
    expires, sig = token.split(".", 1)
    if not expires.isdigit() or int(expires) < (now or time.time()):
        return False
    expected = hmac.new(_key(password), expires.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected)


def safe_next(target: Optional[str]) -> str:
    """Only same-site paths: blocks open redirects such as //evil.example."""
    if not target or not target.startswith("/") or target.startswith("//") or "\\" in target:
        return "/"
    return target


def _is_public(path: str) -> bool:
    return path in PUBLIC_PATHS or path.startswith(PUBLIC_PREFIXES)


def _secure_cookie(request: Request) -> bool:
    host = (request.headers.get("host") or "").split(":")[0]
    return host not in {"localhost", "127.0.0.1", "0.0.0.0"}


LOGIN_PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · CreditPulse</title>
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&family=Source+Sans+3:wght@400;600;700&display=swap">
<style>
  :root { --bg:#fbfbfa; --surface:#fff; --border:#e2e4e1; --text:#1b1f1c; --muted:#6b726c; --accent:#1f5c45; --danger:#a8321f; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { min-height:100vh; display:flex; align-items:center; justify-content:center; padding:16px;
         background:var(--bg); color:var(--text); font-family:'Source Sans 3', -apple-system, 'Segoe UI', sans-serif; }
  .card { width:100%; max-width:380px; background:var(--surface); border:1px solid var(--border); border-radius:3px; padding:32px 28px; }
  .logo { font-family:'Source Serif 4', Georgia, serif; font-size:28px; font-weight:700; letter-spacing:-0.01em; }
  .logo span { color:var(--accent); }
  .sub { font-size:13px; color:var(--muted); margin:6px 0 24px; }
  label { display:block; font-size:11px; font-weight:700; letter-spacing:.05em; text-transform:uppercase; color:var(--muted); margin-bottom:6px; }
  input { width:100%; font:inherit; font-size:15px; padding:10px 12px; border:1px solid var(--border); border-radius:3px; background:#fff; color:var(--text); }
  input:focus { outline:2px solid var(--accent); outline-offset:1px; border-color:var(--accent); }
  button { width:100%; margin-top:16px; font:inherit; font-size:15px; font-weight:600; padding:10px 12px; border:0; border-radius:3px;
           background:var(--accent); color:#fff; cursor:pointer; }
  button:hover { filter:brightness(1.08); }
  .error { margin-top:14px; font-size:13px; color:var(--danger); }
</style></head>
<body>
  <form class="card" method="post" action="/login">
    <div class="logo">Credit<span>Pulse</span></div>
    <div class="sub">BDC &amp; Interval Fund Analyzer</div>
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
    <input type="hidden" name="next" value="__NEXT__">
    <button type="submit">Sign in</button>
    __ERROR__
  </form>
</body></html>
"""


def login_page(next_path: str, error: bool = False, status: int = 200) -> HTMLResponse:
    body = (LOGIN_PAGE.replace("__NEXT__", html.escape(safe_next(next_path), quote=True))
            .replace("__ERROR__", '<div class="error" role="alert">Incorrect password. Please try again.</div>'
                     if error else ""))
    return HTMLResponse(body, status_code=status, headers={"Cache-Control": "no-store"})


def register_site_auth(app: FastAPI) -> None:
    """Add the gate, the sign-in routes and the page catch-all. Call after
    every API route is registered, since the catch-all must match last."""

    @app.middleware("http")
    async def require_session(request: Request, call_next):
        password = site_password()
        path = request.url.path
        if not password or _is_public(path) or token_valid(request.cookies.get(COOKIE), password):
            return await call_next(request)
        if path.startswith("/api/"):
            return JSONResponse({"detail": "Sign-in required"}, status_code=401,
                                headers={"Cache-Control": "no-store"})
        target = path + (f"?{request.url.query}" if request.url.query else "")
        return RedirectResponse(f"/login?next={quote(target, safe='/?=&')}", status_code=303)

    @app.get("/login")
    async def login_form(request: Request, next: str = "/"):
        password = site_password()
        if not password or token_valid(request.cookies.get(COOKIE), password):
            return RedirectResponse(safe_next(next), status_code=303)
        return login_page(next)

    @app.post("/login")
    async def login_submit(request: Request):
        form = parse_qs((await request.body()).decode("utf-8", "replace"))
        given = (form.get("password") or [""])[0]
        next_path = safe_next((form.get("next") or ["/"])[0])
        password = site_password()
        if not password:
            return RedirectResponse(next_path, status_code=303)
        if not hmac.compare_digest(given.encode(), password.encode()):
            await asyncio.sleep(FAILED_LOGIN_DELAY_S)  # slows password guessing
            return login_page(next_path, error=True, status=401)
        response = RedirectResponse(next_path, status_code=303)
        response.set_cookie(COOKIE, make_token(password), max_age=SESSION_DAYS * 86400, httponly=True,
                            secure=_secure_cookie(request), samesite="lax", path="/")
        return response

    @app.get("/logout")
    async def logout(request: Request):
        response = RedirectResponse("/login", status_code=303)
        response.delete_cookie(COOKIE, path="/")
        return response

    @app.get("/{page_path:path}", include_in_schema=False)
    async def site_page(page_path: str):
        if page_path.startswith("api/"):
            return JSONResponse({"detail": "Not Found"}, status_code=404)
        try:
            return HTMLResponse(INDEX_HTML.read_text(encoding="utf-8"),
                                headers={"Cache-Control": "no-store"})
        except FileNotFoundError:
            return Response("index.html missing from the deployment bundle", status_code=500)
