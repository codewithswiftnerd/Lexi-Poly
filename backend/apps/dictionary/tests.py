"""End-to-end API tests for the Phase 1 workflows. Run: python manage.py test"""
import io
from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.dictionary.models import LexicalEntry
from apps.languages.models import Dialect


def png_upload(name="pic.png"):
    from django.core.files.uploadedfile import SimpleUploadedFile

    buf = io.BytesIO()
    Image.new("RGB", (40, 30), (120, 140, 90)).save(buf, "PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


ENTRY = {
    "dialect": "jagoi",
    "headword": "Testword",
    "definition_ms": "takrif",
    "definition_en": "definition",
    "example_sentence": "contoh ayat",
    "example_ms": "contoh",
    "example_en": "example",
    "declaration_accepted": True,
}


@override_settings(MEDIA_ROOT="/tmp/lexipoly-test-media")
class WorkflowTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("admin@example.com", "Adm1n-pass-123", first_name="Ad", last_name="Min")
        self.dialect = Dialect.objects.get(slug="jagoi")

    def register(self, email="user@example.com"):
        r = self.client.post("/api/auth/register/", {
            "first_name": "Ana", "last_name": "User", "email": email, "password": "Sup3r-secret-pw",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data["token"]

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")

    def as_admin(self):
        self.client.force_authenticate(self.admin)

    def make_contributor(self):
        token = self.register()
        self.auth(token)
        r = self.client.post("/api/contributors/applications/", {
            "full_name": "Ana User", "age": 64, "phone_number": "+60 12-345 6789", "email": "user@example.com",
            "village": "Kampung Test", "district": "Lundu", "state": "Sarawak", "dialect": "jagoi",
            "reason": "I am a native speaker and have lived in the village all my life.",
            "helpers": [{"full_name": "Grandchild", "age": 20, "relationship": "grandchild", "phone_number": "0123456789"}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        app_id = r.data["id"]
        # Not approved yet → workspace is closed.
        self.assertEqual(self.client.get("/api/workspace/entries/").status_code, 403)
        self.client.credentials()
        self.as_admin()
        r = self.client.post(f"/api/admin/applications/{app_id}/decision/", {"decision": "approve"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.client.force_authenticate(None)
        self.auth(token)
        return token

    def test_public_cannot_reach_admin(self):
        self.assertIn(self.client.get("/api/admin/users/").status_code, (401, 403))
        token = self.register("other@example.com")
        self.auth(token)
        self.assertEqual(self.client.get("/api/admin/users/").status_code, 403)

    def test_full_contribution_to_publication_flow(self):
        token = self.make_contributor()
        r = self.client.post("/api/workspace/entries/", ENTRY, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        entry_id = r.data["id"]
        self.assertEqual(r.data["status"], "draft")
        self.assertTrue(r.data["is_complete"])

        r = self.client.post(f"/api/workspace/entries/{entry_id}/images/", {"image": png_upload()}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)

        # Draft is not public.
        self.client.credentials()
        self.assertEqual(self.client.get("/api/dictionary/search/?q=testword").data["count"], 0)
        self.auth(token)

        r = self.client.post("/api/workspace/submit/", {"entry_ids": [entry_id]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        # Locked after submission.
        r = self.client.patch(f"/api/workspace/entries/{entry_id}/", {"headword": "changed"}, format="json")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(self.client.delete(f"/api/workspace/entries/{entry_id}/").status_code, 403)

        # Submitted is still not public.
        self.client.credentials()
        self.assertEqual(self.client.get("/api/dictionary/search/?q=testword").data["count"], 0)

        self.as_admin()
        r = self.client.patch(f"/api/admin/entries/{entry_id}/", {"ipa": "ˈtɛst.wɜːd", "part_of_speech": "noun"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        r = self.client.post(f"/api/admin/entries/{entry_id}/publish/")
        self.assertEqual(r.status_code, 200, r.data)
        self.client.force_authenticate(None)

        r = self.client.get("/api/dictionary/search/?q=TESTWORD")
        self.assertEqual(r.data["count"], 1)
        slug = r.data["results"][0]["slug"]
        r = self.client.get(f"/api/dictionary/entries/jagoi/{slug}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["ipa"], "ˈtɛst.wɜːd")
        self.assertEqual(len(r.data["images"]), 1)

        # Similar-word suggestion via trigram similarity.
        r = self.client.get("/api/dictionary/search/?q=testwrd")
        self.assertEqual(r.data["count"], 0)
        self.assertTrue(any(s["slug"] == slug for s in r.data["similar"]))

        # Archive hides it again.
        self.as_admin()
        self.client.post(f"/api/admin/entries/{entry_id}/archive/", {"reason": "withdrawn"}, format="json")
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/api/dictionary/search/?q=testword").data["count"], 0)

        # PDF export works for admins.
        self.as_admin()
        self.client.post(f"/api/admin/entries/{entry_id}/restore/", {"to_status": "published"}, format="json")
        r = self.client.get("/api/admin/exports/pdf/?dialect=jagoi")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["Content-Type"], "application/pdf")

    def test_incomplete_draft_cannot_be_submitted(self):
        self.make_contributor()
        r = self.client.post("/api/workspace/entries/", {"dialect": "jagoi", "headword": "half"}, format="json")
        self.assertEqual(r.status_code, 201)
        r = self.client.post("/api/workspace/submit/", {"entry_ids": [r.data["id"]]}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_same_headword_in_two_dialects(self):
        self.make_contributor()
        self.as_admin()
        a = self.client.post("/api/admin/entries/", {**ENTRY, "dialect": "jagoi"}, format="json")
        b = self.client.post("/api/admin/entries/", {**ENTRY, "dialect": "singai"}, format="json")
        self.assertEqual(a.status_code, 201, a.data)
        self.assertEqual(b.status_code, 201, b.data)
        self.assertEqual(a.data["slug"], b.data["slug"])

    def test_rejects_fake_image(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        self.make_contributor()
        entry = self.client.post("/api/workspace/entries/", ENTRY, format="json").data
        bad = SimpleUploadedFile("evil.png", b"<?php echo 1; ?>" * 20, content_type="image/png")
        r = self.client.post(f"/api/workspace/entries/{entry['id']}/images/", {"image": bad}, format="multipart")
        self.assertEqual(r.status_code, 400)


class DiscoveryAndDashboardTests(APITestCase):
    """Compare, word of the day, practice cards, word requests and the admin overview."""

    def setUp(self):
        self.admin = User.objects.create_superuser("admin@example.com", "Adm1n-pass-123", first_name="Ad", last_name="Min")
        self.house = self.word("jagoi", "Alpha", "house; home", "rumah")
        self.house2 = self.word("singai", "Beta", "A house", "kediaman")
        self.warehouse = self.word("singai", "Gamma", "warehouse", "gudang")
        self.boat = self.word("broih", "Delta", "a small house on a boat", "bot")
        self.hidden = self.word("broih", "Epsilon", "house", "rumah", status="submitted")

    def word(self, dialect, headword, en, ms, status="published"):
        now = timezone.now() - timedelta(days=2)
        return LexicalEntry.objects.create(
            dialect=Dialect.objects.get(slug=dialect), headword=headword, definition_en=en, definition_ms=ms,
            status=status, submitted_at=now, published_at=now if status == "published" else None,
        )

    def test_entry_lists_the_same_meaning_in_other_dialects(self):
        r = self.client.get("/api/dictionary/entries/jagoi/alpha/")
        self.assertEqual([w["headword"] for w in r.data["other_dialects"]], ["Beta"])

    def test_meaning_with_symbols_does_not_break_the_page(self):
        self.word("jagoi", "Zeta", "to run + jump [fast] *", "lari")
        self.assertEqual(self.client.get("/api/dictionary/entries/jagoi/zeta/").status_code, 200)

    def test_compare_puts_closest_meaning_first_and_hides_unpublished(self):
        r = self.client.get("/api/dictionary/compare/", {"q": "house"})
        by = {d["slug"]: [w["headword"] for w in d["words"]] for d in r.data["dialects"]}
        self.assertEqual(by, {"jagoi": ["Alpha"], "singai": ["Beta"], "broih": ["Delta"]})
        self.assertEqual(self.client.get("/api/dictionary/compare/").status_code, 400)

    def test_private_dialects_stay_out_of_every_new_page(self):
        Dialect.objects.filter(slug="singai").update(is_public=False)
        self.assertEqual(self.client.get("/api/dictionary/entries/jagoi/alpha/").data["other_dialects"], [])
        slugs = [d["slug"] for d in self.client.get("/api/dictionary/compare/", {"q": "house"}).data["dialects"]]
        self.assertNotIn("singai", slugs)
        ids = f"{self.house.id},{self.house2.id},{self.hidden.id}"
        cards = self.client.get("/api/dictionary/cards/", {"ids": ids}).data["results"]
        self.assertEqual([c["id"] for c in cards], [self.house.id])

    def test_word_of_the_day_is_stable(self):
        first = self.client.get("/api/dictionary/today/").data["word"]
        self.assertEqual(first, self.client.get("/api/dictionary/today/").data["word"])
        LexicalEntry.objects.all().delete()
        self.assertIsNone(self.client.get("/api/dictionary/today/").data["word"])

    def test_cards_ignore_bad_ids(self):
        self.assertEqual(self.client.get("/api/dictionary/cards/", {"ids": "x,,-1"}).data["results"], [])
        self.assertEqual(len(self.client.get("/api/dictionary/cards/", {"dialect": "singai"}).data["results"]), 2)

    def test_word_requests_are_counted_and_handled(self):
        url = "/api/dictionary/requests/"
        for text in ("Rainbow", " rainbow "):
            self.assertEqual(self.client.post(url, {"text": text, "dialect": "jagoi"}, format="json").status_code, 201)
        r = self.client.post(url, {"text": "rainbow"}, format="json")
        self.assertEqual(r.data["count"], 1)  # asked for in no particular dialect
        for bad in ({"text": ""}, {"text": "123"}, {"text": "a" * 81}, {"text": "ok", "dialect": "nope"}):
            self.assertEqual(self.client.post(url, bad, format="json").status_code, 400)

        self.assertIn(self.client.get("/api/admin/requests/").status_code, (401, 403))
        self.assertIn(self.client.get("/api/workspace/wanted/").status_code, (401, 403))
        self.client.force_authenticate(self.admin)
        rows = self.client.get("/api/admin/requests/", {"status": "open"}).data["results"]
        self.assertEqual([(x["text"], x["dialect"], x["count"]) for x in rows], [("Rainbow", "jagoi", 2), ("rainbow", None, 1)])
        self.assertEqual(self.client.patch(f"/api/admin/requests/{rows[0]['id']}/", {"status": "added"}, format="json").status_code, 200)
        self.assertEqual(self.client.get("/api/admin/stats/").data["open_requests"], 1)
        self.client.post(url, {"text": "rainbow", "dialect": "jagoi"}, format="json")
        self.assertEqual(self.client.get("/api/admin/stats/").data["open_requests"], 2)

    def test_admin_overview_filters_and_neighbours(self):
        self.assertIn(self.client.get("/api/admin/overview/").status_code, (401, 403))
        self.client.force_authenticate(self.admin)
        self.house.ipa = "a"
        self.house.save()
        data = self.client.get("/api/admin/overview/").data
        jagoi = next(d for d in data["dialects"] if d["slug"] == "jagoi")
        self.assertEqual((jagoi["published"], jagoi["with_ipa"], jagoi["with_audio"]), (1, 1, 0))
        self.assertEqual([w["headword"] for w in data["waiting"]], ["Epsilon"])
        self.assertEqual(self.client.get("/api/admin/entries/", {"missing": "ipa"}).data["count"], 4)
        self.assertEqual(self.client.get("/api/admin/entries/", {"missing": "audio"}).data["count"], 5)
        self.assertEqual(self.client.get("/api/admin/entries/", {"status": "in_review"}).data["count"], 1)
        n = self.client.get(f"/api/admin/entries/{self.house2.id}/neighbours/").data
        self.assertEqual((n["position"], n["total"], n["previous"], n["next"]), (2, 5, self.house.id, self.boat.id))
