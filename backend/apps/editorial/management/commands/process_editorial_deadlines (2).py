from django.core.management.base import BaseCommand

from apps.editorial.services import process_deadlines


class Command(BaseCommand):
    help = (
        "Archive words and reject applications that got no decision within the editorial window "
        "(EDITORIAL_WINDOW_DAYS, default 30). Run once a day from a scheduler (e.g. Railway cron)."
    )

    def handle(self, *args, **options):
        result = process_deadlines()
        self.stdout.write(
            f"Archived {result['archived_words']} word(s); rejected {result['rejected_applications']} application(s)."
        )
