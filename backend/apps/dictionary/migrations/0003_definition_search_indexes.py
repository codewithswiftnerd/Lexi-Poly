import django.contrib.postgres.indexes
from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("dictionary", "0002_review_stages"),
    ]

    operations = [
        migrations.AddIndex(
            model_name="lexicalentry",
            index=django.contrib.postgres.indexes.GinIndex(
                fields=["definition_en"], name="lex_defen_trgm_idx", opclasses=["gin_trgm_ops"]
            ),
        ),
        migrations.AddIndex(
            model_name="lexicalentry",
            index=django.contrib.postgres.indexes.GinIndex(
                fields=["definition_ms"], name="lex_defms_trgm_idx", opclasses=["gin_trgm_ops"]
            ),
        ),
    ]
