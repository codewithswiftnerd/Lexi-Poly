from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("languages", "0002_seed_bidayuh_dialects"),
    ]

    operations = [
        migrations.AddField(
            model_name="dialect",
            name="is_public",
            field=models.BooleanField(
                db_index=True,
                default=True,
                help_text="Untick for a private library (e.g. a lone representative with no organisation). "
                "Its words are only visible to its own contributors and administrators.",
            ),
        ),
    ]
