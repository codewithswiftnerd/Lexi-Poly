from django.db import models
from django.utils.text import slugify

from apps.accounts.models import TimeStampedModel

DEFAULT_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


class LanguageCluster(TimeStampedModel):
    """A language family/cluster, e.g. Bidayuh. Admin-managed, never hardcoded in the UI."""

    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=140, unique=True)
    description = models.TextField(blank=True)
    region = models.CharField(max_length=160, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)[:140]
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Dialect(TimeStampedModel):
    """A specific dialect inside a cluster. Every lexical entry belongs to one dialect."""

    cluster = models.ForeignKey(LanguageCluster, on_delete=models.PROTECT, related_name="dialects")
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=140, unique=True, help_text="Used in URLs, e.g. /dictionary/jagoi")
    description = models.TextField(blank=True)
    region = models.CharField(max_length=160, blank=True)
    alphabet = models.CharField(
        max_length=200,
        default=DEFAULT_ALPHABET,
        help_text="Letters shown in the alphabet navigation, in order.",
    )
    is_active = models.BooleanField(default=True, db_index=True)
    is_public = models.BooleanField(
        default=True,
        db_index=True,
        help_text="Untick for a private library (e.g. a lone representative with no organisation). "
        "Its words are only visible to its own contributors and administrators.",
    )
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["cluster__display_order", "display_order", "name"]
        constraints = [
            models.UniqueConstraint(fields=["cluster", "name"], name="uniq_dialect_name_per_cluster"),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)[:140]
        self.alphabet = "".join(dict.fromkeys(self.alphabet.upper().replace(",", "").replace(" ", ""))) or DEFAULT_ALPHABET
        super().save(*args, **kwargs)

    @property
    def letters(self):
        return list(self.alphabet)

    def __str__(self):
        return self.name
