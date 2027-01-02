import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="LanguageCluster",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("name", models.CharField(max_length=120, unique=True)),
                ("slug", models.SlugField(max_length=140, unique=True)),
                ("description", models.TextField(blank=True)),
                ("region", models.CharField(blank=True, max_length=160)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("display_order", models.PositiveIntegerField(default=0)),
            ],
            options={"ordering": ["display_order", "name"]},
        ),
        migrations.CreateModel(
            name="Dialect",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("name", models.CharField(max_length=120)),
                ("slug", models.SlugField(help_text="Used in URLs, e.g. /dictionary/jagoi", max_length=140, unique=True)),
                ("description", models.TextField(blank=True)),
                ("region", models.CharField(blank=True, max_length=160)),
                ("alphabet", models.CharField(default="ABCDEFGHIJKLMNOPQRSTUVWXYZ", help_text="Letters shown in the alphabet navigation, in order.", max_length=200)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("display_order", models.PositiveIntegerField(default=0)),
                ("cluster", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="dialects", to="languages.languagecluster")),
            ],
            options={"ordering": ["cluster__display_order", "display_order", "name"]},
        ),
        migrations.AddConstraint(
            model_name="dialect",
            constraint=models.UniqueConstraint(fields=("cluster", "name"), name="uniq_dialect_name_per_cluster"),
        ),
    ]
