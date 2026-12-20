"""Tests for the reviewer/editor pipeline. Run: python manage.py test apps.editorial"""
from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounts.models import User, UserProfile
from apps.contributors.models import ContributorApplication
from apps.dictionary.models import EntryStatus, LexicalEntry
from apps.languages.models import Dialect

from .models import EditorialRole
from .services import process_deadlines

Role = EditorialRole.Role


def make_user(email, first="Test"):
    return User.objects.create_user(email, "Sup3r-secret-pw", first_name=first, last_name=email.split("@")[0])


class PipelineTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("admin@example.com", "Adm1n-pass-123", first_name="Ad", last_name="Min")
        self.jagoi = Dialect.objects.get(slug="jagoi")
        self.singai = Dialect.objects.get(slug="singai")
        self.contributor = make_user("contrib@example.com")
        self.reviewers = [make_user(f"rev{i}@example.com") for i in range(3)]
        self.editors = [make_user(f"ed{i}@example.com") for i in range(3)]
        self.chief = make_user("chief@example.com")
        for u in self.reviewers:
            EditorialRole.objects.create(user=u, role=Role.REVIEWER, dialect=self.jagoi)
        for u in self.editors:
            EditorialRole.objects.create(user=u, role=Role.EDITOR, dialect=self.jagoi)
        EditorialRole.objects.create(user=self.chief, role=Role.EDITOR_IN_CHIEF, dialect=self.jagoi)

    def make_entry(self, headword="Adon", dialect=None, status=EntryStatus.SUBMITTED):
        now = timezone.now()
        return LexicalEntry.objects.create(
            dialect=dialect or self.jagoi, headword=headword, definition_ms="nama", definition_en="name",
            example_sentence="x", example_ms="x", example_en="x", declaration_accepted=True,
            contributor=self.contributor, status=status, submitted_at=now, stage_started_at=now,
        )

    def vote(self, user, entry, decision, path="review", comment=""):
        self.client.force_authenticate(user)
        base = "review" if path == "review" else "editor"
        return self.client.post(f"/api/editorial/{base}/entries/{entry.id}/decision/",
                                {"decision": decision, "comment": comment}, format="json")

    def test_two_reviewer_approvals_send_word_to_editors(self):
        entry = self.make_entry()
        self.assertEqual(self.vote(self.reviewers[0], entry, "approve").status_code, 200)
        entry.refresh_from_db()
        self.assertEqual(entry.status, EntryStatus.SUBMITTED)
        self.vote(self.reviewers[1], entry, "approve")
        entry.refresh_from_db()
        self.assertEqual(entry.status, EntryStatus.REVIEWED)

    def test_same_reviewer_voting_twice_counts_once(self):
        entry = self.make_entry()
        self.vote(self.reviewers[0], entry, "approve")
        self.vote(self.reviewers[0], entry, "approve")
        entry.refresh_from_db()
        self.assertEqual(entry.status, EntryStatus.SUBMITTED)

    def test_three_rejections_archive_the_word_with_a_record(self):
        entry = self.make_entry()
        for reviewer in self.reviewers:
            self.vote(reviewer, entry, "reject", comment="not a Jagoi word")
        entry.refresh_from_db()
        self.assertEqual(entry.status, EntryStatus.ARCHIVED)
        record = entry.archive_records.get()
        self.assertEqual(record.reason, "rejected")
        self.assertIn("not a Jagoi word", record.notes)

    def test_reviewer_cannot_review_other_dialect_or_own_word(self):
        other = self.make_entry("Elsewhere", dialect=self.singai)
        self.assertEqual(self.vote(self.reviewers[0], other, "approve").status_code, 403)
        EditorialRole.objects.create(user=self.contributor, role=Role.REVIEWER, dialect=self.jagoi)
        own = self.make_entry("Mine")
        self.assertEqual(self.vote(self.contributor, own, "approve").status_code, 403)

    def test_plain_user_has_no_access(self):
        self.client.force_authenticate(make_user("nobody@example.com"))
        self.assertEqual(self.client.get("/api/editorial/review/queue/").status_code, 403)
        self.assertEqual(self.client.get("/api/editorial/editor/for-review/").status_code, 403)

    def test_full_path_to_publication(self):
        entry = self.make_entry()
        for reviewer in self.reviewers[:2]:
            self.vote(reviewer, entry, "approve")
        for editor in self.editors[:2]:
            self.assertEqual(self.vote(editor, entry, "approve", path="editor").status_code, 200)
        entry.refresh_from_db()
        self.assertEqual(entry.status, EntryStatus.APPROVED)
        self.assertFalse(LexicalEntry.objects.filter(pk=entry.pk, status=EntryStatus.PUBLISHED).exists())

        # Only the Editor-in-Chief can publish.
        self.client.force_authenticate(self.editors[0])
        r = self.client.post(f"/api/editorial/editor/entries/{entry.id}/final/", {"decision": "approve"}, format="json")
        self.assertEqual(r.status_code, 403)
        self.client.force_authenticate(self.chief)
        r = self.client.post(f"/api/editorial/editor/entries/{entry.id}/final/", {"decision": "approve"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        entry.refresh_from_db()
        self.assertEqual(entry.status, EntryStatus.PUBLISHED)
        self.assertEqual(entry.published_by, self.chief)

        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(f"/api/dictionary/entries/jagoi/{entry.slug}/").status_code, 200)

    def test_only_first_editor_may_change_a_word_then_only_the_chief(self):
        entry = self.make_entry(status=EntryStatus.REVIEWED)
        self.client.force_authenticate(self.editors[0])
        r = self.client.patch(f"/api/editorial/editor/entries/{entry.id}/", {"ipa": "a.dont", "part_of_speech": "noun"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        entry.refresh_from_db()
        self.assertEqual(entry.ipa, "a.dont")
        self.assertEqual(entry.revisions.count(), 1)
        # the same editor may refine their own change
        r = self.client.patch(f"/api/editorial/editor/entries/{entry.id}/", {"ipa": "a.don"}, format="json")
        self.assertEqual(r.status_code, 200)
        # a second editor is blocked...
        self.client.force_authenticate(self.editors[1])
        r = self.client.patch(f"/api/editorial/editor/entries/{entry.id}/", {"ipa": "other"}, format="json")
        self.assertEqual(r.status_code, 403)
        # ...but sees the change, and the chief can still edit
        r = self.client.get(f"/api/editorial/editor/entries/{entry.id}/")
        self.assertEqual(len(r.data["revisions"]), 2)
        self.client.force_authenticate(self.chief)
        r = self.client.patch(f"/api/editorial/editor/entries/{entry.id}/", {"ipa": "final"}, format="json")
        self.assertEqual(r.status_code, 200)

    def test_reviewers_do_not_see_each_others_votes(self):
        entry = self.make_entry()
        self.vote(self.reviewers[0], entry, "approve", comment="looks right")
        self.client.force_authenticate(self.reviewers[1])
        r = self.client.get(f"/api/editorial/review/entries/{entry.id}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["reviews"], [])
        self.assertIsNone(r.data["my_decision"])
        self.assertNotIn("phone_number", str(r.data["contributor_credit"]))

    def test_expired_words_are_archived_only_where_reviewers_exist(self):
        old = timezone.now() - timedelta(days=45)
        stale = self.make_entry("Stale")
        LexicalEntry.objects.filter(pk=stale.pk).update(stage_started_at=old, submitted_at=old)
        unstaffed = self.make_entry("Unstaffed", dialect=self.singai)
        LexicalEntry.objects.filter(pk=unstaffed.pk).update(stage_started_at=old, submitted_at=old)
        fresh = self.make_entry("Fresh")
        result = process_deadlines()
        self.assertEqual(result["archived_words"], 1)
        stale.refresh_from_db(); unstaffed.refresh_from_db(); fresh.refresh_from_db()
        self.assertEqual(stale.status, EntryStatus.ARCHIVED)
        self.assertEqual(stale.archive_records.get().reason, "expired")
        self.assertEqual(unstaffed.status, EntryStatus.SUBMITTED)
        self.assertEqual(fresh.status, EntryStatus.SUBMITTED)

    def test_restored_word_is_reviewed_again(self):
        entry = self.make_entry()
        for reviewer in self.reviewers:
            self.vote(reviewer, entry, "reject")
        self.client.force_authenticate(self.chief)
        r = self.client.post(f"/api/editorial/editor/entries/{entry.id}/restore/")
        self.assertEqual(r.status_code, 200, r.data)
        entry.refresh_from_db()
        self.assertEqual(entry.status, EntryStatus.SUBMITTED)
        self.vote(self.reviewers[0], entry, "approve")
        entry.refresh_from_db()
        self.assertEqual(entry.status, EntryStatus.SUBMITTED)  # old rejections no longer count

    def test_application_needs_two_editors_then_the_chief(self):
        applicant = make_user("applicant@example.com")
        app = ContributorApplication.objects.create(
            user=applicant, full_name="Ana", age=60, phone_number="0123456789", email="applicant@example.com",
            village="V", district="D", state="Sarawak", dialect=self.jagoi, reason="native speaker " * 3,
        )
        self.client.force_authenticate(self.chief)
        r = self.client.post(f"/api/editorial/editor/applications/{app.id}/final/", {"decision": "approve"}, format="json")
        self.assertEqual(r.status_code, 400)  # too early
        for editor in self.editors[:2]:
            self.client.force_authenticate(editor)
            r = self.client.post(f"/api/editorial/editor/applications/{app.id}/decision/", {"decision": "approve"}, format="json")
            self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["stage"], "awaiting_chief")
        self.client.force_authenticate(self.chief)
        r = self.client.post(f"/api/editorial/editor/applications/{app.id}/final/", {"decision": "approve"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        applicant.refresh_from_db()
        self.assertEqual(applicant.profile.role, UserProfile.Role.CONTRIBUTOR)

    def test_admin_appoints_roles_by_email(self):
        newcomer = make_user("new@example.com")
        self.client.force_authenticate(self.admin)
        r = self.client.post("/api/admin/roles/", {"email": "new@example.com", "role": "reviewer", "dialect": "singai"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        again = self.client.post("/api/admin/roles/", {"email": "new@example.com", "role": "reviewer", "dialect": "singai"}, format="json")
        self.assertEqual(again.status_code, 400)
        self.client.force_authenticate(newcomer)
        self.assertEqual(self.client.get("/api/editorial/review/queue/").status_code, 200)
        self.assertEqual(self.client.post("/api/admin/roles/", {}, format="json").status_code, 403)


class PrivateDialectAndLimitsTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("admin@example.com", "Adm1n-pass-123", first_name="Ad", last_name="Min")
        self.dialect = Dialect.objects.get(slug="jagoi")

    def test_private_dialect_is_hidden_from_the_public(self):
        self.dialect.is_public = False
        self.dialect.save()
        LexicalEntry.objects.create(
            dialect=self.dialect, headword="Hidden", definition_ms="a", definition_en="b",
            status=EntryStatus.PUBLISHED, published_at=timezone.now(),
        )
        slugs = [d["slug"] for d in self.client.get("/api/languages/dialects/").data]
        self.assertNotIn("jagoi", slugs)
        self.assertEqual(self.client.get("/api/dictionary/search/?q=Hidden").data["count"], 0)
        self.assertEqual(self.client.get("/api/dictionary/entries/?dialect=jagoi").status_code, 400)
        # a signed-in user choosing where to apply can still see it
        self.client.force_authenticate(make_user("someone@example.com"))
        slugs = [d["slug"] for d in self.client.get("/api/languages/dialects/?scope=apply").data]
        self.assertIn("jagoi", slugs)

    @override_settings(MAX_ENTRIES_PER_SUBMISSION=2)
    def test_submission_is_capped(self):
        user = make_user("c@example.com")
        user.profile.role = UserProfile.Role.CONTRIBUTOR
        user.profile.save()
        ids = [
            LexicalEntry.objects.create(
                dialect=self.dialect, headword=f"w{i}", definition_ms="a", definition_en="b", example_sentence="c",
                example_ms="d", example_en="e", declaration_accepted=True, contributor=user,
            ).id for i in range(3)
        ]
        self.client.force_authenticate(user)
        r = self.client.post("/api/workspace/submit/", {"entry_ids": ids}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/workspace/submit/", {"entry_ids": ids[:2]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)

    def test_docx_export(self):
        LexicalEntry.objects.create(
            dialect=self.dialect, headword="Adon", ipa="a.dont", definition_ms="nama", definition_en="name",
            status=EntryStatus.PUBLISHED, published_at=timezone.now(),
        )
        self.client.force_authenticate(self.admin)
        r = self.client.get("/api/admin/exports/docx/?dialect=jagoi")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b"PK"))
