import os
import unittest
from unittest import mock

from fastapi.testclient import TestClient

from api import site_auth
from api.analyze import app


def client():
    # localhost: the session cookie is not marked Secure, so it works over http.
    return TestClient(app, base_url="http://localhost", follow_redirects=False)


class TokenTests(unittest.TestCase):
    def test_token_round_trip_expiry_and_password_change(self):
        t = site_auth.make_token("pw", now=1_000_000)
        self.assertTrue(site_auth.token_valid(t, "pw", now=1_000_001))
        self.assertFalse(site_auth.token_valid(t, "pw", now=1_000_000 + 31 * 86400))  # expired
        self.assertFalse(site_auth.token_valid(t, "new-password", now=1_000_001))  # password changed
        self.assertFalse(site_auth.token_valid(t[:-1] + "0", "pw", now=1_000_001))  # tampered
        self.assertFalse(site_auth.token_valid(None, "pw"))
        self.assertFalse(site_auth.token_valid("garbage", "pw"))

    def test_safe_next_blocks_open_redirects(self):
        self.assertEqual(site_auth.safe_next("/bdc-value-map"), "/bdc-value-map")
        self.assertEqual(site_auth.safe_next("/?ticker=PSEC"), "/?ticker=PSEC")
        for bad in ("https://evil.example", "//evil.example", "/\\evil.example", "", None):
            self.assertEqual(site_auth.safe_next(bad), "/")


class OpenWhenUnconfiguredTests(unittest.TestCase):
    def test_no_password_leaves_site_open(self):
        with mock.patch.dict(os.environ, {"SITE_PASSWORD": ""}):
            r = client().get("/bdc-value-map")
            self.assertEqual(r.status_code, 200)
            self.assertIn("CreditPulse", r.text)


class GateTests(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.dict(os.environ, {"SITE_PASSWORD": "correct horse"})
        patcher.start()
        self.addCleanup(patcher.stop)
        site_auth.FAILED_LOGIN_DELAY_S = 0

    def test_pages_redirect_to_login_and_api_returns_401(self):
        c = client()
        r = c.get("/bdc-value-map")
        self.assertEqual(r.status_code, 303)
        self.assertEqual(r.headers["location"], "/login?next=/bdc-value-map")
        r = c.get("/?ticker=PSEC")
        self.assertEqual(r.headers["location"], "/login?next=/?ticker=PSEC")
        r = c.get("/api/analyze?ticker=PSEC")
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.json()["detail"], "Sign-in required")
        r = c.get("/login")
        self.assertEqual(r.status_code, 200)
        self.assertIn('type="password"', r.text)

    def test_refresh_endpoints_keep_their_own_secret_check(self):
        # As on Vercel with no snapshot store: the route answers itself (503)
        # instead of the site gate's 401, and no refresh actually runs.
        with mock.patch.dict(os.environ, {"VERCEL": "1"}), \
                mock.patch("api.analyze.SUPABASE_URL", ""), mock.patch("api.analyze.SUPABASE_KEY", ""):
            r = client().get("/api/bdc-value-map/refresh")
        self.assertEqual(r.status_code, 503)

    def test_wrong_password_is_rejected(self):
        r = client().post("/login", data={"password": "nope", "next": "/bdc-value-map"})
        self.assertEqual(r.status_code, 401)
        self.assertIn("Incorrect password", r.text)
        self.assertNotIn(site_auth.COOKIE, r.cookies)

    def test_sign_in_then_browse_then_sign_out(self):
        c = client()
        r = c.post("/login", data={"password": "correct horse", "next": "/bdc-value-map"})
        self.assertEqual(r.status_code, 303)
        self.assertEqual(r.headers["location"], "/bdc-value-map")
        cookie = r.headers["set-cookie"]
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=lax", cookie)
        self.assertIn("Max-Age=2592000", cookie)

        r = c.get("/bdc-value-map")
        self.assertEqual(r.status_code, 200)
        self.assertIn("BDC Value Map", r.text)
        self.assertEqual(c.get("/api/no-such-route").status_code, 404)  # past the gate

        r = c.get("/logout")
        self.assertEqual(r.headers["location"], "/login")
        c.cookies.clear()
        self.assertEqual(c.get("/bdc-value-map").status_code, 303)

    def test_open_redirect_in_login_form_is_neutralised(self):
        r = client().post("/login", data={"password": "correct horse", "next": "//evil.example"})
        self.assertEqual(r.headers["location"], "/")

    def test_secure_cookie_off_localhost(self):
        c = TestClient(app, base_url="https://creditpulse.example", follow_redirects=False)
        r = c.post("/login", data={"password": "correct horse", "next": "/"})
        self.assertIn("Secure", r.headers["set-cookie"])


if __name__ == "__main__":
    unittest.main()
