import tempfile
from pathlib import Path

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.models import User
from config import spa


class AuthFlowTests(TestCase):
    """Registration, login, logout and password change through the real URLs."""

    def setUp(self):
        self.client = APIClient()
        self.creds = {"email": "ada@example.com", "password": "Correct-horse-9"}

    def register(self, **extra):
        body = {"first_name": "Ada", "last_name": "Lovelace", **self.creds, **extra}
        return self.client.post("/api/auth/register/", body, format="json")

    def test_register_accepts_post_and_returns_token(self):
        res = self.register()
        self.assertEqual(res.status_code, 201, res.content)
        self.assertIn("token", res.json())
        self.assertEqual(res.json()["user"]["email"], "ada@example.com")

    def test_register_rejects_get_with_405_and_duplicate_with_400(self):
        self.assertEqual(self.client.get("/api/auth/register/").status_code, 405)
        self.register()
        self.assertEqual(self.register().status_code, 400)

    def test_weak_password_rejected(self):
        self.assertEqual(self.register(password="12345678").status_code, 400)

    def test_login_me_logout_cycle(self):
        self.register()
        bad = self.client.post("/api/auth/login/", {**self.creds, "password": "nope-nope-1"}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = self.client.post("/api/auth/login/", self.creds, format="json")
        self.assertEqual(ok.status_code, 200)
        token = ok.json()["token"]

        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        me = self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["email"], "ada@example.com")

        out = self.client.post("/api/auth/logout/", HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(out.status_code, 204)
        again = self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(again.status_code, 401)

    def test_change_password(self):
        token = self.register().json()["token"]
        auth = {"HTTP_AUTHORIZATION": f"Token {token}"}
        wrong = self.client.post(
            "/api/auth/change-password/", {"current_password": "bad", "new_password": "Brand-new-pass-7"}, format="json", **auth
        )
        self.assertEqual(wrong.status_code, 400)
        ok = self.client.post(
            "/api/auth/change-password/",
            {"current_password": self.creds["password"], "new_password": "Brand-new-pass-7"},
            format="json",
            **auth,
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me/", **auth).status_code, 401)  # old token rotated
        login = self.client.post("/api/auth/login/", {"email": "ada@example.com", "password": "Brand-new-pass-7"}, format="json")
        self.assertEqual(login.status_code, 200)

    def test_no_csrf_needed_for_token_api(self):
        csrf_client = APIClient(enforce_csrf_checks=True)
        res = csrf_client.post(
            "/api/auth/register/",
            {"first_name": "A", "last_name": "B", "email": "b@example.com", "password": "Correct-horse-9"},
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)


class SingleDomainServingTests(TestCase):
    """The website and the API share one domain: API paths stay JSON, page paths return index.html."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        (Path(self.tmp.name) / "index.html").write_text('<!doctype html><div id="root"></div>')
        self.override = override_settings(FRONTEND_DIST=Path(self.tmp.name))
        self.override.enable()
        spa._index_html.cache_clear()

    def tearDown(self):
        self.override.disable()
        spa._index_html.cache_clear()
        self.tmp.cleanup()

    def test_pages_return_index_html(self):
        for path in ("/", "/login", "/register", "/search", "/dictionary/jagoi/some-word", "/admin/users"):
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, path)
            self.assertIn(b'id="root"', res.content)
            self.assertEqual(res["Cache-Control"], "no-cache")

    def test_unknown_api_path_is_json_404(self):
        res = self.client.get("/api/nothing-here/")
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res["Content-Type"], "application/json")

    def test_missing_asset_is_404_not_index_html(self):
        self.assertEqual(self.client.get("/assets/missing.js").status_code, 404)
        self.assertEqual(self.client.get("/robots.txt").status_code, 404)

    def test_health_and_admin_not_swallowed(self):
        self.assertEqual(self.client.get("/api/health/").status_code, 200)
        self.assertEqual(self.client.get("/django-admin/login/").status_code, 200)

    def test_post_to_a_page_url_is_405(self):
        self.assertEqual(self.client.post("/login").status_code, 405)

    def test_frontend_not_built_gives_503(self):
        (Path(self.tmp.name) / "index.html").unlink()
        spa._index_html.cache_clear()
        self.assertEqual(self.client.get("/").status_code, 503)


class ChoosingAdministratorsTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_superuser("owner@example.com", "Own3r-pass-123", first_name="O", last_name="W")
        self.user = User.objects.create_user("ada@example.com", "Correct-horse-9", first_name="Ada", last_name="L")
        self.client = APIClient()
        self.client.force_authenticate(self.owner)

    def patch(self, user, **body):
        res = self.client.patch(f"/api/admin/users/{user.pk}/", body, format="json")
        user.refresh_from_db()
        user.profile.refresh_from_db()
        return res

    def test_owner_makes_and_removes_an_administrator(self):
        self.assertTrue(self.patch(self.user, is_admin=True).json()["is_admin"])
        self.assertEqual(self.user.profile.role, "admin")
        self.assertFalse(self.user.is_superuser)
        theirs = APIClient()
        theirs.force_authenticate(User.objects.get(pk=self.user.pk))
        self.assertEqual(theirs.get("/api/admin/stats/").status_code, 200)
        self.assertFalse(self.patch(self.user, is_admin=False).json()["is_admin"])
        self.assertEqual(self.user.profile.role, "member")
        theirs.force_authenticate(User.objects.get(pk=self.user.pk))
        self.assertEqual(theirs.get("/api/admin/stats/").status_code, 403)

    def test_administrators_cannot_choose_or_change_administrators(self):
        self.patch(self.user, is_admin=True)
        other = User.objects.create_user("bo@example.com", "Correct-horse-9", first_name="Bo", last_name="B")
        self.client.force_authenticate(User.objects.get(pk=self.user.pk))
        self.assertEqual(self.patch(other, is_admin=True).status_code, 403)
        self.assertEqual(self.patch(self.owner, is_active=False).status_code, 403)
        self.assertEqual(self.patch(other, is_active=False).status_code, 200)
        User.objects.filter(pk=other.pk).update(is_staff=True, is_active=True)
        self.assertEqual(self.patch(other, is_active=False).status_code, 403)
        self.assertTrue(self.owner.is_active)

    def test_members_and_bad_values_are_refused(self):
        self.assertEqual(self.patch(self.user, is_admin="false").status_code, 400)
        self.patch(self.user, is_active=False)
        self.assertEqual(self.patch(self.user, is_admin=True).status_code, 400)
        self.assertEqual(self.patch(self.owner, is_admin=False).status_code, 400)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.patch(self.user, is_admin=True).status_code, 403)
