import django.contrib.postgres.indexes
import django.db.models.deletion
import django.db.models.functions.text
from django.conf import settings
from django.contrib.postgres.operations import TrigramExtension
from django.db import migrations, models

import apps.dictionary.storage

STATUS_CHOICES = [("draft", "Draft"), ("submitted", "Submitted"), ("published", "Published"), ("archived", "Archived")]
POS_CHOICES = [
    ("noun", "Noun"), ("verb", "Verb"), ("adjective", "Adjective"), ("adverb", "Adverb"),
    ("pronoun", "Pronoun"), ("preposition", "Preposition"), ("conjunction", "Conjunction"),
    ("interjection", "Interjection"), ("numeral", "Numeral"), ("classifier", "Classifier"),
    ("particle", "Particle"), ("determiner", "Determiner"), ("phrase", "Phrase"), ("other", "Other"),
]


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("languages", "0001_initial"),
    ]

    operations = [
        # pg_trgm powers the similar-word suggestions.
        TrigramExtension(),
        migrations.CreateModel(
            name="Submission",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("submitted_at", models.DateTimeField(db_index=True)),
                ("entry_count", models.PositiveIntegerField(default=0)),
                ("status", models.CharField(choices=[("received", "Received"), ("processed", "Processed")], db_index=True, default="received", max_length=16)),
                ("contributor_note", models.TextField(blank=True, max_length=2000)),
                ("admin_notes", models.TextField(blank=True, max_length=4000)),
                ("contributor", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="submissions", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["-submitted_at"]},
        ),
        migrations.CreateModel(
            name="LexicalEntry",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("headword", models.CharField(max_length=200)),
                ("slug", models.SlugField(allow_unicode=True, max_length=220)),
                ("ipa", models.CharField(blank=True, max_length=200, verbose_name="IPA pronunciation")),
                ("part_of_speech", models.CharField(blank=True, choices=POS_CHOICES, max_length=20)),
                ("definition_ms", models.TextField(blank=True, max_length=4000, verbose_name="definition (Malay)")),
                ("definition_en", models.TextField(blank=True, max_length=4000, verbose_name="definition (English)")),
                ("example_sentence", models.TextField(blank=True, max_length=2000)),
                ("example_ms", models.TextField(blank=True, max_length=2000, verbose_name="example translation (Malay)")),
                ("example_en", models.TextField(blank=True, max_length=2000, verbose_name="example translation (English)")),
                ("declaration_accepted", models.BooleanField(default=False)),
                ("declaration_accepted_at", models.DateTimeField(blank=True, null=True)),
                ("status", models.CharField(choices=STATUS_CHOICES, db_index=True, default="draft", max_length=16)),
                ("submitted_at", models.DateTimeField(blank=True, null=True)),
                ("published_at", models.DateTimeField(blank=True, null=True)),
                ("archived_at", models.DateTimeField(blank=True, null=True)),
                ("editor_notes", models.TextField(blank=True, max_length=4000)),
                ("contributor", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="lexical_entries", to=settings.AUTH_USER_MODEL)),
                ("dialect", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="entries", to="languages.dialect")),
                ("last_edited_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="edited_entries", to=settings.AUTH_USER_MODEL)),
                ("published_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="published_entries", to=settings.AUTH_USER_MODEL)),
                ("submission", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="entries", to="dictionary.submission")),
            ],
            options={
                "verbose_name_plural": "lexical entries",
                "ordering": [django.db.models.functions.text.Lower("headword"), "id"],
            },
        ),
        migrations.CreateModel(
            name="LexicalImage",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("image", models.ImageField(height_field="height", max_length=300, upload_to=apps.dictionary.storage.entry_image_path, width_field="width")),
                ("width", models.PositiveIntegerField(blank=True, null=True)),
                ("height", models.PositiveIntegerField(blank=True, null=True)),
                ("caption", models.CharField(blank=True, max_length=300)),
                ("display_order", models.PositiveSmallIntegerField(default=0)),
                ("entry", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="images", to="dictionary.lexicalentry")),
                ("uploaded_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["display_order", "id"]},
        ),
        migrations.CreateModel(
            name="LexicalAudio",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("audio", models.FileField(max_length=300, storage=apps.dictionary.storage.select_audio_storage, upload_to=apps.dictionary.storage.entry_audio_path)),
                ("label", models.CharField(blank=True, help_text="e.g. speaker name or 'slow pronunciation'", max_length=200)),
                ("mime_type", models.CharField(blank=True, max_length=60)),
                ("file_size", models.PositiveIntegerField(default=0)),
                ("entry", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="audio", to="dictionary.lexicalentry")),
                ("uploaded_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
            ],
            options={"verbose_name_plural": "lexical audio", "ordering": ["id"]},
        ),
        migrations.CreateModel(
            name="ArchiveEntry",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("reason", models.CharField(choices=[("rejected", "Rejected submission"), ("duplicate", "Duplicate"), ("superseded", "Superseded"), ("withdrawn", "Withdrawn from publication"), ("other", "Other")], db_index=True, default="other", max_length=16)),
                ("notes", models.TextField(blank=True, max_length=4000)),
                ("previous_status", models.CharField(choices=STATUS_CHOICES, max_length=16)),
                ("snapshot", models.JSONField(blank=True, default=dict)),
                ("restored_at", models.DateTimeField(blank=True, null=True)),
                ("archived_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("entry", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="archive_records", to="dictionary.lexicalentry")),
                ("restored_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
            ],
            options={"verbose_name_plural": "archive entries", "ordering": ["-created_at"]},
        ),
        migrations.AddConstraint(
            model_name="lexicalentry",
            constraint=models.UniqueConstraint(fields=("dialect", "slug"), name="uniq_entry_slug_per_dialect"),
        ),
        migrations.AddIndex(
            model_name="lexicalentry",
            index=models.Index(fields=["dialect", "status"], name="lex_dialect_status_idx"),
        ),
        migrations.AddIndex(
            model_name="lexicalentry",
            index=models.Index(fields=["contributor", "status"], name="lex_contributor_status_idx"),
        ),
        migrations.AddIndex(
            model_name="lexicalentry",
            index=models.Index(django.db.models.functions.text.Lower("headword"), name="lex_headword_lower_idx"),
        ),
        migrations.AddIndex(
            model_name="lexicalentry",
            index=django.contrib.postgres.indexes.GinIndex(fields=["headword"], name="lex_headword_trgm_idx", opclasses=["gin_trgm_ops"]),
        ),
    ]
