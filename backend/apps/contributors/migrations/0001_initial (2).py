import django.core.validators
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

PHONE = django.core.validators.RegexValidator(
    "^\\+?[0-9 ()\\-]{7,20}$", "Enter a valid phone number (digits, spaces, +, - and brackets only)."
)
AGE = [django.core.validators.MinValueValidator(5), django.core.validators.MaxValueValidator(120)]


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("languages", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="ContributorApplication",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("full_name", models.CharField(max_length=200)),
                ("age", models.PositiveSmallIntegerField(validators=AGE)),
                ("phone_number", models.CharField(max_length=32, validators=[PHONE])),
                ("email", models.EmailField(max_length=254)),
                ("village", models.CharField(max_length=160, verbose_name="village of origin")),
                ("district", models.CharField(max_length=160, verbose_name="district/division")),
                ("state", models.CharField(max_length=120)),
                ("reason", models.TextField(max_length=4000, verbose_name="reason for eligibility")),
                ("status", models.CharField(choices=[("pending", "Pending"), ("approved", "Approved"), ("rejected", "Rejected")], db_index=True, default="pending", max_length=16)),
                ("admin_notes", models.TextField(blank=True, max_length=4000)),
                ("reviewed_at", models.DateTimeField(blank=True, null=True)),
                ("dialect", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="contributor_applications", to="languages.dialect")),
                ("reviewed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="reviewed_applications", to=settings.AUTH_USER_MODEL)),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="contributor_applications", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="ContributorHelper",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("full_name", models.CharField(max_length=200)),
                ("age", models.PositiveSmallIntegerField(validators=AGE)),
                ("relationship", models.CharField(choices=[("child", "Child"), ("grandchild", "Grandchild"), ("great_grandchild", "Great-grandchild"), ("general_helper", "General helper")], max_length=24)),
                ("phone_number", models.CharField(max_length=32, validators=[PHONE])),
                ("email", models.EmailField(blank=True, max_length=254)),
                ("application", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="helpers", to="contributors.contributorapplication")),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.AddIndex(
            model_name="contributorapplication",
            index=models.Index(fields=["status", "created_at"], name="contrib_app_status_created_idx"),
        ),
        migrations.AddConstraint(
            model_name="contributorapplication",
            constraint=models.UniqueConstraint(condition=models.Q(("status", "pending")), fields=("user", "dialect"), name="uniq_pending_application_per_user_dialect"),
        ),
    ]
