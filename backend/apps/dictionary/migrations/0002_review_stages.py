from django.db import migrations, models

STATUS_CHOICES = [
    ("draft", "Draft"),
    ("submitted", "Submitted"),
    ("reviewed", "Accepted by reviewers"),
    ("approved", "Approved by editors"),
    ("published", "Published"),
    ("archived", "Archived"),
]
REASON_CHOICES = [
    ("rejected", "Rejected submission"),
    ("expired", "No decision in time"),
    ("duplicate", "Duplicate"),
    ("superseded", "Superseded"),
    ("withdrawn", "Withdrawn from publication"),
    ("other", "Other"),
]


class Migration(migrations.Migration):
    dependencies = [
        ("dictionary", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="lexicalentry",
            name="stage_started_at",
            field=models.DateTimeField(blank=True, db_index=True, null=True),
        ),
        migrations.AlterField(
            model_name="lexicalentry",
            name="status",
            field=models.CharField(choices=STATUS_CHOICES, db_index=True, default="draft", max_length=16),
        ),
        migrations.AlterField(
            model_name="archiveentry",
            name="previous_status",
            field=models.CharField(choices=STATUS_CHOICES, max_length=16),
        ),
        migrations.AlterField(
            model_name="archiveentry",
            name="reason",
            field=models.CharField(choices=REASON_CHOICES, db_index=True, default="other", max_length=16),
        ),
    ]
