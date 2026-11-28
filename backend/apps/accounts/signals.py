from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import User, UserProfile


@receiver(post_save, sender=User)
def ensure_profile(sender, instance, created, **kwargs):
    if created:
        role = UserProfile.Role.ADMIN if instance.is_staff else UserProfile.Role.MEMBER
        UserProfile.objects.get_or_create(user=instance, defaults={"role": role})
