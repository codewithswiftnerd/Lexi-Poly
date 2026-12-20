import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("languages", "0003_dialect_is_public"),
        ("dictionary", "0002_review_stages"),
        ("contributors", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="EditorialRole",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("role", models.CharField(choices=[("reviewer", "Reviewer"), ("editor", "Editor"), ("editor_in_chief", "Editor-in-Chief")], db_index=True, max_length=20)),
                ("assigned_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("dialect", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="editorial_roles", to="languages.dialect")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="editorial_roles", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["dialect__name", "role", "user__first_name"]},
        ),
        migrations.AddConstraint(
            model_name="editorialrole",
            constraint=models.UniqueConstraint(fields=("user", "role", "dialect"), name="uniq_editorial_role_per_dialect"),
        ),
        migrations.CreateModel(
            name="EntryReview",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("stage", models.CharField(choices=[("reviewer", "Reviewer"), ("editor", "Editor")], max_length=10)),
                ("decision", models.CharField(choices=[("approve", "Approve"), ("reject", "Reject")], max_length=10)),
                ("comment", models.TextField(blank=True, max_length=2000)),
                ("is_current", models.BooleanField(db_index=True, default=True)),
                ("entry", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="reviews", to="dictionary.lexicalentry")),
                ("user", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.AddConstraint(
            model_name="entryreview",
            constraint=models.UniqueConstraint(
                condition=models.Q(("is_current", True)),
                fields=("entry", "user", "stage"),
                name="uniq_current_review_per_user_stage",
            ),
        ),
        migrations.CreateModel(
            name="EntryRevision",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("changes", models.JSONField(default=dict)),
                ("editor", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("entry", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="revisions", to="dictionary.lexicalentry")),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.CreateModel(
            name="ApplicationReview",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("decision", models.CharField(choices=[("approve", "Approve"), ("reject", "Reject")], max_length=10)),
                ("comment", models.TextField(blank=True, max_length=2000)),
                ("application", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="editor_reviews", to="contributors.contributorapplication")),
                ("user", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.AddConstraint(
            model_name="applicationreview",
            constraint=models.UniqueConstraint(fields=("application", "user"), name="uniq_application_review_per_user"),
        ),
    ]
