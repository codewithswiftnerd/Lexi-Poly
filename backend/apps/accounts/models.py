from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra):
        if not email:
            raise ValueError("An email address is required")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        if not extra.get("is_staff") or not extra.get("is_superuser"):
            raise ValueError("Superuser must have is_staff=True and is_superuser=True")
        return self._create_user(email, password, **extra)


class User(AbstractUser):
    """Email-based user. Passwords are hashed by Django's PBKDF2 hasher."""

    username = None
    email = models.EmailField("email address", unique=True)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    objects = UserManager()

    class Meta:
        ordering = ["-date_joined"]

    def __str__(self):
        return self.email

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def is_platform_admin(self):
        return self.is_active and (self.is_staff or self.is_superuser)

    @property
    def is_approved_contributor(self):
        if not self.is_active:
            return False
        if self.is_platform_admin:
            return True
        profile = getattr(self, "profile", None)
        return bool(profile and profile.role == UserProfile.Role.CONTRIBUTOR)


class UserProfile(TimeStampedModel):
    """Platform role and personal details.

    Roles are kept as a field (not Django groups) so Phase 2 roles such as
    reviewer, editor and editor-in-chief can be added as new choices.
    """

    class Role(models.TextChoices):
        MEMBER = "member", "Member"
        CONTRIBUTOR = "contributor", "Contributor"
        ADMIN = "admin", "Administrator"

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.MEMBER, db_index=True)
    phone_number = models.CharField(max_length=32, blank=True)
    village = models.CharField(max_length=120, blank=True)
    district = models.CharField(max_length=120, blank=True)
    state = models.CharField(max_length=120, blank=True)
    bio = models.TextField(blank=True, max_length=2000)

    def __str__(self):
        return f"Profile<{self.user.email}>"
