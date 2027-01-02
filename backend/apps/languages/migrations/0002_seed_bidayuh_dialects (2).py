"""Seeds the MVP language cluster and its three dialects into PostgreSQL.

Further clusters/dialects are added by administrators through the dashboard.
"""
from django.db import migrations

DIALECTS = [
    ("Bidayuh Jagoi", "jagoi", 1),
    ("Bidayuh Singai", "singai", 2),
    ("Bidayuh Broih", "broih", 3),
]


def seed(apps, schema_editor):
    Cluster = apps.get_model("languages", "LanguageCluster")
    Dialect = apps.get_model("languages", "Dialect")
    cluster, _ = Cluster.objects.get_or_create(
        slug="bidayuh",
        defaults={
            "name": "Bidayuh",
            "region": "Sarawak, Malaysia",
            "description": "The Bidayuh language cluster of western Sarawak.",
            "display_order": 1,
        },
    )
    for name, slug, order in DIALECTS:
        Dialect.objects.get_or_create(
            slug=slug,
            defaults={"cluster": cluster, "name": name, "display_order": order, "region": "Sarawak, Malaysia"},
        )


class Migration(migrations.Migration):
    dependencies = [("languages", "0001_initial")]

    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
